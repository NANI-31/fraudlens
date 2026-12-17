# FraudLens — Class Imbalance & Temporal Leakage Prevention

## 1. Why Accuracy Fails in Fraud Detection

In production payment streams, fraud prevalence typically ranges from **0.17%** (Kaggle Credit Card benchmark) to **1–3%** (synthetic/merchant streams; `1.76%` in `data/processed/synthetic_transactions.csv`). A trivial classifier predicting `0` (`legitimate`) on every row achieves **98.2%–99.8% accuracy** while catching **0% of fraud**.

FraudLens therefore excludes accuracy as a model selection criterion and ranks candidates using:
- **PR-AUC (`average_precision_score`)**: Primary ranking metric measuring precision across all recall operating points under heavy class imbalance.
- **Recall at 1% FPR**: Measures how much fraud is caught when false alarms on legitimate transactions are capped at `<= 1%`.
- **Brier Score**: Measures probability calibration quality so downstream expected-loss math (`P(fraud) * amount * multiplier`) is reliable.

---

## 2. Five Anti-Leakage Guarantees

| Risk | FraudLens Mitigation | Verified In |
| :--- | :--- | :--- |
| **Future-in-Train Split Leakage** | Transactions are sorted strictly by `occurred_at` and split chronologically (`70%` Train / `15%` Val / `15%` Test). Random `train_test_split` is never used. | [evaluate.py](file:///d:/Data\Github\portfolio\projects\5.fraudlens/server/training/evaluate.py) |
| **Velocity / Target Leakage** | `compute_causal_history_features()` uses sliding per-account `deque` windows and expanding sums strictly over *prior* timestamps (`t_i < t_now`). | [features.py](file:///d:/Data/Github/portfolio/projects/5.fraudlens/server/app/ml/features.py) |
| **Scaler & Encoder Leakage** | `RobustScaler`, `SimpleImputer`, and `OneHotEncoder` inside `ColumnTransformer` are fit exclusively on `X_train` folds (`TimeSeriesSplit(n_splits=4)`). | [preprocessing.py](file:///d:/Data/Github/portfolio/projects/5.fraudlens/server/app/ml/preprocessing.py), [train.py](file:///d:/Data/Github/portfolio/projects/5.fraudlens/server/training/train.py) |
| **Calibration & Threshold Leakage** | Platt sigmoid scaling (`CalibratedClassifierCV(FrozenEstimator(...))`) and `(review_threshold, block_threshold)` grid search run strictly on `X_val`—never on `X_test`. | [train.py](file:///d:/Data/Github/portfolio/projects/5.fraudlens/server/training/train.py), [optimize_threshold.py](file:///d:/Data/Github/portfolio/projects/5.fraudlens/server/training/optimize_threshold.py) |
| **Unsupervised Boundary Misuse** | `IsolationForest` and `KMeans` are fit solely on `X_train` matrices; `KMeans` is restricted strictly to exploratory behavioral labeling (`cluster_label`), never direct fraud classification. | [train.py](file:///d:/Data/Github/portfolio/projects/5.fraudlens/server/training/train.py) |

---

## 3. Observed Benchmark Summary (`synthetic_transactions.csv`, `12,000` Rows)

| Model | CV PR-AUC | Val PR-AUC | Test PR-AUC | Test ROC-AUC | Recall@1%FPR | Brier Score |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`logistic_regression` *(Selected)*** | **0.2835** | **0.3315** | 0.1974 | **0.8561** | **0.3103** | **0.0145** |
| `random_forest` *(calibrated)* | 0.2612 | 0.3110 | **0.2376** | 0.8495 | 0.2759 | **0.0145** |

Walk-through notebooks:
- [01_creditcard_imbalance_benchmark.ipynb](file:///d:/Data/Github/portfolio/projects/5.fraudlens/notebooks/01_creditcard_imbalance_benchmark.ipynb)
- [02_temporal_transactions_and_cost.ipynb](file:///d:/Data/Github/portfolio/projects/5.fraudlens/notebooks/02_temporal_transactions_and_cost.ipynb)
