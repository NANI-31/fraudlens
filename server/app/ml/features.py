"""Deterministic and strictly causal transaction feature engineering."""

from collections import defaultdict, deque

import numpy as np
import pandas as pd

from app.core.constants import (
    CARD_NOT_PRESENT_CHANNELS,
    HIGH_RISK_CATEGORIES,
    MODEL_FEATURE_COLUMNS,
)


def compute_causal_history_features(df: pd.DataFrame) -> pd.DataFrame:
    """Compute past-only velocity and account baseline features in strict timestamp order.

    Every rolling count and historical average at row t uses ONLY transactions for the
    same account_id strictly prior to t (zero future leakage).
    """
    ordered = df.copy()
    ordered["occurred_at"] = pd.to_datetime(ordered["occurred_at"], utc=True)
    ordered = ordered.sort_values(["occurred_at", "external_tx_id"], kind="mergesort").reset_index(drop=True)

    recent_1h: dict[str, deque[float]] = defaultdict(deque)
    recent_24h: dict[str, deque[float]] = defaultdict(deque)
    account_sum: dict[str, float] = defaultdict(float)
    account_count: dict[str, int] = defaultdict(int)

    vel_1h_list: list[int] = []
    vel_24h_list: list[int] = []
    avg_amt_list: list[float] = []

    for row in ordered.itertuples(index=False):
        acct = str(row.account_id)
        ts = row.occurred_at.timestamp()
        amt = float(row.amount)

        q1 = recent_1h[acct]
        while q1 and (ts - q1[0]) > 3600.0:
            q1.popleft()

        q24 = recent_24h[acct]
        while q24 and (ts - q24[0]) > 86400.0:
            q24.popleft()

        vel_1h_list.append(len(q1))
        vel_24h_list.append(len(q24))

        prior_cnt = account_count[acct]
        prior_mean = (account_sum[acct] / prior_cnt) if prior_cnt > 0 else amt
        avg_amt_list.append(round(float(max(prior_mean, 1.0)), 4))

        q1.append(ts)
        q24.append(ts)
        account_sum[acct] += amt
        account_count[acct] += 1

    ordered["velocity_1h"] = vel_1h_list
    ordered["velocity_24h"] = vel_24h_list
    ordered["account_avg_amount"] = avg_amt_list
    return ordered


def engineer_transaction_features(df: pd.DataFrame) -> pd.DataFrame:
    """Transform raw transaction columns into deterministic model feature columns."""
    out = df.copy()
    occurred = pd.to_datetime(out["occurred_at"], utc=True)

    amount = pd.to_numeric(out["amount"], errors="coerce").fillna(0.0).clip(lower=0.01)
    avg_amt = pd.to_numeric(out.get("account_avg_amount", amount), errors="coerce").fillna(amount).clip(lower=1.0)
    vel_1h = pd.to_numeric(out.get("velocity_1h", 0), errors="coerce").fillna(0).clip(lower=0)
    vel_24h = pd.to_numeric(out.get("velocity_24h", 0), errors="coerce").fillna(0).clip(lower=0)

    hour = occurred.dt.hour
    country = out["country"].astype(str).str.upper().str.strip()
    home_country = out["home_country"].astype(str).str.upper().str.strip()
    category = out["merchant_category"].astype(str).str.lower().str.strip()
    channel = out["channel"].astype(str).str.lower().str.strip()

    device_trusted = out["device_trusted"].astype(bool)

    out["amount"] = amount
    out["log_amount"] = np.log1p(amount)
    out["amount_ratio_to_avg"] = (amount / avg_amt).clip(upper=50.0)
    out["velocity_1h"] = vel_1h.astype(float)
    out["velocity_24h"] = vel_24h.astype(float)
    out["velocity_burst_ratio"] = (vel_1h / vel_24h.clip(lower=1.0)).clip(upper=1.0)
    out["country_mismatch"] = (country != home_country).astype(float)
    out["untrusted_device"] = (~device_trusted).astype(float)
    out["hour_of_day"] = hour.astype(float)
    out["is_night"] = ((hour < 6) | (hour >= 23)).astype(float)
    out["high_risk_category"] = category.isin(HIGH_RISK_CATEGORIES).astype(float)
    out["is_card_not_present"] = channel.isin(CARD_NOT_PRESENT_CHANNELS).astype(float)
    out["merchant_category"] = category
    out["channel"] = channel

    return out[MODEL_FEATURE_COLUMNS].copy()
