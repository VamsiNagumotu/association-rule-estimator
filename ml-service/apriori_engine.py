"""
Actual Apriori execution engine using mlxtend.
Measures genuine runtime, tracemalloc peak memory, psutil RSS delta,
frequent itemsets, association rules, and exact Apriori candidate itemsets
(following Agrawal & Srikant 1994 F_{k-1} x F_{k-1} join + prune rule).
"""

from __future__ import annotations

import math
from typing import Any

import pandas as pd
from mlxtend.frequent_patterns import apriori, association_rules
from mlxtend.preprocessing import TransactionEncoder

from performance_monitor import measure_execution


def count_apriori_candidates(
    frequent_itemsets_df: pd.DataFrame,
    unique_items: int,
    max_level_size_for_exact: int = 2000,
) -> tuple[int, bool]:
    """
    Computes the exact number of candidate itemsets C_k generated and pruned
    across levels k = 1, 2, ... by Apriori given the discovered frequent itemsets L.

    Returns (candidate_count, is_exact).
    """
    if unique_items <= 0:
        return 0, True

    total_candidates = int(unique_items)  # C_1 always scans all 1-itemsets
    if frequent_itemsets_df is None or frequent_itemsets_df.empty:
        return total_candidates, True

    levels: dict[int, set[tuple[str, ...]]] = {}
    for iset in frequent_itemsets_df["itemsets"]:
        tup = tuple(sorted(str(x) for x in iset))
        levels.setdefault(len(tup), set()).add(tup)

    max_k = max(levels.keys()) if levels else 0
    is_exact = True

    for k in range(1, max_k + 1):
        fk = sorted(levels.get(k, set()))
        n_fk = len(fk)
        if n_fk < 2:
            break
        if n_fk > max_level_size_for_exact:
            # Avoid O(n^2) memory blowup on extreme low-support runs; label as lower-bound estimate
            is_exact = False
            # Count actual frequent (k+1)-itemsets as strict lower bound
            total_candidates += len(levels.get(k + 1, set()))
            break

        fk_set = set(fk)
        # Prefix-based join (exact Agrawal & Srikant F_{k-1} x F_{k-1} for level k+1)
        by_prefix: dict[tuple[str, ...], list[str]] = {}
        for itemset in fk:
            prefix = itemset[:-1]
            by_prefix.setdefault(prefix, []).append(itemset[-1])

        ck_next = 0
        for prefix, tails in by_prefix.items():
            m = len(tails)
            if m < 2:
                continue
            for i in range(m):
                for j in range(i + 1, m):
                    cand = prefix + (tails[i], tails[j])
                    # Apriori prune step: all k-subsets must be in F_k
                    if k == 1:
                        ck_next += 1
                    else:
                        valid = True
                        for drop_idx in range(len(cand)):
                            sub = cand[:drop_idx] + cand[drop_idx + 1:]
                            if sub not in fk_set:
                                valid = False
                                break
                        if valid:
                            ck_next += 1
        total_candidates += ck_next

    return int(total_candidates), is_exact


def _safe_float(value: Any, default: float = 0.0) -> float | None:
    try:
        f = float(value)
        if math.isnan(f):
            return default
        if math.isinf(f):
            return None
        return round(f, 6)
    except (TypeError, ValueError):
        return default


def execute_apriori(
    transactions: list[list[str]],
    min_support: float,
    min_confidence: float,
    max_rules: int = 500,
    max_len: int | None = 5,
    include_rules: bool = True,
) -> dict[str, Any]:
    """
    Executes mlxtend Apriori and association_rules on the given transactions.
    """
    if not transactions:
        raise ValueError("Transaction list is empty.")
    if not (0.001 <= min_support <= 1.0):
        raise ValueError("min_support must be between 0.001 and 1.0.")
    if not (0.01 <= min_confidence <= 1.0):
        raise ValueError("min_confidence must be between 0.01 and 1.0.")

    # Phase 1: One-hot encoding measured separately for transparency
    with measure_execution() as enc_meas:
        te = TransactionEncoder()
        encoded_ary = te.fit(transactions).transform(transactions)
        encoded_df = pd.DataFrame(encoded_ary, columns=te.columns_)

    unique_items = len(te.columns_)

    # Phase 2: Actual Apriori + Association Rules execution
    with measure_execution() as algo_meas:
        freq_df = apriori(
            encoded_df,
            min_support=min_support,
            use_colnames=True,
            max_len=max_len,
            low_memory=False,
        )
        rules_df = pd.DataFrame()
        if include_rules and not freq_df.empty and len(freq_df) >= 2:
            try:
                rules_df = association_rules(
                    freq_df,
                    metric="confidence",
                    min_threshold=min_confidence,
                    num_itemsets=len(freq_df),
                )
            except TypeError:
                rules_df = association_rules(
                    freq_df,
                    metric="confidence",
                    min_threshold=min_confidence,
                )

    actual_frequent_itemsets = int(len(freq_df))
    max_itemset_length = (
        int(freq_df["itemsets"].apply(len).max()) if not freq_df.empty else 0
    )

    actual_candidates, is_exact_candidates = count_apriori_candidates(
        freq_df, unique_items=unique_items
    )

    rules_list: list[dict[str, Any]] = []
    total_rules = int(len(rules_df)) if not rules_df.empty else 0
    if not rules_df.empty:
        rules_sorted = rules_df.sort_values(
            by=["lift", "confidence", "support"], ascending=[False, False, False]
        ).head(max_rules)
        for _, row in rules_sorted.iterrows():
            ant = ", ".join(sorted(str(x) for x in row["antecedents"]))
            con = ", ".join(sorted(str(x) for x in row["consequents"]))
            rules_list.append(
                {
                    "antecedents": ant,
                    "consequents": con,
                    "support": _safe_float(row.get("support"), 0.0),
                    "confidence": _safe_float(row.get("confidence"), 0.0),
                    "lift": _safe_float(row.get("lift"), 0.0),
                    "leverage": _safe_float(row.get("leverage"), 0.0),
                    "conviction": _safe_float(row.get("conviction"), None),
                }
            )

    frequent_preview = []
    if not freq_df.empty:
        top_freq = freq_df.sort_values(by="support", ascending=False).head(30)
        for _, row in top_freq.iterrows():
            frequent_preview.append(
                {
                    "itemset": ", ".join(sorted(str(x) for x in row["itemsets"])),
                    "length": int(len(row["itemsets"])),
                    "support": _safe_float(row["support"], 0.0),
                }
            )

    notes = [
        "Executed genuine mlxtend.frequent_patterns.apriori algorithm.",
        f"Runtime measured with time.perf_counter() ({algo_meas.runtime_ms:.3f} ms Apriori+rules; {enc_meas.runtime_ms:.3f} ms one-hot encoding).",
        f"Peak memory measured with tracemalloc ({algo_meas.memory_peak_mb:.4f} MB); process RSS delta with psutil ({algo_meas.memory_delta_mb:.4f} MB).",
    ]
    if is_exact_candidates:
        notes.append(
            f"Candidate itemsets ({actual_candidates}) counted via exact Agrawal & Srikant prefix join+prune from discovered frequent itemsets."
        )
    else:
        notes.append(
            f"Candidate itemsets ({actual_candidates}) reported as conservative lower bound due to large level size (>2000 frequent itemsets)."
        )
    if max_len is not None:
        notes.append(f"Maximum itemset length capped at {max_len} for safe interactive execution.")

    return {
        "actual_runtime_ms": algo_meas.runtime_ms,
        "encoding_runtime_ms": enc_meas.runtime_ms,
        "actual_memory_peak_mb": algo_meas.memory_peak_mb,
        "actual_memory_delta_mb": algo_meas.memory_delta_mb,
        "actual_candidates": actual_candidates,
        "is_exact_candidates": is_exact_candidates,
        "actual_frequent_itemsets": actual_frequent_itemsets,
        "total_rules": total_rules,
        "max_itemset_length": max_itemset_length,
        "rules": rules_list,
        "frequent_preview": frequent_preview,
        "hardware_info": algo_meas.hardware,
        "measurement_notes": " ".join(notes),
    }
