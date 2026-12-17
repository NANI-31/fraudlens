"""Investigator alert triage and feedback resolution service."""

from datetime import datetime, timezone
from typing import Any

from bson import ObjectId

from app.api.deps import find_tenant_record_or_404
from app.services.audit_service import record_audit_log


async def resolve_fraud_alert(
    db,
    *,
    organization_id: str,
    actor_id: str,
    alert_id: str,
    outcome: str,
    reason_code: str,
    notes: str = "",
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Persist an investigator verdict, update alert status, and label the transaction."""
    alert_doc = await find_tenant_record_or_404(
        db,
        "fraudAlerts",
        alert_id,
        organization_id,
        label="fraud alert",
    )

    now = datetime.now(timezone.utc)
    await db["fraudAlerts"].update_one(
        {"_id": alert_doc["_id"], "organizationId": organization_id},
        {
            "$set": {
                "status": outcome,
                "assignedTo": actor_id,
                "updatedAt": now,
            }
        },
    )
    alert_doc["status"] = outcome
    alert_doc["assignedTo"] = actor_id
    alert_doc["updatedAt"] = now

    existing_inv = await db["investigations"].find_one(
        {"organizationId": organization_id, "alertId": str(alert_doc["_id"])}
    )

    inv_payload = {
        "organizationId": organization_id,
        "alertId": str(alert_doc["_id"]),
        "transactionId": alert_doc["transactionId"],
        "investigatorId": actor_id,
        "outcome": outcome,
        "reasonCode": reason_code.strip(),
        "notes": notes.strip(),
        "llmCaseBrief": (existing_inv or {}).get("llmCaseBrief"),
        "resolvedAt": now,
    }

    if existing_inv:
        await db["investigations"].update_one(
            {"_id": existing_inv["_id"], "organizationId": organization_id},
            {"$set": inv_payload},
        )
        inv_doc = {**existing_inv, **inv_payload}
    else:
        inv_oid = ObjectId()
        inv_doc = {"_id": inv_oid, **inv_payload}
        await db["investigations"].insert_one(inv_doc)

    if outcome in ("confirmed_fraud", "false_positive"):
        actual_label = 1 if outcome == "confirmed_fraud" else 0
        await db["transactions"].update_one(
            {"organizationId": organization_id, "externalTxId": alert_doc["transactionId"]},
            {"$set": {"actualFraud": actual_label}},
        )

    await record_audit_log(
        db,
        organization_id=organization_id,
        actor_id=actor_id,
        action="alert.resolve",
        resource_type="fraudAlert",
        resource_id=str(alert_doc["_id"]),
        metadata={
            "transaction_id": alert_doc["transactionId"],
            "outcome": outcome,
            "reason_code": reason_code.strip(),
        },
    )

    return alert_doc, inv_doc


async def compute_feedback_metrics(db, organization_id: str) -> dict[str, Any]:
    """Compute alert queue counts and investigator precision from resolved verdicts."""
    alerts = await db["fraudAlerts"].find({"organizationId": organization_id}).to_list(length=5000)
    counts = {
        "open": 0,
        "investigating": 0,
        "confirmed_fraud": 0,
        "false_positive": 0,
        "escalated": 0,
    }
    for a in alerts:
        st = a.get("status", "open")
        if st in counts:
            counts[st] += 1

    resolved_binary = counts["confirmed_fraud"] + counts["false_positive"]
    precision = (
        round(counts["confirmed_fraud"] / resolved_binary, 4) if resolved_binary > 0 else None
    )
    fp_rate = (
        round(counts["false_positive"] / resolved_binary, 4) if resolved_binary > 0 else None
    )

    return {
        "total_alerts": len(alerts),
        "counts": counts,
        "resolved_binary_count": resolved_binary,
        "investigator_precision": precision,
        "false_positive_rate": fp_rate,
    }
