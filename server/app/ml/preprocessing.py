"""Scikit-learn preprocessing pipeline, imbalance metrics, and dual-threshold cost policy."""

from typing import Any

import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    fbeta_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, RobustScaler

from app.core.constants import (
    CATEGORICAL_FEATURE_COLUMNS,
    DEFAULT_COST_POLICY,
    NUMERIC_FEATURE_COLUMNS,
)


def build_preprocessor() -> ColumnTransformer:
    """Build a leakage-safe ColumnTransformer fit strictly on training data.

    Uses RobustScaler for numeric features because transaction amounts and velocity ratios
    exhibit heavy right-tailed skew.
    """
    numeric_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", RobustScaler()),
        ]
    )
    categorical_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]
    )
    return ColumnTransformer(
        transformers=[
            ("num", numeric_pipeline, NUMERIC_FEATURE_COLUMNS),
            ("cat", categorical_pipeline, CATEGORICAL_FEATURE_COLUMNS),
        ],
        remainder="drop",
    )


def extract_feature_names(preprocessor: ColumnTransformer) -> list[str]:
    """Return ordered output feature names after ColumnTransformer encoding."""
    try:
        return [str(name) for name in preprocessor.get_feature_names_out()]
    except Exception:
        names = [f"num__{col}" for col in NUMERIC_FEATURE_COLUMNS]
        cat_encoder = preprocessor.named_transformers_["cat"].named_steps["encoder"]
        for col, cats in zip(CATEGORICAL_FEATURE_COLUMNS, cat_encoder.categories_):
            names.extend([f"cat__{col}_{cat}" for cat in cats])
        return names


def compute_recall_at_fpr(y_true: np.ndarray, y_prob: np.ndarray, max_fpr: float = 0.01) -> float:
    """Return maximum true-positive recall achievable at or below max_fpr."""
    fpr, tpr, _ = roc_curve(y_true, y_prob)
    valid = tpr[fpr <= max_fpr]
    return round(float(valid.max()) if len(valid) > 0 else 0.0, 4)


def compute_fraud_metrics(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    threshold: float = 0.50,
) -> dict[str, Any]:
    """Compute imbalance-aware classification, calibration, and confusion metrics."""
    y_true_arr = np.asarray(y_true, dtype=int)
    y_prob_arr = np.asarray(y_prob, dtype=float)
    y_pred = (y_prob_arr >= threshold).astype(int)

    tp = int(((y_pred == 1) & (y_true_arr == 1)).sum())
    fp = int(((y_pred == 1) & (y_true_arr == 0)).sum())
    fn = int(((y_pred == 0) & (y_true_arr == 1)).sum())
    tn = int(((y_pred == 0) & (y_true_arr == 0)).sum())

    return {
        "threshold": round(float(threshold), 4),
        "pr_auc": round(float(average_precision_score(y_true_arr, y_prob_arr)), 4),
        "roc_auc": round(float(roc_auc_score(y_true_arr, y_prob_arr)), 4),
        "recall_at_1pct_fpr": compute_recall_at_fpr(y_true_arr, y_prob_arr, max_fpr=0.01),
        "precision": round(float(precision_score(y_true_arr, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true_arr, y_pred, zero_division=0)), 4),
        "f1": round(float(fbeta_score(y_true_arr, y_pred, beta=1.0, zero_division=0)), 4),
        "f2": round(float(fbeta_score(y_true_arr, y_pred, beta=2.0, zero_division=0)), 4),
        "brier_score": round(float(brier_score_loss(y_true_arr, y_prob_arr)), 4),
        "confusion_matrix": {"tp": tp, "fp": fp, "fn": fn, "tn": tn},
    }


def sample_pr_curve(y_true: np.ndarray, y_prob: np.ndarray, max_points: int = 40) -> list[dict[str, float]]:
    """Return a downsampled Precision-Recall curve for frontend visualization."""
    precision, recall, thresholds = precision_recall_curve(y_true, y_prob)
    step = max(1, len(precision) // max_points)
    points: list[dict[str, float]] = []
    for idx in range(0, len(precision), step):
        th = float(thresholds[idx]) if idx < len(thresholds) else 1.0
        points.append(
            {
                "recall": round(float(recall[idx]), 4),
                "precision": round(float(precision[idx]), 4),
                "threshold": round(th, 4),
            }
        )
    return points


def evaluate_cost_policy_point(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    amounts: np.ndarray,
    review_threshold: float,
    block_threshold: float,
    chargeback_multiplier: float = DEFAULT_COST_POLICY["chargeback_multiplier"],
    fp_friction_cost: float = DEFAULT_COST_POLICY["fp_friction_cost"],
    manual_review_cost: float = DEFAULT_COST_POLICY["manual_review_cost"],
    review_catch_rate: float = DEFAULT_COST_POLICY["review_catch_rate"],
) -> dict[str, Any]:
    """Evaluate total fraud + friction + review cost for an Approve / Review / Block policy."""
    if not (0.0 < review_threshold < block_threshold < 1.0):
        raise ValueError("Thresholds must satisfy 0 < review_threshold < block_threshold < 1")

    y_arr = np.asarray(y_true, dtype=int)
    p_arr = np.asarray(y_prob, dtype=float)
    amt_arr = np.asarray(amounts, dtype=float)

    approve_mask = p_arr < review_threshold
    review_mask = (p_arr >= review_threshold) & (p_arr < block_threshold)
    block_mask = p_arr >= block_threshold

    fraud_mask = y_arr == 1
    legit_mask = y_arr == 0

    baseline_loss = float((amt_arr[fraud_mask] * chargeback_multiplier).sum())

    missed_approve_loss = float((amt_arr[approve_mask & fraud_mask] * chargeback_multiplier).sum())
    residual_review_loss = float(
        (amt_arr[review_mask & fraud_mask] * chargeback_multiplier * (1.0 - review_catch_rate)).sum()
    )
    review_ops_cost = float(review_mask.sum() * manual_review_cost)
    fp_block_friction = float((block_mask & legit_mask).sum() * fp_friction_cost)

    total_expected_loss = missed_approve_loss + residual_review_loss + review_ops_cost + fp_block_friction
    net_savings = baseline_loss - total_expected_loss

    total_frauds = max(int(fraud_mask.sum()), 1)
    caught_frauds = float((block_mask & fraud_mask).sum() + review_catch_rate * (review_mask & fraud_mask).sum())

    return {
        "review_threshold": round(float(review_threshold), 2),
        "block_threshold": round(float(block_threshold), 2),
        "approve_count": int(approve_mask.sum()),
        "review_count": int(review_mask.sum()),
        "block_count": int(block_mask.sum()),
        "false_positive_blocks": int((block_mask & legit_mask).sum()),
        "missed_frauds_approved": int((approve_mask & fraud_mask).sum()),
        "fraud_catch_rate": round(caught_frauds / total_frauds, 4),
        "review_rate": round(float(review_mask.mean()), 4),
        "block_rate": round(float(block_mask.mean()), 4),
        "baseline_unmitigated_loss": round(baseline_loss, 2),
        "missed_fraud_loss": round(missed_approve_loss + residual_review_loss, 2),
        "review_ops_cost": round(review_ops_cost, 2),
        "fp_friction_loss": round(fp_block_friction, 2),
        "total_expected_loss": round(total_expected_loss, 2),
        "net_savings": round(net_savings, 2),
    }


def optimize_cost_thresholds(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    amounts: np.ndarray,
    chargeback_multiplier: float = DEFAULT_COST_POLICY["chargeback_multiplier"],
    fp_friction_cost: float = DEFAULT_COST_POLICY["fp_friction_cost"],
    manual_review_cost: float = DEFAULT_COST_POLICY["manual_review_cost"],
    review_catch_rate: float = DEFAULT_COST_POLICY["review_catch_rate"],
) -> dict[str, Any]:
    """Grid-search (review_threshold, block_threshold) pairs to minimize total expected loss."""
    review_grid = np.round(np.arange(0.05, 0.56, 0.05), 2)
    block_grid = np.round(np.arange(0.25, 0.91, 0.05), 2)

    best_point: dict[str, Any] | None = None
    grid_points: list[dict[str, Any]] = []

    for t_rev in review_grid:
        for t_blk in block_grid:
            if t_blk <= t_rev + 0.10:
                continue
            pt = evaluate_cost_policy_point(
                y_true=y_true,
                y_prob=y_prob,
                amounts=amounts,
                review_threshold=float(t_rev),
                block_threshold=float(t_blk),
                chargeback_multiplier=chargeback_multiplier,
                fp_friction_cost=fp_friction_cost,
                manual_review_cost=manual_review_cost,
                review_catch_rate=review_catch_rate,
            )
            grid_points.append(pt)
            if best_point is None or pt["total_expected_loss"] < best_point["total_expected_loss"]:
                best_point = pt

    # Build 1D slice varying block_threshold at the optimal review_threshold for clean UI plotting
    opt_rev = best_point["review_threshold"] if best_point else DEFAULT_COST_POLICY["review_threshold"]
    curve = [pt for pt in grid_points if pt["review_threshold"] == opt_rev]

    return {
        "cost_policy": {
            "chargeback_multiplier": chargeback_multiplier,
            "fp_friction_cost": fp_friction_cost,
            "manual_review_cost": manual_review_cost,
            "review_catch_rate": review_catch_rate,
        },
        "optimal_policy": best_point,
        "curve": curve,
    }
