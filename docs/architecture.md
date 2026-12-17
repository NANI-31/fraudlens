# FraudLens — System & ML Scoring Architecture

## 1. Hybrid Full-Stack Architecture

FraudLens separates **presentation (`client/`)**, **unified API & ML inference (`server/`)**, **operational persistence (MongoDB Atlas)**, and **artifact/CSV archival (Cloudflare R2 with local disk fallback)** without requiring Docker or separate inference microservices:

```rust
React 19 Operations Studio (Vercel / :5173)
  ├── Risk Overview (KPIs · Category Exposure · Decision Mix)
  ├── Transactions Studio (Ledger · RiskEvidenceDrawer · Live Scorer · CSV Batch)
  ├── Investigation Queue (Priority Triage · Claim · Case Brief · Feedback Verdict)
  ├── Segments & Anomalies (K-Means Cluster Map · IsolationForest Outliers)
  └── Models & Cost Policy (PR-AUC · Cost Curve Optimizer · PSI Drift Monitor)
        │
        │  HTTPS / REST + Bearer JWT (single-flight refresh lock)
        ▼
Unified Python FastAPI Service (Render Web Service / :8000)
  ├── Security & Tenant Guard (PyJWT Access/Refresh · bcrypt · RBAC · organizationId)
  ├── In-Memory ML Bundle Registry (fraudlens_bundle_v1.joblib · reference_stats.json)
  │     ├── Calibrated Supervised Classifier (LogisticRegression / RandomForest)
  │     ├── Unsupervised Outlier Detector (IsolationForest)
  │     └── Exploratory Behavior Clustering (KMeans, n_clusters=5)
  ├── Background Batch Engine (FastAPI BackgroundTasks · scoringJobs progress)
  └── Persistence & Storage
        ├── MongoDB Atlas (11 tenant-scoped collections + compound indexes)
        └── Cloudflare R2 / Local Disk (Raw CSV batch archives + Joblib bundles)
```

---

## 2. Real-Time Scoring & Decision Fusion (`scorer.py`)

Every live transaction (`POST /api/v1/transactions/score`) executes synchronously in memory (`< 50 ms` ML scoring path):

1. **Causal Context Lookup**: If caller-supplied velocity fields are omitted, `compute_account_causal_context()` queries strictly prior transactions (`occurredAt < t_now`) for that `(organizationId, accountId)`.
2. **Deterministic Feature Engineering** (`features.py`): Computes `log_amount`, `amount_ratio_to_avg`, `velocity_burst_ratio`, `country_mismatch`, `untrusted_device`, `hour_of_day`, `is_night`, `high_risk_category`, and `is_card_not_present`.
3. **Dual-Signal Scoring**:
   - **Supervised Calibrated Probability (`fraud_probability`)**: Sigmoid-calibrated classifier output `[0, 1]`.
   - **Unsupervised Anomaly Score (`anomaly_score`)**: `-IsolationForest.decision_function` normalized to `[0, 1]` using training-split `[p01, p99]` bounds.
   - **Combined Risk Score**: `0.85 * fraud_probability + 0.15 * anomaly_score`.
4. **Policy Routing**:
   - `block`: `fraud_probability >= block_threshold` or `combined_risk_score >= block_threshold`
   - `review`: `fraud_probability >= review_threshold` or `combined_risk_score >= review_threshold` or `anomaly_score >= 0.90`
   - `approve`: Otherwise
5. **Local Explanations & Alert Creation**: Extracts top-5 signed feature drivers (`top_drivers`), human-readable `anomaly_reasons`, and creates a prioritized `fraudAlerts` item whenever `decision` is `review` or `block`.

---

## 3. Role-Based Access Control & Multi-Tenancy

| Role | Transactions & Ledger | Live Score / CSV Upload | Claim / Resolve Alerts | Update Org Cost Policy | Audit Logs |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`admin`** | Read | Yes | Yes | Yes | Read |
| **`investigator`** | Read | Yes | Yes | No (`403`) | Read |
| **`analyst`** | Read | Yes | No (`403`, read-only queue) | No (`403`) | No (`403`) |

Every tenant-owned MongoDB query and `find_tenant_record_or_404()` helper requires `organizationId == current_user["organizationId"]`, preventing cross-tenant reads or mutations (`404`).

---

## 4. Cloud Deployment Topology (Docker-Free)

| Component | Host | Configuration |
| :--- | :--- | :--- |
| **`client/`** | Vercel | Root Directory: `client`, Build: `pnpm run build`, Output: `dist`, Env: `VITE_API_URL` |
| **`server/`** | Render Web Service | Root Directory: `server`, Build: `pip install -r requirements.txt`, Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| **Database** | MongoDB Atlas | `MONGODB_URI` + `MONGODB_DB_NAME=fraudlens` |
| **Object Storage** | Cloudflare R2 | `R2_ENDPOINT`, `R2_BUCKET=fraudlens-artifacts`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` |
