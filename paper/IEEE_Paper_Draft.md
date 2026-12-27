# Scalable Association-Rule Mining Estimator with Apriori Baseline

**Nagumotu Vamsi Krishna**  
Department of Computer Science and Engineering  
KL University  
*Email:* `2300030922@kluniversity.in`

---

## Abstract

Association rule mining (ARM) is a foundational data-mining task in retail analytics, recommender systems, and market-basket discovery, yet selecting an appropriate minimum support threshold remains a trial-and-error process. Traditional mining workflows execute algorithms such as Apriori first and observe execution time, memory footprint, and combinatorial explosion only afterward, risking wasted computation and out-of-memory failures on large or dense transactional datasets. This paper presents **AprioriSense**, an end-to-end, full-stack cost-estimation framework that introduces a strictly pre-execution machine-learning (ML) prediction stage before invoking the Apriori algorithm: *Dataset Characterization → ML Cost Estimation → Apriori Execution → Estimated vs. Actual Validation*. Using seven lightweight statistical and threshold features—including exact transaction density—we train five regression models (`Linear Regression`, `Decision Tree Regressor`, `Random Forest Regressor`, `Gradient Boosting Regressor`, and `SVR (RBF)`) with `log1p`/`expm1` target transformations to jointly estimate execution time, peak heap memory, candidate itemsets, and frequent itemsets. Experiments are conducted across **33 datasets** (**15 real-world transactional datasets** derived from Groceries, Market Basket Optimisation, UCI Online Retail, Classic Supermarket, and UCI Mushroom, plus **18 controlled synthetic benchmarks**), spanning `N ∈ [100, 9,835]` transactions, `M ∈ [12, 169]` unique items, and density `d ∈ [0.0261, 0.3481]` (**180 configurations**, **3 repeats each**). Under strict **5-fold family-level GroupKFold cross-validation** (preventing leakage between subsamples of the same source dataset), Gradient Boosting Regressor achieves the best overall performance across all four targets: runtime `R² = 0.5364` (`MedAPE = 16.52%`), peak heap memory `R² = 0.6029` (`MedAPE = 34.08%`), candidate itemsets `R² = 0.8258` (`MedAPE = 22.82%`), and frequent itemsets `R² = 0.7159` (`MedAPE = 20.11%`). On completely unseen **real-world holdout datasets**, Leave-One-Real-Family-Out evaluation achieves `R² = 0.827` (`MedAPE = 13.3%`) on Groceries (`N = 9,835`) and `R² = 0.955` (`MedAPE = 9.9%`) on Market Basket Optimisation (`N = 7,501`), while transparently documenting failure modes on structurally distinct dense categorical data (UCI Mushroom). Finally, a head-to-head benchmark inside Python's `mlxtend 0.25.0` reveals a notable practical finding: vectorized NumPy-based Apriori outperformed object-tree FP-Growth on **100%** of tested configurations (overall median `22.26 ms` vs. `108.82 ms`).

**Keywords:** Association Rule Mining, Apriori Algorithm, FP-Growth, Computational Cost Estimation, Machine Learning Regression, Market Basket Analysis, Performance Prediction.

---

## I. Introduction

Association rule mining, formalized by Agrawal, Imielinski, and Swami [1], discovers co-occurrence patterns of the form $X \Rightarrow Y$ in transactional databases. Apriori [2] remains the most widely taught and deployed baseline due to its clear anti-monotone pruning property: any superset of an infrequent itemset must itself be infrequent. Despite its conceptual simplicity, Apriori exhibits sharply nonlinear runtime and memory scaling when the minimum support threshold $\sigma_{\min}$ is lowered on wide or dense datasets, where candidate generation explodes combinatorially.

In practice, analysts repeatedly run Apriori under guessed thresholds without knowing beforehand whether a job will finish in milliseconds or exhaust available memory. Existing systems report execution time, peak memory, and discovered itemsets **only after execution finishes**.

To address this gap, we design and implement **AprioriSense**, an interactive full-stack research platform that decouples cost prediction from mining execution. Our primary contributions are:

1. **Strict Pre-Execution Estimation Pipeline:** A multi-service architecture (React + Spring Boot + FastAPI + MySQL) where ML inference executes strictly *before* Apriori is invoked, guaranteeing zero silent execution or data leakage.
2. **Multi-Target Regression Benchmark with Leakage Prevention:** Evaluation of five regressors across four computational cost targets (execution time, peak heap memory, candidate itemsets, frequent itemsets) using **family-level 5-fold GroupKFold** and **Leave-One-Real-Family-Out (LORO)** validation across both real-world and synthetic datasets.
3. **Exact Candidate Instrumentation & Transparent Error Accounting:** Implementation of Agrawal & Srikant prefix-join/subset-prune candidate counting alongside `mlxtend` execution, `time.perf_counter()` median-of-three timing, `tracemalloc` heap profiling, and zero-safe percentage error reporting.
4. **Empirical Apriori vs. FP-Growth Implementation Analysis:** Direct comparison against `mlxtend.frequent_patterns.fpgrowth` [3] highlighting how library-level data-structure choices affect real runtime crossover on medium-scale transactional datasets.

---

## II. Related Work

Agrawal and Srikant [2] introduced Apriori with level-wise candidate generation and pruning, establishing the baseline computational model used in this study. To eliminate explicit candidate generation, Han, Pei, and Yin [3] proposed FP-Growth, compressing transactions into a prefix tree (FP-tree) for recursive pattern mining. While FP-Growth reduces database scans theoretically, empirical performance in high-level runtimes depends strongly on implementation vectorization versus recursive object overhead.

In performance prediction for data mining, Luo [4] articulated the value of execution cost estimation and progress indication for long-running machine-learning and data-mining jobs—including Apriori—to improve usability, planning, and automated threshold adjustment. Our work operationalizes this vision specifically for interactive ARM workflows using supervised tabular regression—Random Forests (Breiman [5]), Gradient Boosting Machines (Friedman [6]), and Support Vector Regression (Smola & Schölkopf [7])—implemented in `scikit-learn` [8] and paired with `mlxtend` [9].

For empirical evaluation, we draw on widely cited benchmark sources: the *Groceries* retail transaction dataset described in `arules` (Hahsler, Grün, and Hornik [10]) and the *Online Retail* dataset (Chen, Sain, and Guo [11]), supplemented by controlled synthetic basket benchmarks and the UCI Mushroom dataset.

---

## III. Methodology & System Architecture

### A. Four-Stage Research Pipeline

The system enforces a strict four-stage workflow:

1. **Stage 1 — Dataset Characterization:** Uploaded CSV files are automatically validated and parsed across four transactional formats: (i) Format 1 (`TransactionID,Items`), (ii) Format 2a (wide item columns with automatic numeric count-column stripping), (iii) Format 2b (binary 0/1 matrix), and (iv) Format 2c (long `TransactionID,Item` logs).
2. **Stage 2 — ML Cost Estimation (Pre-Execution):** Seven features are passed to persisted regression pipelines to estimate all four cost targets *without executing Apriori*. Out-of-range inputs trigger an explicit extrapolation warning.
3. **Stage 3 — Genuine Apriori Execution:** Upon user confirmation, `mlxtend.frequent_patterns.apriori` and `association_rules` execute on the one-hot encoded matrix (`max_len = 5`).
4. **Stage 4 — Estimated vs. Actual Validation:** Predictions and actual measurements are persisted in separate relational tables (`model_predictions` vs. `apriori_results`) and evaluated using zero-safe percentage error.

### B. Mathematical Formulation

Given a transactional database $D = \{T_1, T_2, \dots, T_N\}$ over unique item universe $I$ with $|I| = M$, **transaction density** $d$ is defined as:

$$d = \frac{\sum_{i=1}^{N} |T_i|}{N \times M}$$

Each experiment yields a **7-dimensional feature vector**:

$$\mathbf{x} = [N,\; M,\; \bar{L},\; L_{\max},\; d,\; \sigma_{\min},\; c_{\min}]$$

where $\bar{L}$ is average transaction length, $L_{\max}$ is maximum transaction length, $\sigma_{\min}$ is minimum support, and $c_{\min}$ is minimum confidence.

Because all four cost targets $y \ge 0$ (runtime in ms, peak Python heap memory in MB, candidate itemsets, and frequent itemsets) are heavily right-skewed across support regimes, each regressor is wrapped in a `TransformedTargetRegressor` using $z = \ln(1 + y)$ during training and $\hat{y} = \max(0, e^{\hat{z}} - 1)$ at inference. All error metrics (**MAE**, **RMSE**, **$R^2$**, and **Median APE**) are strictly computed in the **original unscaled units**.

Percentage prediction error is evaluated with zero-safe handling:

$$\text{Error (\%)} = \begin{cases} \frac{|y - \hat{y}|}{|y|} \times 100 & \text{if } |y| > 0 \\ 0 & \text{if } y = \hat{y} = 0 \\ \text{N/A} & \text{if } y = 0,\; \hat{y} \neq 0 \end{cases}$$

### C. Exact Apriori Candidate Counting

Since `mlxtend.apriori` outputs only *frequent* itemsets $F = \bigcup_k F_k$, we compute exact Apriori candidate counts $C = \sum_k |C_k|$ directly from $F$ following Agrawal & Srikant [2]: $|C_1| = M$, and for each level $k \ge 1$, pairs $(a, b) \in F_k \times F_k$ sharing prefix of length $k - 1$ are joined and retained only if every $k$-subset exists in $F_k$. (For safety on extreme low-support runs with $|F_k| > 2000$, a conservative lower bound is flagged explicitly.)

### D. Multi-Service Implementation

The implemented platform separates concerns across four layers:
- **Frontend:** React + Vite + Recharts + Vanilla CSS (13 views including Dataset Analysis, Cost Estimation, Apriori Execution, Comparison, Model Evaluation, and Reports).
- **Backend:** Java 21 + Spring Boot 3.4 + Spring Data JPA + BCrypt/JWT authentication + OpenPDF report generation.
- **ML Microservice:** Python FastAPI + Pandas + NumPy + `scikit-learn 1.10.0` + `mlxtend 0.25.0` + `tracemalloc` + `psutil`.
- **Database:** MySQL 8.0 with 8 normalized tables ensuring per-user data isolation.

---

## IV. Experimental Setup

### A. Hardware & Software Environment

All benchmark measurements were collected on a single reproducible Linux host:
- **OS:** `Linux-6.18.65-x86_64-with-glibc2.39`
- **CPU / RAM:** 4 physical (4 logical) `x86_64` cores, **15.64 GB RAM**
- **Software Stack:** Python `3.12.16`, `mlxtend 0.25.0`, `scikit-learn 1.10.0`, `pandas 3.1.2`, `numpy 2.5.5`

Each `(dataset, min_support)` configuration was executed **3 times** after garbage collection (`gc.collect()`); median wall-clock runtime (`time.perf_counter()`), standard deviation, and median peak Python heap allocation (`tracemalloc`) were recorded.

### B. Dataset Suite

We evaluate **33 datasets** organized into **26 independent source families** (**180 total configurations**):

- **Real-World Datasets (15 CSVs, 8 families):**
  - *Groceries* [10]: full (`N = 9,835`, `M = 169`, `d = 0.0261`) + controlled subsamples (`N = 1,000, 3,000, 6,000`).
  - *Market Basket Optimisation*: full (`N = 7,501`, `M = 119`, `d = 0.0329`) + subsamples (`N = 1,000, 2,500, 5,000`).
  - *Classic Supermarket* (`N = 1,001`, `M = 20`, `d = 0.3466`).
  - *UCI Online Retail* [11]: France (`N = 348`, `M = 120`, `d = 0.0805`), Germany (`N = 394`, `M = 120`, `d = 0.0644`), EIRE (`N = 271`, `M = 120`, `d = 0.0725`), and UK top-100 (`N = 4,500`, `M = 100`, `d = 0.0555`).
  - *UCI Mushroom* (categorical dense benchmark, first 10 attributes): `N = 2,000` (`M = 50`, `d = 0.2000`) and `N = 800` (`M = 49`, `d = 0.2041`).
- **Controlled Synthetic Datasets (18 CSVs, 18 families):** Spanning `N ∈ [100, 2,500]`, `M ∈ [12, 55]`, and `d ∈ [0.0833, 0.3481]`.

Measured target ranges span: runtime `5.79 – 286.75 ms` and peak heap memory `0.023 – 74.074 MB`.

### C. Leakage-Free Validation Protocol

To prevent data leakage between subsamples of the same source dataset (e.g., `groceries_sub_1000` and `groceries_full`), we employ **5-fold `GroupKFold`** grouped strictly by `dataset_family`. We additionally report **Leave-One-Real-Family-Out (LORO)** testing to measure zero-shot generalization onto each completely unseen real-world dataset family.

---

## V. Results and Discussion

### A. 5-Fold Family-Level Cross-Validation

Table I compares all five regression models across all four targets (original unscaled units). **Figure 1** visualizes the $R^2$ scores, and **Figure 2** shows log-log out-of-fold predicted vs. actual scatter plots for the top-performing model.

![Model Generalization Comparison](figures/fig1_model_comparison_r2.png)

**Table I: 5-Fold Family-Level GroupKFold Results (180 Configs, 26 Families)**

| Target | Model | $R^2$ | MAE | RMSE | MedAPE (%) |
|---|---|---:|---:|---:|---:|
| **Runtime (ms)** | Linear Regression | 0.0761 | 14.5642 | 29.6723 | 30.29% |
| | Decision Tree | 0.4613 | 11.2686 | 22.6569 | 25.80% |
| | Random Forest | 0.4998 | 8.9042 | 21.8322 | 18.30% |
| | **Gradient Boosting** | **0.5364** | **8.2429** | **21.0197** | **16.52%** |
| | SVR (RBF) | 0.3356 | 10.8759 | 25.1620 | 20.94% |
| **Peak Memory (MB)** | Linear Regression | 0.2077 | 3.5981 | 10.4339 | 90.17% |
| | Decision Tree | 0.5220 | 2.3438 | 8.1041 | 43.85% |
| | Random Forest | 0.5148 | 2.2613 | 8.1649 | 40.00% |
| | **Gradient Boosting** | **0.6029** | **1.9484** | **7.3865** | **34.08%** |
| | SVR (RBF) | 0.2191 | 3.1313 | 10.3586 | 54.38% |
| **Candidate Itemsets** | Linear Regression | 0.1565 | 409.3941 | 1085.8019 | 37.78% |
| | Decision Tree | 0.2704 | 395.0547 | 1009.8280 | 31.28% |
| | Random Forest | 0.6394 | 256.4596 | 709.9625 | **22.20%** |
| | **Gradient Boosting** | **0.8258** | **216.9447** | **493.5135** | 22.82% |
| | SVR (RBF) | 0.2968 | 357.9656 | 991.4305 | 26.54% |
| **Frequent Itemsets** | Linear Regression | 0.1797 | 29.8276 | 57.9149 | 42.26% |
| | Decision Tree | 0.3086 | 27.9258 | 53.1695 | 32.68% |
| | Random Forest | 0.6916 | 17.2684 | 35.5092 | 24.35% |
| | **Gradient Boosting** | **0.7159** | **16.7013** | **34.0834** | **20.11%** |
| | SVR (RBF) | 0.5316 | 21.6002 | 43.7625 | 28.27% |

Gradient Boosting consistently outperformed all competing models, reducing runtime MedAPE from `30.29%` (Linear Regression) to **`16.52%`** and boosting candidate itemset $R^2$ from `0.1565` to **`0.8258`**. Log-linear regression struggled due to strong nonlinear interactions between $\sigma_{\min}$ and density $d$ across sparse and dense regimes.

![Predicted vs Actual Scatter](figures/fig2_predicted_vs_actual.png)

### B. Zero-Shot Real-World Generalization (Leave-One-Real-Family-Out)

Table II summarizes Gradient Boosting performance when an entire real-world dataset family is excluded from training and evaluated strictly as an unseen test family.

**Table II: Leave-One-Real-Family-Out Evaluation (Gradient Boosting Regressor)**

| Unseen Real Dataset Family | Configs | Avg Density | Runtime $R^2$ | Runtime MedAPE | Memory $R^2$ | Cand. $R^2$ | Freq. $R^2$ |
|---|---:|---:|---:|---:|---:|---:|---:|
| `real_groceries` | 24 | 0.0269 | **0.827** | **13.3%** | 0.646 | 0.591 | **0.842** |
| `real_market_basket` | 24 | 0.0330 | **0.955** | **9.9%** | 0.793 | 0.010 | **0.936** |
| `real_or_france` | 6 | 0.0805 | **0.955** | **12.3%** | **0.939** | 0.679 | **0.987** |
| `real_or_eire` | 6 | 0.0725 | 0.245 | 19.9% | 0.838 | **0.982** | 0.593 |
| `real_supermarket_classic` | 6 | 0.3466 | 0.528 | 77.3% | 0.401 | 0.534 | 0.778 |
| `real_or_uk` | 6 | 0.0555 | 0.460 | 54.5% | -0.228 | 0.487 | 0.766 |
| `real_or_germany` | 6 | 0.0644 | -1.290 | 36.3% | **0.947** | **0.931** | 0.258 |
| `real_mushroom` | 12 | 0.2020 | -1.865 | 40.2% | 0.069 | -0.767 | -0.305 |

On sparse retail datasets with similar shopping-basket structure (*Groceries*, *Market Basket*, *Online Retail France*), Gradient Boosting generalized exceptionally well (`9.9% – 13.3%` runtime MedAPE and `R² = 0.827 – 0.955`). In contrast, **UCI Mushroom** (`R² = -1.865` runtime) represents a structurally different categorical attribute-value domain where every transaction has constant length (10 attributes) and extreme item co-occurrence, demonstrating that seven global summary features alone cannot distinguish strong higher-order attribute correlations without item-entropy or pairwise-skewness descriptors.

### C. Feature Importance Analysis

Figure 4 presents normalized Gini feature importance across all four cost targets for Gradient Boosting:

![Feature Importance Matrix](figures/fig4_feature_importance.png)

- **Minimum support ($\sigma_{\min}$)** is the dominant driver across every target: **65.0%** (runtime), **79.1%** (peak memory), **84.7%** (candidate itemsets), and **69.9%** (frequent itemsets).
- **Transaction density ($d$)** is the second strongest factor for runtime (**20.9%**) and frequent itemsets (**14.6%**), confirming that structural sparsity governs combinatorial blowup.
- **Total transactions ($N$)** strongly governs peak memory (**13.2%**) due to the size of the one-hot encoded matrix.
- **Minimum confidence ($c_{\min}$)** contributes **< 1%** across all four targets, consistent with theory: computational cost is dominated by frequent-itemset discovery rather than post-hoc rule pruning.

### D. Apriori vs. FP-Growth Implementation Benchmark

Figure 3 compares median execution time (3 repeats ± std) of `mlxtend.apriori` versus `mlxtend.fpgrowth` on the two largest real retail datasets.

![Apriori vs FP-Growth Scaling](figures/fig3_apriori_vs_fpgrowth.png)

Contrary to textbook asymptotic expectations favoring FP-Growth, **Apriori was faster in 100% of our 180 configurations** under `mlxtend 0.25.0`:
- **Overall median runtime:** Apriori **`22.26 ms`** vs. FP-Growth **`108.82 ms`** (median speedup ratio `FP/Apriori ≈ 4.5×` slower for FP-Growth).
- **Real-world datasets median runtime:** Apriori **`20.08 ms`** vs. FP-Growth **`167.90 ms`** (~`8.4×` slower for FP-Growth).
- **Real Groceries (`N = 9,835`):** FP-Growth ranged from ~`575 ms` to `1,066 ms`, while Apriori remained under `120 ms` across `[0.015, 0.12]`.

This gap arises from Python implementation architecture: `mlxtend`'s Apriori relies on vectorized NumPy matrix operations for candidate support counting, whereas its FP-Growth builds and traverses recursive Python FP-tree node objects, incurring high interpreter overhead at medium scales (`N ≤ 9,835`, `max_len = 5`). **Figure 5** further illustrates Apriori's empirical scaling with $N$ on real-world subsamples.

![Scaling vs Transaction Count](figures/fig5_scaling_vs_n.png)

---

## VI. Limitations & Threats to Validity

1. **Cross-Hardware Calibration:** Runtime and memory predictors depend on host CPU clock speed, cache hierarchy, and Python version. Running `benchmark_collector.py` on a target machine is recommended to calibrate absolute millisecond forecasts.
2. **Dataset Size & Depth Ceiling:** Interactive safety capped `max_len = 5` and `N ≤ 9,835`; very large web-scale datasets (`N > 10^5`) or C/C++ implementations (e.g., Borgelt's `arules` [10]) may exhibit different Apriori vs. FP-Growth crossover points.
3. **Dense Categorical Shift:** Global density and length statistics under-characterize strongly correlated non-retail categorical tables such as UCI Mushroom; adding **item-frequency entropy**, **Gini skew**, or **sampled pairwise co-occurrence counts** is a promising next step.
4. **Measurement Jitter:** Sub-20 ms executions exhibit noticeable OS scheduling variance (e.g., Groceries `min_sup = 0.015`), partially mitigated via 3-repeat medians.

---

## VII. Conclusion & Future Work

We presented **AprioriSense**, a working full-stack platform that predicts the computational cost of Apriori association-rule mining *prior to execution*. Across 180 multi-repeat configurations spanning 33 real-world and synthetic datasets, **Gradient Boosting Regressor** with `log1p` target transformation achieved strong family-grouped generalization across candidate itemsets (`R² = 0.8258`), frequent itemsets (`R² = 0.7159`), peak heap memory (`R² = 0.6029`), and runtime (`R² = 0.5364`, `MedAPE = 16.52%`), while attaining **`9.9%–13.3%` median runtime error** on unseen real-world retail datasets (*Market Basket*, *Online Retail France*, *Groceries*). Head-to-head benchmarking further demonstrated that vectorized NumPy Apriori consistently outperformed Python-object FP-Growth in `mlxtend 0.25.0` on medium-scale transactional datasets.

Future work will incorporate **item-frequency entropy and 1-itemset support quantiles** to improve generalization on dense categorical datasets like Mushroom, add **cross-hardware normalization** using lightweight micro-benchmarks, compare against **C-compiled Apriori/FP-Growth/Eclat**, and automatically recommend **optimal feasible `min_support` thresholds** under user-specified runtime/memory budgets.

---

## References

[1] R. Agrawal, T. Imielinski, and A. Swami, "Mining association rules between sets of items in large databases," in *Proc. ACM SIGMOD Int. Conf. Management of Data*, 1993, pp. 207–216.

[2] R. Agrawal and R. Srikant, "Fast algorithms for mining association rules," in *Proc. 20th Int. Conf. Very Large Data Bases (VLDB)*, 1994, pp. 487–499.

[3] J. Han, J. Pei, and Y. Yin, "Mining frequent patterns without candidate generation," in *Proc. ACM SIGMOD Int. Conf. Management of Data*, 2000, pp. 1–12.

[4] G. Luo, "Toward a progress indicator for machine learning model building and data mining algorithm execution: A position paper," *ACM SIGKDD Explorations Newsletter*, vol. 19, no. 2, pp. 13–24, 2017.

[5] L. Breiman, "Random forests," *Machine Learning*, vol. 45, no. 1, pp. 5–32, 2001.

[6] J. H. Friedman, "Greedy function approximation: A gradient boosting machine," *The Annals of Statistics*, vol. 29, no. 5, pp. 1189–1232, 2001.

[7] A. J. Smola and B. Schölkopf, "A tutorial on support vector regression," *Statistics and Computing*, vol. 14, no. 3, pp. 199–222, 2004.

[8] F. Pedregosa et al., "Scikit-learn: Machine learning in Python," *Journal of Machine Learning Research*, vol. 12, pp. 2825–2830, 2011.

[9] S. Raschka, "MLxtend: Providing machine learning and data science utilities and extensions to Python's scientific computing stack," *Journal of Open Source Software*, vol. 3, no. 24, 2018, doi: 10.21105/joss.00638.

[10] M. Hahsler, B. Grün, and K. Hornik, "arules — A computational environment for mining association rules and frequent item sets," *Journal of Statistical Software*, vol. 14, no. 15, pp. 1–25, 2005, doi: 10.18637/jss.v014.i15.

[11] D. Chen, S. L. Sain, and K. Guo, "Data mining for the online retail industry: A case study of RFM model-based customer segmentation using data mining," *Journal of Database Marketing & Customer Strategy Management*, vol. 19, no. 3, pp. 197–208, 2012, doi: 10.1057/dbm.2012.17.
