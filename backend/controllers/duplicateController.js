const { isObjectIdOrHexString } = require("mongoose");
const { canReadComplaint } = require("../utils/complaintAccess");
const { complaintScope, complaintIdentifier } = require("../services/access");
const DuplicateReport = require("../models/DuplicateReport");
const Complaint = require("../models/Complaint");
const { checkDuplicateOnly } = require("../services/duplicateService");

const checkDuplicate = async (req, res, next) => {
  try {
    const {
      title,
      description,
      category,
      topLevelCategory,
      subcategory,
      location,
    } = req.body;

    if (!title || !description || (!category && !topLevelCategory) || !location) {
      res.status(400);
      throw new Error("Title, description, category and location are required.");
    }

    const duplicateResult = await checkDuplicateOnly({
      title,
      description,
      category,
      topLevelCategory,
      subcategory,
      location,
    });

    return res.status(200).json({
      success: true,
      message: duplicateResult.isDuplicate
        ? "Possible duplicate complaint found."
        : "No duplicate complaint found.",
      duplicateResult,
    });
  } catch (error) {
    next(error);
  }
};

const getAllDuplicateReports = async (req, res, next) => {
  try {
    const duplicateReports = await DuplicateReport.find({})
      .populate("originalComplaint", req.user.role === "admin" ? "complaintId title status category location aiScore" : "complaintId")
      .populate("duplicateComplaint", req.user.role === "admin" ? "complaintId title status category location aiScore" : "complaintId")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: duplicateReports.length,
      duplicateReports,
    });
  } catch (error) {
    next(error);
  }
};

const getDuplicateReportByComplaint = async (req, res, next) => {
  try {
    const { complaintId } = req.params;

    const complaint = await Complaint.findOne({
      ...complaintIdentifier(complaintId), ...complaintScope(req.user),
    });

    if (!complaint || !(await canReadComplaint(req.user, complaint))) {
      res.status(404);
      throw new Error("Complaint not found.");
    }

    const duplicateReports = await DuplicateReport.find({
      $or: [
        { originalComplaint: complaint._id },
        { duplicateComplaint: complaint._id },
      ],
    })
      .populate("originalComplaint", req.user.role === "admin" ? "complaintId title status category location aiScore" : "complaintId")
      .populate("duplicateComplaint", req.user.role === "admin" ? "complaintId title status category location aiScore" : "complaintId")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: duplicateReports.length,
      duplicateReports,
    });
  } catch (error) {
    next(error);
  }
};

const updateDuplicateStatus = async (req, res, next) => {
  try {
    const { mergedStatus } = req.body;

    if (!["Pending", "Merged", "Rejected"].includes(mergedStatus)) {
      res.status(400);
      throw new Error("Invalid duplicate status.");
    }

    const duplicateReport = await DuplicateReport.findById(req.params.id);

    if (!duplicateReport) {
      res.status(404);
      throw new Error("Duplicate report not found.");
    }

    duplicateReport.mergedStatus = mergedStatus;
    await duplicateReport.save();

    return res.status(200).json({
      success: true,
      message: "Duplicate status updated successfully.",
      duplicateReport,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  checkDuplicate,
  getAllDuplicateReports,
  getDuplicateReportByComplaint,
  updateDuplicateStatus,
};
