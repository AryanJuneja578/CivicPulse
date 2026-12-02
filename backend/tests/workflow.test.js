const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");

// A fresh database on loopback for every run. Never read the application's Mongo URI.
const port = Number(process.env.CIVIC_TEST_MONGO_PORT || 27017);
const database = "civic_test_" + randomUUID().replaceAll("-", "");
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomUUID();
process.env.ML_SERVICE_URL = "http://127.0.0.1:" + Number(process.env.CIVIC_TEST_ML_PORT || 1);
process.env.GEMINI_API_KEY = "";
process.env.GEMINI_MODEL = "";
let deliveredCode;
const mailModule = require.resolve("../utils/sendOTP");
require.cache[mailModule] = { exports: async ({ otp }) => { deliveredCode = otp; } };
const app = require("../server");
const User = require("../models/User");
const Department = require("../models/Department");
const Complaint = require("../models/Complaint");
const Timeline = require("../models/StatusTimeline");
const Priority = require("../models/PriorityScore");
const { runWork } = require("../services/triageWorker");

test("registration, intake, department scope, retries, notifications and triage", async t => {
  await mongoose.connect("mongodb://127.0.0.1:" + port + "/" + database, { serverSelectionTimeoutMS: 3000 });
  t.after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const server = await new Promise(resolve => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = "http://127.0.0.1:" + server.address().port + "/api";
  const password = randomUUID();
  async function request(path, { method = "GET", token, body, key } = {}) {
    const response = await fetch(base + path, { method,
      headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }),
        ...(key && { "Idempotency-Key": key }) }, body: body && JSON.stringify(body) });
    return { status: response.status, ...await response.json() };
  }
  const register = (name, role) => request("/auth/register", { method: "POST",
    body: { name, email: name + "@example.test", password, role } });
  const login = name => request("/auth/login", { method: "POST", body: { email: name + "@example.test", password } });
  const admin = await register("admin", "admin");
  assert.equal(admin.status, 202);
  assert.equal(admin.token, undefined);
  // Provision an administrator as the operator would on first setup.
  await User.updateOne({ _id: admin.user._id }, { isApproved: true, approvalStatus: "Approved" });
  const root = (await login("admin")).token;
  const resident = (await register("resident", "citizen")).token;
  const other = (await register("neighbor", "citizen")).token;
  const roads = await Department.create({ name: "Road Maintenance Department", category: "road" });
  const water = await Department.create({ name: "Water Supply Department", category: "water" });
  async function officer(name, departments) {
    const pending = await register(name, "department_officer");
    assert.equal(pending.token, undefined);
    assert.equal((await login(name)).status, 403);
    const path = "/admin-panel/users/" + pending.user._id;
    assert.equal((await request(path, { token: root, method: "PUT",
      body: { approvalStatus: "Approved", departmentIds: departments } })).status, 200);
    return { token: (await login(name)).token, path };
  }
  const assigned = await officer("roadstaff", [roads._id]);
  const outside = await officer("waterstaff", [water._id]);
  const unassigned = await officer("newstaff", []);
  const body = { title: "Broken road surface", description: "A large pothole is blocking this road",
    category: "road", location: { address: "Synthetic fixture street", lat: 28.6, lng: 77.2 } };
  const post = (key, input = body) => request("/complaints", { token: resident, method: "POST", key, body: input });
  const key = randomUUID();
  const created = await post(key);
  assert.equal(created.status, 201, created.message);
  const c = created.complaint;
  assert.match(c.complaintId, /^CP-\d{4}-0001$/);
  assert.equal((await post(key)).complaint._id, c._id);
  assert.equal((await post(key, { ...body, title: "A different complaint" })).status, 409);
  await Complaint.updateOne({ _id: c._id }, { intakePending: true });
  assert.equal((await post(key)).status, 200);
  assert.equal(await Priority.countDocuments({ complaint: c._id }), 1);
  assert.equal(await Timeline.countDocuments({ complaint: c._id }), 2);
  for (const token of [resident, assigned.token, root]) {
    assert.equal((await request("/complaints/track/" + c.complaintId, { token })).status, 200);
  }
  for (const token of [other, outside.token, unassigned.token]) {
    assert.equal((await request("/complaints/" + c._id, { token })).status, 404);
    assert.equal((await request("/complaints/track/" + c.complaintId, { token })).status, 404);
    assert.equal((await request("/notifications", { token })).notifications.length, 0);
  }
  const update = token => request("/department-panel/complaints/" + c._id + "/status",
    { method: "PUT", token, body: { status: "In Progress" } });
  assert.equal((await update(outside.token)).status, 404);
  assert.equal((await update(assigned.token)).status, 200);
  assert.equal((await request("/analytics/recent", { token: outside.token })).count, 0);
  assert.equal((await request("/department-panel/performance", { token: unassigned.token })).performance.assigned, 0);
  assert.equal((await request("/notifications", { token: resident })).notifications.length, 3);
  await request(assigned.path, { token: root, method: "PUT", body: { approvalStatus: "Rejected" } });
  assert.equal((await request("/department-panel/complaints", { token: assigned.token })).status, 403);
  const map = await request("/heatmap/public");
  assert.deepEqual(map, { status: 200, markers: [{
    id: c.complaintId, category: c.category, priority: c.urgency, status: "In Progress",
    lat: body.location.lat, lng: body.location.lng,
  }] });
  await t.test("heatmap includes zero and boundary coordinates, filters invalid legacy positions", async () => {
    const coords = [[0, 0], [-90, 180], [90, -180], [null, 5], ["30", 76], [30, 181],
      [91, 76], [[30], 76], [NaN, 76], [30, Infinity]];
    const fixtures = coords.map(([lat, lng], i) => ({
      complaintId: "heatmap-test-" + i, location: { lat, lng }, status: "Closed",
    }));
    const { insertedIds } = await Complaint.collection.insertMany(fixtures);
    try {
      const { markers } = await request("/heatmap/public");
      assert.equal(markers.length, 4);
      for (const [i, [lat, lng]] of coords.slice(0, 3).entries()) {
        assert.deepEqual(markers.find(marker => marker.id === fixtures[i].complaintId),
          { id: fixtures[i].complaintId, category: "other", priority: "Medium", status: "Closed", lat, lng });
      }
    } finally {
      await Complaint.collection.deleteMany({ _id: { $in: Object.values(insertedIds) } });
    }
  });
  const duplicate = await post(randomUUID());
  assert.equal(duplicate.duplicate.isDuplicate, true);
  assert.equal((await post(randomUUID(), { ...body, location: { address: "No GPS" } })).duplicate.isDuplicate, false);
  assert.equal((await post(randomUUID(), { ...body, location: { ...body.location, lat: 28.8 } })).duplicate.isDuplicate, false);

  if (process.env.CIVIC_BENCHMARK === "1") {
    assert.notEqual(c.modelVersion, "unavailable", "Start the real classifier before measuring latency.");
    const durations = [];
    let flagged = 0;
    let correct = 0;
    for (let i = 0; i < 30; i++) {
      const expectedDuplicate = i % 2 === 1;
      const fixture = { ...body, location: { ...body.location, lat: 10 + Math.floor(i / 2) * 0.1,
        lng: expectedDuplicate ? 77.0001 : 77 } };
      const start = performance.now();
      const result = await post(randomUUID(), fixture);
      durations.push(performance.now() - start);
      assert.equal(result.status, 201);
      if (result.duplicate.isDuplicate) {
        flagged++;
        if (expectedDuplicate) correct++;
      }
    }
    durations.sort((a, b) => a - b);
    t.diagnostic(JSON.stringify({ workload: "30 sequential local submissions; 15 repeated pairs, 11m apart; pairs >10km apart",
      medianMs: (durations[14] + durations[15]) / 2, correctFlags: correct, totalFlags: flagged }));
  }
  await t.test("one-time reset codes and rate limiting", async () => {
    const email = "neighbor@example.test";
    const start = address => request("/otp/forgot-password", { method: "POST", body: { email: address } });
    assert.deepEqual(await start("missing@example.test"), await start(email));
    assert.match(deliveredCode, /^\d{6}$/);
    const record = await mongoose.model("OTP").findOne({ email });
    assert.notEqual(record.otp, deliveredCode);
    const reset = () => request("/otp/reset-password", { method: "POST",
      body: { email, otp: deliveredCode, newPassword: randomUUID() } });
    assert.deepEqual((await Promise.all([reset(), reset()])).map(r => r.status).sort(), [200, 400]);
    for (let i = 0; i < 3; i++) await start("missing@example.test");
    assert.equal((await start("missing@example.test")).status, 429);
  });

  await t.test("configured Gemini routing and local fallback", async () => {
    process.env.GEMINI_MODEL = "test-model";
    process.env.GEMINI_API_KEY = "test-only";
    const realFetch = global.fetch;
    let shouldFail = false;
    const mockFetch = t.mock.method(global, "fetch", async (url, options) => {
      if (!String(url).startsWith("https://generativelanguage.googleapis.com/")) return realFetch(url, options);
      const sent = JSON.parse(JSON.parse(options.body).contents[0].parts[0].text);
      assert.deepEqual(Object.keys(sent).sort(), ["description", "title"]);
      if (shouldFail) return new Response(null, { status: 503 });
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({
        department: water.name, urgency: "High", confidence: 0.8,
      }) }] } }] });
    });
    try {
      const { complaint } = await post(randomUUID());
      assert.equal(complaint.triageJob, "pending");
      await runWork();
      let saved = await Complaint.findById(complaint._id);
      assert.equal(saved.priorityDeptSource, "gemini");
      assert.equal(saved.department, water.name);
      shouldFail = true;
      const failed = (await post(randomUUID())).complaint;
      for (let n = 0; n < 3; n++) {
        await Complaint.updateOne({ _id: failed._id }, { nextTriageAt: new Date(0) });
        await runWork();
      }
      saved = await Complaint.findById(failed._id);
      assert.equal(saved.triageJob, "fallback");
      assert.equal(saved.priorityDeptSource, "local_rules");
    } finally { mockFetch.mock.restore(); process.env.GEMINI_API_KEY = ""; }
  });
});
