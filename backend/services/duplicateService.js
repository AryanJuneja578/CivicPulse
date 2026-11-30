const DuplicateReport = require("../models/DuplicateReport");
const { checkDuplicateComplaint } = require("../utils/duplicateChecker");

const serializeMatch = (match) => ({
  complaint: match.complaint?._id || match.complaint,
  complaintId: match.complaintId,
  similarityScore: match.similarityScore,
  distanceInMeters: match.distanceInMeters,
  duplicateConfidence: match.duplicateConfidence,
});

const detectAndSaveDuplicate = async ({ complaint }) => {
  const duplicateResult = await checkDuplicateComplaint({
    title: complaint.title,
    description: complaint.description,
    category: complaint.category,
    topLevelCategory: complaint.topLevelCategory,
    subcategory: complaint.subcategory,
    location: complaint.location,
    currentComplaintId: complaint._id,
  });

  const safeMatches = (duplicateResult.matches || []).map(serializeMatch);
  complaint.duplicateMatches = safeMatches;
  await complaint.save();

  if (!duplicateResult.isDuplicate) {
    return {
      isDuplicate: false,
      duplicateReport: null,
      duplicateResult: { ...duplicateResult, originalComplaint: safeMatches[0] ? { complaintId: safeMatches[0].complaintId } : null, matches: safeMatches },
    };
  }

  const reports = [];
  for (const match of duplicateResult.matches) {
    const originalComplaint = match.complaint;
    reports.push(
      await DuplicateReport.create({
        originalComplaint: originalComplaint._id,
        duplicateComplaint: complaint._id,
        originalComplaintId: originalComplaint.complaintId,
        duplicateComplaintId: complaint.complaintId,
        similarityScore: match.similarityScore,
        distanceInMeters: match.distanceInMeters || 0,
        matchedCategory: complaint.category,
        matchedKeywords: match.matchedKeywords,
        mergedStatus: "Pending",
        detectionReason: duplicateResult.reason,
      })
    );
  }

  return {
    isDuplicate: true,
    duplicateReport: reports[0] || null,
    duplicateReports: reports,
    duplicateResult: { ...duplicateResult, originalComplaint: safeMatches[0] ? { complaintId: safeMatches[0].complaintId } : null, matches: safeMatches },
  };
};

const checkDuplicateOnly = async ({
  title,
  description,
  category,
  topLevelCategory,
  subcategory,
  location,
}) => {
  const result = await checkDuplicateComplaint({
    title,
    description,
    category,
    topLevelCategory,
    subcategory,
    location,
  });
  return {
    isDuplicate: result.isDuplicate,
    similarityScore: result.similarityScore,
    distanceInMeters: result.distanceInMeters,
    duplicateConfidence: result.duplicateConfidence,
    reason: result.reason,
  };
};

module.exports = {
  detectAndSaveDuplicate,
  checkDuplicateOnly,
};
