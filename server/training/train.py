"""Leakage-free temporal training for FraudLens: LogReg, RandomForest, Calibration, IsoForest, KMeans."""

from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.cluster import KMeans
from sklearn.ensemble import IsolationForest, RandomForestClassifier
from sklearn.frozen import FrozenEstimator
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV, TimeSeriesSplit
from sklearn.pipeline import Pipeline

from app.core.constants import (
    DEFAULT_COST_POLICY,
    MODEL_FEATURE_COLUMNS,
    NUMERIC_FEATURE_COLUMNS,
)
from app.ml.preprocessing import (
    build_preprocessor,
    compute_fraud_metrics,
    evaluate_cost_policy_point,
    optimize_cost_thresholds,
    sample_pr_curve,
)
from training.build_reference_stats import export_reference_stats
from training.evaluate import extract_top_feature_importances, load_temporal_splits
from training.generate_synthetic import (
    ARTIFACTS_DIR,
    DEFAULT_BUNDLE_PATH,
    DEFAULT_SYNTHETIC_PATH,
    generate_synthetic_transactions,
)
from training.optimize_threshold import run_threshold_optimization


def _candidate_specs() -> list[tuple[str, object, dict]]:
    return [
        (
            "logistic_regression",
            LogisticRegression(max_iter=2000, random_state=42),
            {
                "classifier__alpha": [0.5, 1.0, 2.0, 5.0],
                "classifier__class_weight": ["balanced"],
            },
        ),
        (
            "random_forest",
            RandomForestClassifier(random_state=42, n_jobs=-1),
            {
                "classifier__n_estimators": [120, 200],
                "classifier__max_depth": [6, 10, None],
                "classifier__min_samples_leaf": [5, 15],
                "classifier__class_weight": ["balanced_subsample"],
            },
        ),
    ]


def _build_cluster_profiles(
    X_train: pd.DataFrame,
    y_train: np.ndarray,
    cluster_ids: np.ndarray,
) -> list[dict[str, Any]]:
    """Summarize exploratory K-Means behavioral segments without acting as a fraud classifier."""
    df_seg = X_train.copy()
    df_seg["cluster_id"] = cluster_ids
    df_seg["is_fraud"] = y_train

    profiles: list[dict[str, Any]] = []
    for cid in sorted(df_seg["cluster_id"].unique()):
        sub = df_seg[df_seg["cluster_id"] == cid]
        avg_amt = float(sub["amount"].mean())
        mismatch_rate = float(sub["country_mismatch"].mean())
        night_rate = float(sub["is_night"].mean())
        avg_vel = float(sub["velocity_1h"].mean())
        top_cat = str(sub["merchant_category"].mode().iloc[0])
        top_chan = str(sub["channel"].mode().iloc[0])

        if mismatch_rate > 0.35:
            label = "Cross-Border / Geo-Mismatch"
        elif avg_vel >= 1.2:
            label = "High-Velocity Burst Activity"
        elif avg_amt >= float(df_seg["amount"].quantile(0.80)):
            label = "High-Ticket Transactions"
        elif night_rate > 0.35:
            label = "Late-Night Digital & Wallet"
        else:
            label = f"Standard {top_chan.replace('_', ' ').title()} ({top_cat})"

        profiles.append(
            {
                "cluster_id": int(cid),
                "label": label,
                "tx_count": int(len(sub)),
                "tx_share": round(float(len(sub) / max(len(df_seg), 1)), 4),
                "avg_amount": round(avg_amt, 2),
                "avg_velocity_1h": round(avg_vel, 2),
                "country_mismatch_rate": round(mismatch_rate, 4),
                "night_rate": round(night_rate, 4),
                "observed_fraud_rate": round(float(sub["is_fraud"].mean()), 4),
                "dominant_category": top_cat,
                "dominant_channel": top_chan,
            }
        )
    return profiles


def train_and_export(
    csv_path: Path = DEFAULT_SYNTHETIC_PATH,
    bundle_path: Path = DEFAULT_BUNDLE_PATH,
) -> dict[str, Any]:
    """Train supervised classifiers, IsolationForest, KMeans, calibrate probabilities, and export artifacts."""
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    if not csv_path.exists():
        generate_synthetic_transactions(output_path=csv_path)

    splits = load_temporal_splits(csv_path=csv_path)
    X_train, y_train = splits["X_train"], splits["y_train"]
    X_val, y_val = splits["X_val"], splits["y_val"]
    X_test, y_test = splits["X_test"], splits["y_test"]

    cv = TimeSeriesSplit(n_splits=4)

    comparisons: list[dict[str, Any]] = []
    best_record: dict[str, Any] | None = None
    best_calibrated = None
    best_uncalibrated = None

    for name, estimator, param_grid in _candidate_specs():
        pipe = Pipeline(
            steps=[
                ("preprocessor", build_preprocessor()),
                ("classifier", estimator),
            ]
        )
        grid = GridSearchCV(
            estimator=pipe,
            param_grid=param_grid,
            scoring="average_precision",
            cv=cv,
            n_jobs=-1,
            refit=True,
        )
        grid.fit(X_train, y_train)

        uncalibrated = grid.best_estimator_
        # Calibrate strictly on chronological validation split (zero test leakage)
        calibrated = CalibratedClassifierCV(
            estimator=FrozenEstimator(uncalibrated),
            method="sigmoid",
        )
        calibrated.fit(X_val, y_val)

        raw_test_probs = uncalibrated.predict_proba(X_test)[:, 1]
        cal_test_probs = calibrated.predict_proba(X_test)[:, 1]
        cal_val_probs = calibrated.predict_proba(X_val)[:, 1]

        val_metrics = compute_fraud_metrics(y_val, cal_val_probs, threshold=0.50)
        raw_metrics = compute_fraud_metrics(y_test, raw_test_probs, threshold=0.50)
        cal_metrics = compute_fraud_metrics(y_test, cal_test_probs, threshold=0.50)

        record = {
            "algorithm": name,
            "cv_pr_auc": round(float(grid.best_score_), 4),
            "best_params": {k.replace("classifier__", ""): v for k, v in grid.best_params_.items()},
            "val_calibrated": val_metrics,
            "test_raw": raw_metrics,
            "test_calibrated": cal_metrics,
            "pr_curve": sample_pr_curve(y_test, cal_test_probs),
            "feature_importance": extract_top_feature_importances(uncalibrated),
        }
        comparisons.append(record)

        score_tuple = (val_metrics["pr_auc"], -val_metrics["brier_score"])
        if best_record is None or score_tuple > (
            best_record["val_calibrated"]["pr_auc"],
            -best_record["val_calibrated"]["brier_score"],
        ):
            best_record = record
            best_calibrated = calibrated
            best_uncalibrated = uncalibrated

    # Optimize Approve / Review / Block thresholds strictly on validation probabilities
    val_probs = best_calibrated.predict_proba(X_val)[:, 1]
    val_opt = optimize_cost_thresholds(
        y_true=y_val,
        y_prob=val_probs,
        amounts=splits["amounts_val"],
        chargeback_multiplier=DEFAULT_COST_POLICY["chargeback_multiplier"],
        fp_friction_cost=DEFAULT_COST_POLICY["fp_friction_cost"],
        manual_review_cost=DEFAULT_COST_POLICY["manual_review_cost"],
        review_catch_rate=DEFAULT_COST_POLICY["review_catch_rate"],
    )
    opt_rev = float(val_opt["optimal_policy"]["review_threshold"])
    opt_blk = float(val_opt["optimal_policy"]["block_threshold"])

    # Fit IsolationForest + exploratory KMeans strictly on training-split transformed matrix
    fitted_preprocessor = best_uncalibrated.named_steps["preprocessor"]
    X_train_matrix = fitted_preprocessor.transform(X_train)

    contamination = float(np.clip(y_train.mean(), 0.01, 0.10))
    iso_forest = IsolationForest(
        n_estimators=150,
        contamination=contamination,
        random_state=42,
        n_jobs=-1,
    )
    iso_forest.fit(X_train_matrix)
    raw_anomaly_train = -iso_forest.decision_function(X_train_matrix)
    anomaly_bounds = {
        "low": round(float(np.quantile(raw_anomaly_train, 0.01)), 6),
        "high": round(float(np.quantile(raw_anomaly_train, 0.99)), 6),
    }

    kmeans = KMeans(n_clusters=5, random_state=42, n_init=10)
    train_cluster_ids = kmeans.fit_predict(X_train_matrix)
    cluster_profiles = _build_cluster_profiles(X_train, y_train, train_cluster_ids)

    test_probs = best_calibrated.predict_proba(X_test)[:, 1]
    test_cost_eval = evaluate_cost_policy_point(
        y_true=y_test,
        y_prob=test_probs,
        amounts=splits["amounts_test"],
        review_threshold=opt_rev,
        block_threshold=opt_blk,
        chargeback_multiplier=DEFAULT_COST_POLICY["chargeback_multiplier"],
        fp_friction_cost=DEFAULT_COST_POLICY["fp_friction_cost"],
        manual_review_cost=DEFAULT_COST_POLICY["manual_review_cost"],
        review_catch_rate=DEFAULT_COST_POLICY["review_catch_rate"],
    )

    model_version = "fraudlens_bundle_v1"
    trained_at = datetime.now(timezone.utc).isoformat()
    optimal_policy = {
        **DEFAULT_COST_POLICY,
        "review_threshold": opt_rev,
        "block_threshold": opt_blk,
    }

    bundle = {
        "model_version": model_version,
        "algorithm": best_record["algorithm"],
        "calibrated_pipeline": best_calibrated,
        "uncalibrated_pipeline": best_uncalibrated,
        "preprocessor": fitted_preprocessor,
        "isolation_forest": iso_forest,
        "anomaly_score_bounds": anomaly_bounds,
        "kmeans_model": kmeans,
        "cluster_profiles": cluster_profiles,
        "feature_columns": MODEL_FEATURE_COLUMNS,
        "numeric_columns": NUMERIC_FEATURE_COLUMNS,
        "optimal_policy": optimal_policy,
        "trained_at": trained_at,
    }
    joblib.dump(bundle, bundle_path)

    comparison_payload = {
        "model_version": model_version,
        "winner_algorithm": best_record["algorithm"],
        "split_type": "chronological_70_15_15",
        "split_counts": splits["split_counts"],
        "models": comparisons,
        "cluster_profiles": cluster_profiles,
        "test_cost_policy": test_cost_eval,
        "trained_at": trained_at,
    }
    with open(ARTIFACTS_DIR / "model_comparison.json", "w", encoding="utf-8") as fh:
        json.dump(comparison_payload, fh, indent=2)

    run_threshold_optimization(
        bundle_path=bundle_path,
        csv_path=csv_path,
        output_path=ARTIFACTS_DIR / "threshold_curve.json",
    )
    export_reference_stats(
        bundle_path=bundle_path,
        csv_path=csv_path,
        output_path=ARTIFACTS_DIR / "reference_stats.json",
    )

    return comparison_payload


if __name__ == "__main__":
    summary = train_and_export()
    print(f"Winner: {summary['winner_algorithm']} | Test policy: {summary['test_cost_policy']}")
