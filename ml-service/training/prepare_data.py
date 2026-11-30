from __future__ import annotations

import argparse
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT = ROOT / "datasets" / "civicpulse_training.csv"
CURRENT_NYC_ENDPOINT = "https://data.cityofnewyork.us/resource/erm2-nwe9.json"
HISTORICAL_NYC_ENDPOINT = "https://data.cityofnewyork.us/resource/76ig-c548.json"

# This is a transparent label mapping for the external dataset. It is not used
# during inference. Unmatched and ambiguous service types are excluded.
LABEL_RULES = {
    "road": [r"pothole", r"street condition", r"roadway", r"sidewalk", r"curb condition", r"traffic signal", r"road sign"],
    "water": [r"water system", r"water leak", r"hydrant", r"drinking water", r"water quality"],
    "electricity": [r"streetlight", r"light condition", r"electric", r"power outage"],
    "drainage": [r"sewer", r"standing water", r"flood", r"drain", r"catch basin"],
    "other": [
        r"dirty condition", r"litter", r"missed collection", r"garbage", r"commercial waste", r"recycling",
        r"hazard", r"danger", r"open manhole", r"unsafe", r"collapsed", r"rodent", r"rat", r"mosquito",
        r"food establishment", r"unsanitary", r"animal", r"tree", r"air quality", r"noise", r"environment",
        r"overgrown", r"park", r"parking", r"blocked driveway", r"vehicle", r"bike lane",
        r"congestion",
    ],
}


def clean_text(value: object) -> str:
    text = "" if value is None or pd.isna(value) else str(value)
    text = re.sub(r"\s+", " ", text.lower()).strip()
    return text


def assign_category(problem: str) -> str | None:
    matches = [
        category
        for category, rules in LABEL_RULES.items()
        if any(re.search(rule, problem, flags=re.IGNORECASE) for rule in rules)
    ]
    return matches[0] if len(matches) == 1 else None


def get_column(frame: pd.DataFrame, *names: str) -> pd.Series:
    for name in names:
        if name in frame.columns:
            return frame[name].fillna("")
    return pd.Series([""] * len(frame), index=frame.index, dtype="object")


def fetch_nyc(limit: int, include_historical: bool = False) -> pd.DataFrame:
    params = urllib.parse.urlencode({"$limit": limit, "$order": "created_date DESC"})
    frames = []
    endpoints = [CURRENT_NYC_ENDPOINT]
    if include_historical:
        endpoints.append(HISTORICAL_NYC_ENDPOINT)
    for endpoint in endpoints:
        try:
            with urllib.request.urlopen(f"{endpoint}?{params}", timeout=90) as response:
                frames.append(pd.DataFrame(json.load(response)))
        except Exception as error:
            print(f"Warning: could not download {endpoint}: {error}")
    if not frames:
        raise RuntimeError("No public dataset source could be downloaded.")
    return pd.concat(frames, ignore_index=True)


def prepare_frame(raw: pd.DataFrame) -> pd.DataFrame:
    problem = get_column(raw, "problem", "complaint_type")
    detail = get_column(raw, "problem_detail", "descriptor")
    additional = get_column(raw, "additional_details")
    frame = pd.DataFrame({
        "title": problem.map(clean_text),
        "description": (problem.astype(str) + " " + detail.astype(str) + " " + additional.astype(str)).map(clean_text),
    })
    frame["category"] = frame["title"].map(assign_category)
    frame["text"] = (frame["title"] + " " + frame["description"]).map(clean_text)
    frame = frame[frame["category"].notna() & (frame["text"].str.len() >= 10)]
    frame = frame.drop_duplicates(subset=["text", "category"]).reset_index(drop=True)
    return frame[["title", "description", "category", "text"]]


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare labelled CivicPulse text data from NYC 311.")
    parser.add_argument("--limit", type=int, default=50000)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--include-historical", action="store_true")
    args = parser.parse_args()

    raw = fetch_nyc(args.limit, include_historical=args.include_historical)
    prepared = prepare_frame(raw)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    prepared.to_csv(args.output, index=False)
    print(f"Prepared {len(prepared)} rows at {args.output}")
    print(prepared["category"].value_counts().sort_index().to_string())
    print("\nUnmatched records were excluded; see training/prepare_data.py for the explicit mapping.")


if __name__ == "__main__":
    main()
