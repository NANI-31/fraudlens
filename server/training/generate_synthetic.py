"""Generate a realistic, time-ordered, imbalanced transaction dataset for FraudLens."""

from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from app.core.constants import CHANNELS, MERCHANT_CATEGORIES
from app.ml.features import compute_causal_history_features

SERVER_DIR = Path(__file__).resolve().parents[1]
PROJECT_DIR = SERVER_DIR.parent
DATA_PROCESSED_DIR = PROJECT_DIR / "data" / "processed"
DEFAULT_SYNTHETIC_PATH = DATA_PROCESSED_DIR / "synthetic_transactions.csv"
ARTIFACTS_DIR = SERVER_DIR / "artifacts"
DEFAULT_BUNDLE_PATH = ARTIFACTS_DIR / "fraudlens_bundle_v1.joblib"


def generate_synthetic_transactions(
    n_rows: int = 12000,
    n_accounts: int = 900,
    seed: int = 42,
    output_path: Path | None = DEFAULT_SYNTHETIC_PATH,
) -> pd.DataFrame:
    """Synthesize imbalanced temporal transactions with causal velocity bursts and subtle drift."""
    rng = np.random.default_rng(seed)

    countries = ["US", "GB", "IN", "CA", "DE", "SG", "BR", "NG", "RU"]
    home_weights = [0.42, 0.14, 0.16, 0.08, 0.08, 0.05, 0.04, 0.02, 0.01]

    account_ids = [f"ACCT-{i:04d}" for i in range(1, n_accounts + 1)]
    acct_home_country = {
        acct: rng.choice(countries, p=home_weights) for acct in account_ids
    }
    acct_base_amount = {
        acct: float(np.round(rng.lognormal(mean=4.1, sigma=0.65), 2))
        for acct in account_ids
    }

    start_ts = datetime(2026, 10, 1, 0, 0, 0, tzinfo=timezone.utc)
    span_seconds = 45 * 86400

    # Generate non-uniform timestamps across 45 days
    time_offsets = np.sort(rng.uniform(0, span_seconds, size=n_rows))

    rows: list[dict] = []
    for idx, offset in enumerate(time_offsets):
        ts = start_ts + timedelta(seconds=float(offset))
        progress = offset / span_seconds  # 0.0 -> 1.0 (adds subtle late-window drift)

        acct = str(rng.choice(account_ids))
        home_country = str(acct_home_country[acct])
        base_amt = acct_base_amount[acct]

        # Subtle temporal drift toward online/wallet & slightly higher amounts in final 15%
        drift_online = 0.08 if progress > 0.85 else 0.0
        channel_probs = np.array([0.42 - drift_online, 0.36 + drift_online * 0.6, 0.07, 0.15 + drift_online * 0.4])
        channel_probs = channel_probs / channel_probs.sum()
        channel = str(rng.choice(CHANNELS, p=channel_probs))

        cat_probs = [0.36, 0.14, 0.18, 0.06, 0.09, 0.11, 0.06]
        category = str(rng.choice(MERCHANT_CATEGORIES, p=cat_probs))

        hour = ts.hour
        is_night = 1 if (hour < 6 or hour >= 23) else 0
        country_mismatch = 1 if rng.random() < 0.055 else 0
        country = str(rng.choice([c for c in countries if c != home_country])) if country_mismatch else home_country
        device_trusted = bool(rng.random() >= 0.075)

        amount_scale = float(rng.lognormal(mean=0.0, sigma=0.48))
        if progress > 0.85:
            amount_scale *= 1.12
        amount = float(np.round(max(2.5, base_amt * amount_scale), 2))

        # Inject realistic fraud signals with nonlinear interaction risk (~2.5% target prevalence)
        fraud_logit = -6.35
        if country_mismatch:
            fraud_logit += 1.45
        if not device_trusted:
            fraud_logit += 1.35
        if is_night:
            fraud_logit += 0.90
        if category in {"crypto_exchange", "wire_transfer", "digital_goods", "gaming"}:
            fraud_logit += 0.80
        if channel in {"online", "wire"}:
            fraud_logit += 0.65
        if amount > base_amt * 2.5:
            fraud_logit += 2.35
        if country_mismatch and not device_trusted:
            fraud_logit += 2.15
        if is_night and category in {"crypto_exchange", "wire_transfer"} and amount > base_amt * 2.0:
            fraud_logit += 2.40

        # Coordinated account-takeover / burst attack pattern
        is_burst_attack = rng.random() < 0.015
        if is_burst_attack:
            amount = float(np.round(base_amt * rng.uniform(3.2, 7.5), 2))
            country = str(rng.choice(["NG", "RU", "BR", "SG"]))
            device_trusted = False
            channel = str(rng.choice(["online", "wire"]))
            category = str(rng.choice(["crypto_exchange", "wire_transfer", "digital_goods"]))
            fraud_logit += 4.6

        fraud_prob = 1.0 / (1.0 + np.exp(-fraud_logit))
        is_fraud = int(rng.random() < fraud_prob)

        rows.append(
            {
                "external_tx_id": f"TX-{idx + 1:06d}",
                "account_id": acct,
                "amount": amount,
                "currency": "INR",
                "merchant_category": category,
                "channel": channel,
                "country": country,
                "home_country": home_country,
                "device_trusted": device_trusted,
                "occurred_at": ts.isoformat(),
                "is_fraud": is_fraud,
            }
        )

    df = pd.DataFrame(rows)
    df = compute_causal_history_features(df)

    # Second pass: transactions that occurred right after a rapid account burst have elevated fraud risk
    burst_mask = (df["velocity_1h"] >= 2) & (df["amount"] > df["account_avg_amount"] * 1.8)
    flip_mask = burst_mask & (df["is_fraud"] == 0) & (rng.random(len(df)) < 0.45)
    df.loc[flip_mask, "is_fraud"] = 1

    if output_path is not None:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        df.to_csv(output_path, index=False)

    return df


if __name__ == "__main__":
    generated = generate_synthetic_transactions()
    fraud_rate = float(generated["is_fraud"].mean()) * 100.0
    print(f"Generated {len(generated)} rows at {DEFAULT_SYNTHETIC_PATH} (fraud rate: {fraud_rate:.2f}%)")
