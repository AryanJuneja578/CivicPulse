const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { spawn, execFileSync } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const path = require("node:path");
const fs = require("node:fs/promises");
const mongoose = require("mongoose");

async function main() {
  const cwd = path.join(__dirname, "..");
  const dbName = "civicpulse_smoke_" + randomUUID().replaceAll("-", "");
  const uri = "mongodb://127.0.0.1:27017/" + dbName;
  const port = 49193;
  const env = { ...process.env, PORT: String(port), MONGO_URI: uri, JWT_SECRET: randomUUID(),
    NODE_ENV: "test", EVIDENCE_STORAGE: "local" };
  const files = [];
  let server;
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });
    execFileSync(process.execPath, ["seeders/departmentSeeder.js"], { cwd, env });
    server = spawn(process.execPath, ["server.js"], { cwd, env, windowsHide: true, stdio: ["ignore", "pipe", "inherit"] });
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.once("exit", () => reject(new Error("Test server exited before listening")));
      server.stdout.on("data", chunk => {
        if (chunk.toString().includes("listening on port")) resolve();
      });
    });
    const base = "http://127.0.0.1:" + port + "/api";
    for (let i = 0; i < 60; i++) {
      if (server.exitCode !== null) throw new Error("Test server failed to start");
      try { if ((await fetch(base + "/health")).ok) break; } catch {}
      await delay(100);
    }
    async function call(route, method = "GET", body, token, status = 200) {
      const headers = {};
      if (token) headers.Authorization = "Bearer " + token;
      if (body && !(body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(body);
      }
      const res = await fetch(base + route, { method, body, headers });
      const data = await res.json();
      assert.equal(res.status, status, method + " " + route + ": " + (data.message || res.status));
      return data;
    }
    const password = randomUUID();
    const register = (email, role) => call("/auth/register", "POST", { name: "Demo", password, email, role }, null, role === "citizen" ? 201 : 202);
    await register("admin@example.invalid", "admin");
    await mongoose.connection.collection("users").updateOne({email:"admin@example.invalid"}, {$set:{isApproved:true,approvalStatus:"Approved"}});
    const admin = await call("/auth/login","POST",{email:"admin@example.invalid",password});
    const resident = await register("citizen@example.invalid", "citizen");
    const outsider = await register("other@example.invalid", "citizen");
    const officer = await register("road@civicpulse.ai", "department_officer");
    const road = await mongoose.connection.collection("departments").findOne({category:"road"});
    await call("/admin-panel/users/" + officer.user._id, "PUT", { approvalStatus: "Approved", departmentIds:[road._id] }, admin.token);
    officer.token = (await call("/auth/login","POST",{email:"road@civicpulse.ai",password})).token;
    const bytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a56kAAAAASUVORK5CYII=", "base64");
    function photo() {
      const form = new FormData();
      form.append("image", new Blob([bytes], { type: "image/png" }), "demo.png");
      return form;
    }
    const image = await call("/upload/image", "POST", photo(), resident.token);
    files.push(image.imageUrl);
    const { complaint } = await call("/complaints", "POST", { title: "Pothole outside school",
      description: "There is a deep pothole on the road outside the school entrance.", category: "road",
      subcategory: "road_potholes", location: { address: "Demo street", lat: 28.6, lng: 77.2 }, imageUrl: image.imageUrl
    }, resident.token, 201);
    assert.equal(complaint.status, "Assigned to Department");
    await call("/complaints/" + complaint._id, "GET", undefined, outsider.token, 404);
    await call("/priority/" + complaint._id, "GET", undefined, outsider.token, 404);
    await call("/duplicates/" + complaint._id, "GET", undefined, outsider.token, 403);
    const route = "/department-panel/complaints/" + complaint._id;
    assert.equal((await call("/department-panel/complaints", "GET", undefined, officer.token)).complaints[0]._id, complaint._id);
    await call(route + "/status", "PUT", { status: "In Progress" }, officer.token);
    const evidence = photo();
    evidence.append("proofType", "after");
    const { proof } = await call(route + "/proof", "POST", evidence, officer.token);
    files.push(proof.afterImageUrl);
    await call(route + "/status", "PUT", { status: "Resolved", workRemark: "Surface repaired" }, officer.token);
    const details = await call("/complaints/" + complaint._id, "GET", undefined, resident.token);
    assert.equal(details.complaint.resolutionNote, "Surface repaired");
    assert.equal(details.complaint.afterImage, proof.afterImageUrl);
    assert.equal(details.timeline.at(-1).status, "Resolved");
    const evidenceResponse = await fetch(new URL(proof.afterImageUrl, base));
    assert.deepEqual(Buffer.from(await evidenceResponse.arrayBuffer()), bytes);
    await call("/feedback", "POST", { complaintId: complaint.complaintId, rating: 5 }, resident.token, 201);
    assert.equal((await call("/complaints/" + complaint._id, "GET", undefined, resident.token)).complaint.citizenFeedbackGiven, true);
    console.log("Passed: photo storage, citizen submission, department assignment and queue, repair proof, tracking, feedback.");
  } finally {
    server?.kill();
    for (const url of files) {
      if (/^\/api\/local-evidence\/[a-f0-9-]+\.png$/.test(url)) await fs.unlink(path.join(cwd, "uploads/evidence", path.basename(url)));
    }
    if (mongoose.connection.name === dbName && mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
