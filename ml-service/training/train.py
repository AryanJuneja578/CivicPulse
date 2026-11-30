from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import ComplementNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC


ROOT = Path(__file__).resolve().parents[1]
CATEGORIES = ["road", "water", "electricity", "drainage", "other"]


def make_pipeline(estimator):
    return Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, min_df=1, max_df=0.98)),
        ("classifier", estimator),
    ])


def evaluate(model, x, y) -> dict:
    predictions = model.predict(x)
    report = classification_report(y, predictions, labels=CATEGORIES, output_dict=True, zero_division=0)
    matrix = confusion_matrix(y, predictions, labels=CATEGORIES).tolist()
    return {
        "accuracy": report["accuracy"],
        "precision_macro": report["macro avg"]["precision"],
        "recall_macro": report["macro avg"]["recall"],
        "f1_macro": report["macro avg"]["f1-score"],
        "f1_weighted": report["weighted avg"]["f1-score"],
        "per_class_f1": {label: report[label]["f1-score"] for label in CATEGORIES},
        "confusion_matrix": matrix,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Train and compare CivicPulse category models.")
    parser.add_argument("--input", type=Path, default=ROOT / "datasets" / "civicpulse_training.csv")
    parser.add_argument("--model-output", type=Path, default=ROOT / "models" / "category_model.joblib")
    parser.add_argument("--report-output", type=Path, default=ROOT / "reports" / "evaluation.json")
    args = parser.parse_args()

    data = pd.read_csv(args.input).dropna(subset=["text", "category"]).drop_duplicates(subset=["text", "category"])
    data = data[data["category"].isin(CATEGORIES)]
    missing_categories = sorted(set(CATEGORIES) - set(data["category"].unique()))
    if missing_categories:
        raise ValueError(
            "Real labelled data is missing required categories: "
            + ", ".join(missing_categories)
            + ". No model was trained. Add real labelled examples before training."
        )
    if data["category"].value_counts().min() < 6:
        raise ValueError("Each category needs at least six real rows for stratified train/validation/test splits.")

    x_train_val, x_test, y_train_val, y_test = train_test_split(
        data["text"], data["category"], test_size=0.2, stratify=data["category"], random_state=42
    )
    x_train, x_validation, y_train, y_validation = train_test_split(
        x_train_val, y_train_val, test_size=0.25, stratify=y_train_val, random_state=42
    )

    candidates = {
        "logistic_regression_c0.5": make_pipeline(LogisticRegression(max_iter=2000, class_weight="balanced", C=0.5)),
        "logistic_regression_c2.0": make_pipeline(LogisticRegression(max_iter=2000, class_weight="balanced", C=2.0)),
        "linear_svm_calibrated_c0.5": make_pipeline(CalibratedClassifierCV(LinearSVC(class_weight="balanced", C=0.5), cv=3, method="sigmoid")),
        "linear_svm_calibrated_c1.5": make_pipeline(CalibratedClassifierCV(LinearSVC(class_weight="balanced", C=1.5), cv=3, method="sigmoid")),
        "complement_naive_bayes_a0.1": make_pipeline(ComplementNB(alpha=0.1)),
        "complement_naive_bayes_a0.5": make_pipeline(ComplementNB(alpha=0.5)),
    }
    validation_results = {}
    for name, model in candidates.items():
        model.fit(x_train, y_train)
        validation_results[name] = evaluate(model, x_validation, y_validation)

    best_name = max(validation_results, key=lambda name: validation_results[name]["f1_macro"])
    best_model = candidates[best_name]
    best_model.fit(x_train_val, y_train_val)
    test_results = evaluate(best_model, x_test, y_test)

    model_version = datetime.now(timezone.utc).strftime("civicpulse-category-%Y%m%d%H%M%S")
    metadata = {
        "modelVersion": model_version,
        "selectedModel": best_name,
        "labels": CATEGORIES,
        "datasetRows": len(data),
        "datasetType": "real_only",
        "classDistribution": data["category"].value_counts().to_dict(),
        "validationResults": validation_results,
        "testResults": test_results,
        "split": {"train": len(x_train), "validation": len(x_validation), "test": len(x_test)},
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "limitations": [
            "Labels are mapped from municipal service types and may not match CivicPulse language perfectly.",
            "Performance is an offline benchmark and should be re-evaluated on CivicPulse-labelled complaints.",
        ],
    }
    args.model_output.parent.mkdir(parents=True, exist_ok=True)
    args.report_output.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({"pipeline": best_model, "metadata": metadata}, args.model_output)
    args.report_output.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    print(json.dumps({"selectedModel": best_name, "testResults": test_results}, indent=2))


if __name__ == "__main__":
    main()
