const { randomBytes, randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const mongoose = require("mongoose");
const User = require("../models/User");
const { staffApproved } = require("../services/access");
const { seedDepartments, SeedError } = require("./departmentSeeder");

const outputDirectory = path.resolve(__dirname, "../demo-credentials");
const header = "Department,Supervisor Name,Email,Password,Login Route\r\n";
const privateFile = { flag: "wx", mode: 0o600, flush: true };

function localConnectionOptions(uri, environment = "development") {
  const options = { directConnection: true, serverSelectionTimeoutMS: 5000 };
  try {
    const url = new URL(uri);
    const parsed = new mongoose.mongo.MongoClient(uri, options).options;
    if (["development", "test"].includes(environment) && url.protocol === "mongodb:" &&
        url.pathname.length > 1 && parsed.hosts.length === 1 && !parsed.proxyHost &&
        ["127.0.0.1", "::1", "localhost"].includes(parsed.hosts[0].host)) return options;
  } catch { /* Report configuration errors without displaying the URI. */ }
  throw new SeedError("Use a named loopback MongoDB database in development or test.");
}

function matchingOfficer(user, department) {
  return user.role === "department_officer" && user.isActive && staffApproved(user) &&
    user.departmentIds.length === 1 && user.departmentIds[0].equals(department._id);
}

async function seedDemoSupervisors(directory = outputDirectory) {
  const departments = await seedDepartments();
  await User.init();
  const missing = [];
  for (const department of departments) {
    const email = `demo.supervisor.${department.category}@example.invalid`;
    const existing = await User.findOne({ email });
    if (!existing) missing.push({ department, email });
    else if (!matchingOfficer(existing, department)) {
      throw new SeedError(`Review the existing account ${email}. Its permissions differ from the demo supervisor.`);
    }
  }
  if (!missing.length) return { created: 0, file: null };

  const admin = await User.findOne({ role: "admin", isActive: true, isApproved: true,
    approvalStatus: "Approved" }).sort({ _id: 1 }).select("_id");
  if (!admin) throw new SeedError("Set up an approved local admin with seed:admin, then rerun.");

  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, `demo-supervisors-${randomUUID()}.csv`);
  const pending = file + ".pending";
  let created = 0;
  for (const { department, email } of missing) {
    const name = `Demo ${department.name} Supervisor`;
    const password = randomBytes(24).toString("hex");
    const row = [department.name, name, email, password, "/login"]
      .map(value => '"' + value.replaceAll('"', '""') + '"').join(",") + "\r\n";
    // Keep the in-flight row recoverable across a database or export interruption.
    fs.writeFileSync(pending, header + row, privateFile);
    try {
      await User.create({ name, email, password, role: "department_officer",
        isActive: true, isApproved: true, approvalStatus: "Approved", approvedBy: admin._id,
        approvedAt: new Date(), departmentIds: [department._id] });
    } catch (error) {
      if (error.code !== 11000) throw new SeedError(`Check ${email} before retrying. Its recovery row is in ${pending}.`);
      fs.unlinkSync(pending);
      const existing = await User.findOne({ email });
      if (existing && matchingOfficer(existing, department)) continue;
      throw new SeedError(`Review the conflicting account ${email} before retrying.`);
    }
    if (created === 0) fs.writeFileSync(file, header + row, privateFile);
    else fs.appendFileSync(file, row, { flush: true });
    created++;
    fs.unlinkSync(pending);
  }
  return { created, file: created ? file : null };
}

if (require.main === module) {
  require("dotenv").config({ path: path.resolve(__dirname, "../.env"), quiet: true });
  (async () => {
    const uri = process.env.MONGO_URI;
    await mongoose.connect(uri, localConnectionOptions(uri, process.env.NODE_ENV));
    const { created, file } = await seedDemoSupervisors();
    console.log(`Created ${created} demo supervisors.`);
    if (file) console.log(file);
  })().catch(error => {
    const message = error instanceof SeedError
      ? error.message : `Demo seed failed (${error.name}). Check local MongoDB and ${outputDirectory} for any partial export.`;
    console.error(message);
    process.exitCode = 1;
  }).finally(() => mongoose.disconnect());
}

module.exports = { seedDemoSupervisors, localConnectionOptions };
