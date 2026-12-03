const assert = require("node:assert/strict");
const { models, departments, MAIN, CITY_BOUNDS } = require("./data");
const { ALL_TOP_LEVEL_CATEGORIES, SUBCATEGORIES_BY_TOP_LEVEL, SUBCATEGORY_TO_LEGACY } = require("../../constants/categoryTaxonomy");
const { getDepartmentByCategory } = require("../../utils/departmentMapper");
const { calculateDistanceInMeters } = require("../../utils/locationDistance");
const { complaintScope, staffApproved } = require("../../services/access");
const { canReadComplaint } = require("../../utils/complaintAccess");
const { getSummaryStats } = require("../../services/analyticsService");
const { getPublicHeatmapData } = require("../../services/heatmapService");

class SeedError extends Error {}
function check(ok, message) {
  if (!ok) throw new SeedError(message);
}
const ids = rows => rows.map(row => row._id);
const tally = (rows, field) =>
  rows.reduce((counts, row) => {
    counts[row[field]] = (counts[row[field]] || 0) + 1;
    return counts;
  }, {});

const PATIALA_HOTSPOTS = [
  { name: "Fountain Chowk / Adalat Bazaar", lat: 30.3388, lng: 76.3865 },
  { name: "Sanauri Adda", lat: 30.3268, lng: 76.4015 },
  { name: "Tripuri", lat: 30.3518, lng: 76.3735 },
  { name: "Urban Estate Phase 2", lat: 30.3442, lng: 76.4165 },
];

function assertNoLegacyTag(rows) {
  for (const [modelName, items] of Object.entries(rows)) {
    for (const item of items) {
      const serialized = JSON.stringify(item);
      assert.ok(!serialized.includes("[Viva demo]"), `Found forbidden "[Viva demo]" tag in ${modelName}`);
    }
  }
}

async function validatePlan(rows, m) {
  assertNoLegacyTag(rows);

  for (const [name, items] of Object.entries(rows)) {
    for (const item of items) await new models[name](item).validate();
    assert.equal(new Set(ids(items).map(String)).size, items.length);
  }

  // Users: 100 total (88 citizen, 10 department_officer, 2 admin)
  assert.equal(rows.User.length, 100);
  const citizens = rows.User.filter(u => u.role === "citizen");
  const officers = rows.User.filter(u => u.role === "department_officer");
  const admins = rows.User.filter(u => u.role === "admin");
  assert.equal(citizens.length, 88);
  assert.equal(officers.length, departments.length);
  assert.equal(admins.length, 2);

  // Unique names and emails; emails strictly lowercase @example.com
  const normalizedNames = rows.User.map(u => u.name.trim().toLowerCase());
  assert.equal(new Set(normalizedNames).size, 100, "Duplicate user names detected");
  const normalizedEmails = rows.User.map(u => u.email.trim().toLowerCase());
  assert.equal(new Set(normalizedEmails).size, 100, "Duplicate user emails detected");
  assert.ok(
    rows.User.every(u => u.email === u.email.toLowerCase() && /^[a-z0-9._]+@example\.com$/.test(u.email)),
    "Every user email must be lowercase and use @example.com"
  );
  assert.ok(
    m.accounts.every(a => a.email === a.email.toLowerCase() && a.email.endsWith("@example.com") && a.loginRoute === "/login"),
    "Manifest accounts must use lowercase @example.com emails and /login"
  );

  // Password policy: shared citizen password != stronger staff password (>= 12 chars)
  const citizenPasswords = new Set(m.accounts.filter(a => a.role === "citizen").map(a => a.password));
  const staffPasswords = new Set(m.accounts.filter(a => a.role !== "citizen").map(a => a.password));
  assert.equal(citizenPasswords.size, 1, "Citizens should share one demo password");
  assert.equal(staffPasswords.size, 1, "Staff should share one stronger demo password");
  const [citizenPw] = citizenPasswords;
  const [staffPw] = staffPasswords;
  assert.ok(citizenPw && citizenPw.length >= 6);
  assert.ok(staffPw && staffPw.length >= 12 && staffPw !== citizenPw);

  // Staff approvals: admins approved & active; officers approved by seeded admin
  const adminIds = new Set(admins.map(a => String(a._id)));
  for (const a of admins) {
    assert.ok(a.isActive && a.isApproved && a.approvalStatus === "Approved");
  }
  assert.equal(new Set(officers.map(u => String(u.departmentIds[0]))).size, departments.length);
  for (const u of officers) {
    assert.ok(staffApproved(u) && u.isActive && adminIds.has(String(u.approvedBy)), "Officer must be approved by a seeded admin");
  }
  for (const u of citizens) {
    assert.ok(u.isActive);
  }

  // Complaints: 100 total, unique titles, city distribution, bounding boxes, no orphans
  const complaints = rows.Complaint;
  assert.equal(complaints.length, 100);
  assert.equal(new Set(complaints.map(c => c.title)).size, 100);
  assert.deepEqual(new Set(complaints.map(c => c.topLevelCategory)), new Set(ALL_TOP_LEVEL_CATEGORIES));

  const cityCounts = complaints.reduce((acc, c) => {
    const city = c.location?.city;
    acc[city] = (acc[city] || 0) + 1;
    return acc;
  }, {});
  assert.equal(cityCounts.Patiala, 45);
  assert.equal(cityCounts.Ludhiana, 12);
  assert.equal(cityCounts.Amritsar, 9);
  assert.equal(cityCounts.Jalandhar, 10);
  assert.equal(cityCounts.Mohali, 6);
  assert.equal(cityCounts.Bathinda, 8);
  assert.ok(complaints.every(c => c.location.state === "Punjab"), "City/state mismatch outside Punjab");
  const otherPunjabCount =
    (cityCounts.Hoshiarpur || 0) +
    (cityCounts.Pathankot || 0) +
    (cityCounts.Sangrur || 0) +
    (cityCounts.Fazilka || 0);
  assert.equal(otherPunjabCount, 10);

  // Verify Patiala 4 hotspots (each 8-10 complaints within 400m)
  const patialaComplaints = complaints.filter(c => c.location?.city === "Patiala");
  for (const hotspot of PATIALA_HOTSPOTS) {
    const within = patialaComplaints.filter(
      c => calculateDistanceInMeters(hotspot.lat, hotspot.lng, c.location.lat, c.location.lng) <= 400
    );
    assert.ok(within.length >= 8 && within.length <= 10, `${hotspot.name} expected 8-10 complaints within 400m, got ${within.length}`);
  }

  // Verify at least 2 near-duplicate pairs within 200m in the same city
  let nearDuplicatePairs = 0;
  for (let i = 0; i < complaints.length; i++) {
    for (let j = i + 1; j < complaints.length; j++) {
      const a = complaints[i];
      const b = complaints[j];
      if (a.location.city !== b.location.city || a.category !== b.category) continue;
      if (calculateDistanceInMeters(a.location.lat, a.location.lng, b.location.lat, b.location.lng) <= 200) {
        nearDuplicatePairs++;
      }
    }
  }
  assert.ok(nearDuplicatePairs >= 2, "Expected near-duplicate complaint pairs within 200m");

  const owners = tally(complaints, "reportedBy");
  assert.ok(complaints.every(c => citizens.some(u => u._id.equals(c.reportedBy))), "Orphaned citizen reference");
  assert.equal(Object.keys(owners).length, citizens.length);
  const mainCitizen = rows.User.find(u => u.email === MAIN);
  assert.ok(mainCitizen && owners[mainCitizen._id] >= 10);
  assert.equal(Object.keys(tally(complaints, "status")).length, 6);
  assert.equal(rows.Feedback.length, 15);

  const actors = new Map(rows.User.map(u => [String(u._id), u.role]));
  for (const c of complaints) {
    const bounds = CITY_BOUNDS[c.location?.city];
    assert.ok(bounds, `Unknown city ${c.location?.city}`);
    assert.equal(c.location.state, bounds.state, `City/state mismatch for ${c.location?.city}`);
    assert.ok(
      typeof c.location.lat === "number" &&
        typeof c.location.lng === "number" &&
        c.location.lat < 35 &&
        c.location.lng > 70,
      `Possible swapped lat/lng for ${c.complaintId}`
    );
    assert.ok(
      c.location.lat >= bounds.latMin &&
        c.location.lat <= bounds.latMax &&
        c.location.lng >= bounds.lngMin &&
        c.location.lng <= bounds.lngMax,
      `Coordinates outside bounding box for ${c.location.city}: (${c.location.lat}, ${c.location.lng})`
    );

    assert.ok(SUBCATEGORIES_BY_TOP_LEVEL[c.topLevelCategory].includes(c.subcategory));
    assert.equal(c.category, SUBCATEGORY_TO_LEGACY[c.subcategory]);
    assert.equal(c.department, getDepartmentByCategory(c.category, c.subcategory));
    assert.ok(
      officers.some(u => u._id.equals(c.assignedTo) && u.departmentIds[0].equals(c.assignedDepartmentId)),
      `Orphaned officer/department reference on ${c.complaintId}`
    );
    assert.equal(actors.get(String(c.reportedBy)), "citizen", `Orphaned citizen reference on ${c.complaintId}`);
    assert.ok(!c.intakePending && !c.triageEventPending && c.triageJob === "overridden" && !c.nextTriageAt);
    assert.ok(+c.createdAt > Date.parse(m.anchor) - 60 * 86400000 && +c.updatedAt <= Date.parse(m.anchor));

    const events = rows.StatusTimeline.filter(t => t.complaint.equals(c._id));
    assert.equal(events[0].status, "Submitted");
    assert.equal(+events[0].createdAt, +c.createdAt);
    assert.equal(events[1].status, "Assigned to Department");
    assert.equal(events.at(-1).status, c.status);
    for (const [i, e] of events.entries()) {
      assert.equal(actors.get(String(e.updatedBy)), e.updatedByRole);
      if (i) assert.ok(e.createdAt > events[i - 1].createdAt);
    }

    const feedback = rows.Feedback.filter(f => f.complaint.equals(c._id));
    assert.equal(feedback.length, Number(Boolean(c.citizenFeedbackGiven)));
    for (const f of feedback) {
      assert.ok(["Resolved", "Closed"].includes(c.status) && f.createdAt > c.resolvedAt);
      assert.ok(f.citizen.equals(c.reportedBy) && f.complaintId === c.complaintId && f.rating === c.citizenRating);
    }

    const escalations = rows.EscalationLog.filter(e => e.complaint.equals(c._id));
    assert.equal(escalations.length, Number(c.status === "Escalated"));
    for (const e of escalations) {
      assert.ok(
        c.isEscalated &&
          e.complaintId === c.complaintId &&
          +e.createdAt === +c.escalatedAt &&
          actors.get(String(e.escalatedBy)) === "admin"
      );
    }
  }
}

// Match the exact locally reserved _id AND an independent visible seed marker.
const marker = {
  Department: "name",
  User: "email",
  Complaint: "complaintId",
  StatusTimeline: "title",
  Feedback: "comment",
  EscalationLog: "reason",
};
function ownerFilter(name, row) {
  return { _id: row._id, [marker[name]]: row[marker[name]] };
}

async function inventory(rows, { verifyFields = true } = {}) {
  const missing = {};
  for (const [name, items] of Object.entries(rows)) {
    const model = models[name];
    const query = model.find({ _id: { $in: ids(items) } });
    if (name === "Complaint") query.select("+duplicateMatches");
    const found = await query.lean();
    const byId = new Map(found.map(row => [String(row._id), row]));
    missing[name] = [];
    for (const row of items) {
      const existing = byId.get(String(row._id));
      if (!existing) {
        missing[name].push(row);
        continue;
      }
      check(existing[marker[name]] === row[marker[name]], "Ownership conflict in " + name + ". No deletion or overwrite allowed.");
      if (!verifyFields) continue;
      // Compare persisted schema values including defaults, dates, and references. Never compare/log plaintext here.
      const expected = new model(row).toObject();
      for (const key of Object.keys(expected).filter(k => k !== "password")) {
        check(
          JSON.stringify(expected[key]) === JSON.stringify(existing[key]),
          "An existing demo " + name + " differs in " + key + ". Review it before rerunning."
        );
      }
    }
  }
  return missing;
}

async function verifyDatabase(rows, m) {
  const missing = await inventory(rows);
  check(Object.values(missing).every(items => !items.length), "Verification found missing demo rows.");
  const users = await models.User.find({ _id: { $in: ids(rows.User) } }).select("+password");
  for (const u of users) {
    const account = m.accounts.find(a => a.email === u.email);
    check(u.isActive && staffApproved(u) && await u.matchPassword(account.password), "A demo login failed verification.");
  }
  const scope = { _id: { $in: ids(rows.Complaint) } };
  const main = users.find(u => u.email === MAIN);
  const mainCount = rows.Complaint.filter(c => c.reportedBy.equals(main._id)).length;
  check(await models.Complaint.countDocuments({ ...scope, ...complaintScope(main) }) === mainCount, "Main citizen complaint count differs.");
  for (const officer of users.filter(u => u.role === "department_officer")) {
    const expected = rows.Complaint.filter(c => c.assignedTo.equals(officer._id));
    const visible = await models.Complaint.distinct("_id", { ...scope, ...complaintScope(officer) });
    assert.deepEqual(new Set(visible.map(String)), new Set(ids(expected).map(String)));
    const outside = rows.Complaint.find(c => !c.assignedTo.equals(officer._id));
    check(
      expected.length && (await canReadComplaint(officer, expected[0])) && !(await canReadComplaint(officer, outside)),
      "Department detail access differs from the expected scope."
    );
  }
  const stats = await getSummaryStats(scope);
  const byStatus = tally(rows.Complaint, "status");
  check(
    stats.totalComplaints === 100 &&
      stats.resolvedComplaints === byStatus.Resolved + byStatus.Closed &&
      stats.escalatedComplaints === byStatus.Escalated &&
      stats.inProgressComplaints === byStatus["In Progress"] &&
      stats.pendingComplaints === byStatus["Assigned to Department"] &&
      stats.totalHighPriority === rows.Complaint.filter(c => ["High", "Critical"].includes(c.urgency)).length,
    "Analytics totals differ from the seed."
  );
  const { markers } = await getPublicHeatmapData();
  const publicById = new Map(markers.map(p => [p.id, p]));
  for (const c of rows.Complaint) {
    const p = publicById.get(c.complaintId);
    check(
      p && p.lat === c.location.lat && p.lng === c.location.lng && p.status === c.status && p.category === c.category && p.priority === c.urgency,
      "A public map marker differs from the seed."
    );
  }
  for (const name of ["Feedback", "EscalationLog", "StatusTimeline"]) {
    check(await models[name].countDocuments({ complaint: scope._id }) === rows[name].length, "Additional " + name + " records reference seed complaints.");
  }
}

// Both ObjectId and legacy string relationships exist in this project.
async function checkDependencies(rows) {
  const complaint = ids(rows.Complaint);
  const code = rows.Complaint.map(c => c.complaintId);
  const user = ids(rows.User);
  const email = rows.User.map(u => u.email);
  const staff = rows.User.filter(u => u.role === "department_officer");
  const staffNames = staff.flatMap(u => [u.name, u.email]);
  const dept = ids(rows.Department);
  const name = rows.Department.map(d => d.name);
  const dependencies = {
    User: { approvedBy: user, departmentIds: dept },
    Department: { officerName: staffNames, seniorOfficerName: staffNames, email },
    Complaint: {
      reportedBy: user,
      assignedTo: user,
      assignedDepartmentId: dept,
      department: name,
      duplicateOf: complaint,
      "duplicateMatches.complaint": complaint,
      "duplicateMatches.complaintId": code,
    },
    StatusTimeline: { complaint, updatedBy: user },
    Feedback: { complaint, complaintId: code, citizen: user },
    EscalationLog: { complaint, complaintId: code, escalatedBy: user },
    ResolutionProof: { complaint, complaintId: code, uploadedBy: user, department: name },
    DuplicateReport: { originalComplaint: complaint, duplicateComplaint: complaint, originalComplaintId: code, duplicateComplaintId: code },
    PriorityScore: { complaint, complaintId: code, department: name },
    HeatmapZone: { complaints: complaint },
    RoutingRule: { departmentName: name, assignedOfficer: staffNames, escalationOfficer: staffNames },
    OTP: { email, complaintId: code },
  };
  for (const [modelName, fields] of Object.entries(dependencies)) {
    const model = require("../../models/" + modelName);
    const clauses = Object.entries(fields)
      .filter(([, values]) => values.length)
      .map(([key, values]) => ({ [key]: { $in: values } }));
    if (!clauses.length) continue;
    const external = await model.exists({ _id: { $nin: ids(rows[modelName] || []) }, $or: clauses });
    check(!external, "Cleanup blocked: an unowned " + modelName + " references a seed record. Nothing was deleted.");
  }
}

module.exports = { SeedError, check, tally, validatePlan, ownerFilter, inventory, verifyDatabase, checkDependencies };
