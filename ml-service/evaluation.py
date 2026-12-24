"""
Evaluation metrics for comparing ML predictions against actual Apriori measurements
and computing regression quality metrics (MAE, RMSE, R^2).
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score


def percentage_error(actual: float | None, predicted: float | None) -> float | None:
    """
    Error (%) = |Actual - Predicted| / Actual * 100
    Safely handles zero or None actual values by returning None (not NaN/Inf).
    """
    if actual is None or predicted is None:
        return None
    if abs(actual) < 1e-12:
        return 0.0 if abs(predicted) < 1e-12 else None
    return round(abs(actual - predicted) / abs(actual) * 100.0, 2)


def compare_prediction_vs_actual(
    predicted: dict[str, Any],
    actual: dict[str, Any],
) -> dict[str, Any]:
    pred_runtime = float(predicted.get("predicted_runtime_ms", 0.0))
    act_runtime = float(actual.get("actual_runtime_ms", 0.0))
    pred_mem = float(predicted.get("predicted_memory_mb", 0.0))
    act_mem = float(actual.get("actual_memory_peak_mb", 0.0))
    pred_cand = float(predicted.get("predicted_candidates", 0.0))
    act_cand = float(actual.get("actual_candidates", 0.0))
    pred_freq = float(predicted.get("predicted_frequent_itemsets", 0.0))
    act_freq = float(actual.get("actual_frequent_itemsets", 0.0))

    runtime_err = percentage_error(act_runtime, pred_runtime)
    memory_err = percentage_error(act_mem, pred_mem)
    cand_err = percentage_error(act_cand, pred_cand)
    freq_err = percentage_error(act_freq, pred_freq)

    notes = []
    if runtime_err is not None:
        if runtime_err <= 20:
            notes.append(f"Runtime estimate was highly accurate ({runtime_err:.1f}% error).")
        elif runtime_err <= 45:
            notes.append(f"Runtime estimate captured the right order of magnitude ({runtime_err:.1f}% error).")
        else:
            notes.append(
                f"Runtime estimate deviated by {runtime_err:.1f}%; very short runs (<10 ms) exhibit OS scheduling jitter."
            )
    if act_freq == 0:
        notes.append("Actual frequent itemsets = 0; percentage error is safely omitted to avoid division by zero.")
    elif freq_err is not None:
        notes.append(f"Frequent itemset count error: {freq_err:.1f}%.")

    if pred_runtime > act_runtime:
        notes.append("Model conservatively overestimated runtime.")
    elif pred_runtime < act_runtime:
        notes.append("Model underestimated runtime relative to measured execution.")

    return {
        "runtime": {
            "predicted": round(pred_runtime, 4),
            "actual": round(act_runtime, 4),
            "difference": round(pred_runtime - act_runtime, 4),
            "error_pct": runtime_err,
            "unit": "ms",
        },
        "memory": {
            "predicted": round(pred_mem, 6),
            "actual": round(act_mem, 6),
            "difference": round(pred_mem - act_mem, 6),
            "error_pct": memory_err,
            "unit": "MB",
        },
        "candidates": {
            "predicted": round(pred_cand, 2),
            "actual": int(act_cand),
            "difference": round(pred_cand - act_cand, 2),
            "error_pct": cand_err,
            "unit": "itemsets",
        },
        "frequent_itemsets": {
            "predicted": round(pred_freq, 2),
            "actual": int(act_freq),
            "difference": round(pred_freq - act_freq, 2),
            "error_pct": freq_err,
            "unit": "itemsets",
        },
        "interpretation": " ".join(notes),
    }


def regression_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(math.sqrt(mean_squared_error(y_true, y_pred)))
    r2 = float(r2_score(y_true, y_pred)) if len(y_true) >= 2 and np.var(y_true) > 0 else 0.0
    return {
        "mae": round(mae, 6),
        "rmse": round(rmse, 6),
        "r2_score": round(r2, 4),
    }
