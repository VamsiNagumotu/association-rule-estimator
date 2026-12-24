"""
Reproducible benchmark collector.
Runs GENUINE Apriori experiments across all 18 diverse transactional benchmark datasets
and multiple (min_support, min_confidence) configurations, logging real measured runtime,
memory, candidate itemsets, and frequent itemsets into data/training_experiments.csv.
"""

from __future__ import annotations

import csv
import time
from pathlib import Path

from apriori_engine import execute_apriori
from dataset_processor import parse_transactions
from feature_extractor import extract_features
from model_trainer import DATA_DIR, TRAINING_CSV, train_all_models

BENCHMARK_DIR = DATA_DIR / "benchmark_datasets"

# Controlled configuration grid covering sparse-to-dense support regimes
SUPPORT_GRID = [0.06, 0.10, 0.14, 0.18, 0.24, 0.30, 0.38]
CONFIDENCE_GRID = [0.40, 0.60, 0.80]


def collect_benchmarks(output_csv: Path = TRAINING_CSV) -> int:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    datasets = sorted(BENCHMARK_DIR.glob("*.csv"))
    if not datasets:
        raise FileNotFoundError(
            f"No benchmark datasets found in {BENCHMARK_DIR}. Run sample-datasets/generate_datasets.py first."
        )

    fieldnames = [
        "dataset_name",
        "total_transactions",
        "unique_items",
        "avg_transaction_length",
        "max_transaction_length",
        "density",
        "min_support",
        "min_confidence",
        "runtime_ms",
        "encoding_runtime_ms",
        "memory_peak_mb",
        "memory_delta_mb",
        "candidate_itemsets",
        "frequent_itemsets",
        "total_rules",
        "max_itemset_length",
    ]

    rows = []
    t_start = time.perf_counter()

    for ds_idx, ds_path in enumerate(datasets, start=1):
        parsed = parse_transactions(ds_path)
        txs = parsed["transactions"]
        feats = extract_features(txs, missing_values=parsed["missing_values"])
        print(
            f"[{ds_idx:02d}/{len(datasets):02d}] {ds_path.stem}: "
            f"N={feats['total_transactions']}, M={feats['unique_items']}, "
            f"avg_len={feats['avg_transaction_length']:.2f}, density={feats['density']:.4f}"
        )

        # Pick 6 well-spread (min_support, min_confidence) pairs per dataset
        # (denser datasets use slightly higher min_support to avoid exponential blowup)
        if feats["density"] > 0.26:
            sup_list = [0.10, 0.14, 0.18, 0.24, 0.30, 0.38]
        elif feats["density"] > 0.17:
            sup_list = [0.06, 0.10, 0.14, 0.18, 0.24, 0.30]
        else:
            sup_list = [0.04, 0.06, 0.09, 0.12, 0.16, 0.22]

        for s_idx, min_sup in enumerate(sup_list):
            min_conf = CONFIDENCE_GRID[(ds_idx + s_idx) % len(CONFIDENCE_GRID)]
            try:
                res = execute_apriori(
                    txs,
                    min_support=min_sup,
                    min_confidence=min_conf,
                    max_rules=200,
                    max_len=5,
                    include_rules=True,
                )
            except Exception as exc:
                print(f"   Skipped sup={min_sup}, conf={min_conf}: {exc}")
                continue

            rows.append(
                {
                    "dataset_name": ds_path.stem,
                    "total_transactions": feats["total_transactions"],
                    "unique_items": feats["unique_items"],
                    "avg_transaction_length": feats["avg_transaction_length"],
                    "max_transaction_length": feats["max_transaction_length"],
                    "density": feats["density"],
                    "min_support": min_sup,
                    "min_confidence": min_conf,
                    "runtime_ms": res["actual_runtime_ms"],
                    "encoding_runtime_ms": res["encoding_runtime_ms"],
                    "memory_peak_mb": res["actual_memory_peak_mb"],
                    "memory_delta_mb": res["actual_memory_delta_mb"],
                    "candidate_itemsets": res["actual_candidates"],
                    "frequent_itemsets": res["actual_frequent_itemsets"],
                    "total_rules": res["total_rules"],
                    "max_itemset_length": res["max_itemset_length"],
                }
            )

    with output_csv.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)

    elapsed = time.perf_counter() - t_start
    print(f"\nCollected {len(rows)} genuine Apriori experiment records in {elapsed:.1f}s -> {output_csv}")
    return len(rows)


if __name__ == "__main__":
    count = collect_benchmarks()
    if count >= 15:
        print("\nTraining Linear Regression, Decision Tree, and Random Forest models...")
        meta = train_all_models()
        print(f"Model version: {meta['model_version']}")
        print(f"Split: {meta['split_strategy']} (train={meta['train_samples']}, test={meta['test_samples']})")
        for ev in meta["evaluations"]:
            print(
                f"  {ev['model_name']:24s} | {ev['target_name']:18s} | "
                f"R2={ev['r2_score']:7.4f} | MAE={ev['mae']:10.4f} | RMSE={ev['rmse']:10.4f}"
            )
