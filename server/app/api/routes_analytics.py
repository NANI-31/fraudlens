"""Overview KPIs, K-Means behavioral clusters, IsolationForest outliers, PSI drift, and feedback analytics."""

from collections import defaultdict

from fastapi import APIRouter, Depends

from app.api.deps import get_current_user, get_database
from app.ml.drift import compute_drift_report
from app.ml.registry import load_reference_stats
from app.services.feedback_service import compute_feedback_metrics

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/overview")
async def get_overview_analytics(
    current_user: dict = Depends(get_current_user),
    db=Depends(get_database),
):
    """Aggregate real-time monitoring KPIs, decision mix, category exposure, and feedback precision."""
    org_id = current_user["organizationId"]
    tx_docs = await db["transactions"].find({"organizationId": org_id}).to_list(length=5000)
    pred_docs = await db["riskPredictions"].find({"organizationId": org_id}).to_list(length=5000)

    pred_map = {p["transactionId"]: p for p in pred_docs}

    total_tx = len(tx_docs)
    total_volume = sum(float(t.get("amount", 0.0)) for t in tx_docs)

    decision_counts = {"approve": 0, "review": 0, "block": 0}
    tier_counts = {"critical": 0, "high": 0, "medium": 0, "low": 0}
    cat_stats: dict[str, dict] = defaultdict(lambda: {"count": 0, "flagged": 0, "volume": 0.0})

    flagged_exposure = 0.0
    prob_sum = 0.0
    lat_sum = 0.0
    scored_count = 0

    for tx in tx_docs:
        pred = pred_map.get(tx["externalTxId"])
        amt = float(tx.get("amount", 0.0))
        cat = tx.get("merchantCategory", "retail")
        cat_stats[cat]["count"] += 1
        cat_stats[cat]["volume"] += amt

        if pred:
            scored_count += 1
            dec = pred.get("decision", "approve")
            tier = pred.get("riskTier", "low")
            if dec in decision_counts:
                decision_counts[dec] += 1
            if tier in tier_counts:
                tier_counts[tier] += 1
            if dec in ("review", "block"):
                flagged_exposure += amt
                cat_stats[cat]["flagged"] += 1
            prob_sum += float(pred.get("fraudProbability", 0.0))
            lat_sum += float(pred.get("latencyMs", 0.0))

    feedback = await compute_feedback_metrics(db, org_id)

    category_breakdown = [
        {
            "merchant_category": cat,
            "tx_count": vals["count"],
            "flagged_count": vals["flagged"],
            "volume_inr": round(vals["volume"], 2),
        }
        for cat, vals in sorted(cat_stats.items(), key=lambda item: item[1]["flagged"], reverse=True)
    ]

    return {
        "total_transactions": total_tx,
        "total_volume_inr": round(total_volume, 2),
        "flagged_exposure_inr": round(flagged_exposure, 2),
        "decision_counts": decision_counts,
        "risk_tier_counts": tier_counts,
        "avg_fraud_probability": round(prob_sum / max(scored_count, 1), 4),
        "avg_latency_ms": round(lat_sum / max(scored_count, 1), 3),
        "open_alerts": feedback["counts"]["open"] + feedback["counts"]["investigating"],
        "confirmed_fraud_count": feedback["counts"]["confirmed_fraud"],
        "false_positive_count": feedback["counts"]["false_positive"],
        "investigator_precision": feedback["investigator_precision"],
        "category_breakdown": category_breakdown,
    }


@router.get("/clusters")
async def get_clusters_and_anomalies(
    current_user: dict = Depends(get_current_user),
    db=Depends(get_database),
):
    """Return exploratory K-Means behavioral clusters and top IsolationForest anomalies."""
    org_id = current_user["organizationId"]
    cluster_docs = (
        await db["transactionClusters"]
        .find({"organizationId": org_id})
        .sort("clusterId", 1)
        .to_list(length=20)
    )

    pred_docs = (
        await db["riskPredictions"]
        .find({"organizationId": org_id})
        .sort("anomalyScore", -1)
        .to_list(length=500)
    )

    # Compute live tenant distribution across cluster labels
    live_cluster_counts: dict[int, dict] = defaultdict(lambda: {"count": 0, "sum_prob": 0.0, "sum_anom": 0.0})
    for p in pred_docs:
        cid = int(p.get("clusterId", 0))
        live_cluster_counts[cid]["count"] += 1
        live_cluster_counts[cid]["sum_prob"] += float(p.get("fraudProbability", 0.0))
        live_cluster_counts[cid]["sum_anom"] += float(p.get("anomalyScore", 0.0))

    clusters = []
    for c in cluster_docs:
        cid = int(c["clusterId"])
        live = live_cluster_counts.get(cid)
        clusters.append(
            {
                "cluster_id": cid,
                "label": c["label"],
                "baseline_tx_count": c["txCount"],
                "avg_amount": c["avgAmount"],
                "baseline_fraud_rate": c["avgFraudProb"],
                "top_categories": c.get("topCategories", []),
                "live_tx_count": live["count"] if live else 0,
                "live_avg_fraud_prob": round(live["sum_prob"] / live["count"], 4) if live and live["count"] else 0.0,
                "live_avg_anomaly_score": round(live["sum_anom"] / live["count"], 4) if live and live["count"] else 0.0,
            }
        )

    top_anomalies = []
    high_anom_preds = [p for p in pred_docs if float(p.get("anomalyScore", 0.0)) >= 0.65][:25]
    if high_anom_preds:
        tx_ids = [p["transactionId"] for p in high_anom_preds]
        tx_docs = (
            await db["transactions"]
            .find({"organizationId": org_id, "externalTxId": {"$in": tx_ids}})
            .to_list(length=len(tx_ids))
        )
        tx_map = {t["externalTxId"]: t for t in tx_docs}
        for p in high_anom_preds:
            tx = tx_map.get(p["transactionId"], {})
            top_anomalies.append(
                {
                    "transaction_id": p["transactionId"],
                    "account_id": tx.get("accountId", ""),
                    "amount": float(tx.get("amount", 0.0)),
                    "merchant_category": tx.get("merchantCategory", ""),
                    "channel": tx.get("channel", ""),
                    "country": tx.get("country", ""),
                    "fraud_probability": float(p.get("fraudProbability", 0.0)),
                    "anomaly_score": float(p.get("anomalyScore", 0.0)),
                    "decision": p.get("decision", "review"),
                    "cluster_label": p.get("clusterLabel", ""),
                    "anomaly_reasons": p.get("anomalyReasons", []),
                }
            )

    return {
        "note": "K-Means segments summarize behavioral profiles for exploratory review only; fraud scoring uses calibrated supervised ML + IsolationForest.",
        "clusters": clusters,
        "top_anomalies": top_anomalies,
    }


@router.get("/drift")
async def get_drift_analytics(
    current_user: dict = Depends(get_current_user),
    db=Depends(get_database),
):
    """Compare live tenant transaction features & scores against training reference bins via PSI."""
    org_id = current_user["organizationId"]
    tx_docs = (
        await db["transactions"]
        .find({"organizationId": org_id})
        .sort("occurredAt", -1)
        .to_list(length=1000)
    )
    pred_docs = (
        await db["riskPredictions"]
        .find({"organizationId": org_id})
        .sort("scoredAt", -1)
        .to_list(length=1000)
    )

    observed = {
        "amount": [float(t.get("amount", 0.0)) for t in tx_docs],
        "amount_ratio_to_avg": [float(t.get("amountRatioToAvg", 1.0)) for t in tx_docs],
        "velocity_1h": [float(t.get("velocity1h", 0)) for t in tx_docs],
        "velocity_24h": [float(t.get("velocity24h", 0)) for t in tx_docs],
        "fraud_probability": [float(p.get("fraudProbability", 0.0)) for p in pred_docs],
    }
    return compute_drift_report(load_reference_stats(), observed)


@router.get("/feedback")
async def get_feedback_analytics(
    current_user: dict = Depends(get_current_user),
    db=Depends(get_database),
):
    """Return alert triage funnel metrics and recent investigator resolutions."""
    org_id = current_user["organizationId"]
    metrics = await compute_feedback_metrics(db, org_id)
    recent = (
        await db["investigations"]
        .find({"organizationId": org_id})
        .sort("resolvedAt", -1)
        .to_list(length=20)
    )
    recent_items = [
        {
            "id": str(r["_id"]),
            "alert_id": r["alertId"],
            "transaction_id": r["transactionId"],
            "outcome": r["outcome"],
            "reason_code": r["reasonCode"],
            "notes": r.get("notes", ""),
            "resolved_at": r["resolvedAt"],
        }
        for r in recent
    ]
    return {**metrics, "recent_resolutions": recent_items}
