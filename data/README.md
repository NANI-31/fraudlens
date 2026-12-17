# FraudLens Datasets & Schema Reference

FraudLens supports two complementary data sources:

1. **Kaggle Credit Card Fraud Detection (`creditcard.csv`) — Offline Imbalance Benchmark**
   - **Rows**: `284,807` European cardholder transactions over `2` days (`492` frauds = `0.172%` positive rate).
   - **Columns**: `Time` (seconds elapsed since first transaction), `V1`–`V28` (PCA-transformed features), `Amount`, `Class` (`0 = legit`, `1 = fraud`).
   - **Download**: Place `creditcard.csv` inside `data/raw/creditcard.csv` (gitignored) before running `notebooks/01_creditcard_imbalance_benchmark.ipynb`.
   - **Note**: `data/raw/` is excluded from Git so large CSVs are never committed.

2. **FraudLens Realistic Temporal Transaction Dataset (Generated & Seeded)**
   - **Generator**: `server/training/generate_synthetic.py`
   - **Purpose**: Produces time-ordered, interpretable merchant/card transactions with realistic fraud patterns (high-amount spikes, midnight velocity bursts, foreign-country & untrusted-device anomalies, high-risk merchant categories) used for:
     - `notebooks/02_temporal_transactions_and_cost.ipynb`
     - `server/training/train.py` (`fraudlens_bundle_v1.joblib`)
     - Demo organization seeding and live investigator workflows in the UI.

## Transaction Schema Dictionary (App & Runtime Inference)

| Field | Type | Description |
| :--- | :--- | :--- |
| `external_tx_id` | `str` | Unique merchant/processor transaction identifier |
| `account_id` | `str` | Cardholder or customer account ID (for causal velocity windows) |
| `amount` | `float` | Transaction amount (`> 0`) |
| `currency` | `str` | 3-letter ISO currency code (`INR`, `USD`, `EUR`, etc.) |
| `merchant_category` | `str` | `retail`, `travel`, `digital_goods`, `crypto_exchange`, `gaming`, `utilities`, `wire_transfer` |
| `channel` | `str` | `card_present`, `online`, `wire`, `wallet` |
| `country` | `str` | Transaction origin country code |
| `home_country` | `str` | Account registered home country code |
| `device_trusted` | `bool` | Whether the device fingerprint has prior verified history |
| `occurred_at` | `datetime` | UTC transaction timestamp (strictly ordered for temporal splits) |
| `velocity_1h` | `int` | Causal count of prior transactions on `account_id` in last 1 hour |
| `velocity_24h` | `int` | Causal count of prior transactions on `account_id` in last 24 hours |
| `account_avg_amount` | `float` | Causal historical mean transaction amount for `account_id` |
| `is_fraud` | `int` (`0`/`1`) | Ground-truth label (training/eval & investigator feedback only) |
