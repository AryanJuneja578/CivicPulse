const { getDepartmentScope, canManageComplaint, canReadComplaint } = require("../utils/complaintAccess");
const { complaintScope } = require("../services/access");
const Complaint = require("../models/Complaint");
const Department = require("../models/Department");
const StatusTimeline = require("../models/StatusTimeline");
const generateComplaintId = require("../utils/generateComplaintId");
const { createStatusTimeline } = require("../utils/statusTimeline");
const { COMPLAINT_STATUS } = require("../constants/complaintStatus");
const { USER_ROLES } = require("../constants/userRoles");
const PriorityScore = require("../models/PriorityScore");
const { predictCategory } = require("../services/mlService");
const { normalizeTaxonomySelection } = require("../constants/categoryTaxonomy");
const { createHash } = require("node:crypto");
const { checkDuplicateComplaint } = require("../utils/duplicateChecker");
const { finishIntake } = require("../services/intake");

async function sendSubmission(res, complaint, status) {
  const priorityScore = await PriorityScore.findOne({ complaint: complaint._id });
  const data = complaint.toObject();
  delete data.submissionHash;
  delete data.submissionKey;
  delete data.duplicateMatches;
  const best = complaint.duplicateMatches[0];
  return res.status(status).json({
    success: true, complaint: data, priorityScore,
    duplicate: { isDuplicate: Boolean(best), similarityScore: best?.similarityScore || 0,
      distanceInMeters: best?.distanceInMeters ?? null, duplicateConfidence: best?.duplicateConfidence || 0 },
  });
}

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

    for (const [coordinate, bound] of [["lat", 90], ["lng", 180]]) {
      const value = location[coordinate];
      if (value != null && (!Number.isFinite(value) || Math.abs(value) > bound)) {
        return res.status(400).json({ message: "Invalid complaint coordinates." });
      }
    }
    const submissionKey = req.get("Idempotency-Key");
    if (submissionKey && !/^[a-zA-Z0-9_-]{8,128}$/.test(submissionKey)) {
      return res.status(400).json({ message: "Invalid submission key." });
    }
    const submissionHash = createHash("sha256").update(JSON.stringify([
      title, description, category, subcategory, imageUrl, location.address, location.city,
      location.state, location.lat, location.lng,
    ])).digest("hex");
    const replay = async () => {
      const existing = await Complaint.findOne({ reportedBy: req.user._id, submissionKey }).select("+submissionHash +duplicateMatches");
      if (!existing) return false;
      if (existing.submissionHash !== submissionHash) {
        res.status(409).json({ message: "Submission key already used for a different complaint." });
      } else {
        if (existing.intakePending) await finishIntake(existing);
        await sendSubmission(res, existing, 200);
      }
      return true;
    };
    if (submissionKey && await replay()) return;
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

    const duplicate = await checkDuplicateComplaint({
      title, description, category: taxonomy.legacyCategory, subcategory: taxonomy.subcategory, location,
    });
    const useGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL);
    const complaint = new Complaint({
      complaintId: await generateComplaintId(),
      submissionKey, submissionHash, intakePending: true,
      categorySource: category ? "citizen" : categoryPrediction.serviceAvailable ? "local_model" : "fallback",
      priorityDeptSource: "local_rules",
      triageJob: useGemini ? "pending" : "fallback",
      nextTriageAt: useGemini ? new Date() : undefined,
      duplicateMatches: duplicate.matches.map(match => ({
        complaint: match.complaint._id, complaintId: match.complaintId,
        similarityScore: match.similarityScore, distanceInMeters: match.distanceInMeters,
        duplicateConfidence: match.duplicateConfidence,
      })),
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

    try {
      await complaint.save();
    } catch (error) {
      if (error.code === 11000 && submissionKey && await replay()) return;
      throw error;
    }
    await finishIntake(complaint);
    return await sendSubmission(res, complaint, 201);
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
    const complaint = await Complaint.findOne({ _id: req.params.id, ...complaintScope(req.user) })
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
      ...complaintScope(req.user),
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

    const complaint = await Complaint.findOne({ _id: req.params.id, ...complaintScope(req.user) });

    if (!complaint) {
      res.status(404);
      throw new Error("Complaint not found.");
    }

    if (!(await canManageComplaint(req.user, complaint))) {
      res.status(403);
      throw new Error("Access denied for this complaint.");
    }

    if (req.user.role === USER_ROLES.DEPARTMENT_OFFICER &&
        !["Assigned to Department", "Accepted by Officer", "In Progress", "Resolved", "Escalated"].includes(status)) {
      return res.status(400).json({ message: "Invalid department status." });
    }
    complaint.$where = complaintScope(req.user);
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

    const complaint = await Complaint.findOne({ _id: req.params.id, ...complaintScope(req.user) });

    if (!complaint) {
      res.status(404);
      throw new Error("Complaint not found.");
    }

    complaint.assignedDepartmentId = department._id;
    complaint.triageJob = "overridden";
    complaint.priorityDeptSource = "admin";
    complaint.priorityDeptConfidence = undefined;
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
    const complaints = await Complaint.find(complaintScope(req.user))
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
