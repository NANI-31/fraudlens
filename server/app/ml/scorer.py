"""Deterministic transaction scoring, anomaly fusion, clustering, and local driver explanations."""

import time
from typing import Any

import numpy as np
import pandas as pd

from app.core.constants import DEFAULT_COST_POLICY
from app.ml.features import engineer_transaction_features
from app.ml.preprocessing import extract_feature_names


def _decision_for_scores(
    fraud_prob: float,
    anomaly_score: float,
    review_threshold: float,
    block_threshold: float,
) -> tuple[float, str, str]:
    """Combine calibrated fraud probability and anomaly score into Approve / Review / Block."""
    combined = round(float(np.clip(0.85 * fraud_prob + 0.15 * anomaly_score, 0.0, 1.0)), 4)

    if fraud_prob >= block_threshold or combined >= block_threshold:
        decision = "block"
        tier = "critical"
    elif fraud_prob >= review_threshold or combined >= review_threshold or anomaly_score >= 0.90:
        decision = "review"
        tier = "high"
    else:
        decision = "approve"
        tier = "medium" if combined >= (review_threshold * 0.5) else "low"

    return combined, decision, tier


def _extract_row_drivers(
    X_row: pd.DataFrame,
    X_matrix_row: np.ndarray,
    uncalibrated_pipeline: Any,
    feature_names: list[str],
    top_k: int = 5,
) -> list[dict[str, Any]]:
    """Compute signed per-feature risk contributions for a single scored transaction."""
    clf = uncalibrated_pipeline.named_steps["classifier"]

    if hasattr(clf, "coef_"):
        weights = np.asarray(clf.coef_[0], dtype=float)
        contribs = weights * X_matrix_row
    elif hasattr(clf, "feature_importances_"):
        importances = np.asarray(clf.feature_importances_, dtype=float)
        contribs = importances * np.sign(X_matrix_row) * np.minimum(np.abs(X_matrix_row), 3.0)
    else:
        contribs = np.zeros_like(X_matrix_row)

    ranked = sorted(
        zip(feature_names, contribs),
        key=lambda item: abs(float(item[1])),
        reverse=True,
    )[:top_k]

    drivers: list[dict[str, Any]] = []
    for raw_name, contrib in ranked:
        clean_name = raw_name.replace("num__", "").replace("cat__", "")
        if clean_name in X_row.columns:
            val_str = str(round(float(X_row[clean_name].iloc[0]), 2))
        elif clean_name.startswith("merchant_category_"):
            val_str = clean_name.removeprefix("merchant_category_")
            clean_name = "merchant_category"
        elif clean_name.startswith("channel_"):
            val_str = clean_name.removeprefix("channel_")
            clean_name = "channel"
        else:
            val_str = "active"

        drivers.append(
            {
                "feature": clean_name,
                "value": val_str,
                "contribution": round(float(contrib), 4),
                "direction": "increases_risk" if float(contrib) >= 0 else "reduces_risk",
            }
        )
    return drivers


def _build_anomaly_reasons(raw_row: pd.Series, feat_row: pd.Series, anomaly_score: float) -> list[str]:
    """Generate deterministic human-readable reasons explaining elevated fraud/anomaly flags."""
    reasons: list[str] = []
    if float(feat_row["country_mismatch"]) == 1.0:
        reasons.append(f"Cross-border country mismatch ({raw_row['country']} vs home {raw_row['home_country']})")
    if float(feat_row["untrusted_device"]) == 1.0:
        reasons.append("Untrusted or unrecognized device fingerprint")
    if float(feat_row["amount_ratio_to_avg"]) >= 2.2:
        reasons.append(f"Amount is {float(feat_row['amount_ratio_to_avg']):.1f}x account historical average")
    if float(feat_row["velocity_1h"]) >= 2.0:
        reasons.append(f"Rapid 1-hour burst ({int(feat_row['velocity_1h'])} prior transactions)")
    if float(feat_row["is_night"]) == 1.0:
        reasons.append("Late-night transaction window (23:00–06:00 UTC)")
    if float(feat_row["high_risk_category"]) == 1.0:
        reasons.append(f"Elevated-risk merchant category ({raw_row['merchant_category']})")
    if anomaly_score >= 0.75:
        reasons.append(f"IsolationForest structural outlier (score {anomaly_score:.2f})")
    return reasons[:4]


def score_transactions_df(
    raw_df: pd.DataFrame,
    bundle: dict[str, Any],
    policy: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """Score a DataFrame of transactions using calibrated classifier, IsolationForest, and KMeans."""
    if raw_df.empty:
        return []

    t0 = time.perf_counter()
    active_policy = {**DEFAULT_COST_POLICY, **(bundle.get("optimal_policy") or {}), **(policy or {})}
    review_th = float(active_policy["review_threshold"])
    block_th = float(active_policy["block_threshold"])

    feats_df = engineer_transaction_features(raw_df)
    cal_pipe = bundle["calibrated_pipeline"]
    uncal_pipe = bundle["uncalibrated_pipeline"]
    preprocessor = bundle["preprocessor"]
    iso_forest = bundle["isolation_forest"]
    bounds = bundle["anomaly_score_bounds"]
    kmeans = bundle["kmeans_model"]
    cluster_map = {int(c["cluster_id"]): c["label"] for c in bundle.get("cluster_profiles", [])}
    feature_names = extract_feature_names(preprocessor)

    fraud_probs = cal_pipe.predict_proba(feats_df)[:, 1]
    X_matrix = preprocessor.transform(feats_df)

    raw_anomaly = -iso_forest.decision_function(X_matrix)
    span = max(float(bounds["high"]) - float(bounds["low"]), 1e-6)
    anomaly_scores = np.clip((raw_anomaly - float(bounds["low"])) / span, 0.0, 1.0)
    cluster_ids = kmeans.predict(X_matrix)

    total_ms = (time.perf_counter() - t0) * 1000.0
    per_row_ms = round(total_ms / max(len(raw_df), 1), 3)

    results: list[dict[str, Any]] = []
    for idx in range(len(raw_df)):
        f_prob = round(float(fraud_probs[idx]), 4)
        a_score = round(float(anomaly_scores[idx]), 4)
        combined, decision, tier = _decision_for_scores(f_prob, a_score, review_th, block_th)
        cid = int(cluster_ids[idx])

        raw_row = raw_df.iloc[idx]
        feat_row = feats_df.iloc[idx]
        drivers = _extract_row_drivers(
            feats_df.iloc[[idx]],
            X_matrix[idx],
            uncal_pipe,
            feature_names,
            top_k=5,
        )
        reasons = _build_anomaly_reasons(raw_row, feat_row, a_score)

        results.append(
            {
                "model_version": bundle["model_version"],
                "fraud_probability": f_prob,
                "anomaly_score": a_score,
                "combined_risk_score": combined,
                "decision": decision,
                "risk_tier": tier,
                "cluster_id": cid,
                "cluster_label": cluster_map.get(cid, f"Cluster {cid}"),
                "top_drivers": drivers,
                "anomaly_reasons": reasons,
                "latency_ms": per_row_ms,
            }
        )
    return results
