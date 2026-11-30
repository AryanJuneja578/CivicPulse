from __future__ import annotations

import os
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parents[1]
MODEL_PATH = Path(os.getenv("CIVICPULSE_MODEL_PATH", BASE_DIR / "models" / "category_model.joblib"))
MIN_CATEGORY_CONFIDENCE = float(os.getenv("CIVICPULSE_MIN_CATEGORY_CONFIDENCE", "0.65"))
MODEL_VERSION = os.getenv("CIVICPULSE_MODEL_VERSION", "untrained")

CATEGORIES = [
    "road",
    "water",
    "electricity",
    "drainage",
    "other",
]
