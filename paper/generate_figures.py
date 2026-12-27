"""
Generates 5 publication-quality 300 DPI IEEE-style figures directly from
genuine benchmark measurements in:
  - ml-service/data/paper_experiments.csv
  - paper/results_summary.json
"""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

PROJECT_DIR = Path(__file__).resolve().parent.parent
CSV_PATH = PROJECT_DIR / "ml-service" / "data" / "paper_experiments.csv"
SUMMARY_PATH = PROJECT_DIR / "paper" / "results_summary.json"
FIG_DIR = PROJECT_DIR / "paper" / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)

# Clean IEEE-friendly typography and colorblind-safe palette
plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 9.5,
    "axes.titlesize": 10.5,
    "axes.titleweight": "bold",
    "axes.labelsize": 9.5,
    "axes.edgecolor": "#334155",
    "axes.linewidth": 0.8,
    "grid.color": "#CBD5E1",
    "grid.linestyle": "--",
    "grid.linewidth": 0.6,
    "grid.alpha": 0.75,
    "savefig.dpi": 300,
    "savefig.bbox": "tight",
})

PALETTE = {
    "Linear Regression": "#64748B",
    "Decision Tree Regressor": "#D97706",
    "Random Forest Regressor": "#2563EB",
    "Gradient Boosting Regressor": "#0D9488",
    "SVR (RBF)": "#7C3AED",
}

TARGET_TITLES = {
    "runtime_ms": "Execution Time (ms)",
    "memory_peak_mb": "Peak Heap Memory (MB)",
    "candidate_itemsets": "Candidate Itemsets",
    "frequent_itemsets": "Frequent Itemsets",
}


def fig1_model_comparison_r2(summary: dict):
    cv = pd.DataFrame(summary["cv_results"])
    models = list(PALETTE.keys())
    targets = list(TARGET_TITLES.keys())
    short_labels = ["Runtime\n(ms)", "Peak Memory\n(MB)", "Candidate\nItemsets", "Frequent\nItemsets"]

    fig, ax = plt.subplots(figsize=(8.6, 4.1))
    x = np.arange(len(targets))
    w = 0.16

    for i, m in enumerate(models):
        vals = [float(cv[(cv["model_name"] == m) & (cv["target_name"] == t)]["r2"].values[0]) for t in targets]
        # Clip visually at -0.5 with annotation for readability if a model diverges strongly
        disp = [max(-0.5, v) for v in vals]
        bars = ax.bar(x + (i - 2) * w, disp, width=w, label=m.replace(" Regressor", ""), color=PALETTE[m], edgecolor="white", linewidth=0.5)
        for b, v in zip(bars, vals):
            label_y = max(disp[list(vals).index(v)], 0.0) if v >= 0 else -0.49
            if v < -0.5:
                ax.text(b.get_x() + b.get_width() / 2, -0.47, f"{v:.2f}", ha="center", va="bottom", fontsize=6.2, color="white", rotation=90, fontweight="bold")
            elif v >= 0.05:
                ax.text(b.get_x() + b.get_width() / 2, v + 0.02, f"{v:.2f}", ha="center", va="bottom", fontsize=6.1, rotation=90)

    ax.axhline(0, color="#0F172A", linewidth=0.9)
    ax.set_xticks(x)
    ax.set_xticklabels(short_labels)
    ax.set_ylabel("5-Fold GroupKFold R² Score (original units)")
    min_v = float(cv["r2"].min())
    ax.set_ylim(0 if min_v >= 0 else max(-0.55, min_v - 0.08), 1.02)
    ax.set_title("Model Generalization Comparison Across 4 Cost Targets (Family-Level 5-Fold GroupKFold)")
    ax.grid(axis="y")
    ax.legend(ncol=3, loc="upper center", bbox_to_anchor=(0.5, -0.17), frameon=False, fontsize=8.5)
    fig.savefig(FIG_DIR / "fig1_model_comparison_r2.png")
    plt.close(fig)


def fig2_predicted_vs_actual(df: pd.DataFrame, summary: dict):
    # Choose best overall model by mean R² across the 4 targets
    cv = pd.DataFrame(summary["cv_results"])
    best_model = cv.groupby("model_name")["r2"].mean().idxmax()
    oof = summary["oof_predictions"][best_model]
    is_real = (df["source"] == "real").to_numpy()

    fig, axes = plt.subplots(2, 2, figsize=(8.2, 6.8))
    for ax, (t, title) in zip(axes.flat, TARGET_TITLES.items()):
        y_true = df[t].to_numpy(dtype=float)
        y_pred = np.array(oof[t], dtype=float)
        mask = (y_true > 0) & (y_pred > 0)
        r2_val = float(cv[(cv["model_name"] == best_model) & (cv["target_name"] == t)]["r2"].values[0])
        med_ape = float(cv[(cv["model_name"] == best_model) & (cv["target_name"] == t)]["median_ape_pct"].values[0])

        ax.scatter(y_true[mask & ~is_real], y_pred[mask & ~is_real], s=22, alpha=0.65, color="#64748B", label="Synthetic", edgecolors="none")
        ax.scatter(y_true[mask & is_real], y_pred[mask & is_real], s=28, alpha=0.85, color="#0D9488", marker="^", label="Real-World", edgecolors="none")

        lo = min(y_true[mask].min(), y_pred[mask].min()) * 0.8
        hi = max(y_true[mask].max(), y_pred[mask].max()) * 1.25
        ax.plot([lo, hi], [lo, hi], "k--", linewidth=1.0, label="Ideal (y = x)")
        ax.set_xscale("log")
        ax.set_yscale("log")
        ax.set_xlim(lo, hi)
        ax.set_ylim(lo, hi)
        ax.set_xlabel(f"Actual {title}")
        ax.set_ylabel(f"Predicted {title}")
        ax.set_title(f"{title}\nR² = {r2_val:.3f} | MedAPE = {med_ape:.1f}%")
        ax.grid(True, which="major")

    handles, labels = axes[0, 0].get_legend_handles_labels()
    fig.legend(handles, labels, loc="lower center", ncol=3, frameon=False, bbox_to_anchor=(0.5, -0.02))
    fig.suptitle(f"Out-of-Fold Predicted vs. Actual ({best_model})", fontsize=12, fontweight="bold", y=1.01)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig2_predicted_vs_actual.png")
    plt.close(fig)


def fig3_apriori_vs_fpgrowth(df: pd.DataFrame):
    fig, axes = plt.subplots(1, 2, figsize=(8.8, 3.7))
    panels = [
        ("real_01_groceries_full", "Real Groceries (N = 9,835, M = 169, d = 0.026)"),
        ("real_02_market_basket_full", "Real Market Basket (N = 7,501, M = 119, d = 0.033)"),
    ]
    for ax, (ds_name, title) in zip(axes, panels):
        sub = df[df["dataset_name"] == ds_name].sort_values("min_support")
        if sub.empty:
            continue
        ap_lo = np.minimum(sub["runtime_std_ms"], sub["runtime_ms"])
        fp_lo = np.minimum(sub["fpgrowth_std_ms"], sub["fpgrowth_runtime_ms"])
        ax.errorbar(sub["min_support"], sub["runtime_ms"], yerr=[ap_lo, sub["runtime_std_ms"]], fmt="-o", color="#2563EB", linewidth=2, markersize=5, capsize=3, label="Apriori (median ± std)")
        ax.errorbar(sub["min_support"], sub["fpgrowth_runtime_ms"], yerr=[fp_lo, sub["fpgrowth_std_ms"]], fmt="--s", color="#0D9488", linewidth=2, markersize=5, capsize=3, label="FP-Growth (median ± std)")
        ax.set_ylim(bottom=0)
        ax.set_xlabel("Minimum Support Threshold")
        ax.set_ylabel("Execution Time (ms)")
        ax.set_title(title, fontsize=9.8)
        ax.grid(True)
        ax.legend(frameon=False, fontsize=8)

    fig.suptitle("Apriori vs. FP-Growth Runtime Scaling on Real-World Retail Datasets (3 Repeats)", fontsize=11.5, fontweight="bold", y=1.02)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig3_apriori_vs_fpgrowth.png")
    plt.close(fig)


def fig4_feature_importance(summary: dict):
    cv = pd.DataFrame(summary["cv_results"])
    best_tree = cv[cv["model_name"].isin(["Gradient Boosting Regressor", "Random Forest Regressor"])].groupby("model_name")["r2"].mean().idxmax()

    feat_labels = {
        "total_transactions": "Transactions (N)",
        "unique_items": "Unique Items (M)",
        "avg_transaction_length": "Avg Length",
        "max_transaction_length": "Max Length",
        "density": "Density",
        "min_support": "Min Support",
        "min_confidence": "Min Confidence",
    }

    feats = list(feat_labels.keys())
    matrix = []
    row_labels = []
    for t, title in TARGET_TITLES.items():
        items = summary["feature_importance"][t][best_tree]
        lookup = {d["feature"]: d["importance"] for d in items}
        matrix.append([lookup.get(f, 0.0) for f in feats])
        row_labels.append(title)

    arr = np.array(matrix)
    fig, ax = plt.subplots(figsize=(8.2, 3.3))
    im = ax.imshow(arr, cmap="Blues", aspect="auto", vmin=0, vmax=max(0.45, float(arr.max())))
    ax.set_xticks(np.arange(len(feats)))
    ax.set_xticklabels([feat_labels[f] for f in feats], rotation=20, ha="right")
    ax.set_yticks(np.arange(len(row_labels)))
    ax.set_yticklabels(row_labels)
    for i in range(arr.shape[0]):
        for j in range(arr.shape[1]):
            val = arr[i, j]
            ax.text(j, i, f"{val*100:.1f}%", ha="center", va="center", color="white" if val > arr.max() * 0.52 else "#0F172A", fontsize=8.2, fontweight="bold")
    cbar = fig.colorbar(im, ax=ax, shrink=0.88)
    cbar.set_label("Normalized Importance")
    ax.set_title(f"Feature Importance Matrix Across All 4 Cost Targets ({best_tree})")
    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig4_feature_importance.png")
    plt.close(fig)


def fig5_scaling_vs_n(df: pd.DataFrame):
    fig, ax = plt.subplots(figsize=(7.6, 3.9))
    for ds_prefix, sup, label, color, marker in [
        ("real_01_groceries", 0.02, "Real Groceries (min_sup = 0.02)", "#0D9488", "o"),
        ("real_02_market_basket", 0.02, "Real Market Basket (min_sup = 0.02)", "#2563EB", "s"),
        ("real_01_groceries", 0.05, "Real Groceries (min_sup = 0.05)", "#64748B", "^"),
    ]:
        sub = df[df["dataset_name"].str.startswith(ds_prefix) & (np.isclose(df["min_support"], sup))].sort_values("total_transactions")
        if len(sub) >= 2:
            ax.plot(sub["total_transactions"], sub["runtime_ms"], marker=marker, color=color, linewidth=2, markersize=6, label=label)

    ax.set_xlabel("Number of Transactions (N)")
    ax.set_ylabel("Apriori Median Runtime (ms)")
    ax.set_title("Empirical Apriori Runtime Scaling on Real-World Dataset Subsamples")
    ax.grid(True)
    ax.legend(frameon=False, fontsize=8.5)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig5_scaling_vs_n.png")
    plt.close(fig)


def main():
    df = pd.read_csv(CSV_PATH)
    summary = json.loads(SUMMARY_PATH.read_text(encoding="utf-8"))
    fig1_model_comparison_r2(summary)
    fig2_predicted_vs_actual(df, summary)
    fig3_apriori_vs_fpgrowth(df)
    fig4_feature_importance(summary)
    fig5_scaling_vs_n(df)
    print(f"Generated 5 publication-grade 300 DPI figures in {FIG_DIR}")


if __name__ == "__main__":
    main()
