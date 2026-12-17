"""Transaction ledger, real-time ML risk scoring, and async CSV batch ingestion routes."""

from datetime import datetime, timezone
import re

from bson import ObjectId
from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile, status
import pandas as pd

from app.api.deps import find_tenant_record_or_404, get_current_user, get_database, require_roles
from app.core.constants import DEFAULT_COST_POLICY, Role
from app.ml.registry import get_model_bundle
from app.ml.scorer import score_transactions_df
from app.schemas.transaction import (
    RiskScoreOut,
    ScoringJobOut,
    TransactionIn,
    TransactionItemOut,
    TransactionListOut,
)
from app.services.audit_service import record_audit_log
from app.services.batch_scoring_service import persist_scored_batch, run_batch_scoring_job
from app.services.ingestion_service import (
    compute_account_causal_context,
    parse_and_archive_transaction_csv,
)

router = APIRouter(tags=["transactions"])


def _serialize_tx_item(tx_doc: dict, pred_doc: dict | None) -> TransactionItemOut:
    pred = pred_doc or {}
    return TransactionItemOut(
        external_tx_id=tx_doc["externalTxId"],
        account_id=tx_doc["accountId"],
        amount=float(tx_doc["amount"]),
        currency=tx_doc.get("currency", "INR"),
        merchant_category=tx_doc["merchantCategory"],
        channel=tx_doc["channel"],
        country=tx_doc["country"],
        home_country=tx_doc["homeCountry"],
        device_trusted=bool(tx_doc["deviceTrusted"]),
        occurred_at=tx_doc["occurredAt"],
        velocity_1h=int(tx_doc.get("velocity1h", 0)),
        velocity_24h=int(tx_doc.get("velocity24h", 0)),
        amount_ratio_to_avg=float(tx_doc.get("amountRatioToAvg", 1.0)),
        is_night=bool(tx_doc.get("isNight", False)),
        actual_fraud=tx_doc.get("actualFraud"),
        fraud_probability=pred.get("fraudProbability"),
        anomaly_score=pred.get("anomalyScore"),
        combined_risk_score=pred.get("combinedRiskScore"),
        decision=pred.get("decision"),
        risk_tier=pred.get("riskTier"),
        cluster_label=pred.get("clusterLabel"),
        top_drivers=pred.get("topDrivers") or [],
        anomaly_reasons=pred.get("anomalyReasons") or [],
    )


def _serialize_job(job_doc: dict) -> ScoringJobOut:
    return ScoringJobOut(
        id=str(job_doc["_id"]),
        job_type=job_doc["jobType"],
        status=job_doc["status"],
        total_rows=int(job_doc.get("totalRows", 0)),
        processed_rows=int(job_doc.get("processedRows", 0)),
        alerts_created=int(job_doc.get("alertsCreated", 0)),
        progress=int(job_doc.get("progress", 0)),
        error_message=job_doc.get("errorMessage"),
        storage_key=job_doc.get("storageKey"),
        created_at=job_doc["createdAt"],
    )


@router.get("/transactions", response_model=TransactionListOut)
async def list_transactions(
    decision: str | None = Query(default=None),
    risk_tier: str | None = Query(default=None),
    channel: str | None = Query(default=None),
    merchant_category: str | None = Query(default=None),
    search: str | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    current_user: dict = Depends(get_current_user),
    db=Depends(get_database),
):
    """List tenant-scoped transactions joined with their ML risk predictions."""
    org_id = current_user["organizationId"]
    tx_filter: dict = {"organizationId": org_id}

    if channel:
        tx_filter["channel"] = channel.strip().lower()
    if merchant_category:
        tx_filter["merchantCategory"] = merchant_category.strip().lower()
    if search and search.strip():
        escaped = re.escape(search.strip())
        regex = {"$regex": escaped, "$options": "i"}
        tx_filter["$or"] = [{"externalTxId": regex}, {"accountId": regex}]

    # If filtering by prediction decision or risk_tier, narrow transactionId set first
    if decision or risk_tier:
        pred_filter: dict = {"organizationId": org_id}
        if decision:
            pred_filter["decision"] = decision.strip().lower()
        if risk_tier:
            pred_filter["riskTier"] = risk_tier.strip().lower()
        pred_matches = await db["riskPredictions"].find(pred_filter).to_list(length=5000)
        matched_ids = [p["transactionId"] for p in pred_matches]
        if not matched_ids:
            return TransactionListOut(items=[], total=0, skip=skip, limit=limit)
        tx_filter["externalTxId"] = {"$in": matched_ids}

    total = await db["transactions"].count_documents(tx_filter)
    tx_docs = (
        await db["transactions"]
        .find(tx_filter)
        .sort("occurredAt", -1)
        .skip(skip)
        .limit(limit)
        .to_list(length=limit)
    )

    tx_ids = [doc["externalTxId"] for doc in tx_docs]
    pred_docs = (
        await db["riskPredictions"]
        .find({"organizationId": org_id, "transactionId": {"$in": tx_ids}})
        .to_list(length=len(tx_ids))
        if tx_ids
        else []
    )
    pred_map = {p["transactionId"]: p for p in pred_docs}

    items = [_serialize_tx_item(doc, pred_map.get(doc["externalTxId"])) for doc in tx_docs]
    return TransactionListOut(items=items, total=total, skip=skip, limit=limit)


@router.post("/transactions/score", response_model=RiskScoreOut)
async def score_transaction(
    payload: TransactionIn,
    current_user: dict = Depends(require_roles(Role.ADMIN, Role.INVESTIGATOR, Role.ANALYST)),
    db=Depends(get_database),
):
    """Score a single transaction in real time (<50ms ML path) and raise alerts when risky."""
    bundle = get_model_bundle()
    if bundle is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="ML scoring bundle is not loaded.",
        )

    org_id = current_user["organizationId"]
    org_doc = await db["organizations"].find_one({"_id": ObjectId(org_id)})
    org_policy = (org_doc or {}).get("costPolicy") or DEFAULT_COST_POLICY

    occurred_at = payload.occurred_at or datetime.now(timezone.utc)
    if occurred_at.tzinfo is None:
        occurred_at = occurred_at.replace(tzinfo=timezone.utc)

    # Use explicit caller values if provided (e.g., interactive Live Scorer); else compute causally from DB
    if (
        payload.velocity_1h is None
        or payload.velocity_24h is None
        or payload.account_avg_amount is None
    ):
        causal = await compute_account_causal_context(
            db,
            organization_id=org_id,
            account_id=payload.account_id,
            occurred_at=occurred_at,
            fallback_amount=payload.amount,
        )
        vel_1h = payload.velocity_1h if payload.velocity_1h is not None else causal["velocity_1h"]
        vel_24h = payload.velocity_24h if payload.velocity_24h is not None else causal["velocity_24h"]
        avg_amt = (
            payload.account_avg_amount
            if payload.account_avg_amount is not None
            else causal["account_avg_amount"]
        )
    else:
        vel_1h = payload.velocity_1h
        vel_24h = payload.velocity_24h
        avg_amt = payload.account_avg_amount

    row_df = pd.DataFrame(
        [
            {
                "external_tx_id": payload.external_tx_id.strip(),
                "account_id": payload.account_id.strip(),
                "amount": float(payload.amount),
                "currency": payload.currency.upper(),
                "merchant_category": payload.merchant_category,
                "channel": payload.channel,
                "country": payload.country.upper(),
                "home_country": payload.home_country.upper(),
                "device_trusted": payload.device_trusted,
                "occurred_at": occurred_at,
                "velocity_1h": int(vel_1h),
                "velocity_24h": int(vel_24h),
                "account_avg_amount": float(avg_amt),
            }
        ]
    )

    scored = score_transactions_df(row_df, bundle=bundle, policy=org_policy)
    res = scored[0]

    await persist_scored_batch(db, organization_id=org_id, df=row_df, scored=scored)

    alert_id: str | None = None
    alert_created = False
    if res["decision"] in ("review", "block"):
        alert_doc = await db["fraudAlerts"].find_one(
            {"organizationId": org_id, "transactionId": payload.external_tx_id.strip()}
        )
        if alert_doc:
            alert_created = True
            alert_id = str(alert_doc["_id"])

    if res["decision"] == "block":
        await record_audit_log(
            db,
            organization_id=org_id,
            actor_id=current_user["id"],
            action="transaction.auto_block",
            resource_type="transaction",
            resource_id=payload.external_tx_id.strip(),
            metadata={
                "fraud_probability": res["fraud_probability"],
                "anomaly_score": res["anomaly_score"],
                "amount": payload.amount,
            },
        )

    return RiskScoreOut(
        transaction_id=payload.external_tx_id.strip(),
        account_id=payload.account_id.strip(),
        amount=float(payload.amount),
        currency=payload.currency.upper(),
        model_version=res["model_version"],
        fraud_probability=res["fraud_probability"],
        anomaly_score=res["anomaly_score"],
        combined_risk_score=res["combined_risk_score"],
        decision=res["decision"],
        risk_tier=res["risk_tier"],
        cluster_id=res["cluster_id"],
        cluster_label=res["cluster_label"],
        top_drivers=res["top_drivers"],
        anomaly_reasons=res["anomaly_reasons"],
        alert_created=alert_created,
        alert_id=alert_id,
        velocity_1h=int(vel_1h),
        velocity_24h=int(vel_24h),
        account_avg_amount=float(avg_amt),
        latency_ms=res["latency_ms"],
    )


@router.post(
    "/transactions/upload-csv",
    response_model=ScoringJobOut,
    status_code=status.HTTP_202_ACCEPTED,
)
async def upload_transactions_csv(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    current_user: dict = Depends(require_roles(Role.ADMIN, Role.INVESTIGATOR, Role.ANALYST)),
    db=Depends(get_database),
):
    """Ingest a CSV of transactions, store in R2/disk, and batch-score asynchronously."""
    org_id = current_user["organizationId"]
    raw_bytes = await file.read()

    df, storage_key = parse_and_archive_transaction_csv(
        organization_id=org_id,
        filename=file.filename or "transactions.csv",
        raw_bytes=raw_bytes,
    )

    org_doc = await db["organizations"].find_one({"_id": ObjectId(org_id)})
    org_policy = (org_doc or {}).get("costPolicy") or DEFAULT_COST_POLICY

    now = datetime.now(timezone.utc)
    job_oid = ObjectId()
    job_doc = {
        "_id": job_oid,
        "organizationId": org_id,
        "jobType": "csv_ingest_score",
        "status": "queued",
        "totalRows": int(len(df)),
        "processedRows": 0,
        "alertsCreated": 0,
        "progress": 0,
        "errorMessage": None,
        "storageKey": storage_key,
        "createdAt": now,
        "updatedAt": now,
    }
    await db["scoringJobs"].insert_one(job_doc)

    background_tasks.add_task(
        run_batch_scoring_job,
        db,
        organization_id=org_id,
        actor_id=current_user["id"],
        job_id=str(job_oid),
        df=df,
        cost_policy=org_policy,
    )

    return _serialize_job(job_doc)


@router.get("/transactions/{external_tx_id}", response_model=TransactionItemOut)
async def get_transaction_detail(
    external_tx_id: str,
    current_user: dict = Depends(get_current_user),
    db=Depends(get_database),
):
    """Return a single transaction and its ML risk explanation for the caller's organization."""
    org_id = current_user["organizationId"]
    tx_doc = await db["transactions"].find_one(
        {"organizationId": org_id, "externalTxId": external_tx_id}
    )
    if not tx_doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction not found.",
        )

    pred_doc = await db["riskPredictions"].find_one(
        {"organizationId": org_id, "transactionId": external_tx_id}
    )
    return _serialize_tx_item(tx_doc, pred_doc)


@router.get("/jobs/{job_id}", response_model=ScoringJobOut)
async def get_scoring_job(
    job_id: str,
    current_user: dict = Depends(get_current_user),
    db=Depends(get_database),
):
    """Poll status and progress of an asynchronous CSV batch scoring job."""
    job_doc = await find_tenant_record_or_404(
        db,
        "scoringJobs",
        job_id,
        current_user["organizationId"],
        label="scoring job",
    )
    return _serialize_job(job_doc)
