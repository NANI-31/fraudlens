"""Evaluation helpers for FraudLens supervised, calibration, anomaly, and cluster models."""

import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from app.ml.features import compute_causal_history_features, engineer_transaction_features
from app.ml.preprocessing import compute_fraud_metrics, extract_feature_names, sample_pr_curve
from training.generate_synthetic import ARTIFACTS_DIR, DEFAULT_BUNDLE_PATH, DEFAULT_SYNTHETIC_PATH


def load_temporal_splits(
    csv_path: Path = DEFAULT_SYNTHETIC_PATH,
    train_frac: float = 0.70,
    val_frac: float = 0.15,
) -> dict[str, Any]:
    """Load transactions sorted strictly by occurred_at and split chronologically (no shuffle)."""
    raw = pd.read_csv(csv_path)
    ordered = compute_causal_history_features(raw)
    X_all = engineer_transaction_features(ordered)
    y_all = ordered["is_fraud"].astype(int).to_numpy()
    amounts_all = ordered["amount"].astype(float).to_numpy()

    n_total = len(ordered)
    train_end = int(n_total * train_frac)
    val_end = int(n_total * (train_frac + val_frac))

    return {
        "raw": ordered,
        "X_train": X_all.iloc[:train_end].copy(),
        "y_train": y_all[:train_end],
        "amounts_train": amounts_all[:train_end],
        "X_val": X_all.iloc[train_end:val_end].copy(),
        "y_val": y_all[train_end:val_end],
        "amounts_val": amounts_all[train_end:val_end],
        "X_test": X_all.iloc[val_end:].copy(),
        "y_test": y_all[val_end:],
        "amounts_test": amounts_all[val_end:],
        "split_counts": {
            "total": n_total,
            "train": train_end,
            "val": val_end - train_end,
            "test": n_total - val_end,
        },
    }


def extract_top_feature_importances(uncalibrated_pipeline: Any, top_k: int = 12) -> list[dict[str, Any]]:
    """Extract readable feature importances from LogisticRegression or RandomForest pipelines."""
    preprocessor = uncalibrated_pipeline.named_steps["preprocessor"]
    clf = uncalibrated_pipeline.named_steps["classifier"]
    names = extract_feature_names(preprocessor)

    if hasattr(clf, "feature_importances_"):
        raw_scores = np.asarray(clf.feature_importances_, dtype=float)
    elif hasattr(clf, "coef_"):
        raw_scores = np.abs(np.asarray(clf.coef_[0], dtype=float))
    else:
        raw_scores = np.zeros(len(names), dtype=float)

    total = float(raw_scores.sum()) or 1.0
    pairs = sorted(
        zip(names, raw_scores),
        key=lambda item: float(item[1]),
        reverse=True,
    )[:top_k]

    return [
        {
            "feature": name.replace("num__", "").replace("cat__", ""),
            "importance": round(float(score / total), 4),
        }
        for name, score in pairs
    ]


def evaluate_bundle_on_test(
    bundle_path: Path = DEFAULT_BUNDLE_PATH,
    csv_path: Path = DEFAULT_SYNTHETIC_PATH,
    output_path: Path | None = None,
) -> dict[str, Any]:
    """Evaluate saved FraudLens bundle on chronological holdout test split."""
    bundle = joblib.load(bundle_path)
    splits = load_temporal_splits(csv_path=csv_path)

    X_test = splits["X_test"]
    y_test = splits["y_test"]
    block_th = float(bundle["optimal_policy"]["block_threshold"])

    cal_probs = bundle["calibrated_pipeline"].predict_proba(X_test)[:, 1]
    raw_probs = bundle["uncalibrated_pipeline"].predict_proba(X_test)[:, 1]

    report = {
        "model_version": bundle["model_version"],
        "winner_algorithm": bundle["algorithm"],
        "split_counts": splits["split_counts"],
        "test_fraud_rate": round(float(y_test.mean()), 4),
        "test_uncalibrated": compute_fraud_metrics(y_test, raw_probs, threshold=block_th),
        "test_calibrated": compute_fraud_metrics(y_test, cal_probs, threshold=block_th),
        "pr_curve": sample_pr_curve(y_test, cal_probs),
        "feature_importance": extract_top_feature_importances(bundle["uncalibrated_pipeline"]),
    }

    if output_path is not None:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        with open(output_path, "w", encoding="utf-8") as fh:
            json.dump(report, fh, indent=2)

    return report


if __name__ == "__main__":
    summary = evaluate_bundle_on_test(output_path=ARTIFACTS_DIR / "evaluation_test_summary.json")
    print(json.dumps(summary["test_calibrated"], indent=2))
