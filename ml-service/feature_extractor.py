"""
Feature extraction and statistical characterization module for transactional datasets.

Exact transaction density formula:
    Density = Total Item Occurrences / (Total Transactions * Unique Items)
"""

from __future__ import annotations

from collections import Counter
from typing import Any

import numpy as np


def extract_features(
    transactions: list[list[str]],
    missing_values: int = 0,
    top_n_items: int = 25,
) -> dict[str, Any]:
    if not transactions:
        raise ValueError("Cannot extract features from an empty transaction list.")

    # Ensure items within each transaction are unique (standard basket representation)
    normalized = [sorted(set(tx)) for tx in transactions if tx]
    total_transactions = len(normalized)

    lengths = np.array([len(tx) for tx in normalized], dtype=float)
    total_item_occurrences = int(lengths.sum())

    item_counts: Counter[str] = Counter()
    tx_signatures: Counter[tuple[str, ...]] = Counter()
    for tx in normalized:
        item_counts.update(tx)
        tx_signatures[tuple(tx)] += 1

    unique_items = len(item_counts)
    duplicate_transactions = int(sum(count - 1 for count in tx_signatures.values() if count > 1))

    denom = total_transactions * unique_items
    density = float(total_item_occurrences / denom) if denom > 0 else 0.0

    avg_length = float(np.mean(lengths))
    min_length = int(np.min(lengths))
    max_length = int(np.max(lengths))
    std_length = float(np.std(lengths))

    # Top item frequency distribution
    item_frequency = [
        {
            "item": item,
            "count": int(count),
            "support": round(float(count / total_transactions), 6),
        }
        for item, count in item_counts.most_common(top_n_items)
    ]

    # Transaction length histogram
    len_counts: Counter[int] = Counter(int(x) for x in lengths.tolist())
    length_distribution = [
        {"length": length, "count": int(len_counts[length])}
        for length in sorted(len_counts.keys())
    ]

    return {
        "total_transactions": int(total_transactions),
        "unique_items": int(unique_items),
        "total_item_occurrences": int(total_item_occurrences),
        "avg_transaction_length": round(avg_length, 4),
        "min_transaction_length": min_length,
        "max_transaction_length": max_length,
        "std_transaction_length": round(std_length, 4),
        "density": round(density, 6),
        "missing_values": int(missing_values),
        "duplicate_transactions": duplicate_transactions,
        "item_frequency": item_frequency,
        "length_distribution": length_distribution,
    }


def build_model_feature_vector(features: dict[str, Any], min_support: float, min_confidence: float) -> dict[str, float]:
    """Build the exact 7-feature dictionary expected by all ML regression models."""
    return {
        "total_transactions": float(features["total_transactions"]),
        "unique_items": float(features["unique_items"]),
        "avg_transaction_length": float(features["avg_transaction_length"]),
        "max_transaction_length": float(features["max_transaction_length"]),
        "density": float(features["density"]),
        "min_support": float(min_support),
        "min_confidence": float(min_confidence),
    }
