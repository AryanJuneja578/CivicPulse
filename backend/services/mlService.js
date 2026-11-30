const env = require("../config/env");

const CATEGORY_VALUES = [
  "road",
  "water",
  "electricity",
  "drainage",
  "other",
];

const fallbackPrediction = (reason = "ML service unavailable") => ({
  predictedCategory: "other",
  categoryConfidence: 0,
  alternativePredictions: [],
  modelVersion: "unavailable",
  predictionStatus: "manual_review",
  serviceAvailable: false,
  serviceError: reason,
});

const predictCategory = async ({ title = "", description = "" }) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.ML_SERVICE_TIMEOUT_MS);

  try {
    const response = await fetch(`${env.ML_SERVICE_URL}/predict-category`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, description }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return fallbackPrediction(`ML service returned HTTP ${response.status}`);
    }

    const result = await response.json();
    const isValidCategory = CATEGORY_VALUES.includes(result.predictedCategory);
    const confidence = Number(result.categoryConfidence);

    if (!isValidCategory || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      return fallbackPrediction("ML service returned an invalid prediction");
    }

    return {
      predictedCategory: result.predictedCategory,
      categoryConfidence: confidence,
      alternativePredictions: Array.isArray(result.alternativePredictions)
        ? result.alternativePredictions
        : [],
      modelVersion: result.modelVersion || "unknown",
      predictionStatus:
        result.predictionStatus === "auto_accepted" &&
        confidence >= env.ML_CATEGORY_CONFIDENCE_THRESHOLD
          ? "auto_accepted"
          : "manual_review",
      serviceAvailable: true,
      serviceError: null,
    };
  } catch (error) {
    return fallbackPrediction(error.name === "AbortError" ? "ML service timed out" : error.message);
  } finally {
    clearTimeout(timeout);
  }
};

module.exports = {
  predictCategory,
};
