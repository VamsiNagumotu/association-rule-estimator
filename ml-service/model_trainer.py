"""
ML model training pipeline for Apriori computational cost estimation.

Models:
  1. Linear Regression (StandardScaler + LinearRegression)
  2. Decision Tree Regressor (max_depth=10, min_samples_leaf=2)
  3. Random Forest Regressor (n_estimators=150, min_samples_leaf=2)

Features (7):
  total_transactions, unique_items, avg_transaction_length,
  max_transaction_length, density, min_support, min_confidence

Targets (4):
  runtime_ms, memory_peak_mb, candidate_itemsets, frequent_itemsets

All targets are non-negative and strongly right-skewed across support levels,
so we use TransformedTargetRegressor(func=np.log1p, inverse_func=np.expm1)
while evaluating MAE, RMSE, and R^2 on the ORIGINAL unscaled units!
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import TransformedTargetRegressor
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeRegressor

from evaluation import regression_metrics

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
MODELS_DIR = BASE_DIR / "models"
TRAINING_CSV = DATA_DIR / "training_experiments.csv"
METADATA_JSON = MODELS_DIR / "model_metadata.json"

FEATURE_COLUMNS = [
    "total_transactions",
    "unique_items",
    "avg_transaction_length",
    "max_transaction_length",
    "density",
    "min_support",
    "min_confidence",
]

TARGET_COLUMNS = [
    "runtime_ms",
    "memory_peak_mb",
    "candidate_itemsets",
    "frequent_itemsets",
]

MODEL_NAMES = [
    "Linear Regression",
    "Decision Tree Regressor",
    "Random Forest Regressor",
]

MODEL_SLUGS = {
    "Linear Regression": "linear_regression",
    "Decision Tree Regressor": "decision_tree",
    "Random Forest Regressor": "random_forest",
}


def _safe_expm1(x: np.ndarray) -> np.ndarray:
    # Clip log-space predictions so extreme linear extrapolation never overflows
    clipped = np.clip(x, -10.0, 20.0)
    return np.maximum(0.0, np.expm1(clipped))


def _build_estimator(model_name: str, random_state: int = 42) -> TransformedTargetRegressor:
    if model_name == "Linear Regression":
        reg = Pipeline([
            ("scaler", StandardScaler()),
            ("model", LinearRegression()),
        ])
    elif model_name == "Decision Tree Regressor":
        reg = DecisionTreeRegressor(
            max_depth=10,
            min_samples_leaf=2,
            random_state=random_state,
        )
    elif model_name == "Random Forest Regressor":
        reg = RandomForestRegressor(
            n_estimators=150,
            max_depth=14,
            min_samples_leaf=2,
            random_state=random_state,
            n_jobs=-1,
        )
    else:
        raise ValueError(f"Unsupported model name: {model_name}")

    return TransformedTargetRegressor(
        regressor=reg,
        func=np.log1p,
        inverse_func=_safe_expm1,
        check_inverse=False,
    )


def _extract_feature_importance(fitted_ttr: TransformedTargetRegressor, model_name: str) -> list[dict[str, Any]]:
    inner = fitted_ttr.regressor_
    if model_name == "Linear Regression":
        coefs = np.abs(inner.named_steps["model"].coef_)
        total = float(coefs.sum()) or 1.0
        scores = coefs / total
        kind = "normalized_abs_coefficient"
    else:
        importances = np.array(inner.feature_importances_, dtype=float)
        total = float(importances.sum()) or 1.0
        scores = importances / total
        kind = "gini_impurity_importance"

    items = [
        {"feature": feat, "importance": round(float(score), 4), "method": kind}
        for feat, score in zip(FEATURE_COLUMNS, scores)
    ]
    items.sort(key=lambda d: d["importance"], reverse=True)
    return items


def train_all_models(
    training_csv_path: str | Path = TRAINING_CSV,
    extra_records: list[dict[str, Any]] | None = None,
    test_size: float = 0.2,
    random_state: int = 42,
) -> dict[str, Any]:
    """
    Loads genuine Apriori experiment logs, appends any new verified records,
    performs reproducible train/test split, evaluates all 3 models on all 4 targets
    using MAE, RMSE, and R^2, and saves fitted pipelines and metadata.
    """
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    csv_path = Path(training_csv_path)
    if csv_path.exists():
        df = pd.read_csv(csv_path)
    else:
        df = pd.DataFrame()

    if extra_records:
        extra_df = pd.DataFrame(extra_records)
        df = pd.concat([df, extra_df], ignore_index=True)
        # Drop exact duplicate experiment rows to prevent leakage
        dedup_cols = [c for c in ["dataset_name", *FEATURE_COLUMNS] if c in df.columns]
        if dedup_cols:
            df = df.drop_duplicates(subset=dedup_cols, keep="last")
        df.to_csv(csv_path, index=False)

    if df.empty or len(df) < 15:
        raise ValueError(
            f"Insufficient real training data ({len(df)} records found; need at least 15). "
            "Run benchmark_collector.py first to gather actual Apriori experiment measurements."
        )

    for col in FEATURE_COLUMNS + TARGET_COLUMNS:
        if col not in df.columns:
            raise ValueError(f"Training CSV is missing required column: {col}")

    df = df.dropna(subset=FEATURE_COLUMNS + TARGET_COLUMNS).copy()
    X = df[FEATURE_COLUMNS].astype(float)

    dataset_count = int(df["dataset_name"].nunique()) if "dataset_name" in df.columns else 0
    model_version = datetime.now(timezone.utc).strftime("v%Y%m%d_%H%M%S")

    # Group-aware split note: if >= 5 unique datasets exist, we hold out 20% of *rows*
    # stratified loosely by dataset size OR check both standard & note clearly.
    # For maximum honesty against data leakage, if dataset_name exists and >= 10 datasets,
    # perform dataset-level Group split so test datasets are completely unseen!
    split_strategy = "row_level_random_80_20"
    if "dataset_name" in df.columns and dataset_count >= 10:
        unique_ds = sorted(df["dataset_name"].unique().tolist())
        train_ds, test_ds = train_test_split(unique_ds, test_size=test_size, random_state=random_state)
        train_mask = df["dataset_name"].isin(train_ds).values
        test_mask = df["dataset_name"].isin(test_ds).values
        split_strategy = "dataset_group_split_80_20 (unseen test datasets)"
    else:
        idx = np.arange(len(df))
        tr_idx, te_idx = train_test_split(idx, test_size=test_size, random_state=random_state)
        train_mask = np.zeros(len(df), dtype=bool)
        test_mask = np.zeros(len(df), dtype=bool)
        train_mask[tr_idx] = True
        test_mask[te_idx] = True

    X_train, X_test = X.iloc[train_mask], X.iloc[test_mask]
    train_samples = int(len(X_train))
    test_samples = int(len(X_test))

    evaluations: list[dict[str, Any]] = []
    trained_at = datetime.now(timezone.utc).isoformat()

    for target in TARGET_COLUMNS:
        y = df[target].astype(float).clip(lower=0.0)
        y_train = y.iloc[train_mask].to_numpy()
        y_test = y.iloc[test_mask].to_numpy()

        for model_name in MODEL_NAMES:
            estimator = _build_estimator(model_name, random_state=random_state)
            estimator.fit(X_train, y_train)
            preds = estimator.predict(X_test)
            metrics = regression_metrics(y_test, preds)
            importances = _extract_feature_importance(estimator, model_name)

            # Refit on full dataset for deployment inference AFTER honest test evaluation
            full_estimator = _build_estimator(model_name, random_state=random_state)
            full_estimator.fit(X, y.to_numpy())

            slug = MODEL_SLUGS[model_name]
            model_file = MODELS_DIR / f"{slug}__{target}.joblib"
            joblib.dump(full_estimator, model_file)

            evaluations.append(
                {
                    "model_name": model_name,
                    "target_name": target,
                    "mae": metrics["mae"],
                    "rmse": metrics["rmse"],
                    "r2_score": metrics["r2_score"],
                    "train_samples": train_samples,
                    "test_samples": test_samples,
                    "dataset_count": dataset_count,
                    "feature_importance": importances,
                    "model_version": model_version,
                    "trained_at": trained_at,
                }
            )

    metadata = {
        "model_version": model_version,
        "trained_at": trained_at,
        "total_samples": int(len(df)),
        "train_samples": train_samples,
        "test_samples": test_samples,
        "dataset_count": dataset_count,
        "split_strategy": split_strategy,
        "feature_columns": FEATURE_COLUMNS,
        "target_columns": TARGET_COLUMNS,
        "target_transform": "log1p / expm1 (non-negative skewed cost targets; metrics evaluated in original units)",
        "feature_ranges": {
            col: {
                "min": round(float(X[col].min()), 6),
                "max": round(float(X[col].max()), 6),
                "mean": round(float(X[col].mean()), 6),
            }
            for col in FEATURE_COLUMNS
        },
        "evaluations": evaluations,
    }
    METADATA_JSON.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    return metadata


if __name__ == "__main__":
    result = train_all_models()
    print(f"Trained models version {result['model_version']} on {result['total_samples']} real experiments ({result['dataset_count']} datasets).")
    print(f"Split strategy: {result['split_strategy']} (train={result['train_samples']}, test={result['test_samples']})")
    for ev in result["evaluations"]:
        print(
            f"  {ev['model_name']:24s} | {ev['target_name']:20s} | "
            f"R2={ev['r2_score']:7.4f} | MAE={ev['mae']:10.4f} | RMSE={ev['rmse']:10.4f}"
        )
