"""Background CSV batch scoring and alert generation service."""

from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
import pandas as pd

from app.ml.registry import get_model_bundle
from app.ml.scorer import score_transactions_df
from app.services.audit_service import record_audit_log


async def persist_scored_batch(
    db,
    *,
    organization_id: str,
    df: pd.DataFrame,
    scored: list[dict[str, Any]],
) -> int:
    """Upsert scored transactions, predictions, and fraud alerts into MongoDB."""
    now = datetime.now(timezone.utc)
    alerts_created = 0

    for row, res in zip(df.to_dict(orient="records"), scored):
        tx_id = str(row["external_tx_id"])
        occurred_at = (
            row["occurred_at"].to_pydatetime()
            if hasattr(row["occurred_at"], "to_pydatetime")
            else row["occurred_at"]
        )
        amount = float(row["amount"])
        avg_amt = float(row.get("account_avg_amount", amount))
        hour = occurred_at.hour
        actual_val = None
        if "is_fraud" in row and pd.notna(row["is_fraud"]):
            actual_val = int(row["is_fraud"])

        await db["transactions"].update_one(
            {"organizationId": organization_id, "externalTxId": tx_id},
            {
                "$set": {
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
                    "actualFraud": actual_val,
                    "createdAt": now,
                }
            },
            upsert=True,
        )

        await db["riskPredictions"].update_one(
            {"organizationId": organization_id, "transactionId": tx_id},
            {
                "$set": {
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
                    "scoredAt": now,
                }
            },
            upsert=True,
        )

        if res["decision"] in ("review", "block"):
            priority = round(float(res["combined_risk_score"] * min(amount / 100.0, 10.0)), 4)
            existing_alert = await db["fraudAlerts"].find_one(
                {"organizationId": organization_id, "transactionId": tx_id}
            )
            if not existing_alert:
                alerts_created += 1
            await db["fraudAlerts"].update_one(
                {"organizationId": organization_id, "transactionId": tx_id},
                {
                    "$set": {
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
                        "status": existing_alert["status"] if existing_alert else "open",
                        "assignedTo": existing_alert.get("assignedTo") if existing_alert else None,
                        "createdAt": existing_alert["createdAt"] if existing_alert else now,
                        "updatedAt": now,
                    }
                },
                upsert=True,
            )

    return alerts_created


async def run_batch_scoring_job(
    db,
    *,
    organization_id: str,
    actor_id: str,
    job_id: str,
    df: pd.DataFrame,
    cost_policy: dict[str, Any] | None = None,
    chunk_size: int = 100,
) -> None:
    """Execute batch CSV scoring in chunks and update scoringJobs progress in MongoDB."""
    job_oid = ObjectId(job_id)
    total_rows = len(df)

    try:
        bundle = get_model_bundle()
        if bundle is None:
            raise RuntimeError("ML model bundle is not loaded.")

        await db["scoringJobs"].update_one(
            {"_id": job_oid, "organizationId": organization_id},
            {"$set": {"status": "running", "updatedAt": datetime.now(timezone.utc)}},
        )

        processed = 0
        total_alerts = 0
        for start in range(0, total_rows, chunk_size):
            chunk_df = df.iloc[start : start + chunk_size].copy()
            scored = score_transactions_df(chunk_df, bundle=bundle, policy=cost_policy)
            total_alerts += await persist_scored_batch(
                db,
                organization_id=organization_id,
                df=chunk_df,
                scored=scored,
            )
            processed += len(chunk_df)
            pct = int(round((processed / max(total_rows, 1)) * 100))
            await db["scoringJobs"].update_one(
                {"_id": job_oid, "organizationId": organization_id},
                {
                    "$set": {
                        "processedRows": processed,
                        "alertsCreated": total_alerts,
                        "progress": pct,
                        "updatedAt": datetime.now(timezone.utc),
                    }
                },
            )

        await db["scoringJobs"].update_one(
            {"_id": job_oid, "organizationId": organization_id},
            {
                "$set": {
                    "status": "completed",
                    "progress": 100,
                    "processedRows": total_rows,
                    "alertsCreated": total_alerts,
                    "updatedAt": datetime.now(timezone.utc),
                }
            },
        )

        await record_audit_log(
            db,
            organization_id=organization_id,
            actor_id=actor_id,
            action="transactions.batch_score",
            resource_type="scoringJob",
            resource_id=job_id,
            metadata={"total_rows": total_rows, "alerts_created": total_alerts},
        )
    except Exception as exc:
        await db["scoringJobs"].update_one(
            {"_id": job_oid, "organizationId": organization_id},
            {
                "$set": {
                    "status": "failed",
                    "errorMessage": str(exc),
                    "updatedAt": datetime.now(timezone.utc),
                }
            },
        )
