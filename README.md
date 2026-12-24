# Scalable Association-Rule Mining Estimator with Apriori Baseline

A complete, full-stack B.Tech CSE final-year capstone project implementing the research pipeline:

> **Dataset Characterization → ML-based Cost Estimation → Apriori Execution → Estimated vs Actual Validation**

Unlike traditional association-rule mining tools that run Apriori first and measure performance afterward, **AprioriSense** introduces a dedicated machine-learning prediction stage **before** executing Apriori.

---

## Project Structure

```
association-rule-estimator/
├── frontend/                  # React + Vite + Recharts + Vanilla CSS UI (port 5173)
├── backend/                   # Java 21 + Spring Boot 3.4 + JPA + JWT + OpenPDF (port 8080)
├── ml-service/                # Python FastAPI + Scikit-learn + mlxtend + psutil (port 8000)
│   ├── dataset_processor.py   # Multi-format CSV validation & preprocessing
│   ├── feature_extractor.py   # Statistical feature & exact density calculation
│   ├── apriori_engine.py      # Genuine mlxtend Apriori + exact candidate counting
│   ├── performance_monitor.py # perf_counter, tracemalloc & psutil measurement
│   ├── evaluation.py          # Zero-safe percentage error & MAE/RMSE/R² metrics
│   ├── model_trainer.py       # LR / Decision Tree / Random Forest training pipeline
│   ├── prediction_engine.py   # Pure pre-execution inference (never runs Apriori)
│   ├── benchmark_collector.py # Reproducible Apriori benchmark runner
│   ├── main.py                # FastAPI REST endpoints
│   ├── data/                  # 18 benchmark CSVs + real training_experiments.csv
│   └── models/                # Saved .joblib models & model_metadata.json
├── database/
│   └── schema.sql             # MySQL 8.0+ relational schema (8 tables)
├── sample-datasets/           # Ready-to-upload CSVs (Format 1, Format 2, Long format)
├── .env.example               # Example environment variables
├── start-all.bat              # One-click Windows 11 launcher
└── start-all.sh               # Linux/macOS launcher
```

---

## Prerequisites (Windows 11)

Install these four free tools once:
1. **Java 21 (JDK)** — Eclipse Temurin 21 or Oracle JDK 21
2. **Apache Maven** — 3.9+
3. **Node.js** — 20 LTS or 22 LTS (includes `npm`)
4. **Python** — 3.11 or 3.12 (check **"Add Python to PATH"** during install)
5. **MySQL Server 8.0+** (includes MySQL Workbench)

---

## One-Time Database Setup (Beginner Friendly)

1. Open **MySQL Workbench** and connect to your local MySQL server.
2. Open the file `database/schema.sql` (`File → Open SQL Script...`) and click the **⚡ Execute** button.
3. Also create the local app user (or update `DB_USERNAME`/`DB_PASSWORD` in `.env` / `backend/src/main/resources/application.properties`):
   ```sql
   CREATE USER IF NOT EXISTS 'apriori_user'@'localhost' IDENTIFIED BY 'apriori_pass';
   GRANT ALL PRIVILEGES ON apriori_estimator.* TO 'apriori_user'@'localhost';
   FLUSH PRIVILEGES;
   ```

---

## Running the Entire Project on Windows 11

### Option A — Easy Double-Click
Just double-click **`start-all.bat`**. Three command windows will open automatically for:
- Python ML Service (`http://localhost:8000`)
- Spring Boot Backend (`http://localhost:8080`)
- React Frontend (`http://localhost:5173`)

Then open your browser to **`http://localhost:5173`**!

### Option B — Manual Commands (3 Terminals)

**Terminal 1 — Python ML Service:**
```bat
cd ml-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```
*(Optional: to re-run genuine Apriori benchmarks and retrain models on your own laptop hardware)*
```bat
python benchmark_collector.py
```

**Terminal 2 — Spring Boot Backend:**
```bat
cd backend
mvn spring-boot:run
```

**Terminal 3 — React Frontend:**
```bat
cd frontend
npm install
npm run dev
```

---

## Sample Datasets (Ready to Upload)

All files in `sample-datasets/` are ready to upload on the **Datasets** page:

| File | Format | Transactions | Unique Items | Notes |
|---|---|---:|---:|---|
| `coffee_shop_demo.csv` | Format 1 (`TransactionID,Items`) | 250 | 16 | Fast classroom demo |
| `supermarket_format1.csv` | Format 1 (`TransactionID,Items`) | 500 | 28 | Grocery bundles |
| `electronics_format2.csv` | Format 2 (`Item1..ItemN`) | 350 | 20 | Wide column format |
| `pharmacy_format1.csv` | Format 1 (`OrderID,Products`) | 800 | 32 | Different column names |
| `bookstore_large.csv` | Format 1 (`InvoiceID,Basket`) | 1,500 | 40 | Larger scaling test |
| `retail_dense_long_format.csv` | Format 2c (`BasketID,ItemName`) | 180 | 14 | Long transactional log |

---

## Core Academic Formulas & Methodology

1. **Transaction Density**
   `Density = Total Item Occurrences / (Total Transactions × Unique Items)`
2. **Prediction Percentage Error (Zero-Safe)**
   `Error (%) = |Actual − Predicted| / Actual × 100` *(if Actual = 0 and Predicted ≠ 0, reported safely as N/A)*
3. **Candidate Itemset Counting**
   Exact Agrawal & Srikant (1994) prefix-join + subset-prune count computed directly from the frequent itemsets discovered by `mlxtend.frequent_patterns.apriori`.
4. **Runtime & Memory Measurement**
   - Wall-clock execution time (`ms`): `time.perf_counter()` (encoding phase measured separately).
   - Peak heap memory (`MB`): Python `tracemalloc`.
   - Process RSS delta (`MB`): `psutil`.
5. **Data-Leakage Protection**
   All 3 regression models (**Linear Regression**, **Decision Tree Regressor**, **Random Forest Regressor**) are trained with `log1p`/`expm1` target transformation for skewed non-negative targets and evaluated using an **80/20 dataset-group split** (test datasets are completely unseen during training). Metrics (**MAE**, **RMSE**, **R²**) are computed strictly on the original unscaled units.

---

## Notes on Dataset Transparency

- The sample CSVs and 18 benchmark CSVs are generated retail-basket datasets with realistic co-purchase correlations (`sample-datasets/generate_datasets.py`).
- **All Apriori timings, memory measurements, candidate counts, frequent itemsets, association rules, and ML evaluation scores (MAE, RMSE, R²) are 100% genuine measured outputs** — nothing is fabricated or hardcoded.
- Because the ML models were initially trained on the VM hardware where the project was built, running `python benchmark_collector.py` once on your Windows 11 laptop will calibrate runtime predictions specifically for your laptop's CPU and RAM!
