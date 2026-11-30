const { analyzeOnly } = require("../services/aiPriorityService");
const { predictCategory } = require("../services/mlService");
const { normalizeTaxonomySelection } = require("../constants/categoryTaxonomy");

const analyzeComplaint = async (req, res, next) => {
  try {
    const { title, description, category = "", subcategory = "" } = req.body;

    if (!title || !description) {
      res.status(400);
      throw new Error("Title and description are required.");
    }

    const categoryPrediction = await predictCategory({ title, description });
    const taxonomy = normalizeTaxonomySelection({
      category: category || categoryPrediction.predictedCategory,
      subcategory,
    });
    const analysis = analyzeOnly({
      title,
      description,
      selectedCategory: taxonomy.legacyCategory,
      selectedSubcategory: taxonomy.subcategory,
    });

    return res.status(200).json({
      success: true,
      message: "Complaint analyzed successfully.",
      analysis: {
        ...analysis,
        category: taxonomy.topLevelCategory,
        subcategory: taxonomy.subcategory,
        predictedCategory: categoryPrediction.predictedCategory,
        predictedTopLevelCategory: categoryPrediction.predictedCategory,
        categoryConfidence: categoryPrediction.categoryConfidence,
        alternativePredictions: categoryPrediction.alternativePredictions,
        modelVersion: categoryPrediction.modelVersion,
        triageStatus: category
          ? "user_selected"
          : categoryPrediction.predictionStatus,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  analyzeComplaint,
};
