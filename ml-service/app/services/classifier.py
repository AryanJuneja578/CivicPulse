from __future__ import annotations

from pathlib import Path
from typing import Any

import joblib

from ..config import CATEGORIES, MIN_CATEGORY_CONFIDENCE, MODEL_PATH, MODEL_VERSION
from ..schemas import CategoryResponse


class ModelUnavailableError(RuntimeError):
    """Raised when inference is requested before a model has been trained."""


class CategoryClassifier:
    def __init__(self, model_path: Path = MODEL_PATH) -> None:
        self.model_path = model_path
        self.pipeline: Any | None = None
        self.version = MODEL_VERSION
        self.metadata: dict[str, Any] = {}

    def load(self) -> bool:
        if not self.model_path.exists():
            self.pipeline = None
            return False

        artifact = joblib.load(self.model_path)
        if isinstance(artifact, dict) and "pipeline" in artifact:
            self.pipeline = artifact["pipeline"]
            self.metadata = artifact.get("metadata", {})
            self.version = str(self.metadata.get("modelVersion", self.version))
        else:
            self.pipeline = artifact
        return True

    @property
    def loaded(self) -> bool:
        return self.pipeline is not None

    def predict(self, title: str, description: str) -> CategoryResponse:
        if not self.loaded:
            raise ModelUnavailableError("category model is not available; run the training pipeline first")

        text = f"{title} {description}".strip()
        probabilities = self.pipeline.predict_proba([text])[0]
        classes = list(self.pipeline.classes_)
        ranked = sorted(zip(classes, probabilities), key=lambda item: item[1], reverse=True)
        predicted_category, confidence = ranked[0]
        if predicted_category not in CATEGORIES:
            predicted_category = "other"

        alternatives = [
            {"category": str(category), "confidence": round(float(probability), 6)}
            for category, probability in ranked[1:3]
        ]
        status = "auto_accepted" if confidence >= MIN_CATEGORY_CONFIDENCE else "manual_review"
        return CategoryResponse(
            predictedCategory=predicted_category,
            categoryConfidence=round(float(confidence), 6),
            alternativePredictions=alternatives,
            modelVersion=self.version,
            predictionStatus=status,
        )
