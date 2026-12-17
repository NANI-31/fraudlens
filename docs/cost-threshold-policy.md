# FraudLens — Cost-Sensitive Threshold Policy & Drift Monitoring

## 1. Dual-Threshold Decision Economics (`Approve` / `Review` / `Block`)

A single `0.50` probability cutoff treats a `₹15` coffee purchase and a `₹4,000` cross-border wire transfer identically, and forces binary blocking when uncertain cases should instead be routed to human investigators.

FraudLens partitions transactions using two thresholds (`0 < review_threshold < block_threshold < 1`):

| Region | Condition | Action & Business Cost |
| :--- | :--- | :--- |
| **Auto-Approve** | `score < review_threshold` | Approved immediately. Missed true fraud (`y=1`) incurs `amount * chargeback_multiplier` (`1.25x` default). |
| **Manual Review** | `review_threshold <= score < block_threshold` | Queued in `fraudAlerts`. Incurs `manual_review_cost` (`₹8.00` default); investigators catch `review_catch_rate` (`85%` default) of frauds, leaving `15%` residual chargeback exposure. |
| **Auto-Block** | `score >= block_threshold` | Blocked before settlement. True fraud incurs `₹0` chargeback loss; false-positive block (`y=0`) incurs `fp_friction_cost` (`₹25.00` customer churn/friction default). |

### Validated Financial Impact (`optimal_on_validation` -> `holdout_test`)

| Split | Optimal Thresholds | Baseline Unmitigated Loss | Total Expected Loss | Net Savings |
| :--- | :---: | :---: | :---: | :---: |
| **Validation (`1,800` rows)** | `review=0.15`, `block=0.30` | `₹6,646.53` | `₹2,684.80` | **`₹3,961.72`** |
| **Holdout Test (`1,800` rows)** | `review=0.15`, `block=0.30` | `₹7,042.85` | `₹4,059.92` | **`₹2,982.93`** |

Admins can adjust `chargeback_multiplier`, `fp_friction_cost`, `manual_review_cost`, and `review_catch_rate` interactively in **Models & Cost Policy** (`POST /api/v1/models/threshold-simulate` -> `PATCH /api/v1/models/policy`).

---

## 2. Investigator Feedback Loop

Resolving alerts via `POST /api/v1/queue/{alert_id}/resolve` (`confirmed_fraud`, `false_positive`, `escalated`):
1. Updates `fraudAlerts.status` and records an `investigations` document with reason codes & notes.
2. Backfills `transactions.actualFraud` (`1` or `0`) for binary verdicts so live **Investigator Precision** updates immediately on `DashboardPage` and `InvestigationQueuePage`.
3. Appends an immutable `alert.resolve` record to `auditLogs`.

---

## 3. Population Stability Index (PSI) Drift Monitoring

`GET /api/v1/analytics/drift` compares live tenant distributions (`amount`, `amount_ratio_to_avg`, `velocity_1h`, `velocity_24h`, and `fraud_probability`) against training-split quantile bins exported in [reference_stats.json](file:///d:/Data/Github/portfolio/projects/5.fraudlens/server/artifacts/reference_stats.json):

| PSI Range | Status | Operational Meaning |
| :--- | :--- | :--- |
| `PSI < 0.10` | `stable` | Feature distribution matches training baseline |
| `0.10 <= PSI < 0.25` | `moderate_drift` | Behavioral shift emerging; monitor false-positive & review rates |
| `PSI >= 0.25` | `significant_drift` | Material distribution shift; trigger model retraining and threshold recalibration |
