"""CSV validation, Cloudflare R2 archival, and causal account history enrichment."""

from datetime import datetime, timedelta, timezone
import io
from typing import Any

from fastapi import HTTPException, status
import pandas as pd

from app.core.constants import CHANNELS, MERCHANT_CATEGORIES
from app.core.storage import storage_adapter
from app.ml.features import compute_causal_history_features

REQUIRED_CSV_COLUMNS = {
    "external_tx_id",
    "account_id",
    "amount",
    "merchant_category",
    "channel",
    "country",
    "home_country",
    "device_trusted",
    "occurred_at",
}

MAX_CSV_ROWS = 5000


async def compute_account_causal_context(
    db,
    *,
    organization_id: str,
    account_id: str,
    occurred_at: datetime,
    fallback_amount: float,
) -> dict[str, Any]:
    """Compute strictly past-only velocity and baseline average for a live transaction."""
    window_24h = occurred_at - timedelta(hours=24)
    window_1h = occurred_at - timedelta(hours=1)

    cursor = db["transactions"].find(
        {
            "organizationId": organization_id,
            "accountId": account_id,
            "occurredAt": {"$lt": occurred_at},
        }
    ).sort("occurredAt", -1)
    prior_docs = await cursor.to_list(length=500)

    if not prior_docs:
        return {
            "velocity_1h": 0,
            "velocity_24h": 0,
            "account_avg_amount": round(max(fallback_amount, 1.0), 4),
        }

    vel_1h = 0
    vel_24h = 0
    total_amt = 0.0
    for doc in prior_docs:
        ts = doc.get("occurredAt")
        if ts is not None and ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        if ts is not None:
            if ts >= window_1h:
                vel_1h += 1
            if ts >= window_24h:
                vel_24h += 1
        total_amt += float(doc.get("amount", 0.0))

    avg_amt = total_amt / len(prior_docs)
    return {
        "velocity_1h": vel_1h,
        "velocity_24h": vel_24h,
        "account_avg_amount": round(max(avg_amt, 1.0), 4),
    }


def _parse_bool(val: Any) -> bool:
    if isinstance(val, bool):
        return val
    s = str(val).strip().lower()
    return s in {"1", "true", "yes", "y"}


def parse_and_archive_transaction_csv(
    *,
    organization_id: str,
    filename: str,
    raw_bytes: bytes,
) -> tuple[pd.DataFrame, str]:
    """Validate CSV structure, normalize fields, compute causal velocity, and store raw file."""
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded CSV file is empty.",
        )

    try:
        df = pd.read_csv(io.BytesIO(raw_bytes))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid CSV file: {exc}",
        )

    df.columns = [str(c).strip() for c in df.columns]
    missing = sorted(REQUIRED_CSV_COLUMNS - set(df.columns))
    if missing:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Missing required CSV columns: {', '.join(missing)}",
        )

    if len(df) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CSV contains header only and zero transaction rows.",
        )
    if len(df) > MAX_CSV_ROWS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"CSV exceeds maximum batch limit of {MAX_CSV_ROWS} rows.",
        )

    df = df.copy()
    df["external_tx_id"] = df["external_tx_id"].astype(str).str.strip()
    df["account_id"] = df["account_id"].astype(str).str.strip()
    df["amount"] = pd.to_numeric(df["amount"], errors="coerce")
    if df["amount"].isna().any() or (df["amount"] <= 0).any():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="All CSV transaction amounts must be valid numbers > 0.",
        )

    df["currency"] = (
        df["currency"].astype(str).str.upper().str.strip()
        if "currency" in df.columns
        else "INR"
    )
    df["merchant_category"] = df["merchant_category"].astype(str).str.lower().str.strip()
    df["channel"] = df["channel"].astype(str).str.lower().str.strip()

    invalid_cats = sorted(set(df["merchant_category"]) - set(MERCHANT_CATEGORIES))
    if invalid_cats:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Unsupported merchant_category values: {', '.join(invalid_cats)}",
        )

    invalid_chans = sorted(set(df["channel"]) - set(CHANNELS))
    if invalid_chans:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Unsupported channel values: {', '.join(invalid_chans)}",
        )

    df["country"] = df["country"].astype(str).str.upper().str.strip()
    df["home_country"] = df["home_country"].astype(str).str.upper().str.strip()
    df["device_trusted"] = df["device_trusted"].apply(_parse_bool)
    df["occurred_at"] = pd.to_datetime(df["occurred_at"], utc=True, errors="coerce")
    if df["occurred_at"].isna().any():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid occurred_at timestamp found in CSV.",
        )

    df = df.drop_duplicates(subset=["external_tx_id"], keep="last").reset_index(drop=True)
    df = compute_causal_history_features(df)

    safe_name = filename.replace("/", "_").replace("\\", "_") or "transactions.csv"
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    storage_key = f"org/{organization_id}/batches/{stamp}_{safe_name}"
    storage_adapter.put_bytes(storage_key, raw_bytes, content_type="text/csv")

    return df, storage_key
