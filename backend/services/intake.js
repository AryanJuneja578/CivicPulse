const { createHash } = require("node:crypto");
const Complaint = require("../models/Complaint");
const StatusTimeline = require("../models/StatusTimeline");
const PriorityScore = require("../models/PriorityScore");
const DuplicateReport = require("../models/DuplicateReport");
const { analyzeComplaintText } = require("../utils/aiScoring");

// Stable IDs let a retry finish a partially projected submission on standalone MongoDB.
function eventId(...parts) {
  return createHash("sha256").update(parts.join(":")).digest("hex").slice(0, 24);
}

async function finishIntake(c) {
  const analysis = analyzeComplaintText({ title: c.title, description: c.description,
    selectedCategory: c.category, selectedSubcategory: c.subcategory });
  await PriorityScore.updateOne({ _id: c._id }, { $setOnInsert: {
    complaint: c._id, complaintId: c.complaintId, category: c.category,
    score: c.aiScore, urgencyLevel: c.urgency, department: c.department, aiReason: c.aiReason,
    detectedKeywords: analysis.detectedKeywords, riskFactors: analysis.riskFactors,
  } }, { upsert: true });
  for (const match of c.duplicateMatches) {
    await DuplicateReport.updateOne({ _id: eventId(c._id, match.complaint) }, { $setOnInsert: {
      originalComplaint: match.complaint, duplicateComplaint: c._id, originalComplaintId: match.complaintId,
      duplicateComplaintId: c.complaintId, similarityScore: match.similarityScore,
      distanceInMeters: match.distanceInMeters, matchedCategory: c.category, mergedStatus: "Pending",
    } }, { upsert: true });
  }
  for (const [status, title, role] of [
    ["Submitted", "Complaint Submitted", "citizen"],
    ["AI Analyzed", "Initial priority and routing recorded", "system"],
  ]) {
    await StatusTimeline.updateOne({ _id: eventId(c._id, status) }, { $setOnInsert: {
      complaint: c._id, status, title, message: title, updatedByRole: role,
      updatedBy: role === "citizen" ? c.reportedBy : undefined, createdAt: c.createdAt,
    } }, { upsert: true });
  }
  await Complaint.updateOne({ _id: c._id }, { $set: { intakePending: false } });
  c.intakePending = false;
}
module.exports = { finishIntake, eventId };
