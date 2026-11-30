const mongoose = require("mongoose");
const User = require("../models/User");
const env = require("../config/env");
async function report() {
  await mongoose.connect(env.MONGO_URI);
  const rows = await User.find({ role: { $ne: "citizen" } })
    .select("email role approvalStatus approvedBy departmentIds isActive").lean();
  console.table(rows.map(u => ({
    email: u.email, role: u.role, approval: u.approvalStatus, active: u.isActive,
    reviewed: Boolean(u.approvedBy), departmentCount: u.departmentIds?.length || 0,
  })));
}
report().catch(() => { console.error("Staff review failed."); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
