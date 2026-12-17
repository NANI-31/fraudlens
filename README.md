# FraudLens — Intelligent Transaction Risk Detection

**FraudLens** is a multi-tenant **Transaction Risk Detection & Investigation Platform** built with **traditional machine learning and anomaly detection first** (temporal-split Scikit-learn pipelines, Platt probability calibration, Isolation Forest outlier scoring, exploratory K-Means segmentation, cost-sensitive `Approve / Review / Block` thresholds, and PSI drift monitoring), paired with a **React 19 + FastAPI + MongoDB Atlas + Cloudflare R2** fintech operations studio.

---

## 1. Business Problem & Engineering Thesis

Payment platforms and fintech risk teams must catch fraudulent transactions quickly without blocking legitimate cardholders or overwhelming investigators with false alarms.

- **ML & Anomaly First, Not LLM Guesswork**: Fraud probabilities (`[0, 1]`) and anomaly scores come strictly from calibrated, deterministic Scikit-learn models (`LogisticRegression`, `RandomForestClassifier`, `IsolationForest`) serialized with `Joblib`. An optional LLM layer only formats pre-computed ML drivers into a readable investigator case brief.
- **Imbalance & Temporal Discipline**: With `1.76%` fraud prevalence (`0.17%` on Kaggle Credit Card data), models are evaluated using **PR-AUC**, **Recall at 1% FPR**, and **Brier Score** on strict **chronological `70 / 15 / 15` splits** with **causal past-only velocity features**.
- **Cost-Sensitive Policy (`Approve` / `Review` / `Block`)**: Dual thresholds balance missed fraud chargebacks (`1.25x` amount), manual investigation ops cost (`₹8`), and false-positive customer friction (`₹25`).

---

## 2. Dataset, Models & Verified Benchmarks

- **Synthetic Temporal Stream**: `12,000` chronological transactions (`1.76%` fraud rate) across `900` accounts (`data/processed/synthetic_transactions.csv`) with causal `1h`/`24h` velocity windows and subtle late-window drift.
- **Offline Kaggle Benchmark**: [01_creditcard_imbalance_benchmark.ipynb](file:///d:/Data/Github/portfolio/projects/5.fraudlens/notebooks/01_creditcard_imbalance_benchmark.ipynb) (`PR-AUC`, calibration curve, `IsolationForest`, `KMeans`, `SHAP`).
- **Temporal & Cost Walkthrough**: [02_temporal_transactions_and_cost.ipynb](file:///d:/Data/Github/portfolio/projects/5.fraudlens/notebooks/02_temporal_transactions_and_cost.ipynb).

### Calibrated Model Comparison (`1,800` Held-Out Temporal Transactions)

| Algorithm | CV PR-AUC | Val PR-AUC | Test PR-AUC | Test ROC-AUC | Recall@1%FPR | Brier Score |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`logistic_regression` *(Selected)*** | **0.2835** | **0.3315** | 0.1974 | **0.8561** | **0.3103** | **0.0145** |
| `random_forest` *(calibrated)* | 0.2612 | 0.3110 | **0.2376** | 0.8495 | 0.2759 | **0.0145** |

- **Dual-Threshold Cost Optimization (`review=0.15`, `block=0.30`)**: Cuts holdout expected loss from `₹7,042.85` unmitigated baseline to `₹4,059.92` (`₹2,982.93` net savings; `₹3,961.72` net savings on validation).
- **Exploratory `KMeans` (`5` Behavioral Clusters)**: Surfaces `Cross-Border / Geo-Mismatch` (`33.66%` observed fraud rate) vs `Standard Card Present (retail)` (`0.78%` fraud rate) for analyst context without acting as a classifier.

---

## 3. Repository Structure

```rust
5.fraudlens/
├── client/                         # React 19 + Vite 8 + Tailwind v4 + Redux Toolkit + Radix UI
├── server/                         # FastAPI + Motor (MongoDB Atlas) + boto3 (R2) + Scikit-learn
├── data/                           # Schema docs + synthetic temporal dataset
├── notebooks/                      # Executed imbalance/SHAP & temporal/cost notebooks
├── docs/                           # architecture.md, imbalance-and-leakage.md, cost-threshold-policy.md
└── plan.md                         # Full implementation blueprint & decision ledger
```

Detailed engineering notes:
- [System Architecture & RBAC](file:///d:/Data/Github/portfolio/projects/5.fraudlens/docs/architecture.md)
- [Imbalance Metrics & Temporal Leakage Prevention](file:///d:/Data/Github/portfolio/projects/5.fraudlens/docs/imbalance-and-leakage.md)
- [Cost-Threshold Policy & PSI Drift](file:///d:/Data/Github/portfolio/projects/5.fraudlens/docs/cost-threshold-policy.md)
- [Server Code Reading Guide](file:///d:/Data/Github/portfolio/projects/5.fraudlens/server/README.md)

---

## 4. Local Development & Verification

### Start Backend (`server/`)

```rust
cd server
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

### Start Frontend (`client/`)

```rust
cd client
pnpm run dev
```

### Run Training, Smoke Check & Frontend Build

```rust
# Server syntax & FastAPI import check (inside server/)
.\.venv\Scripts\python.exe -m compileall app training
.\.venv\Scripts\python.exe -c "from app.main import app; print('FastAPI routes:', len(app.routes))"

# Retrain models & export artifacts (inside server/)
.\.venv\Scripts\python.exe -m training.generate_synthetic
.\.venv\Scripts\python.exe -m training.train

# Frontend lint & production bundle (inside client/)
pnpm run lint
pnpm run build
```
