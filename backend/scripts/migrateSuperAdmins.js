const mongoose = require("mongoose");

const env = require("../config/env");
const User = require("../models/User");

const migrateSuperAdmins = async () => {
  if (!env.MONGO_URI) {
    throw new Error("MONGO_URI is missing in backend/.env");
  }

  await mongoose.connect(env.MONGO_URI);

  const result = await User.updateMany(
    { role: "super_admin" },
    {
      $set: {
        role: "admin",
        isActive: true,
        isApproved: true,
        approvalStatus: "Approved",
      },
    }
  );

  console.log(`Converted ${result.modifiedCount} Super Admin account(s) to Admin.`);
};

migrateSuperAdmins()
  .catch((error) => {
    console.error(`Migration failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
