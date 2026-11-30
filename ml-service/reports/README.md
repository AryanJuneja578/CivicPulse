# Evaluation status

No production model or evaluation report is currently shipped.

The earlier development artifact used synthetic rows to fill missing categories. It was removed because synthetic performance must not be presented as CivicPulse model performance. `training/train.py` now refuses to train unless real labelled data contains all five CivicPulse top-level categories with enough examples for stratified train/validation/test splits.

After adding sufficient real labelled data, run:

```powershell
python training/train.py
```

The command will create `models/category_model.joblib` and `reports/evaluation.json`.
