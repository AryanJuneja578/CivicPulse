const { randomUUID } = require("node:crypto");
const { parseArgs } = require("node:util");
const mongoose = require("mongoose");
const Complaint = require("../models/Complaint");
const User = require("../models/User");

// Isolated loopback demo helper (civicpulse_demo only). Keep separate from seed:viva so Patiala hotspots are never duplicated.
// Reserved identities keep reruns idempotent and cleanup scoped to these fixtures.
const reporter = {
  _id: new mongoose.Types.ObjectId("637069637365656468656174"),
  email: "heatmap-demo@example.invalid",
  isActive: false,
};
const ids = Array.from({ length: 12 }, (_, i) => "CP-DEMO-HEAT-" + String(i + 1).padStart(2, "0"));
const samples = [
  ["road", "road_potholes", "Potholes on the approach road"],
  ["water", "water_leakage", "Leaking public water pipe"],
  ["electricity", "electricity_streetlight", "Streetlight needs repair"],
  ["drainage", "drainage_blocked_drain", "Blocked roadside drain"],
];
const priorities = ["Critical", "High", "Medium", "Low"];
const clusters = [[0, 0], [0.007, -0.007], [-0.007, 0.006]];
const jitter = () => (Math.random() - 0.5) * 0.002;

async function main() {
  const { values } = parseArgs({ options: {
    yes: { type: "boolean" }, remove: { type: "boolean" },
    db: { type: "string", default: "civicpulse_demo" },
  } });
  if (!/^civicpulse_demo(?:_[a-zA-Z0-9_]+)?$/.test(values.db) || values.db.length > 63) {
    throw new Error("Choose civicpulse_demo or a local database beginning with civicpulse_demo_.");
  }
  console.log(`Target database: ${values.db} on 127.0.0.1:27017 (${values.remove ? "remove" : "seed"})`);
  if (!values.yes) throw new Error("Pass --yes to confirm. No database connection was opened.");

  // Never load .env or the application's MONGO_URI.
  await mongoose.connect("mongodb://127.0.0.1:27017/" + values.db, { serverSelectionTimeoutMS: 3000 });
  try {
    if (values.remove) {
      const removed = await Complaint.deleteMany({ complaintId: { $in: ids }, reportedBy: reporter._id });
      if (!await Complaint.exists({ reportedBy: reporter._id })) await User.deleteOne(reporter);
      console.log(`Removed ${removed.deletedCount} demo complaints.`);
      return;
    }

    await Promise.all([User.init(), Complaint.init()]);
    if (!await User.exists(reporter)) {
      await User.create({ ...reporter, name: "Heatmap Demo", password: randomUUID() });
    }
    let inserted = 0;
    for (const [i, complaintId] of ids.entries()) {
      const [category, subcategory, title] = samples[i % samples.length];
      const [north, east] = clusters[Math.floor(i / 4)];
      const result = await Complaint.updateOne({ complaintId, reportedBy: reporter._id }, {
        $setOnInsert: {
          title, description: "Synthetic heatmap demonstration: " + title,
          category, topLevelCategory: category, subcategory,
          urgency: priorities[(i + Math.floor(i / 4)) % priorities.length],
          status: ["Submitted", "In Progress", "Resolved"][i % 3],
          location: { address: "Demo location", city: "Patiala",
            lat: 30.3398 + north + jitter(), lng: 76.3869 + east + jitter() },
        },
      }, { upsert: true, runValidators: true });
      inserted += result.upsertedCount;
    }
    console.log(`Inserted ${inserted} demo complaints (${ids.length} fixtures).`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
