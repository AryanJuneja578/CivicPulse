import pytest
from pydantic import ValidationError

from app.main import app, classifier, health, predict_category
from app.schemas import CategoryRequest


def test_required_endpoints_are_registered():
    routes = {(route.path, method) for route in app.routes for method in route.methods or set()}
    assert ("/health", "GET") in routes
    assert ("/predict-category", "POST") in routes


def test_invalid_description_is_rejected_by_request_schema():
    with pytest.raises(ValidationError):
        CategoryRequest(title="Road", description="short")


def test_health_endpoint_is_structured():
    response = health()
    assert response.status in {"ok", "model_unavailable"}
    assert isinstance(response.modelLoaded, bool)


def test_predict_category_endpoint_returns_structured_response():
    if not classifier.loaded:
        classifier.load()
    if not classifier.loaded:
        pytest.skip("model artifact is unavailable")
    response = predict_category(
        CategoryRequest(title="Pothole", description="A large pothole is blocking the road")
    )
    assert response.predictedCategory in {
        "road", "sanitation", "drainage", "electricity", "water",
        "safety", "environment", "traffic", "health", "other",
    }
    assert 0 <= response.categoryConfidence <= 1
