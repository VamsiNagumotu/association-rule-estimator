"""
Publication-grade reproducible benchmark and ML evaluation suite for:
  "Scalable Association-Rule Mining Estimator with Apriori Baseline"

Features:
  - Evaluates BOTH real-world public transactional datasets (Groceries, Market Basket,
    UCI Online Retail, UCI Mushroom, Classic Supermarket) AND controlled synthetic datasets.
  - Records exact hardware specs (CPU, RAM, OS, Python, mlxtend, scikit-learn versions).
  - Runs 3 repeated timings per configuration (recording median + std dev via time.perf_counter())
    and measures peak heap allocation (tracemalloc) and exact Apriori candidate counts.
  - Benchmarks mlxtend FP-Growth alongside Apriori on the exact same transactions & thresholds.
  - Evaluates 5 regression models (Linear Regression, Decision Tree, Random Forest,
    Gradient Boosting, SVR) with STRICT family-level GroupKFold (zero leakage between
    subsamples of the same source dataset!) AND Leave-One-Real-Family-Out (LORO) evaluation.
  - Saves genuine results to data/paper_experiments.csv and paper/results_summary.json,
    and updates the app's training_experiments.csv + persisted .joblib models cleanly.
"""

from __future__ import annotations

import csv
import gc
import json
import math
import platform
import statistics
import time
import tracemalloc
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import mlxtend
import numpy as np
import pandas as pd
import psutil
import sklearn
from mlxtend.frequent_patterns import apriori, association_rules, fpgrowth
from mlxtend.preprocessing import TransactionEncoder
from sklearn.compose import TransformedTargetRegressor
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVR
from sklearn.tree import DecisionTreeRegressor

from apriori_engine import count_apriori_candidates
from dataset_processor import parse_transactions
from feature_extractor import extract_features

BASE_DIR = Path(__file__).resolve().parent
PROJECT_DIR = BASE_DIR.parent
DATA_DIR = BASE_DIR / "data"
PAPER_DS_DIR = DATA_DIR / "paper_datasets"
SYNTH_DS_DIR = DATA_DIR / "benchmark_datasets"
MODELS_DIR = BASE_DIR / "models"
PAPER_DIR = PROJECT_DIR / "paper"

PAPER_CSV = DATA_DIR / "paper_experiments.csv"
SUMMARY_JSON = PAPER_DIR / "results_summary.json"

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
    "Gradient Boosting Regressor",
    "SVR (RBF)",
]

MODEL_SLUGS = {
    "Linear Regression": "linear_regression",
    "Decision Tree Regressor": "decision_tree",
    "Random Forest Regressor": "random_forest",
    "Gradient Boosting Regressor": "gradient_boosting",
    "SVR (RBF)": "svr_rbf",
}


def dataset_family(stem: str) -> str:
    """Group subsamples of the same source dataset together to prevent data leakage."""
    if stem.startswith("real_01_groceries"):
        return "real_groceries"
    if stem.startswith("real_02_market_basket"):
        return "real_market_basket"
    if stem.startswith("real_03_supermarket_classic"):
        return "real_supermarket_classic"
    if stem.startswith("real_04_online_retail_france"):
        return "real_or_france"
    if stem.startswith("real_05_online_retail_germany"):
        return "real_or_germany"
    if stem.startswith("real_06_online_retail_eire"):
        return "real_or_eire"
    if stem.startswith("real_07_online_retail_uk"):
        return "real_or_uk"
    if stem.startswith("real_08_mushroom"):
        return "real_mushroom"
    return stem


def choose_support_grid(stem: str, density: float) -> list[float]:
    if "groceries" in stem:
        return [0.015, 0.02, 0.03, 0.05, 0.08, 0.12]
    if "market_basket" in stem:
        return [0.015, 0.02, 0.03, 0.05, 0.08, 0.12]
    if "online_retail_uk" in stem:
        return [0.02, 0.03, 0.04, 0.06, 0.09, 0.14]
    if "online_retail" in stem:
        return [0.04, 0.06, 0.08, 0.11, 0.15, 0.20]
    if "mushroom" in stem:
        return [0.35, 0.42, 0.50, 0.60, 0.70, 0.80]
    if "supermarket_classic" in stem:
        return [0.10, 0.14, 0.18, 0.24, 0.30, 0.38]
    if density > 0.26:
        return [0.12, 0.16, 0.22, 0.28, 0.36]
    if density > 0.17:
        return [0.07, 0.11, 0.16, 0.22, 0.30]
    return [0.04, 0.07, 0.11, 0.16, 0.24]


def measure_algo(fn, encoded_df: pd.DataFrame, min_sup: float, min_conf: float, repeats: int = 3):
    runtimes = []
    peaks = []
    freq_df = None
    rules_count = 0
    for _ in range(repeats):
        gc.collect()
        tracemalloc.start()
        t0 = time.perf_counter()
        freq_df = fn(encoded_df, min_support=min_sup, use_colnames=True, max_len=5)
        rules_count = 0
        if not freq_df.empty and len(freq_df) >= 2:
            try:
                rdf = association_rules(freq_df, metric="confidence", min_threshold=min_conf, num_itemsets=len(freq_df))
            except TypeError:
                rdf = association_rules(freq_df, metric="confidence", min_threshold=min_conf)
            rules_count = int(len(rdf))
        t1 = time.perf_counter()
        _, peak_b = tracemalloc.get_traced_memory()
        tracemalloc.stop()
        runtimes.append((t1 - t0) * 1000.0)
        peaks.append(peak_b / (1024.0 * 1024.0))

    return {
        "median_ms": round(float(statistics.median(runtimes)), 4),
        "std_ms": round(float(statistics.pstdev(runtimes)), 4),
        "median_peak_mb": round(float(statistics.median(peaks)), 6),
        "freq_df": freq_df,
        "frequent_itemsets": int(len(freq_df)) if freq_df is not None else 0,
        "total_rules": rules_count,
    }


def _safe_expm1(x: np.ndarray) -> np.ndarray:
    return np.maximum(0.0, np.expm1(np.clip(x, -10.0, 20.0)))


def build_estimator(model_name: str, random_state: int = 42) -> TransformedTargetRegressor:
    if model_name == "Linear Regression":
        reg = Pipeline([("scaler", StandardScaler()), ("model", LinearRegression())])
    elif model_name == "Decision Tree Regressor":
        reg = DecisionTreeRegressor(max_depth=8, min_samples_leaf=3, random_state=random_state)
    elif model_name == "Random Forest Regressor":
        reg = RandomForestRegressor(n_estimators=200, max_depth=14, min_samples_leaf=2, random_state=random_state, n_jobs=-1)
    elif model_name == "Gradient Boosting Regressor":
        reg = GradientBoostingRegressor(n_estimators=180, learning_rate=0.06, max_depth=4, min_samples_leaf=3, random_state=random_state)
    elif model_name == "SVR (RBF)":
        reg = Pipeline([("scaler", StandardScaler()), ("model", SVR(C=10.0, epsilon=0.1, kernel="rbf"))])
    else:
        raise ValueError(f"Unknown model: {model_name}")

    return TransformedTargetRegressor(
        regressor=reg,
        func=np.log1p,
        inverse_func=_safe_expm1,
        check_inverse=False,
    )


def compute_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(math.sqrt(mean_squared_error(y_true, y_pred)))
    r2 = float(r2_score(y_true, y_pred)) if len(y_true) >= 2 and np.var(y_true) > 0 else 0.0
    # Safe MAPE only over rows where actual > 0
    mask = y_true > 1e-12
    mape = float(np.mean(np.abs(y_true[mask] - y_pred[mask]) / y_true[mask]) * 100.0) if np.any(mask) else 0.0
    med_ape = float(np.median(np.abs(y_true[mask] - y_pred[mask]) / y_true[mask]) * 100.0) if np.any(mask) else 0.0
    return {
        "mae": round(mae, 4),
        "rmse": round(rmse, 4),
        "r2": round(r2, 4),
        "mape_pct": round(mape, 2),
        "median_ape_pct": round(med_ape, 2),
    }


def extract_importance(fitted_ttr: TransformedTargetRegressor, model_name: str) -> list[dict[str, Any]]:
    inner = fitted_ttr.regressor_
    if model_name in ("Random Forest Regressor", "Gradient Boosting Regressor", "Decision Tree Regressor"):
        raw = np.array(inner.feature_importances_, dtype=float)
    elif model_name == "Linear Regression":
        raw = np.abs(inner.named_steps["model"].coef_)
    else:
        return []
    total = float(raw.sum()) or 1.0
    scores = raw / total
    items = [{"feature": f, "importance": round(float(s), 4)} for f, s in zip(FEATURE_COLUMNS, scores)]
    items.sort(key=lambda d: d["importance"], reverse=True)
    return items


def run_collection() -> pd.DataFrame:
    real_files = sorted(PAPER_DS_DIR.glob("*.csv"))
    synth_files = sorted(SYNTH_DS_DIR.glob("*.csv"))
    all_files = [("real", p) for p in real_files] + [("synthetic", p) for p in synth_files]
    print(f"Running 3-repeat Apriori + FP-Growth benchmarks across {len(real_files)} real + {len(synth_files)} synthetic = {len(all_files)} datasets...")

    rows = []
    t_all = time.perf_counter()

    for idx, (source, path) in enumerate(all_files, 1):
        parsed = parse_transactions(path)
        txs = parsed["transactions"]
        feats = extract_features(txs, missing_values=parsed["missing_values"])
        fam = dataset_family(path.stem)
        sup_grid = choose_support_grid(path.stem, feats["density"])

        te = TransactionEncoder()
        enc_t0 = time.perf_counter()
        encoded_df = pd.DataFrame(te.fit(txs).transform(txs), columns=te.columns_)
        enc_ms = round((time.perf_counter() - enc_t0) * 1000.0, 4)

        print(f"[{idx:02d}/{len(all_files):02d}] ({source:9s}) {path.stem:34s} | N={feats['total_transactions']:5d} M={feats['unique_items']:3d} d={feats['density']:.4f} | grid={sup_grid}")

        for s_idx, min_sup in enumerate(sup_grid):
            min_conf = [0.30, 0.45, 0.60][(idx + s_idx) % 3]
            if "groceries" in path.stem or "market_basket" in path.stem or "online_retail" in path.stem:
                min_conf = [0.25, 0.35, 0.45][(idx + s_idx) % 3]

            ap = measure_algo(apriori, encoded_df, min_sup, min_conf, repeats=3)
            fp = measure_algo(fpgrowth, encoded_df, min_sup, min_conf, repeats=3)
            cand_count, is_exact = count_apriori_candidates(ap["freq_df"], unique_items=feats["unique_items"], max_level_size_for_exact=2000)
            max_k = int(ap["freq_df"]["itemsets"].apply(len).max()) if ap["freq_df"] is not None and not ap["freq_df"].empty else 0

            speedup = round(ap["median_ms"] / fp["median_ms"], 3) if fp["median_ms"] > 0 else 1.0

            rows.append({
                "dataset_name": path.stem,
                "dataset_family": fam,
                "source": source,
                "total_transactions": feats["total_transactions"],
                "unique_items": feats["unique_items"],
                "avg_transaction_length": feats["avg_transaction_length"],
                "max_transaction_length": feats["max_transaction_length"],
                "density": feats["density"],
                "min_support": min_sup,
                "min_confidence": min_conf,
                "encoding_ms": enc_ms,
                "runtime_ms": ap["median_ms"],
                "runtime_std_ms": ap["std_ms"],
                "memory_peak_mb": ap["median_peak_mb"],
                "candidate_itemsets": cand_count,
                "is_exact_candidates": int(is_exact),
                "frequent_itemsets": ap["frequent_itemsets"],
                "total_rules": ap["total_rules"],
                "max_itemset_length": max_k,
                "fpgrowth_runtime_ms": fp["median_ms"],
                "fpgrowth_std_ms": fp["std_ms"],
                "fpgrowth_memory_peak_mb": fp["median_peak_mb"],
                "fpgrowth_speedup_vs_apriori": speedup,
            })

    df = pd.DataFrame(rows)
    df.to_csv(PAPER_CSV, index=False)
    elapsed = time.perf_counter() - t_all
    print(f"\nSaved {len(df)} 3-repeat benchmark configs in {elapsed:.1f}s -> {PAPER_CSV}")
    return df


def evaluate_and_save(df: pd.DataFrame) -> dict[str, Any]:
    PAPER_DIR.mkdir(parents=True, exist_ok=True)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)

    X = df[FEATURE_COLUMNS].astype(float).to_numpy()
    groups = df["dataset_family"].to_numpy()
    gkf = GroupKFold(n_splits=5)

    cv_results: list[dict[str, Any]] = []
    oof_predictions: dict[str, dict[str, list[float]]] = {m: {} for m in MODEL_NAMES}

    for target in TARGET_COLUMNS:
        y = df[target].astype(float).clip(lower=0.0).to_numpy()
        for m_name in MODEL_NAMES:
            oof = np.zeros(len(df), dtype=float)
            for tr_idx, te_idx in gkf.split(X, y, groups):
                est = build_estimator(m_name, random_state=42)
                est.fit(X[tr_idx], y[tr_idx])
                oof[te_idx] = est.predict(X[te_idx])
            metrics = compute_metrics(y, oof)
            oof_predictions[m_name][target] = [round(float(v), 6) for v in oof]
            cv_results.append({
                "model_name": m_name,
                "target_name": target,
                **metrics,
            })

    # Real-world Leave-One-Real-Family-Out (LORO) evaluation on runtime_ms & frequent_itemsets
    real_families = sorted(df.loc[df["source"] == "real", "dataset_family"].unique().tolist())
    loro_results: list[dict[str, Any]] = []
    best_model_name = "Gradient Boosting Regressor"
    for fam in real_families:
        te_mask = (df["dataset_family"] == fam).to_numpy()
        tr_mask = ~te_mask
        entry = {"family": fam, "test_rows": int(te_mask.sum()), "avg_density": round(float(df.loc[te_mask, "density"].mean()), 4), "max_n": int(df.loc[te_mask, "total_transactions"].max())}
        for target in ["runtime_ms", "memory_peak_mb", "candidate_itemsets", "frequent_itemsets"]:
            y = df[target].astype(float).clip(lower=0.0).to_numpy()
            est = build_estimator(best_model_name, random_state=42)
            est.fit(X[tr_mask], y[tr_mask])
            preds = est.predict(X[te_mask])
            entry[target] = compute_metrics(y[te_mask], preds)
        loro_results.append(entry)

    # Fit full models for deployment + extract feature importances
    model_version = datetime.now(timezone.utc).strftime("v%Y%m%d_%H%M%S")
    trained_at = datetime.now(timezone.utc).isoformat()
    X_df = df[FEATURE_COLUMNS].astype(float)
    importances_by_target: dict[str, dict[str, list[dict[str, Any]]]] = {}
    app_evaluations = []

    for target in TARGET_COLUMNS:
        y = df[target].astype(float).clip(lower=0.0).to_numpy()
        importances_by_target[target] = {}
        for m_name in MODEL_NAMES:
            est = build_estimator(m_name, random_state=42)
            est.fit(X_df, y)
            imp = extract_importance(est, m_name)
            importances_by_target[target][m_name] = imp
            # Persist all 5 models to models/
            joblib.dump(est, MODELS_DIR / f"{MODEL_SLUGS[m_name]}__{target}.joblib")
            # Record CV metrics in app metadata for the original 3 UI models too
            cv_row = next(r for r in cv_results if r["model_name"] == m_name and r["target_name"] == target)
            if m_name in ("Linear Regression", "Decision Tree Regressor", "Random Forest Regressor"):
                app_evaluations.append({
                    "model_name": m_name,
                    "target_name": target,
                    "mae": cv_row["mae"],
                    "rmse": cv_row["rmse"],
                    "r2_score": cv_row["r2"],
                    "train_samples": int(len(df) * 0.8),
                    "test_samples": int(len(df) - int(len(df) * 0.8)),
                    "dataset_count": int(df["dataset_name"].nunique()),
                    "feature_importance": imp,
                    "model_version": model_version,
                    "trained_at": trained_at,
                })

    # Apriori vs FP-Growth summary stats
    real_df = df[df["source"] == "real"]
    ap_vs_fp = {
        "overall_median_apriori_ms": round(float(df["runtime_ms"].median()), 3),
        "overall_median_fpgrowth_ms": round(float(df["fpgrowth_runtime_ms"].median()), 3),
        "overall_median_speedup": round(float(df["fpgrowth_speedup_vs_apriori"].median()), 3),
        "overall_max_speedup": round(float(df["fpgrowth_speedup_vs_apriori"].max()), 3),
        "fpgrowth_faster_pct": round(float((df["fpgrowth_runtime_ms"] < df["runtime_ms"]).mean() * 100.0), 1),
        "real_only_median_apriori_ms": round(float(real_df["runtime_ms"].median()), 3),
        "real_only_median_fpgrowth_ms": round(float(real_df["fpgrowth_runtime_ms"].median()), 3),
        "real_only_median_speedup": round(float(real_df["fpgrowth_speedup_vs_apriori"].median()), 3),
        "real_only_max_speedup": round(float(real_df["fpgrowth_speedup_vs_apriori"].max()), 3),
        "groceries_full_max_speedup": round(float(df[df["dataset_name"] == "real_01_groceries_full"]["fpgrowth_speedup_vs_apriori"].max()), 3),
        "mushroom_2000_max_speedup": round(float(df[df["dataset_name"] == "real_08_mushroom_dense_2000"]["fpgrowth_speedup_vs_apriori"].max()), 3),
    }

    hardware = {
        "os": platform.platform(),
        "processor": platform.processor() or platform.machine(),
        "cpu_cores_logical": psutil.cpu_count(logical=True),
        "cpu_cores_physical": psutil.cpu_count(logical=False),
        "total_ram_gb": round(psutil.virtual_memory().total / (1024 ** 3), 2),
        "python_version": platform.python_version(),
        "mlxtend_version": mlxtend.__version__,
        "scikit_learn_version": sklearn.__version__,
        "pandas_version": pd.__version__,
        "numpy_version": np.__version__,
    }

    summary = {
        "model_version": model_version,
        "generated_at": trained_at,
        "hardware": hardware,
        "dataset_summary": {
            "total_configs": int(len(df)),
            "total_datasets": int(df["dataset_name"].nunique()),
            "real_datasets": int(real_df["dataset_name"].nunique()),
            "synthetic_datasets": int(df[df["source"] == "synthetic"]["dataset_name"].nunique()),
            "unique_families": int(df["dataset_family"].nunique()),
            "real_families": len(real_families),
            "n_range": [int(df["total_transactions"].min()), int(df["total_transactions"].max())],
            "m_range": [int(df["unique_items"].min()), int(df["unique_items"].max())],
            "density_range": [round(float(df["density"].min()), 5), round(float(df["density"].max()), 5)],
            "support_range": [round(float(df["min_support"].min()), 4), round(float(df["min_support"].max()), 4)],
            "runtime_ms_range": [round(float(df["runtime_ms"].min()), 3), round(float(df["runtime_ms"].max()), 3)],
            "memory_mb_range": [round(float(df["memory_peak_mb"].min()), 5), round(float(df["memory_peak_mb"].max()), 5)],
            "repeats_per_config": 3,
        },
        "cv_strategy": "5-Fold GroupKFold grouped by source dataset family (zero leakage across subsamples)",
        "cv_results": cv_results,
        "loro_model": best_model_name,
        "loro_results": loro_results,
        "feature_importance": importances_by_target,
        "apriori_vs_fpgrowth": ap_vs_fp,
        "oof_predictions": oof_predictions,
    }
    SUMMARY_JSON.write_text(json.dumps(summary, indent=2), encoding="utf-8")

    # Update app metadata JSON cleanly
    app_meta = {
        "model_version": model_version,
        "trained_at": trained_at,
        "total_samples": int(len(df)),
        "train_samples": int(len(df) * 0.8),
        "test_samples": int(len(df) - int(len(df) * 0.8)),
        "dataset_count": int(df["dataset_name"].nunique()),
        "split_strategy": "5-fold family-level GroupKFold (real + synthetic datasets; zero subsample leakage)",
        "feature_columns": FEATURE_COLUMNS,
        "target_columns": TARGET_COLUMNS,
        "target_transform": "log1p / expm1 (non-negative skewed cost targets; metrics evaluated in original units)",
        "feature_ranges": {
            col: {
                "min": round(float(X_df[col].min()), 6),
                "max": round(float(X_df[col].max()), 6),
                "mean": round(float(X_df[col].mean()), 6),
            }
            for col in FEATURE_COLUMNS
        },
        "evaluations": app_evaluations,
    }
    (MODELS_DIR / "model_metadata.json").write_text(json.dumps(app_meta, indent=2), encoding="utf-8")

    # Print crisp tables
    print("\n=== 5-FOLD FAMILY-GROUP CV RESULTS ===")
    for t in TARGET_COLUMNS:
        print(f"\nTarget: {t}")
        for r in [x for x in cv_results if x["target_name"] == t]:
            print(f"  {r['model_name']:28s} | R2={r['r2']:7.4f} | MAE={r['mae']:9.4f} | RMSE={r['rmse']:9.4f} | MedAPE={r['median_ape_pct']:6.2f}%")

    print("\n=== APRIORI VS FP-GROWTH SUMMARY ===")
    print(json.dumps(ap_vs_fp, indent=2))
    print("\n=== LORO REAL-DATASET HOLDOUT (Gradient Boosting Regressor) ===")
    for row in loro_results:
        print(
            f"  {row['family']:26s} (n={row['test_rows']:2d}, d={row['avg_density']:.4f}) | "
            f"RT R2={row['runtime_ms']['r2']:7.3f} MedAPE={row['runtime_ms']['median_ape_pct']:5.1f}% | "
            f"MEM R2={row['memory_peak_mb']['r2']:7.3f} MedAPE={row['memory_peak_mb']['median_ape_pct']:5.1f}% | "
            f"CAND R2={row['candidate_itemsets']['r2']:7.3f} | FREQ R2={row['frequent_itemsets']['r2']:7.3f}"
        )
    return summary


if __name__ == "__main__":
    df_all = run_collection()
    evaluate_and_save(df_all)
