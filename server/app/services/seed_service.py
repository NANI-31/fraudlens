"""Demo organization transaction seeding and model metadata persistence."""

from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any

import pandas as pd

from app.core.constants import DEFAULT_COST_POLICY
from app.ml.registry import get_model_bundle
from app.ml.scorer import score_transactions_df

SERVER_DIR = Path(__file__).resolve().parents[2]
ARTIFACTS_DIR = SERVER_DIR / "artifacts"
SYNTHETIC_CSV_PATH = SERVER_DIR.parent / "data" / "processed" / "synthetic_transactions.csv"


async def ensure_model_metadata_seeded(db) -> None:
    """Idempotently sync modelVersions and modelEvaluations from exported Phase 1 artifacts."""
    comp_path = ARTIFACTS_DIR / "model_comparison.json"
    if not comp_path.exists():
        return

    with open(comp_path, "r", encoding="utf-8") as fh:
        comp = json.load(fh)

    bundle = get_model_bundle()
    optimal_policy = (bundle or {}).get("optimal_policy", DEFAULT_COST_POLICY)
    model_version = comp.get("model_version", "fraudlens_bundle_v1")
    winner_algo = comp.get("winner_algorithm", "logistic_regression")

    await db["modelVersions"].update_one(
        {"versionTag": model_version},
        {
            "$set": {
                "versionTag": model_version,
                "algorithm": winner_algo,
                "calibrated": True,
                "artifactKey": f"artifacts/{model_version}.joblib",
                "featureColumns": (bundle or {}).get("feature_columns", []),
                "defaultReviewThreshold": float(optimal_policy.get("review_threshold", 0.15)),
                "defaultBlockThreshold": float(optimal_policy.get("block_threshold", 0.30)),
                "isActive": True,
                "trainedAt": comp.get("trained_at"),
            }
        },
        upsert=True,
    )

    winner_eval = next(
        (m for m in comp.get("models", []) if m.get("algorithm") == winner_algo),
        None,
    )
    if winner_eval:
        cal = winner_eval["test_calibrated"]
        await db["modelEvaluations"].update_one(
            {"modelVersion": model_version},
            {
                "$set": {
                    "modelVersion": model_version,
                    "splitType": comp.get("split_type", "chronological_70_15_15"),
                    "prAuc": cal["pr_auc"],
                    "rocAuc": cal["roc_auc"],
                    "recallAt1PctFpr": cal["recall_at_1pct_fpr"],
                    "precision": cal["precision"],
                    "recall": cal["recall"],
                    "f1": cal["f1"],
                    "f2": cal["f2"],
                    "brierScore": cal["brier_score"],
                    "confusionMatrix": cal["confusion_matrix"],
                    "prCurve": winner_eval.get("pr_curve", []),
                    "featureImportance": winner_eval.get("feature_importance", []),
                    "models": comp.get("models", []),
                    "clusterProfiles": comp.get("cluster_profiles", []),
                    "testCostPolicy": comp.get("test_cost_policy", {}),
                }
            },
            upsert=True,
        )


def _load_seed_dataframe(limit: int = 240) -> pd.DataFrame:
    """Load recent chronological transactions from CSV, or synthesize in-memory on Render."""
    if SYNTHETIC_CSV_PATH.exists():
        df = pd.read_csv(SYNTHETIC_CSV_PATH)
        return df.tail(limit).reset_index(drop=True)

    from training.generate_synthetic import generate_synthetic_transactions

    df = generate_synthetic_transactions(n_rows=max(limit, 300), n_accounts=60, seed=42, output_path=None)
    return df.tail(limit).reset_index(drop=True)


async def seed_demo_workspace(db, organization_id: str, limit: int = 240) -> dict[str, int]:
    """Seed realistic transactions, risk predictions, fraud alerts, and clusters for a new org."""
    bundle = get_model_bundle()
    if bundle is None:
        return {"transactions": 0, "alerts": 0}

    df = _load_seed_dataframe(limit=limit)
    df["occurred_at"] = pd.to_datetime(df["occurred_at"], utc=True)

    scored = score_transactions_df(df, bundle=bundle)
    now = datetime.now(timezone.utc)

    tx_docs: list[dict[str, Any]] = []
    pred_docs: list[dict[str, Any]] = []
    alert_docs: list[dict[str, Any]] = []

    for row, res in zip(df.to_dict(orient="records"), scored):
        tx_id = str(row["external_tx_id"])
        occurred_at = row["occurred_at"].to_pydatetime()
        amount = float(row["amount"])
        avg_amt = float(row.get("account_avg_amount", amount))
        hour = occurred_at.hour

        tx_docs.append(
            {
                "organizationId": organization_id,
                "externalTxId": tx_id,
                "accountId": str(row["account_id"]),
                "amount": amount,
                "currency": str(row.get("currency", "INR")),
                "merchantCategory": str(row["merchant_category"]),
                "channel": str(row["channel"]),
                "country": str(row["country"]),
                "homeCountry": str(row["home_country"]),
                "deviceTrusted": bool(row["device_trusted"]),
                "occurredAt": occurred_at,
                "velocity1h": int(row.get("velocity_1h", 0)),
                "velocity24h": int(row.get("velocity_24h", 0)),
                "amountRatioToAvg": round(amount / max(avg_amt, 1.0), 4),
                "isNight": hour < 6 or hour >= 23,
                "actualFraud": int(row["is_fraud"]) if "is_fraud" in row else None,
                "createdAt": now,
            }
        )

        pred_docs.append(
            {
                "organizationId": organization_id,
                "transactionId": tx_id,
                "modelVersion": res["model_version"],
                "fraudProbability": res["fraud_probability"],
                "anomalyScore": res["anomaly_score"],
                "combinedRiskScore": res["combined_risk_score"],
                "decision": res["decision"],
                "riskTier": res["risk_tier"],
                "clusterId": res["cluster_id"],
                "clusterLabel": res["cluster_label"],
                "topDrivers": res["top_drivers"],
                "anomalyReasons": res["anomaly_reasons"],
                "latencyMs": res["latency_ms"],
                "scoredAt": occurred_at,
            }
        )

        if res["decision"] in ("review", "block"):
            priority = round(float(res["combined_risk_score"] * min(amount / 100.0, 10.0)), 4)
            alert_docs.append(
                {
                    "organizationId": organization_id,
                    "transactionId": tx_id,
                    "accountId": str(row["account_id"]),
                    "amount": amount,
                    "decision": res["decision"],
                    "riskTier": res["risk_tier"],
                    "combinedRiskScore": res["combined_risk_score"],
                    "fraudProbability": res["fraud_probability"],
                    "anomalyScore": res["anomaly_score"],
                    "priorityScore": priority,
                    "status": "open",
                    "assignedTo": None,
                    "createdAt": occurred_at,
                    "updatedAt": now,
                }
            )

    if tx_docs:
        await db["transactions"].insert_many(tx_docs, ordered=False)
    if pred_docs:
        await db["riskPredictions"].insert_many(pred_docs, ordered=False)
    if alert_docs:
        await db["fraudAlerts"].insert_many(alert_docs, ordered=False)

    for profile in bundle.get("cluster_profiles", []):
        await db["transactionClusters"].update_one(
            {"organizationId": organization_id, "clusterId": int(profile["cluster_id"])},
            {
                "$set": {
                    "organizationId": organization_id,
                    "clusterId": int(profile["cluster_id"]),
                    "label": profile["label"],
                    "txCount": profile["tx_count"],
                    "avgAmount": profile["avg_amount"],
                    "avgFraudProb": profile["observed_fraud_rate"],
                    "topCategories": [profile["dominant_category"]],
                }
            },
            upsert=True,
        )

    return {"transactions": len(tx_docs), "alerts": len(alert_docs)}
