const { complaintScope, staffApproved } = require("../services/access");

const isApprovedAdmin = (user) =>
  user?.role === "admin" && staffApproved(user);

const getDepartmentScope = async (user) => {
  if (isApprovedAdmin(user)) return {};
  if (user?.role !== "department_officer" || !staffApproved(user)) return { assignedDepartmentId: { $in: [] } };
  return complaintScope(user);
};

const canManageComplaint = async (user, complaint) => {
  if (isApprovedAdmin(user)) return true;
  const scope = await getDepartmentScope(user);
  const departmentId = complaint.assignedDepartmentId?._id || complaint.assignedDepartmentId;
  return Boolean(departmentId) && scope.assignedDepartmentId.$in.some(
    (id) => String(id) === String(departmentId)
  );
};

const canReadComplaint = async (user, complaint) => {
  const ownerId = complaint.reportedBy?._id || complaint.reportedBy;
  return Boolean(ownerId && user?._id && String(ownerId) === String(user._id)) ||
    canManageComplaint(user, complaint);
};

module.exports = { getDepartmentScope, canManageComplaint, canReadComplaint };
