const mongoose = require("mongoose");

function staffApproved(user) {
  if (user.role === "citizen") return true;
  if (!user.isApproved || user.approvalStatus !== "Approved") return false;
  // Legacy officer accounts were automatically approved at public signup.
  return user.role === "admin" || (user.role === "department_officer" && Boolean(user.approvedBy));
}

function complaintScope(user) {
  if (user.role === "admin") return {};
  if (user.role === "department_officer") {
    return { assignedDepartmentId: { $in: user.departmentIds || [] } };
  }
  return { reportedBy: user._id };
}

function complaintIdentifier(value) {
  return mongoose.isObjectIdOrHexString(value) ? { _id: value } : { complaintId: value };
}

module.exports = { complaintScope, complaintIdentifier, staffApproved };
