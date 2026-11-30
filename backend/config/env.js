const dotenv = require("dotenv");

dotenv.config();

if (!process.env.JWT_SECRET?.trim() || process.env.JWT_SECRET === "fallback_secret") {
  throw new Error("JWT_SECRET must be configured with a private signing secret.");
}

const env = {
  PORT: process.env.PORT || 8080,
  NODE_ENV: process.env.NODE_ENV || "development",
  MONGO_URI: process.env.MONGO_URI,
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRE: process.env.JWT_EXPIRE || "7d",
  CLIENT_URL: process.env.CLIENT_URL || "http://localhost:5173",
  ML_SERVICE_URL: process.env.ML_SERVICE_URL || "http://127.0.0.1:8001",
  ML_SERVICE_TIMEOUT_MS: Number(process.env.ML_SERVICE_TIMEOUT_MS || 2500),
  ML_CATEGORY_CONFIDENCE_THRESHOLD: Number(
    process.env.ML_CATEGORY_CONFIDENCE_THRESHOLD || 0.65
  ),
  DUPLICATE_RADIUS_METERS: Number(process.env.DUPLICATE_RADIUS_METERS || 200),
  DUPLICATE_TIME_WINDOW_DAYS: Number(
    process.env.DUPLICATE_TIME_WINDOW_DAYS || 60
  ),
  DUPLICATE_MIN_TEXT_SIMILARITY: Number(
    process.env.DUPLICATE_MIN_TEXT_SIMILARITY || 0.35
  ),
  DUPLICATE_MAX_MATCHES: Number(process.env.DUPLICATE_MAX_MATCHES || 5),
};

if (!env.JWT_SECRET?.trim()) throw new Error("Set JWT_SECRET before starting the backend.");

module.exports = env;
