const { getDepartmentScope, canManageComplaint, canReadComplaint } = require("../utils/complaintAccess");
const Complaint = require("../models/Complaint");
const Department = require("../models/Department");
const StatusTimeline = require("../models/StatusTimeline");
const generateComplaintId = require("../utils/generateComplaintId");
const { getDepartmentByCategory } = require("../utils/departmentMapper");
const { createStatusTimeline } = require("../utils/statusTimeline");
const { COMPLAINT_STATUS } = require("../constants/complaintStatus");
const { USER_ROLES } = require("../constants/userRoles");
const PriorityScore = require("../models/PriorityScore");
const { analyzeAndSavePriority } = require("../services/aiPriorityService");
const { detectAndSaveDuplicate } = require("../services/duplicateService");
const { predictCategory } = require("../services/mlService");
const { normalizeTaxonomySelection } = require("../constants/categoryTaxonomy");
const createComplaint = async (req, res, next) => {
  try {
    const {
      title,
      description,
      category = "",
      subcategory = "",
      imageUrl = "",
      location,
    } = req.body;

    if (!title || !description || !location || !location.address) {
      res.status(400);
      throw new Error("Title, description and address are required.");
    }

    const validCoordinate = (value, limit) =>
      (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) &&
      Number.isFinite(Number(value)) && Math.abs(Number(value)) <= limit;
    if (!validCoordinate(location.lat, 90) || !validCoordinate(location.lng, 180)) {
      return res.status(400).json({ message: "Enter valid latitude and longitude or use your current location." });
    }

    const categoryPrediction = await predictCategory({ title, description });
    const userSelectedCategory = category || null;
    const requestedCategory = userSelectedCategory || categoryPrediction.predictedCategory;
    const taxonomy = normalizeTaxonomySelection({
      category: requestedCategory,
      subcategory,
    });
    const predictedTaxonomy = normalizeTaxonomySelection({
      category: categoryPrediction.predictedCategory,
    });
    const aiPreview = require("../utils/aiScoring").analyzeComplaintText({
      title,
      description,
      selectedCategory: taxonomy.legacyCategory,
      selectedSubcategory: taxonomy.subcategory,
    });

    const departmentName = aiPreview.department;
    const department = await Department.findOne({ name: departmentName, isActive: true });
    const triageStatus = userSelectedCategory
      ? "user_selected"
      : categoryPrediction.serviceAvailable
        ? categoryPrediction.predictionStatus
        : "service_unavailable";

    const complaint = await Complaint.create({
      complaintId: generateComplaintId(),
      title,
      description,
      category: taxonomy.legacyCategory,
      topLevelCategory: taxonomy.topLevelCategory,
      subcategory: taxonomy.subcategory,
      taxonomyVersion: "v2-five-category-hierarchical",
      userSelectedCategory,
      predictedCategory: predictedTaxonomy.legacyCategory,
      predictedTopLevelCategory: predictedTaxonomy.topLevelCategory,
      categoryConfidence: categoryPrediction.categoryConfidence,
      modelVersion: categoryPrediction.modelVersion,
      triageStatus,
      urgency: aiPreview.urgency,
      aiScore: aiPreview.aiScore,
      aiReason: aiPreview.aiReason,
      department: departmentName,
      assignedDepartmentId: department ? department._id : null,
      imageUrl,
      location,
      status: department ? COMPLAINT_STATUS.ASSIGNED : COMPLAINT_STATUS.AI_ANALYZED,
      reportedBy: req.user._id,
      escalationDeadline: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
    });

    const { priorityScore } = await analyzeAndSavePriority({
      complaint,
      complaintId: complaint.complaintId,
      title,
      description,
      selectedCategory: aiPreview.category,
      selectedSubcategory: taxonomy.subcategory,
    });

    await createStatusTimeline({
      complaint: complaint._id,
      status: COMPLAINT_STATUS.SUBMITTED,
      title: "Complaint Submitted",
      message: "Your complaint has been submitted successfully.",
      updatedBy: req.user._id,
      updatedByRole: req.user.role,
    });

    await createStatusTimeline({
      complaint: complaint._id,
      status: COMPLAINT_STATUS.AI_ANALYZED,
      title: "AI Priority Analysis Completed",
      message: `AI score ${aiPreview.aiScore}/100, urgency ${aiPreview.urgency}, department ${departmentName}.`,
      updatedBy: req.user._id,
      updatedByRole: "system",
    });

    const duplicateData = await detectAndSaveDuplicate({ complaint });

    if (department) {
      await Department.updateOne({ _id: department._id }, { $inc: { activeComplaints: 1 } });
      await createStatusTimeline({ complaint: complaint._id, status: COMPLAINT_STATUS.ASSIGNED,
        title: "Assigned to Department", message: "Assigned to " + departmentName, updatedByRole: "system" });
    }

    const populatedComplaint = await Complaint.findById(complaint._id)
      .populate("reportedBy", "name email phone role")
      .populate("assignedDepartmentId", "name category officerName email phone")
      .populate("duplicateOf", "complaintId title status aiScore department");

    return res.status(201).json({
      success: true,
      message: duplicateData.isDuplicate
        ? "Complaint created, AI analyzed, and possible duplicate detected."
        : "Complaint created and AI analyzed successfully.",
      complaint: populatedComplaint,
      priorityScore,
      duplicate: {
        isDuplicate: duplicateData.isDuplicate,
        duplicateReport: duplicateData.duplicateReport,
        originalComplaint: duplicateData.duplicateResult.originalComplaint || null,
        similarityScore: duplicateData.duplicateResult.similarityScore || 0,
        distanceInMeters: duplicateData.duplicateResult.distanceInMeters || null,
        matches: duplicateData.duplicateResult.matches || [],
        duplicateConfidence: duplicateData.duplicateResult.duplicateConfidence || 0,
        reason: duplicateData.duplicateResult.reason || "",
      },
    });
  } catch (error) {
    next(error);
  }
};
const getMyComplaints = async (req, res, next) => {
  try {
    const complaints = await Complaint.find({ reportedBy: req.user._id })
      .populate("assignedDepartmentId", "name category officerName email phone")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: complaints.length,
      complaints,
    });
  } catch (error) {
    next(error);
  }
};

const getAllComplaints = async (req, res, next) => {
  try {
    const { status, category, urgency, department, search } = req.query;

    const query = {};

    if (status) query.status = status;
    if (category) query.category = category;
    if (urgency) query.urgency = urgency;
    if (department) query.department = department;

    if (search) {
      query.$or = [
        { complaintId: { $regex: search, $options: "i" } },
        { title: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
      ];
    }

    const complaints = await Complaint.find(query)
      .populate("reportedBy", "name email phone role")
      .populate("assignedTo", "name email phone role")
      .populate("assignedDepartmentId", "name category officerName email phone")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: complaints.length,
      complaints,
    });
  } catch (error) {
    next(error);
  }
};

const getComplaintById = async (req, res, next) => {
  try {
    const complaint = await Complaint.findById(req.params.id)
      .populate("reportedBy", "name email phone role trustScore")
      .populate("assignedTo", "name email phone role")
      .populate("assignedDepartmentId", "name category officerName email phone");

    if (!complaint) {
      res.status(404);
      throw new Error("Complaint not found.");
    }

    if (!(await canReadComplaint(req.user, complaint))) {
      res.status(403);
      throw new Error("Access denied for this complaint.");
    }

    const timeline = await StatusTimeline.find({ complaint: complaint._id })
      .populate("updatedBy", "name email role")
      .sort({ createdAt: 1 });

    return res.status(200).json({
      success: true,
      complaint,
      timeline,
    });
  } catch (error) {
    next(error);
  }
};

const getComplaintByComplaintId = async (req, res, next) => {
  try {
    const complaint = await Complaint.findOne({
      complaintId: req.params.complaintId,
    })
      .populate("reportedBy", "name email phone role")
      .populate("assignedTo", "name email phone role")
      .populate("assignedDepartmentId", "name category officerName email phone");

    if (!complaint) {
      res.status(404);
      throw new Error("Complaint not found.");
    }

    if (!(await canReadComplaint(req.user, complaint))) {
      res.status(403);
      throw new Error("Access denied for this complaint.");
    }

    const timeline = await StatusTimeline.find({ complaint: complaint._id })
      .populate("updatedBy", "name email role")
      .sort({ createdAt: 1 });

    return res.status(200).json({
      success: true,
      complaint,
      timeline,
    });
  } catch (error) {
    next(error);
  }
};

const updateComplaintStatus = async (req, res, next) => {
  try {
    const { status, remark = "" } = req.body;

    if (!status) {
      res.status(400);
      throw new Error("Status is required.");
    }

    const complaint = await Complaint.findById(req.params.id);

    if (!complaint) {
      res.status(404);
      throw new Error("Complaint not found.");
    }

    if (!(await canManageComplaint(req.user, complaint))) {
      res.status(403);
      throw new Error("Access denied for this complaint.");
    }

    complaint.status = status;

    if (req.user.role === USER_ROLES.DEPARTMENT_OFFICER) {
      complaint.departmentRemark = remark;
    } else {
      complaint.adminRemark = remark;
    }

    await complaint.save();

    await createStatusTimeline({
      complaint: complaint._id,
      status,
      title: `Status Updated: ${status}`,
      message: remark || `Complaint status changed to ${status}.`,
      updatedBy: req.user._id,
      updatedByRole: req.user.role,
    });

    return res.status(200).json({
      success: true,
      message: "Complaint status updated successfully.",
      complaint,
    });
  } catch (error) {
    next(error);
  }
};

const assignDepartment = async (req, res, next) => {
  try {
    const { departmentId } = req.body;

    if (!departmentId) {
      res.status(400);
      throw new Error("Department ID is required.");
    }

    const department = await Department.findById(departmentId);

    if (!department) {
      res.status(404);
      throw new Error("Department not found.");
    }

    const complaint = await Complaint.findById(req.params.id);

    if (!complaint) {
      res.status(404);
      throw new Error("Complaint not found.");
    }

    complaint.assignedDepartmentId = department._id;
    complaint.department = department.name;
    complaint.status = COMPLAINT_STATUS.ASSIGNED;

    await complaint.save();

    await createStatusTimeline({
      complaint: complaint._id,
      status: COMPLAINT_STATUS.ASSIGNED,
      title: "Complaint Assigned",
      message: `Complaint assigned to ${department.name}.`,
      updatedBy: req.user._id,
      updatedByRole: req.user.role,
    });

    return res.status(200).json({
      success: true,
      message: "Department assigned successfully.",
      complaint,
    });
  } catch (error) {
    next(error);
  }
};

const getDepartmentAssignedComplaints = async (req, res, next) => {
  try {
    const query = await getDepartmentScope(req.user);

    const complaints = await Complaint.find(query)
      .populate("reportedBy", "name email phone")
      .populate("assignedDepartmentId", "name category officerName email phone")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: complaints.length,
      complaints,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createComplaint,
  getMyComplaints,
  getAllComplaints,
  getComplaintById,
  getComplaintByComplaintId,
  updateComplaintStatus,
  assignDepartment,
  getDepartmentAssignedComplaints,
};
