# FraudLens Server — Code Reading & Architecture Guide

Unified Python **FastAPI** backend serving multi-tenant auth/RBAC, real-time ML transaction scoring, async CSV batch ingestion, investigation triage, K-Means/IsolationForest analytics, cost-threshold optimization, and PSI drift diagnostics.

## Directory Map (`server/`)

```rust
server/
├── app/
│   ├── main.py                         # FastAPI lifespan (preload Joblib bundle + connect MongoDB + seed models)
│   ├── api/
│   │   ├── deps.py                     # Bearer JWT verification, RBAC guards, organizationId record scoping
│   │   ├── routes_health.py            # GET /api/v1/health (MongoDB ping, R2/disk status, loaded model check)
│   │   ├── routes_auth.py              # /auth/{register,login,refresh,logout,me,members}
│   │   ├── routes_transactions.py      # /transactions, /transactions/score, /transactions/upload-csv, /jobs/{id}
│   │   ├── routes_queue.py             # /queue, /queue/{id}, /claim, /resolve, /brief
│   │   ├── routes_analytics.py         # /analytics/{overview,clusters,drift,feedback}
│   │   ├── routes_models.py            # /models, /models/threshold-simulate, /models/policy
│   │   └── routes_audit.py             # /audit-logs (Admin & Investigator only)
│   ├── core/
│   │   ├── config.py                   # Pydantic BaseSettings loading server/.env
│   │   ├── constants.py                # Role enum, decision actions, feature lists, default cost policy
│   │   ├── db.py                       # Async Motor client + compound/unique index creation
│   │   ├── security.py                 # bcrypt hashing + PyJWT access/refresh token rotation
│   │   └── storage.py                  # Cloudflare R2 (boto3) adapter + local storage/ fallback
│   ├── ml/
│   │   ├── features.py                 # Causal past-only velocity & deterministic transaction features
│   │   ├── preprocessing.py            # ColumnTransformer (RobustScaler/OHE), PR-AUC metrics & cost optimizer
│   │   ├── registry.py                 # Loads fraudlens_bundle_v1.joblib & reference_stats.json once
│   │   ├── scorer.py                   # Calibrated prob + IsolationForest + KMeans + Approve/Review/Block + drivers
│   │   ├── explainer.py                # Deterministic case summary + optional OpenRouter/OpenAI brief formatter
│   │   └── drift.py                    # Population Stability Index (PSI) drift calculator
│   ├── schemas/                        # Pydantic v2 request/response contracts (auth, transaction, queue, analytics)
│   └── services/
│       ├── audit_service.py            # Immutable auditLogs writer
│       ├── batch_scoring_service.py    # BackgroundTasks chunked scoring & scoringJobs progress updates
│       ├── feedback_service.py         # Alert resolution, actualFraud labeling & investigator precision
│       ├── ingestion_service.py        # Causal DB history lookup + CSV validation & R2 archival
│       └── seed_service.py             # Model metadata sync + 240-tx demo workspace seeder
├── training/
│   ├── generate_synthetic.py           # Synthesizes 12,000 chronological transactions with realistic fraud bursts
│   ├── train.py                        # TimeSeriesSplit CV, calibration on val, IsoForest, KMeans, bundle export
│   ├── evaluate.py                     # Holdout evaluation & top feature importance extraction
│   ├── optimize_threshold.py           # Validation cost-grid sweep + holdout verification
│   └── build_reference_stats.py        # Exports training-split quantile bins for PSI drift monitoring
└── artifacts/                          # fraudlens_bundle_v1.joblib + model_comparison/threshold_curve/reference_stats.json
```

## Quick Commands (Inside `server/`)

```rust
# Syntax & FastAPI import check
.\.venv\Scripts\python.exe -m compileall app training
.\.venv\Scripts\python.exe -c "from app.main import app; print('FastAPI routes:', len(app.routes))"

# Boot API server locally
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000

# Retrain ML bundle and export updated artifacts
.\.venv\Scripts\python.exe -m training.generate_synthetic
.\.venv\Scripts\python.exe -m training.train
```
