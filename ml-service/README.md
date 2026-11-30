# CivicPulse ML service

This service owns only complaint-category classification. It does not connect to MongoDB and it does not perform priority assessment. The Express backend remains the system of record.

## Train

```powershell
cd ml-service
python -m pip install -r requirements.txt
python training/prepare_data.py --limit 30000
python training/train.py
```

The public NYC 311 data is mapped to the existing CivicPulse labels in `training/prepare_data.py`. Inspect the printed distribution before training. If a real source does not contain enough examples for every label, the training command stops rather than fabricating production metrics. See `reports/README.md` for the current status.

## Run

```powershell
$env:CIVICPULSE_MODEL_PATH = "C:\path\to\civicfix-ai-main\ml-service\models\category_model.joblib"
uvicorn app.main:app --host 127.0.0.1 --port 8001
```

The model is loaded once at startup. If it is missing, `/health` reports `model_unavailable` and `/predict-category` returns HTTP 503. The Express adapter converts that condition into a `manual_review` triage result without blocking complaint submission.

## API

`GET /health`

Returns model availability and version, for example:

```json
{"status":"ok","modelLoaded":true,"modelVersion":"civicpulse-category-..."}
```

`POST /predict-category`

Request:

```json
{"title":"Broken streetlight","description":"The streetlight is not working near the school."}
```

Response fields are `predictedCategory`, `categoryConfidence`, `alternativePredictions`, `modelVersion`, and `predictionStatus`. The status is `auto_accepted` only when the calibrated probability meets the configured threshold; otherwise the caller receives `manual_review`.

## Photo suggestions on the complaint form

The backend sends selected device photos to Google Gemini for editable complaint suggestions. Configure GEMINI_API_KEY in the backend environment. GEMINI_VISION_MODEL optionally overrides gemini-3.1-flash-lite. If suggestions are unavailable, residents can enter details manually.
