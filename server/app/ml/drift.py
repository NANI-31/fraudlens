"""Population Stability Index (PSI) and distribution drift checks against training baseline."""

from typing import Any

import numpy as np


def compute_psi(
    expected_proportions: list[float],
    edges: list[float | None],
    actual_values: np.ndarray,
) -> float:
    """Compute Population Stability Index between reference histogram and observed sample."""
    arr = np.asarray(actual_values, dtype=float)
    arr = arr[np.isfinite(arr)]
    if len(arr) == 0:
        return 0.0

    numeric_edges = [
        (-np.inf if idx == 0 and e is None else (np.inf if e is None else float(e)))
        for idx, e in enumerate(edges)
    ]
    counts, _ = np.histogram(arr, bins=numeric_edges)
    actual_props = np.clip(counts / max(int(counts.sum()), 1), 1e-4, 1.0)
    actual_props = actual_props / actual_props.sum()

    expected = np.clip(np.asarray(expected_proportions, dtype=float), 1e-4, 1.0)
    expected = expected / expected.sum()

    if len(actual_props) != len(expected):
        return 0.0

    psi = float(np.sum((actual_props - expected) * np.log(actual_props / expected)))
    return round(max(psi, 0.0), 4)


def _drift_status(psi: float) -> str:
    if psi >= 0.25:
        return "significant_drift"
    if psi >= 0.10:
        return "moderate_drift"
    return "stable"


def compute_drift_report(
    reference_stats: dict[str, Any] | None,
    observed_samples: dict[str, list[float]],
) -> dict[str, Any]:
    """Compare live feature and fraud-score distributions against training reference bins."""
    if not reference_stats or "features" not in reference_stats:
        return {
            "overall_status": "unavailable",
            "max_psi": 0.0,
            "sample_size": 0,
            "features": [],
        }

    feature_reports: list[dict[str, Any]] = []
    max_psi = 0.0
    sample_size = 0

    for name, ref in reference_stats["features"].items():
        vals = np.asarray(observed_samples.get(name, []), dtype=float)
        vals = vals[np.isfinite(vals)]
        sample_size = max(sample_size, int(len(vals)))

        if len(vals) < 10:
            psi = 0.0
            live_mean = round(float(vals.mean()), 4) if len(vals) > 0 else ref["mean"]
            live_p95 = round(float(np.quantile(vals, 0.95)), 4) if len(vals) > 0 else ref["p95"]
        else:
            psi = compute_psi(ref["baseline_proportions"], ref["edges"], vals)
            live_mean = round(float(vals.mean()), 4)
            live_p95 = round(float(np.quantile(vals, 0.95)), 4)

        max_psi = max(max_psi, psi)
        feature_reports.append(
            {
                "feature": name,
                "psi": psi,
                "status": _drift_status(psi),
                "baseline_mean": ref["mean"],
                "live_mean": live_mean,
                "baseline_p95": ref["p95"],
                "live_p95": live_p95,
            }
        )

    return {
        "model_version": reference_stats.get("model_version"),
        "reference_rows": reference_stats.get("reference_rows", 0),
        "sample_size": sample_size,
        "max_psi": round(max_psi, 4),
        "overall_status": _drift_status(max_psi),
        "features": feature_reports,
    }
