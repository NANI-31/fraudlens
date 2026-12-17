"""Build training-split quantile & distribution reference stats for PSI/KS drift checks."""

import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np

from app.core.constants import DRIFT_MONITORED_COLUMNS
from training.evaluate import load_temporal_splits
from training.generate_synthetic import ARTIFACTS_DIR, DEFAULT_BUNDLE_PATH, DEFAULT_SYNTHETIC_PATH


def _compute_histogram_reference(values: np.ndarray, n_bins: int = 10) -> dict[str, Any]:
    """Build monotonic quantile bin edges and baseline proportions for PSI calculation."""
    arr = np.asarray(values, dtype=float)
    quantiles = np.linspace(0.0, 1.0, n_bins + 1)
    edges = np.unique(np.quantile(arr, quantiles))
    if len(edges) < 3:
        lo, hi = float(arr.min()), float(arr.max())
        edges = np.linspace(lo, hi + 1e-6, 4)

    edges[0] = -np.inf
    edges[-1] = np.inf
    counts, _ = np.histogram(arr, bins=edges)
    proportions = np.clip(counts / max(int(counts.sum()), 1), 1e-4, 1.0)
    proportions = proportions / proportions.sum()

    serializable_edges = [None if np.isinf(e) else round(float(e), 4) for e in edges]
    return {
        "edges": serializable_edges,
        "baseline_proportions": [round(float(p), 6) for p in proportions],
        "mean": round(float(arr.mean()), 4),
        "std": round(float(arr.std()), 4),
        "p50": round(float(np.median(arr)), 4),
        "p95": round(float(np.quantile(arr, 0.95)), 4),
    }


def export_reference_stats(
    bundle_path: Path = DEFAULT_BUNDLE_PATH,
    csv_path: Path = DEFAULT_SYNTHETIC_PATH,
    output_path: Path = ARTIFACTS_DIR / "reference_stats.json",
) -> dict[str, Any]:
    """Compute baseline reference profiles strictly from the training split."""
    bundle = joblib.load(bundle_path)
    splits = load_temporal_splits(csv_path=csv_path)
    X_train = splits["X_train"]

    train_probs = bundle["calibrated_pipeline"].predict_proba(X_train)[:, 1]
    features_ref = {
        col: _compute_histogram_reference(X_train[col].to_numpy())
        for col in DRIFT_MONITORED_COLUMNS
    }
    features_ref["fraud_probability"] = _compute_histogram_reference(train_probs)

    payload = {
        "model_version": bundle["model_version"],
        "reference_rows": int(len(X_train)),
        "features": features_ref,
    }

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=2)

    return payload


if __name__ == "__main__":
    stats = export_reference_stats()
    print(f"Exported reference_stats.json for {stats['reference_rows']} training rows.")
