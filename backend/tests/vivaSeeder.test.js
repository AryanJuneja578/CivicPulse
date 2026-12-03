const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const { plan, insert, cleanup } = require("../seeders/viva/cli");
const { MAIN, models, makeManifest, buildRows } = require("../seeders/viva/data");
const { validatePlan, verifyDatabase } = require("../seeders/viva/checks");
const { digest, targetInfo, load, locked, saveNew } = require("../seeders/viva/local");

const TEST_PASSWORDS = {
  citizenPassword: "TestCitizen#2026",
  staffPassword: "TestStaff!2026#Strong",
};

const clone = value => structuredClone(value);

test("offline dataset passes schema, allocation, geography and chronology checks", async () => {
  const m = makeManifest("offline", {}, TEST_PASSWORDS);
  await validatePlan(buildRows(m), m);
  assert.throws(() => targetInfo("mongodb://localhost/"), /explicit named/);
});

test("validatePlan rejects duplicates, bad emails, legacy tags, orphans, bad coordinates, state mismatches and swapped lat/lng", async () => {
  const baseManifest = makeManifest("offline", {}, TEST_PASSWORDS);
  const makeFixture = () => {
    const m = clone(baseManifest);
    const rows = buildRows(m);
    return { m, rows };
  };

  // 1. Duplicate name
  {
    const { m, rows } = makeFixture();
    rows.User[1].name = rows.User[0].name;
    await assert.rejects(validatePlan(rows, m), /Duplicate user names/);
  }
  // 2. Duplicate email
  {
    const { m, rows } = makeFixture();
    rows.User[1].email = rows.User[0].email;
    await assert.rejects(validatePlan(rows, m), /Duplicate user emails/);
  }
  // 3. Email not @example.com
  {
    const { m, rows } = makeFixture();
    rows.User[0].email = "harpreet.kaur@gmail.com";
    await assert.rejects(validatePlan(rows, m), /@example\.com/);
  }
  // 4. "[Viva demo]" text
  {
    const { m, rows } = makeFixture();
    rows.User[0].name = "[Viva demo] Harpreet Kaur";
    await assert.rejects(validatePlan(rows, m), /\[Viva demo\]/);
  }
  // 5. Orphaned complaint (reportedBy / assignedTo missing)
  {
    const { m, rows } = makeFixture();
    rows.Complaint[0].reportedBy = new mongoose.Types.ObjectId();
    await assert.rejects(validatePlan(rows, m), /Orphaned citizen/);
  }
  {
    const { m, rows } = makeFixture();
    rows.Complaint[0].assignedTo = new mongoose.Types.ObjectId();
    await assert.rejects(validatePlan(rows, m), /Orphaned officer/);
  }
  // 6. Coordinates outside stated city's bounding box
  {
    const { m, rows } = makeFixture();
    rows.Complaint[0].location.lat = 31.634;
    rows.Complaint[0].location.lng = 74.8723;
    await assert.rejects(validatePlan(rows, m), /400m|bounding box/);
  }
  // 7. City/state mismatch (Patiala with Karnataka, Fazilka with Rajasthan)
  {
    const { m, rows } = makeFixture();
    rows.Complaint[0].location.state = "Karnataka";
    await assert.rejects(validatePlan(rows, m), /City\/state mismatch/);
  }
  {
    const { m, rows } = makeFixture();
    const fazilka = rows.Complaint.find(c => c.location.city === "Fazilka");
    fazilka.location.state = "Rajasthan";
    await assert.rejects(validatePlan(rows, m), /City\/state mismatch/);
  }
  // 8. Swapped lat/lng
  {
    const { m, rows } = makeFixture();
    const c = rows.Complaint[90]; // Fazilka complaint
    [c.location.lat, c.location.lng] = [c.location.lng, c.location.lat];
    await assert.rejects(validatePlan(rows, m), /swapped lat\/lng/);
  }
});

test(
  "isolated standalone MongoDB: partial recovery, portals, rerun and guarded cleanup",
  { skip: !process.env.VIVA_TEST_MONGOD, timeout: 90000 },
  async t => {
    // Start a distinct server with a new OS temp directory. Never load the backend MONGO_URI.
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "viva-seed-test-"));
    const dbpath = path.join(root, "mongodata");
    fs.mkdirSync(dbpath);
    const socket = net.createServer();
    socket.listen(0, "127.0.0.1");
    await once(socket, "listening");
    const port = socket.address().port;
    await new Promise(resolve => socket.close(resolve));
    const child = spawn(
      process.env.VIVA_TEST_MONGOD,
      ["--dbpath", dbpath, "--bind_ip", "127.0.0.1", "--port", String(port), "--logpath", path.join(root, "mongo.log")],
      { stdio: "ignore", windowsHide: true }
    );
    const exited = once(child, "exit");
    t.after(async () => {
      await mongoose.disconnect();
      if (child.exitCode === null && child.signalCode === null) child.kill();
      await exited;
      fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    });

    const uri = "mongodb://127.0.0.1:" + port + "/viva_test_" + randomUUID().replaceAll("-", "");
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 12000 });
    const server = await mongoose.connection.db.admin().serverStatus();
    assert.equal(server.pid, child.pid);

    const target = targetInfo(uri);
    const directory = path.join(root, "credentials", "viva");
    const info = {
      ...target,
      directory,
      file: path.join(directory, "logins-and-manifest.json"),
      credentialsFile: path.join(root, "credentials", "seed-credentials.local.json"),
    };
    for (const model of [models.User, models.Department, models.Complaint]) await model.createIndexes();

    const realAdmin = await models.User.create({
      name: "Fixture Real Admin",
      email: "real.admin@civicpulse.local",
      role: "admin",
      password: randomUUID(),
      isActive: true,
      isApproved: true,
      approvalStatus: "Approved",
    });
    const dept = await models.Department.create({ name: "Road Maintenance Department", category: "road" });
    const realAdminBefore = await models.User.findById(realAdmin._id).select("+password").lean();
    const deptBefore = await models.Department.findById(dept._id).lean();

    const p = await plan(info, TEST_PASSWORDS);
    assert.equal(p.missing.Department.length, 9);
    assert.equal(fs.existsSync(directory), false);

    // Model a process interruption immediately after durable export and a single insert.
    await locked(info, async () => {
      saveNew(info, p.manifest);
      await new models.Department(p.rows.Department[0]).save({ timestamps: false });
    });
    const retry = await plan(info, TEST_PASSWORDS);
    assert.equal(retry.confirmation, p.confirmation);
    assert.equal(retry.missing.Department.length, 8);
    await locked(info, () => insert(retry, info));

    const savedFile = fs.readFileSync(info.file);
    const second = await plan(info, TEST_PASSWORDS);
    assert.ok(Object.values(second.missing).every(group => group.length === 0));
    await locked(info, () => insert(second, info));
    assert.ok(savedFile.equals(fs.readFileSync(info.file)));

    const { rows, manifest } = second;
    process.env.JWT_SECRET = randomUUID();
    const { loginUser } = require("../controllers/authController");
    const { getMyComplaints } = require("../controllers/complaintController");
    const { getAssignedComplaints, getAssignedComplaintDetails } = require("../controllers/departmentPanelController");
    async function call(handler, req) {
      const res = {
        statusCode: 200,
        status(n) {
          this.statusCode = n;
          return this;
        },
        json(data) {
          this.data = data;
        },
      };
      await handler({ query: {}, ...req }, res, e => {
        if (res.statusCode !== 404) throw e;
      });
      return res;
    }

    // Verify login for one citizen, one officer, and one admin, plus all 10 officers.
    const sampleCitizen = manifest.accounts.find(a => a.email === MAIN);
    const sampleAdmin = manifest.accounts.find(a => a.role === "admin");
    for (const account of [sampleCitizen, sampleAdmin, ...manifest.accounts.filter(a => a.role === "department_officer")]) {
      const login = await call(loginUser, { body: { email: account.email, password: account.password } });
      assert.equal(login.statusCode, 200);
      assert.ok(login.data.token);
      const user = await models.User.findOne({ email: account.email });
      if (account.email === MAIN) assert.equal((await call(getMyComplaints, { user })).data.count, 13);
      if (account.role !== "department_officer") continue;
      const own = rows.Complaint.filter(c => c.department === account.department);
      const outside = rows.Complaint.find(c => c.department !== account.department);
      const list = await call(getAssignedComplaints, { user });
      assert.deepEqual(new Set(list.data.complaints.map(c => String(c._id))), new Set(own.map(c => String(c._id))));
      assert.equal((await call(getAssignedComplaintDetails, { user, params: { id: own[0]._id } })).statusCode, 200);
      assert.equal((await call(getAssignedComplaintDetails, { user, params: { id: outside._id } })).statusCode, 404);
    }

    await verifyDatabase(rows, manifest);
    const counts = Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, v.length]));
    const token = info.target + "-clean-" + digest([manifest.nonce, counts]);
    const zone = await require("../models/HeatmapZone").create({
      zoneName: "Fountain Chowk",
      area: "Patiala",
      centerLocation: { lat: 30.3398, lng: 76.3869 },
      complaints: [rows.Complaint[0]._id],
    });
    await assert.rejects(cleanup(info, "cleanup", token, true), /unowned HeatmapZone/);
    assert.equal(await models.Complaint.countDocuments(), 100);
    await zone.deleteOne();
    await assert.rejects(cleanup(info, "cleanup", token, false), /writers-paused/);
    await locked(info, () => cleanup(info, "cleanup", token, true));
    assert.equal(load(info), null);
    assert.equal(await models.Complaint.countDocuments(), 0);
    assert.equal(await models.User.countDocuments(), 1);
    assert.ok(
      require("node:util").isDeepStrictEqual(
        await models.User.findById(realAdmin._id).select("+password").lean(),
        realAdminBefore
      )
    );
    assert.deepEqual(await models.Department.findById(dept._id).lean(), deptBefore);
  }
);
