"""
Prediction-only inference engine.
STRICTLY NEVER executes Apriori during prediction!
Loads persisted .joblib regression pipelines trained on real benchmark data.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import joblib
import pandas as pd

from model_trainer import (
    FEATURE_COLUMNS,
    METADATA_JSON,
    MODEL_NAMES,
    MODEL_SLUGS,
    MODELS_DIR,
    TARGET_COLUMNS,
)


class ModelNotTrainedError(RuntimeError):
    """Raised when no trained ML models are found on disk."""


def _resolve_model_name(requested: str) -> str:
    req = requested.strip().lower()
    mapping = {
        "linear": "Linear Regression",
        "linear regression": "Linear Regression",
        "linear_regression": "Linear Regression",
        "decision tree": "Decision Tree Regressor",
        "decision tree regressor": "Decision Tree Regressor",
        "decision_tree": "Decision Tree Regressor",
        "random forest": "Random Forest Regressor",
        "random forest regressor": "Random Forest Regressor",
        "random_forest": "Random Forest Regressor",
    }
    if req in mapping:
        return mapping[req]
    for name in MODEL_NAMES:
        if req == name.lower():
            return name
    raise ValueError(
        f"Unknown model '{requested}'. Choose one of: {', '.join(MODEL_NAMES)}."
    )


def load_metadata() -> dict[str, Any]:
    if not METADATA_JSON.exists():
        raise ModelNotTrainedError(
            "Trained ML models were not found. Run model training (/api/model/train) first "
            "using genuine Apriori experiment records."
        )
    return json.loads(METADATA_JSON.read_text(encoding="utf-8"))


def predict_costs(feature_values: dict[str, float], selected_model: str = "Random Forest Regressor") -> dict[str, Any]:
    metadata = load_metadata()
    canonical_model = _resolve_model_name(selected_model)

    missing_feats = [col for col in FEATURE_COLUMNS if col not in feature_values]
    if missing_feats:
        raise ValueError(f"Missing required prediction features: {missing_feats}")

    row_df = pd.DataFrame([{col: float(feature_values[col]) for col in FEATURE_COLUMNS}])

    # Check whether input features fall outside the training data range
    warnings: list[str] = []
    ranges = metadata.get("feature_ranges", {})
    for col in ("total_transactions", "unique_items", "density", "min_support"):
        if col in ranges:
            val = float(feature_values[col])
            rmin, rmax = ranges[col]["min"], ranges[col]["max"]
            if val < rmin * 0.8 or val > rmax * 1.25:
                warnings.append(
                    f"Input {col}={val:.4g} is outside training range [{rmin:.4g}, {rmax:.4g}]; prediction is extrapolated."
                )

    all_models_output: dict[str, dict[str, float]] = {}
    for m_name in MODEL_NAMES:
        slug = MODEL_SLUGS[m_name]
        m_preds: dict[str, float] = {}
        for target in TARGET_COLUMNS:
            model_file = MODELS_DIR / f"{slug}__{target}.joblib"
            if not model_file.exists():
                raise ModelNotTrainedError(
                    f"Missing saved model artifact: {model_file.name}. Retrain models via /api/model/train."
                )
            estimator = joblib.load(model_file)
            pred_val = float(estimator.predict(row_df)[0])
            pred_val = max(0.0, pred_val)
            if target in ("candidate_itemsets", "frequent_itemsets"):
                m_preds[target] = round(pred_val, 1)
            elif target == "memory_peak_mb":
                m_preds[target] = round(pred_val, 6)
            else:
                m_preds[target] = round(pred_val, 4)
        all_models_output[m_name] = m_preds

    chosen = all_models_output[canonical_model]
    total_samples = int(metadata.get("total_samples", 0))
    is_low_confidence = bool(warnings) or total_samples < 40

    if total_samples < 40:
        warnings.append(
            f"Only {total_samples} training experiments available; collect more benchmarks for higher reliability."
        )

    return {
        "model_name": canonical_model,
        "model_version": metadata.get("model_version", "1.0"),
        "predicted_runtime_ms": chosen["runtime_ms"],
        "predicted_memory_mb": chosen["memory_peak_mb"],
        "predicted_candidates": chosen["candidate_itemsets"],
        "predicted_frequent_itemsets": chosen["frequent_itemsets"],
        "training_samples_used": total_samples,
        "is_low_confidence": is_low_confidence,
        "warning_message": " ".join(warnings) if warnings else None,
        "feature_snapshot": {col: round(float(feature_values[col]), 6) for col in FEATURE_COLUMNS},
        "all_models_predictions": all_models_output,
        "prediction_note": "Generated purely by saved ML regression models BEFORE Apriori execution. Apriori was NOT executed.",
    }
