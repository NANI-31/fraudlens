"""Fraud investigation queue, alert triage, LLM case brief, and feedback endpoints."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.deps import find_tenant_record_or_404, get_current_user, get_database, require_roles
from app.api.routes_transactions import _serialize_tx_item
from app.core.constants import Role
from app.ml.explainer import generate_llm_case_brief
from app.schemas.queue import (
    AlertDetailOut,
    AlertItemOut,
    AlertListOut,
    CaseBriefOut,
    InvestigationOut,
    InvestigationVerdictIn,
)
from app.services.feedback_service import resolve_fraud_alert

router = APIRouter(prefix="/queue", tags=["queue"])


def _serialize_alert(doc: dict) -> AlertItemOut:
    return AlertItemOut(
        id=str(doc["_id"]),
        transaction_id=doc["transactionId"],
        account_id=doc["accountId"],
        amount=float(doc["amount"]),
        decision=doc["decision"],
        risk_tier=doc["riskTier"],
        combined_risk_score=float(doc["combinedRiskScore"]),
        fraud_probability=float(doc["fraudProbability"]),
        anomaly_score=float(doc["anomalyScore"]),
        priority_score=float(doc["priorityScore"]),
        status=doc["status"],
        assigned_to=doc.get("assignedTo"),
        created_at=doc["createdAt"],
        updated_at=doc["updatedAt"],
    )


def _serialize_investigation(doc: dict) -> InvestigationOut:
    return InvestigationOut(
        id=str(doc["_id"]),
        alert_id=doc["alertId"],
        transaction_id=doc["transactionId"],
        investigator_id=doc["investigatorId"],
        outcome=doc["outcome"],
        reason_code=doc["reasonCode"],
        notes=doc.get("notes", ""),
        llm_case_brief=doc.get("llmCaseBrief"),
        resolved_at=doc["resolvedAt"],
    )


@router.get("", response_model=AlertListOut)
async def list_queue(
    status_filter: str | None = Query(default=None, alias="status"),
    risk_tier: str | None = Query(default=None),
    decision: str | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    current_user: dict = Depends(get_current_user),
    db=Depends(get_database),
):
    """List prioritized fraud alerts scoped strictly to the caller's organization."""
    filt: dict = {"organizationId": current_user["organizationId"]}
    if status_filter:
        filt["status"] = status_filter.strip().lower()
    if risk_tier:
        filt["riskTier"] = risk_tier.strip().lower()
    if decision:
        filt["decision"] = decision.strip().lower()

    total = await db["fraudAlerts"].count_documents(filt)
    docs = (
        await db["fraudAlerts"]
        .find(filt)
        .sort("priorityScore", -1)
        .skip(skip)
        .limit(limit)
        .to_list(length=limit)
    )
    return AlertListOut(
        items=[_serialize_alert(d) for d in docs],
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get("/{alert_id}", response_model=AlertDetailOut)
async def get_alert_detail(
    alert_id: str,
    current_user: dict = Depends(get_current_user),
    db=Depends(get_database),
):
    """Retrieve alert metadata, linked transaction, ML risk drivers, and investigation verdict."""
    org_id = current_user["organizationId"]
    alert_doc = await find_tenant_record_or_404(
        db, "fraudAlerts", alert_id, org_id, label="fraud alert"
    )
    tx_id = alert_doc["transactionId"]

    tx_doc = await db["transactions"].find_one({"organizationId": org_id, "externalTxId": tx_id})
    pred_doc = await db["riskPredictions"].find_one({"organizationId": org_id, "transactionId": tx_id})
    inv_doc = await db["investigations"].find_one({"organizationId": org_id, "alertId": str(alert_doc["_id"])})

    return AlertDetailOut(
        alert=_serialize_alert(alert_doc),
        transaction=_serialize_tx_item(tx_doc, pred_doc) if tx_doc else None,
        top_drivers=(pred_doc or {}).get("topDrivers") or [],
        anomaly_reasons=(pred_doc or {}).get("anomalyReasons") or [],
        cluster_label=(pred_doc or {}).get("clusterLabel"),
        investigation=_serialize_investigation(inv_doc) if inv_doc else None,
    )


@router.patch("/{alert_id}/claim", response_model=AlertItemOut)
async def claim_alert(
    alert_id: str,
    current_user: dict = Depends(require_roles(Role.ADMIN, Role.INVESTIGATOR)),
    db=Depends(get_database),
):
    """Claim an open fraud alert and move it into 'investigating' status."""
    org_id = current_user["organizationId"]
    alert_doc = await find_tenant_record_or_404(
        db, "fraudAlerts", alert_id, org_id, label="fraud alert"
    )
    now = datetime.now(timezone.utc)
    await db["fraudAlerts"].update_one(
        {"_id": alert_doc["_id"], "organizationId": org_id},
        {
            "$set": {
                "status": "investigating",
                "assignedTo": current_user["id"],
                "updatedAt": now,
            }
        },
    )
    alert_doc["status"] = "investigating"
    alert_doc["assignedTo"] = current_user["id"]
    alert_doc["updatedAt"] = now
    return _serialize_alert(alert_doc)


@router.post("/{alert_id}/resolve")
async def resolve_alert(
    alert_id: str,
    payload: InvestigationVerdictIn,
    current_user: dict = Depends(require_roles(Role.ADMIN, Role.INVESTIGATOR)),
    db=Depends(get_database),
):
    """Record investigator verdict (confirmed_fraud, false_positive, or escalated)."""
    alert_doc, inv_doc = await resolve_fraud_alert(
        db,
        organization_id=current_user["organizationId"],
        actor_id=current_user["id"],
        alert_id=alert_id,
        outcome=payload.outcome,
        reason_code=payload.reason_code,
        notes=payload.notes,
    )
    return {
        "alert": _serialize_alert(alert_doc),
        "investigation": _serialize_investigation(inv_doc),
    }


@router.post("/{alert_id}/brief", response_model=CaseBriefOut)
async def create_case_brief(
    alert_id: str,
    current_user: dict = Depends(require_roles(Role.ADMIN, Role.INVESTIGATOR)),
    db=Depends(get_database),
):
    """Summarize pre-computed ML evidence into an investigator case brief."""
    org_id = current_user["organizationId"]
    alert_doc = await find_tenant_record_or_404(
        db, "fraudAlerts", alert_id, org_id, label="fraud alert"
    )
    tx_id = alert_doc["transactionId"]

    tx_doc = await db["transactions"].find_one({"organizationId": org_id, "externalTxId": tx_id})
    pred_doc = await db["riskPredictions"].find_one({"organizationId": org_id, "transactionId": tx_id})
    if not tx_doc or not pred_doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction or prediction record not found for alert.",
        )

    result = await generate_llm_case_brief(tx_doc, pred_doc)
    await db["investigations"].update_one(
        {"organizationId": org_id, "alertId": str(alert_doc["_id"])},
        {"$set": {"llmCaseBrief": result["brief"]}},
    )

    return CaseBriefOut(
        alert_id=str(alert_doc["_id"]),
        transaction_id=tx_id,
        brief=result["brief"],
        source=result["source"],
    )
