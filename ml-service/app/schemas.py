from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

from .config import CATEGORIES


class CategoryRequest(BaseModel):
    title: str = Field(default="", max_length=120)
    description: str = Field(..., max_length=1500)

    @field_validator("title", "description")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("description")
    @classmethod
    def require_description(cls, value: str) -> str:
        if len(value) < 10:
            raise ValueError("description must contain at least 10 characters")
        return value


class AlternativePrediction(BaseModel):
    category: str
    confidence: float = Field(ge=0, le=1)


class CategoryResponse(BaseModel):
    predictedCategory: Literal[tuple(CATEGORIES)]
    categoryConfidence: float = Field(ge=0, le=1)
    alternativePredictions: list[AlternativePrediction] = Field(default_factory=list)
    modelVersion: str
    predictionStatus: Literal["auto_accepted", "needs_verification", "manual_review"]


class HealthResponse(BaseModel):
    status: str
    modelLoaded: bool
    modelVersion: str
