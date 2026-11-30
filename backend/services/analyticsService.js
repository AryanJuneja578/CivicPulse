const Complaint = require("../models/Complaint");
const User = require("../models/User");
const Department = require("../models/Department");
const DuplicateReport = require("../models/DuplicateReport");
const PriorityScore = require("../models/PriorityScore");

const getSummaryStats = async (scope = {}) => {
  const [
    totalComplaints,
    totalUsers,
    totalDepartments,
    totalDuplicates,
    totalHighPriority,
    pendingComplaints,
    inProgressComplaints,
    resolvedComplaints,
    escalatedComplaints,
  ] = await Promise.all([
    Complaint.countDocuments(scope),
    scope.assignedDepartmentId ? undefined : User.countDocuments(),
    scope.assignedDepartmentId ? scope.assignedDepartmentId.$in.length : Department.countDocuments(),
    scope.assignedDepartmentId ? undefined : DuplicateReport.countDocuments(),
    Complaint.countDocuments({ ...scope, urgency: { $in: ["High", "Critical"] } }),
    Complaint.countDocuments({ ...scope, status: { $in: ["Submitted", "AI Analyzed", "Duplicate Checked", "Assigned to Department"] } }),
    Complaint.countDocuments({ ...scope, status: "In Progress" }),
    Complaint.countDocuments({ ...scope, status: { $in: ["Resolved", "Citizen Verified", "Closed"] } }),
    Complaint.countDocuments({ ...scope, status: "Escalated" }),
  ]);

  const resolutionRate =
    totalComplaints === 0
      ? 0
      : Math.round((resolvedComplaints / totalComplaints) * 100);

  return {
    totalComplaints,
    totalUsers,
    totalDepartments,
    totalDuplicates,
    totalHighPriority,
    pendingComplaints,
    inProgressComplaints,
    resolvedComplaints,
    escalatedComplaints,
    resolutionRate,
  };
};

const groupCountByField = async (fieldName, scope) => {
  return Complaint.aggregate([
    { $match: scope },
    {
      $group: {
        _id: `$${fieldName}`,
        count: { $sum: 1 },
      },
    },
    {
      $sort: {
        count: -1,
      },
    },
  ]);
};

const getCategoryWiseStats = async (scope = {}) => {
  return groupCountByField("category", scope);
};

const getStatusWiseStats = async (scope = {}) => {
  return groupCountByField("status", scope);
};

const getUrgencyWiseStats = async (scope = {}) => {
  return groupCountByField("urgency", scope);
};

const getDepartmentWiseStats = async (scope = {}) => {
  return groupCountByField("department", scope);
};

const getAreaWiseStats = async (scope = {}) => {
  return Complaint.aggregate([
    { $match: scope },
    {
      $group: {
        _id: {
          city: "$location.city",
          state: "$location.state",
        },
        count: { $sum: 1 },
        highPriority: {
          $sum: {
            $cond: [{ $in: ["$urgency", ["High", "Critical"]] }, 1, 0],
          },
        },
        resolved: {
          $sum: {
            $cond: [{ $in: ["$status", ["Resolved", "Citizen Verified", "Closed"]] }, 1, 0],
          },
        },
      },
    },
    {
      $sort: {
        count: -1,
      },
    },
  ]);
};

const getRecentComplaints = async (limit = 10, scope = {}) => {
  return Complaint.find(scope)
    .populate("reportedBy", "name email phone")
    .populate("assignedDepartmentId", "name category officerName")
    .sort({ createdAt: -1 })
    .limit(Number(limit));
};

const getPriorityScoreStats = async (scope = {}) => {
  const result = await Complaint.aggregate([
    { $match: scope },
    {
      $group: {
        _id: "$urgency",
        count: { $sum: 1 },
        averageScore: { $avg: "$aiScore" },
      },
    },
    {
      $sort: {
        averageScore: -1,
      },
    },
  ]);

  return result.map((item) => ({
    _id: item._id,
    count: item.count,
    averageScore: Math.round(item.averageScore),
  }));
};

module.exports = {
  getSummaryStats,
  getCategoryWiseStats,
  getStatusWiseStats,
  getUrgencyWiseStats,
  getDepartmentWiseStats,
  getAreaWiseStats,
  getRecentComplaints,
  getPriorityScoreStats,
};