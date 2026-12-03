const mongoose = require("mongoose");
const dotenv = require("dotenv");
const Department = require("../models/Department");
const RoutingRule = require("../models/RoutingRule");
const { categoryDepartmentMap } = require("../utils/departmentMapper");
const { COMPLAINT_CATEGORIES } = require("../constants/complaintCategories");

class SeedError extends Error {}

const departments = [
  {
    category: COMPLAINT_CATEGORIES.ROAD,
    description: "Handles broken roads, potholes, footpath damage, and road cracks.",
    officerName: "Road Officer",
    seniorOfficerName: "Senior Road Officer",
    email: "road@civicpulse.ai",
    phone: "9000000001",
    area: "All Zones",
  },
  {
    category: COMPLAINT_CATEGORIES.SANITATION,
    description: "Handles garbage dumping, waste overflow, dirty public area, and dustbins.",
    officerName: "Sanitation Officer",
    seniorOfficerName: "Senior Sanitation Officer",
    email: "sanitation@civicpulse.ai",
    phone: "9000000002",
    area: "All Zones",
  },
  {
    category: COMPLAINT_CATEGORIES.DRAINAGE,
    description: "Handles blocked drains, sewage overflow, and drainage issues.",
    officerName: "Drainage Officer",
    seniorOfficerName: "Senior Drainage Officer",
    email: "drainage@civicpulse.ai",
    phone: "9000000003",
    area: "All Zones",
  },
  {
    category: COMPLAINT_CATEGORIES.ELECTRICITY,
    description: "Handles streetlight failure, electric poles, open wires, and electrical hazards.",
    officerName: "Electricity Officer",
    seniorOfficerName: "Senior Electricity Officer",
    email: "electricity@civicpulse.ai",
    phone: "9000000004",
    area: "All Zones",
  },
  {
    category: COMPLAINT_CATEGORIES.WATER,
    description: "Handles water leakage, pipe burst, no water supply, and contaminated water.",
    officerName: "Water Supply Officer",
    seniorOfficerName: "Senior Water Officer",
    email: "water@civicpulse.ai",
    phone: "9000000005",
    area: "All Zones",
  },
  {
    category: COMPLAINT_CATEGORIES.SAFETY,
    description: "Handles unsafe public places, open manholes, broken railings, and accident risks.",
    officerName: "Public Safety Officer",
    seniorOfficerName: "Senior Safety Officer",
    email: "safety@civicpulse.ai",
    phone: "9000000006",
    area: "All Zones",
  },
  {
    category: COMPLAINT_CATEGORIES.ENVIRONMENT,
    description: "Handles parks, fallen trees, pollution, and environmental issues.",
    officerName: "Environment Officer",
    seniorOfficerName: "Senior Environment Officer",
    email: "environment@civicpulse.ai",
    phone: "9000000007",
    area: "All Zones",
  },
  {
    category: COMPLAINT_CATEGORIES.TRAFFIC,
    description: "Handles traffic signal problems, road blockage, illegal parking, and congestion.",
    officerName: "Traffic Officer",
    seniorOfficerName: "Senior Traffic Officer",
    email: "traffic@civicpulse.ai",
    phone: "9000000008",
    area: "All Zones",
  },
  {
    category: COMPLAINT_CATEGORIES.HEALTH,
    description: "Handles mosquito breeding, dirty water, public health risk, and hygiene issues.",
    officerName: "Health Officer",
    seniorOfficerName: "Senior Health Officer",
    email: "health@civicpulse.ai",
    phone: "9000000009",
    area: "All Zones",
  },
  {
    category: COMPLAINT_CATEGORIES.OTHER,
    description: "Handles unclear complaints and issues needing manual review.",
    officerName: "General Civic Officer",
    seniorOfficerName: "Senior Civic Officer",
    email: "general@civicpulse.ai",
    phone: "9000000010",
    area: "All Zones",
  },
];

async function seedDepartments() {
  await Promise.all([Department.init(), RoutingRule.init()]);
  const seeded = [];
  for (const details of departments) {
    const { category } = details;
    const name = categoryDepartmentMap[category];
    const now = new Date();
    const dates = { createdAt: now, updatedAt: now };
    // Matching both unique keys makes a conflicting legacy record visible.
    // Disable automatic timestamps so a rerun performs no writes to existing rows.
    let department;
    try {
      department = await Department.findOneAndUpdate(
        { category, name },
        { $setOnInsert: { ...details, name, ...dates } },
        { upsert: true, new: true, timestamps: false }
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
      department = await Department.findOne({ category, name });
      if (!department) throw new SeedError(`Resolve the existing name/category conflict for ${name} (${category}).`);
    }
    await RoutingRule.updateOne({ category }, {
      $setOnInsert: { category, departmentName: name, assignedOfficer: department.officerName,
        escalationOfficer: department.seniorOfficerName, ...dates },
    }, { upsert: true, timestamps: false });
    seeded.push(department);
  }
  return seeded;
}

if (require.main === module) {
  dotenv.config({ quiet: true });
  (async () => {
    if (!process.env.MONGO_URI) throw new Error("Set MONGO_URI before seeding.");
    await mongoose.connect(process.env.MONGO_URI);
    const seeded = await seedDepartments();
    console.log(`Seeded departments and routing rules for ${seeded.length} categories.`);
  })().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  }).finally(() => mongoose.disconnect());
}

module.exports = { seedDepartments, SeedError };
