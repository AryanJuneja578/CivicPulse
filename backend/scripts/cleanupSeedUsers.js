const path = require("node:path");
const { parseArgs } = require("node:util");
const mongoose = require("mongoose");

const User = require("../models/User");
const Complaint = require("../models/Complaint");
const StatusTimeline = require("../models/StatusTimeline");
const Feedback = require("../models/Feedback");
const EscalationLog = require("../models/EscalationLog");
const ResolutionProof = require("../models/ResolutionProof");
const DuplicateReport = require("../models/DuplicateReport");
const PriorityScore = require("../models/PriorityScore");
const HeatmapZone = require("../models/HeatmapZone");
const OTP = require("../models/OTP");

async function cleanupSeedUsers({
  confirm = false,
  includeLegacy = false,
  withSeedData = false,
} = {}) {
  const emailFilter = includeLegacy
    ? { $or: [{ email: /@example\.com$/i }, { email: /^viva\..*@example\.invalid$/i }] }
    : { email: /@example\.com$/i };

  const seedUsers = await User.find(emailFilter).select("_id name email role").lean();
  const userIds = seedUsers.map((u) => u._id);
  const emails = seedUsers.map((u) => u.email);

  const roleCounts = seedUsers.reduce((acc, u) => {
    acc[u.role] = (acc[u.role] || 0) + 1;
    return acc;
  }, {});

  if (!seedUsers.length) {
    console.log("No matching seeded users found.");
    return { matchedUsers: 0, deletedUsers: 0 };
  }

  const linkedComplaints = await Complaint.find({
    $or: [{ reportedBy: { $in: userIds } }, { assignedTo: { $in: userIds } }],
  })
    .select("_id complaintId reportedBy assignedTo")
    .lean();

  const complaintIds = linkedComplaints.map((c) => c._id);
  const complaintCodes = linkedComplaints.map((c) => c.complaintId);
  const seedUserSet = new Set(userIds.map(String));

  // Ensure no non-seed user is the reporter/assignee on complaints we would delete.
  const sharedComplaint = linkedComplaints.find(
    (c) =>
      (c.reportedBy && !seedUserSet.has(String(c.reportedBy))) ||
      (c.assignedTo && !seedUserSet.has(String(c.assignedTo)))
  );
  if (sharedComplaint) {
    throw new Error(
      `Cleanup blocked: complaint ${sharedComplaint.complaintId} involves a non-seed user.`
    );
  }

  // Ensure no non-seed user was approved by a seed admin.
  const externallyApprovedUser = await User.exists({
    _id: { $nin: userIds },
    approvedBy: { $in: userIds },
  });
  if (externallyApprovedUser) {
    throw new Error("Cleanup blocked: a non-seed user references a seeded admin in approvedBy.");
  }

  const counts = {
    users: seedUsers.length,
    roleCounts,
    complaints: linkedComplaints.length,
    timelines: complaintIds.length
      ? await StatusTimeline.countDocuments({ $or: [{ complaint: { $in: complaintIds } }, { updatedBy: { $in: userIds } }] })
      : await StatusTimeline.countDocuments({ updatedBy: { $in: userIds } }),
    feedbacks: await Feedback.countDocuments({
      $or: [{ complaint: { $in: complaintIds } }, { citizen: { $in: userIds } }],
    }),
    escalations: await EscalationLog.countDocuments({
      $or: [{ complaint: { $in: complaintIds } }, { escalatedBy: { $in: userIds } }],
    }),
    proofs: await ResolutionProof.countDocuments({
      $or: [{ complaint: { $in: complaintIds } }, { uploadedBy: { $in: userIds } }],
    }),
    duplicates: complaintIds.length
      ? await DuplicateReport.countDocuments({
          $or: [{ originalComplaint: { $in: complaintIds } }, { duplicateComplaint: { $in: complaintIds } }],
        })
      : 0,
    priorityScores: complaintIds.length
      ? await PriorityScore.countDocuments({ complaint: { $in: complaintIds } })
      : 0,
    heatmapZones: complaintIds.length
      ? await HeatmapZone.countDocuments({ complaints: { $in: complaintIds } })
      : 0,
    otps: await OTP.countDocuments({
      $or: [{ email: { $in: emails } }, ...(complaintCodes.length ? [{ complaintId: { $in: complaintCodes } }] : [])],
    }),
  };

  console.log("Matched seed records (dry-run preview):", counts);

  if (!confirm) {
    console.log("Dry run complete. Re-run with --confirm (and --with-seed-data if linked complaints exist) to delete.");
    return { matchedUsers: seedUsers.length, deletedUsers: 0, counts };
  }

  if (linkedComplaints.length > 0 && !withSeedData) {
    throw new Error(
      `Refusing to orphan ${linkedComplaints.length} linked complaints. Pass --with-seed-data alongside --confirm to remove linked seed records too.`
    );
  }

  if (withSeedData) {
    if (complaintIds.length) {
      await HeatmapZone.deleteMany({ complaints: { $in: complaintIds } });
      await PriorityScore.deleteMany({ complaint: { $in: complaintIds } });
      await DuplicateReport.deleteMany({
        $or: [{ originalComplaint: { $in: complaintIds } }, { duplicateComplaint: { $in: complaintIds } }],
      });
    }
    await OTP.deleteMany({
      $or: [{ email: { $in: emails } }, ...(complaintCodes.length ? [{ complaintId: { $in: complaintCodes } }] : [])],
    });
    await ResolutionProof.deleteMany({
      $or: [{ complaint: { $in: complaintIds } }, { uploadedBy: { $in: userIds } }],
    });
    await EscalationLog.deleteMany({
      $or: [{ complaint: { $in: complaintIds } }, { escalatedBy: { $in: userIds } }],
    });
    await Feedback.deleteMany({
      $or: [{ complaint: { $in: complaintIds } }, { citizen: { $in: userIds } }],
    });
    await StatusTimeline.deleteMany({
      $or: [{ complaint: { $in: complaintIds } }, { updatedBy: { $in: userIds } }],
    });
    if (complaintIds.length) {
      await Complaint.deleteMany({ _id: { $in: complaintIds } });
    }
  }

  const deleted = await User.deleteMany({ _id: { $in: userIds } });
  console.log(`Deleted ${deleted.deletedCount} seeded users.`);
  return { matchedUsers: seedUsers.length, deletedUsers: deleted.deletedCount, counts };
}

if (require.main === module) {
  const { values } = parseArgs({
    options: {
      confirm: { type: "boolean", default: false },
      "include-legacy": { type: "boolean", default: false },
      "with-seed-data": { type: "boolean", default: false },
      "env-file": { type: "string", default: ".env" },
    },
  });

  require("dotenv").config({ path: path.resolve(__dirname, "..", values["env-file"]), quiet: true });
  (async () => {
    if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required.");
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    await cleanupSeedUsers({
      confirm: values.confirm,
      includeLegacy: values["include-legacy"],
      withSeedData: values["with-seed-data"],
    });
  })()
    .catch((err) => {
      console.error(err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { cleanupSeedUsers };
