"""Model comparison, PR-AUC telemetry, and cost-sensitive policy simulation endpoints."""

from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends

from app.api.deps import get_current_user, get_database, require_roles
from app.core.constants import DEFAULT_COST_POLICY, Role
from app.ml.features import engineer_transaction_features
from app.ml.preprocessing import optimize_cost_thresholds
from app.ml.registry import get_model_bundle
from app.schemas.analytics import CostPolicyConfig, ThresholdSimulateIn
from app.services.audit_service import record_audit_log

router = APIRouter(prefix="/models", tags=["models"])

SERVER_DIR = Path(__file__).resolve().parents[2]
ARTIFACTS_DIR = SERVER_DIR / "artifacts"
SYNTHETIC_CSV_PATH = SERVER_DIR.parent / "data" / "processed" / "synthetic_transactions.csv"

_val_cache: dict[str, Any] | None = None


def _get_validation_slice() -> tuple[Any, Any, Any]:
    """Return cached (y_val, val_probs, amounts_val) for fast interactive cost simulation."""
    global _val_cache
    if _val_cache is not None:
        return _val_cache["y"], _val_cache["p"], _val_cache["amt"]

    bundle = get_model_bundle()
    if SYNTHETIC_CSV_PATH.exists():
        from training.evaluate import load_temporal_splits

        splits = load_temporal_splits(csv_path=SYNTHETIC_CSV_PATH)
        X_val = splits["X_val"]
        y_val = splits["y_val"]
        amounts_val = splits["amounts_val"]
    else:
        from training.generate_synthetic import generate_synthetic_transactions

        df = generate_synthetic_transactions(n_rows=1800, n_accounts=120, seed=42, output_path=None)
        X_val = engineer_transaction_features(df)
        y_val = df["is_fraud"].astype(int).to_numpy()
        amounts_val = df["amount"].astype(float).to_numpy()

    val_probs = bundle["calibrated_pipeline"].predict_proba(X_val)[:, 1]
    _val_cache = {"y": y_val, "p": val_probs, "amt": amounts_val}
    return y_val, val_probs, amounts_val


@router.get("")
async def get_models_overview(
    current_user: dict = Depends(get_current_user),
    db=Depends(get_database),
):
    """Return model comparison metrics, PR curves, feature importances, and org cost policy."""
    org_id = current_user["organizationId"]
    org_doc = await db["organizations"].find_one({"_id": ObjectId(org_id)})
    org_policy = (org_doc or {}).get("costPolicy") or DEFAULT_COST_POLICY

    comparison: dict[str, Any] = {}
    comp_path = ARTIFACTS_DIR / "model_comparison.json"
    if comp_path.exists():
        with open(comp_path, "r", encoding="utf-8") as fh:
            comparison = json.load(fh)

    threshold_curve: dict[str, Any] = {}
    th_path = ARTIFACTS_DIR / "threshold_curve.json"
    if th_path.exists():
        with open(th_path, "r", encoding="utf-8") as fh:
            threshold_curve = json.load(fh)

    return {
        "active_model_version": (org_doc or {}).get("activeModelVersion", "fraudlens_bundle_v1"),
        "active_cost_policy": org_policy,
        "comparison": comparison,
        "threshold_curve": threshold_curve,
    }


@router.post("/threshold-simulate")
async def simulate_cost_thresholds(
    payload: ThresholdSimulateIn,
    current_user: dict = Depends(get_current_user),
):
    """Sweep Approve / Review / Block thresholds against custom fraud & friction cost weights."""
    y_val, val_probs, amounts_val = _get_validation_slice()
    return optimize_cost_thresholds(
        y_true=y_val,
        y_prob=val_probs,
        amounts=amounts_val,
        chargeback_multiplier=payload.chargeback_multiplier,
        fp_friction_cost=payload.fp_friction_cost,
        manual_review_cost=payload.manual_review_cost,
        review_catch_rate=payload.review_catch_rate,
    )


@router.patch("/policy")
async def update_organization_cost_policy(
    payload: CostPolicyConfig,
    current_user: dict = Depends(require_roles(Role.ADMIN)),
    db=Depends(get_database),
):
    """Persist updated Approve / Review / Block thresholds and cost parameters for the org."""
    org_id = current_user["organizationId"]
    policy_dict = payload.model_dump()

    await db["organizations"].update_one(
        {"_id": ObjectId(org_id)},
        {"$set": {"costPolicy": policy_dict, "updatedAt": datetime.now(timezone.utc)}},
    )

    await record_audit_log(
        db,
        organization_id=org_id,
        actor_id=current_user["id"],
        action="model.policy_update",
        resource_type="organization",
        resource_id=org_id,
        metadata=policy_dict,
    )

    return {"status": "updated", "cost_policy": policy_dict}
