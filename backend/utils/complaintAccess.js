const Department = require("../models/Department");

const isApprovedAdmin = (user) =>
  user?.role === "admin" && user.isApproved === true;

const getDepartmentScope = async (user) => {
  if (isApprovedAdmin(user)) return {};
  if (user?.role !== "department_officer" || !user.email) {
    return { assignedDepartmentId: { $in: [] } };
  }
  // Department email is assigned by an admin; a user-editable name is not identity.
  const departments = await Department.find({ email: user.email, isActive: true });
  return { assignedDepartmentId: { $in: departments.map(({ _id }) => _id) } };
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
