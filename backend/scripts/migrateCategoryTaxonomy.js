const mongoose = require("mongoose");

const env = require("../config/env");
const Complaint = require("../models/Complaint");
const { normalizeTaxonomySelection } = require("../constants/categoryTaxonomy");

const migrateCategoryTaxonomy = async () => {
  if (!env.MONGO_URI) {
    throw new Error("MONGO_URI is missing in backend/.env");
  }

  await mongoose.connect(env.MONGO_URI);

  const complaints = await Complaint.find({
    topLevelCategory: { $exists: false },
  }).select("category predictedCategory");

  let migrated = 0;
  for (const complaint of complaints) {
    const taxonomy = normalizeTaxonomySelection({ category: complaint.category });
    const predictedTaxonomy = normalizeTaxonomySelection({
      category: complaint.predictedCategory || complaint.category,
    });

    await Complaint.updateOne(
      { _id: complaint._id },
      {
        $set: {
          topLevelCategory: taxonomy.topLevelCategory,
          subcategory: taxonomy.subcategory,
          taxonomyVersion: "v2-five-category-hierarchical",
          predictedTopLevelCategory: predictedTaxonomy.topLevelCategory,
        },
      }
    );
    migrated += 1;
  }

  console.log(`Migrated ${migrated} complaint(s) to the hierarchical taxonomy.`);
};

migrateCategoryTaxonomy()
  .catch((error) => {
    console.error(`Category taxonomy migration failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
