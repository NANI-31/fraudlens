"""Cost-sensitive dual-threshold optimization (Approve / Manual Review / Block)."""

import json
from pathlib import Path
from typing import Any

import joblib

from app.core.constants import DEFAULT_COST_POLICY
from app.ml.preprocessing import evaluate_cost_policy_point, optimize_cost_thresholds
from training.evaluate import load_temporal_splits
from training.generate_synthetic import ARTIFACTS_DIR, DEFAULT_BUNDLE_PATH, DEFAULT_SYNTHETIC_PATH


def run_threshold_optimization(
    bundle_path: Path = DEFAULT_BUNDLE_PATH,
    csv_path: Path = DEFAULT_SYNTHETIC_PATH,
    output_path: Path | None = None,
) -> dict[str, Any]:
    """Optimize (review_threshold, block_threshold) on validation split and verify on test split."""
    bundle = joblib.load(bundle_path)
    splits = load_temporal_splits(csv_path=csv_path)

    cal_pipe = bundle["calibrated_pipeline"]
    val_probs = cal_pipe.predict_proba(splits["X_val"])[:, 1]
    test_probs = cal_pipe.predict_proba(splits["X_test"])[:, 1]

    val_opt = optimize_cost_thresholds(
        y_true=splits["y_val"],
        y_prob=val_probs,
        amounts=splits["amounts_val"],
        chargeback_multiplier=DEFAULT_COST_POLICY["chargeback_multiplier"],
        fp_friction_cost=DEFAULT_COST_POLICY["fp_friction_cost"],
        manual_review_cost=DEFAULT_COST_POLICY["manual_review_cost"],
        review_catch_rate=DEFAULT_COST_POLICY["review_catch_rate"],
    )

    opt_rev = float(val_opt["optimal_policy"]["review_threshold"])
    opt_blk = float(val_opt["optimal_policy"]["block_threshold"])

    test_eval = evaluate_cost_policy_point(
        y_true=splits["y_test"],
        y_prob=test_probs,
        amounts=splits["amounts_test"],
        review_threshold=opt_rev,
        block_threshold=opt_blk,
        chargeback_multiplier=DEFAULT_COST_POLICY["chargeback_multiplier"],
        fp_friction_cost=DEFAULT_COST_POLICY["fp_friction_cost"],
        manual_review_cost=DEFAULT_COST_POLICY["manual_review_cost"],
        review_catch_rate=DEFAULT_COST_POLICY["review_catch_rate"],
    )

    payload = {
        "model_version": bundle["model_version"],
        "cost_policy": val_opt["cost_policy"],
        "optimal_on_validation": val_opt["optimal_policy"],
        "evaluated_on_test": test_eval,
        "curve": val_opt["curve"],
    }

    if output_path is not None:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        with open(output_path, "w", encoding="utf-8") as fh:
            json.dump(payload, fh, indent=2)

    return payload


if __name__ == "__main__":
    out = run_threshold_optimization(output_path=ARTIFACTS_DIR / "threshold_curve.json")
    print("Optimal policy (val):", out["optimal_on_validation"])
    print("Test holdout impact:", out["evaluated_on_test"])
