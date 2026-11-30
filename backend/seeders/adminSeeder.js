const mongoose = require("mongoose");
require("../config/env");
const User = require("../models/User");

async function seed() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, MONGO_URI } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters).");
  }
  await mongoose.connect(MONGO_URI);
  if (await User.exists({ role: "admin", isActive: true, isApproved: true })) {
    throw new Error("An approved admin already exists.");
  }
  await User.create({ name: "Administrator", email: ADMIN_EMAIL, password: ADMIN_PASSWORD,
    role: "admin", isApproved: true, approvalStatus: "Approved" });
  console.log("Administrator created.");
}
seed().catch(e => { console.error(e.code === 11000 ? "Email already registered." : e.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
