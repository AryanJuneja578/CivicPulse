from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException

from .config import MODEL_PATH, MODEL_VERSION
from .schemas import CategoryRequest, CategoryResponse, HealthResponse
from .services.classifier import CategoryClassifier, ModelUnavailableError

classifier = CategoryClassifier()


@asynccontextmanager
async def lifespan(_: FastAPI):
    classifier.load()
    yield


app = FastAPI(title="CivicPulse ML Service", version="1.0.0", lifespan=lifespan)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        status="ok" if classifier.loaded else "model_unavailable",
        modelLoaded=classifier.loaded,
        modelVersion=classifier.version if classifier.loaded else MODEL_VERSION,
    )


@app.post("/predict-category", response_model=CategoryResponse)
def predict_category(payload: CategoryRequest) -> CategoryResponse:
    try:
        return classifier.predict(payload.title, payload.description)
    except ModelUnavailableError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
