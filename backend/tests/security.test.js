process.env.JWT_SECRET = "security-regression-test-secret-not-for-production";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const OTP = require("../models/OTP");
const Department = require("../models/Department");
const Complaint = require("../models/Complaint");
const Feedback = require("../models/Feedback");
const Timeline = require("../models/StatusTimeline");
const auth = require("../controllers/authController");
const otp = require("../controllers/otpController");
const complaints = require("../controllers/complaintController");
const panel = require("../controllers/departmentPanelController");
const { createFeedback } = require("../controllers/feedbackController");
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const { adminOnly } = require("../middleware/adminMiddleware");
const access = require("../utils/complaintAccess");

const citizen = { _id: "507f1f77bcf86cd799439011", role: "citizen" };
const officer = { _id: "507f1f77bcf86cd799439012", role: "department_officer", approvalStatus: "Approved", approvedBy: "admin", isApproved: true, email: "officer@example.invalid" };
const admin = { _id: "507f1f77bcf86cd799439013", role: "admin", isApproved: true, approvalStatus: "Approved" };
const departmentId = "507f1f77bcf86cd799439014";
const fixture = () => ({
  _id: "507f1f77bcf86cd799439015", complaintId: "CFX-2026-123456789",
  reportedBy: citizen._id, assignedDepartmentId: departmentId, status: "Resolved",
  async save() {},
});
const query = (value) => ({
  populate() { return this; }, select() { return this; }, sort() { return this; },
  then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
});
async function invoke(handler, req = {}) {
  const res = { statusCode: 200, status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; } };
  await handler({ body: {}, params: {}, query: {}, ...req }, res, (error) => { res.error = error; });
  return res;
}

test("OTP operators and malformed codes are rejected before database access", async (t) => {
  const lookup = t.mock.method(OTP, "findOneAndUpdate", () => { throw Error("Unexpected query"); });
  for (const code of [{ $ne: null }, ["123456"], 123456, "12345", "abcdef", "1234567"]) {
    for (const handler of [otp.resetPasswordWithOTP, otp.verifyComplaintTrackingOTP]) {
      const res = await invoke(handler, { body: { email: "a@example.invalid", otp: code,
        newPassword: "new-password", complaintId: "CFX-2026-123456789" } });
      assert.equal(res.statusCode, 400);
      assert.match(res.error.message, /OTP/);
    }
  }
  assert.equal(lookup.mock.callCount(), 0);
});

test("valid password reset consumes a scoped OTP atomically and rejects reuse", async (t) => {
  let used = false;
  t.mock.method(OTP, "findOneAndUpdate", async (filter, update, options) => {
    assert.equal(filter.email, "a@example.invalid");
    assert.match(filter.otp, /^[a-f0-9]{64}$/);
    assert.equal(filter.purpose, "FORGOT_PASSWORD");
    assert.equal(filter.complaintId, "");
    assert.equal(filter.isUsed, false);
    assert.ok(filter.expiresAt.$gt instanceof Date);
    assert.deepEqual(update, { $set: { isUsed: true } });
    assert.equal(options.new, true);
    if (used) return null;
    used = true;
    return {};
  });
  let saves = 0;
  const user = { async save() { saves++; } };
  t.mock.method(User, "findOne", () => query(user));
  const req = { body: { email: " A@example.invalid ", otp: "123456", newPassword: "new-password" } };
  assert.equal((await invoke(otp.resetPasswordWithOTP, req)).statusCode, 200);
  assert.equal(user.password, "new-password");
  assert.equal((await invoke(otp.resetPasswordWithOTP, req)).statusCode, 400);
  assert.equal(saves, 1);
});

test("pending admin registration returns no token; public officer registration requires approval", async (t) => {
  t.mock.method(User, "findOne", async () => null);
  t.mock.method(User, "countDocuments", async () => 1);
  const create = t.mock.method(User, "create", async (data) => ({ ...data, getPublicProfile: () => data }));
  const body = { name: "Applicant", email: "applicant@example.invalid", password: "password", role: "admin" };
  const res = await invoke(auth.registerUser, { body });
  assert.equal(res.statusCode, 202);
  assert.equal(res.body.user.isApproved, false);
  assert.equal(res.body.token, undefined);
  assert.equal((await invoke(auth.registerUser, { body: { ...body, role: "department_officer" } })).statusCode, 202);
  assert.equal(create.mock.callCount(), 2);
});

test("old tokens and both admin guards reject pending or rejected admins", async (t) => {
  let user;
  t.mock.method(User, "findById", () => query(user));
  const token = jwt.sign({ id: admin._id }, process.env.JWT_SECRET);
  for (const approvalStatus of ["Pending", "Rejected"]) {
    user = { ...admin, isActive: true, isApproved: false, approvalStatus };
    for (const handler of [protect, authorizeRoles("admin"), adminOnly]) {
      const res = await invoke(handler, { user, headers: { authorization: `Bearer ${token}` } });
      assert.equal(res.statusCode, 403);
      assert.ok(res.error);
    }
  }
  user = { ...admin, isActive: true };
  for (const handler of [protect, authorizeRoles("admin"), adminOnly]) {
    assert.equal((await invoke(handler, { user, headers: { authorization: `Bearer ${token}` } })).error, undefined);
  }
});

test("department scope requires explicit approved department assignments", async () => {
  const officer = { role:"department_officer", isApproved:true, approvalStatus:"Approved", approvedBy:admin._id };
  assert.equal(await access.canManageComplaint(officer, fixture()), false);
  officer.departmentIds = [departmentId];
  assert.equal(await access.canManageComplaint(officer, fixture()), true);
  assert.equal(await access.canManageComplaint(officer, { ...fixture(), assignedDepartmentId: admin._id }), false);
  assert.deepEqual(await access.getDepartmentScope(admin), {});
});

test("unassigned officers receive empty scopes on both lists and performance", async (t) => {
  t.mock.method(Department, "find", async () => []);
  const scopes = [];
  t.mock.method(Complaint, "find", (filter) => { scopes.push(filter); return query([]); });
  t.mock.method(Complaint, "countDocuments", async (filter) => { scopes.push(filter); return 0; });
  for (const handler of [complaints.getDepartmentAssignedComplaints, panel.getAssignedComplaints, panel.getDepartmentPerformance]) {
    const res = await invoke(handler, { user: officer, query: { department: ".*" } });
    assert.equal(res.error, undefined);
  }
  assert.equal(scopes.length, 7);
  for (const scope of scopes) assert.deepEqual(scope.assignedDepartmentId, { $in: [] });
});

test("tracking and detail endpoints deny unrelated users but allow owners and assigned officers", async (t) => {
  t.mock.method(Complaint, "findOne", () => query(fixture()));
  t.mock.method(Complaint, "findById", () => query(fixture()));
  t.mock.method(Department, "find", async () => [{ _id: departmentId }]);
  t.mock.method(Timeline, "find", () => query([]));
  for (const handler of [complaints.getComplaintByComplaintId, complaints.getComplaintById]) {
    const denied = await invoke(handler, { user: { ...citizen, _id: "unrelated" } });
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.body, undefined);
    for (const user of [citizen, { ...officer, departmentIds:[departmentId] }, admin]) {
      const res = await invoke(handler, { user });
      assert.equal(res.error, undefined);
      assert.equal(res.body.complaint.complaintId, fixture().complaintId);
    }
  }
});

test("cross-department detail, status and proof requests fail before writes", async (t) => {
  const complaint = fixture();
  let saves = 0;
  complaint.save = async () => { saves++; };
  t.mock.method(Complaint, "findOne", () => query(complaint));
  t.mock.method(Department, "find", async () => []);
  for (const handler of [panel.getAssignedComplaintDetails, panel.updateDepartmentComplaintStatus,
    panel.uploadResolutionProof, complaints.updateComplaintStatus]) {
    const res = await invoke(handler, { user: officer, body: { status: "In Progress" }, file: { buffer: Buffer.from("test") } });
    assert.equal(res.statusCode, 403);
    assert.match(res.error.message, /Access denied/);
  }
  assert.equal(saves, 0);
  assert.equal(complaint.status, "Resolved");
});

test("assigned officers can update status through both handlers", async (t) => {
  const complaint = fixture();
  t.mock.method(Complaint, "findOne", () => query(complaint));
  t.mock.method(Department, "find", async () => [{ _id: departmentId }]);
  const timeline = t.mock.method(Timeline, "create", async (data) => data);
  for (const handler of [panel.updateDepartmentComplaintStatus, complaints.updateComplaintStatus]) {
    const res = await invoke(handler, { body: { status: "In Progress" }, user: { ...officer, departmentIds:[departmentId] } });
    assert.equal(res.error, undefined);
    assert.equal(res.body.complaint.status, "In Progress");
  }
  assert.equal(timeline.mock.callCount(), 2);
});

test("feedback accepts public and MongoDB IDs without casting the wrong field", async (t) => {
  const complaint = fixture();
  t.mock.method(Complaint, "findOne", (filter) => {
    // Exercise actual Mongoose casting as well as the controller path.
    const cast = new Complaint.Query(filter, {}, Complaint, Complaint.collection);
    cast.cast(Complaint);
    assert.ok(filter._id === complaint._id || filter.complaintId === complaint.complaintId);
    return Promise.resolve(complaint);
  });
  t.mock.method(Feedback, "findOne", async () => null);
  t.mock.method(Feedback, "create", async (data) => data);
  t.mock.method(User, "findById", async () => ({ trustScore: 50, async save() {} }));
  t.mock.method(Timeline, "create", async () => ({}));
  for (const complaintId of [complaint._id, complaint.complaintId]) {
    const res = await invoke(createFeedback, { user: citizen, body: { complaintId, rating: 5 } });
    assert.equal(res.error, undefined);
    assert.equal(res.statusCode, 201);
  }
});

test("JWT configuration fails closed for absent, blank and old fallback secrets", () => {
  const source = fs.readFileSync(require.resolve("../config/env"), "utf8");
  const evaluate = (secret) => vm.runInNewContext(source, {
    require: () => ({ config() {} }), module: { exports: {} }, process: { env: { JWT_SECRET: secret } },
  });
  for (const secret of [undefined, "", "   ", "fallback_secret"]) {
    assert.throws(() => evaluate(secret), /JWT_SECRET must be configured/);
  }
  assert.doesNotThrow(() => evaluate("private-test-signing-secret"));
});

test("OTP send handlers return 503 with clear message when email service is unconfigured", async () => {
  const sendOTP = require("../utils/sendOTP");
  const prev = ["BREVO_HOST", "BREVO_PORT", "BREVO_USER", "BREVO_PASS", "BREVO_FROM_EMAIL", "BREVO_FROM_NAME"]
    .map(k => [k, process.env[k]]);
  try {
    for (const [k] of prev) delete process.env[k];
    assert.equal(sendOTP.isEmailConfigured(), false);
    const forgot = await invoke(otp.sendForgotPasswordOTP, { body: { email: "harpreet.kaur@example.com" } });
    assert.equal(forgot.statusCode, 503);
    assert.equal(forgot.body.code, "EMAIL_NOT_CONFIGURED");
    assert.match(forgot.body.message, /Email service is not configured/);

    const track = await invoke(otp.sendComplaintTrackingOTP, {
      body: { complaintId: "CP-2026-0001", email: "harpreet.kaur@example.com" },
    });
    assert.equal(track.statusCode, 503);
    assert.equal(track.body.code, "EMAIL_NOT_CONFIGURED");
    assert.match(track.body.message, /Email service is not configured/);
  } finally {
    for (const [k, v] of prev) {
      if (v !== undefined) process.env[k] = v;
    }
  }
});
