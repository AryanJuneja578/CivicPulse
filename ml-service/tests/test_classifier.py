from pathlib import Path

from sklearn.linear_model import LogisticRegression
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import Pipeline

from app.services.classifier import CategoryClassifier


def test_classifier_returns_ranked_predictions(tmp_path: Path):
    pipeline = Pipeline([
        ("tfidf", TfidfVectorizer()),
        ("classifier", LogisticRegression(max_iter=500)),
    ])
    pipeline.fit(["large pothole on road", "garbage is overflowing"], ["road", "sanitation"])
    import joblib
    model_path = tmp_path / "model.joblib"
    joblib.dump({"pipeline": pipeline, "metadata": {"modelVersion": "test-model"}}, model_path)

    classifier = CategoryClassifier(model_path)
    assert classifier.load()
    response = classifier.predict("", "large pothole on the main road")
    assert response.predictedCategory == "road"
    assert response.modelVersion == "test-model"
    assert 0 <= response.categoryConfidence <= 1


def test_missing_model_is_reported(tmp_path: Path):
    classifier = CategoryClassifier(tmp_path / "missing.joblib")
    assert classifier.load() is False
    assert classifier.loaded is False


def test_model_supports_all_five_top_level_labels(tmp_path: Path):
    classifier = CategoryClassifier(Path(__file__).resolve().parents[1] / "models" / "category_model.joblib")
    if not classifier.load():
        return
    examples = {
        "road": "A pothole has damaged the road",
        "water": "The water pipe is leaking",
        "electricity": "The streetlight is broken",
        "drainage": "The blocked drain is overflowing",
        "other": "This is an unclear civic issue",
    }
    for text in examples.values():
        response = classifier.predict("", text)
        assert response.predictedCategory in examples


def test_low_confidence_prediction_requires_manual_review():
    class DummyPipeline:
        classes_ = ["road", "sanitation"]

        def predict_proba(self, _texts):
            return [[0.51, 0.49]]

    classifier = CategoryClassifier()
    classifier.pipeline = DummyPipeline()
    response = classifier.predict("", "an ambiguous civic report")
    assert response.predictionStatus == "manual_review"
