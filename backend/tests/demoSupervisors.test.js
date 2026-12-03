const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, createHash } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const mongoose = require("mongoose");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomUUID();
const app = require("../server");
const { seedDemoSupervisors, localConnectionOptions } = require("../seeders/demoSupervisors");
const { SUBCATEGORIES_BY_TOP_LEVEL } = require("../constants/categoryTaxonomy");
const { categoryDepartmentMap, getDepartmentByCategory } = require("../utils/departmentMapper");
const User = require("../models/User");
const Complaint = require("../models/Complaint");
const Department = require("../models/Department");
const RoutingRule = require("../models/RoutingRule");

test("demo command requires a named local database in development or test", () => {
  for (const uri of [undefined, "mongodb://localhost", "mongodb://db.example.invalid/civic",
    "mongodb+srv://cluster.example.invalid/civic", "mongodb://localhost,elsewhere/civic",
    "mongodb://localhost/civic?proxyHost=elsewhere"]) {
    assert.throws(() => localConnectionOptions(uri), /loopback/);
  }
  const uri = "mongodb://localhost:27017/civic";
  assert.throws(() => localConnectionOptions(uri, "production"), /loopback/);
  assert.equal(localConnectionOptions(uri).directConnection, true);
});

test("demo seed preserves existing records and exports working department-scoped logins", async t => {
  const port = Number(process.env.CIVIC_TEST_MONGO_PORT || 27017);
  const uri = `mongodb://127.0.0.1:${port}/civic_test_${randomUUID().replaceAll("-", "")}`;
  await mongoose.connect(uri, localConnectionOptions(uri, "test"));
  t.after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "civic-demo-test-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const adminPassword = randomUUID();
  const admin = await User.create({ role: "admin", name: "Test admin", email: "admin@example.invalid",
    password: adminPassword, isApproved: true, approvalStatus: "Approved" });
  const road = await Department.create({ name: categoryDepartmentMap.road, category: "road", area: "West" });
  const rule = await RoutingRule.create({ departmentName: road.name, category: "road", priorityLevel: "High" });
  const { created, file } = await seedDemoSupervisors(directory);
  const names = Object.values(categoryDepartmentMap).sort();
  assert.equal(created, names.length);
  assert.deepEqual(await Department.findById(road._id).lean(), road.toObject());
  assert.deepEqual(await RoutingRule.findById(rule._id).lean(), rule.toObject());
  assert.deepEqual((await RoutingRule.distinct("departmentName")).sort(), names);
  for (const [category, subcategories] of Object.entries(SUBCATEGORIES_BY_TOP_LEVEL)) {
    for (const subcategory of subcategories) assert.ok(names.includes(getDepartmentByCategory(category, subcategory)));
  }
  const [header, ...rows] = fs.readFileSync(file, "utf8").trimEnd().split("\r\n");
  assert.equal(header, "Department,Supervisor Name,Email,Password,Login Route");
  assert.equal(rows.length, created);
  const hashFile = () => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  const firstHash = hashFile();
  assert.deepEqual(await seedDemoSupervisors(directory), { created: 0, file: null });
  assert.equal(hashFile(), firstHash);
  assert.deepEqual(fs.readdirSync(directory), [path.basename(file)]);

  const server = await new Promise(resolve => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function request(endpoint, token, method = "GET", body) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${endpoint}`, {
      method, headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, ...await response.json() };
  }
  const login = (email, password) => request("/auth/login", null, "POST", { email, password });
  const adminToken = (await login(admin.email, adminPassword)).token;
  const { departments } = await request("/admin-panel/departments", adminToken);
  assert.deepEqual(departments.map(d => d.name).sort(), names);
  const fixtures = new Map();
  for (const department of departments) {
    const complaint = await Complaint.create({ complaintId: randomUUID(), reportedBy: admin._id,
      title: "Test issue", description: "Test department assignment", location: { address: "Test street" } });
    const assigned = await request("/admin-panel/complaints/" + complaint._id, adminToken, "PUT",
      { department: department.name });
    assert.equal(assigned.status, 200);
    assert.equal(assigned.complaint.assignedDepartmentId._id, department._id);
    fixtures.set(department.name, String(complaint._id));
  }
  const passwords = new Set();
  for (const row of rows) {
    const [department, name, email, password, route] = row.slice(1, -1).split('","');
    assert.equal(route, "/login");
    assert.match(email, /^demo\.supervisor\.[a-z]+@example\.invalid$/);
    assert.ok(password.length >= 16 && !passwords.has(password));
    passwords.add(password);
    const result = await login(email, password);
    assert.equal(result.status, 200);
    assert.equal(result.user.name, name);
    assert.equal(result.user.role, "department_officer");
    const officer = await User.findById(result.user._id).select("+password");
    assert.ok(officer.password !== password && officer.approvedBy.equals(admin._id));
    const own = fixtures.get(department);
    const list = await request("/department-panel/complaints", result.token);
    assert.deepEqual(list.complaints.map(c => c._id), [own]);
    assert.equal((await request("/department-panel/complaints/" + own, result.token)).status, 200);
    const other = [...fixtures.values()].find(id => id !== own);
    assert.equal((await request("/department-panel/complaints/" + other, result.token)).status, 404);
  }
  // A partially provisioned database should export only the missing login.
  await User.deleteOne({ email: "demo.supervisor.water@example.invalid" });
  const partial = await seedDemoSupervisors(directory);
  assert.equal(partial.created, 1);
  assert.notEqual(partial.file, file);
  const newRows = fs.readFileSync(partial.file, "utf8").trimEnd().split("\r\n");
  assert.equal(newRows.length, 2);
  assert.ok(newRows[1].includes('"demo.supervisor.water@example.invalid"'));
  assert.equal(hashFile(), firstHash);

  const email = "demo.supervisor.road@example.invalid";
  await User.updateOne({ email }, { isActive: false });
  const before = await User.findOne({ email }).select("+password").lean();
  await assert.rejects(seedDemoSupervisors(directory), /Review the existing account/);
  const after = await User.findOne({ email }).select("+password").lean();
  assert.ok(after.password === before.password && !after.isActive);
  assert.deepEqual(after.updatedAt, before.updatedAt);
});
