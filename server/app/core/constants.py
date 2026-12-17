"""Canonical constants, enums, feature lists, and cost policy defaults for FraudLens."""

from enum import Enum


class Role(str, Enum):
    ADMIN = "admin"
    INVESTIGATOR = "investigator"
    ANALYST = "analyst"


ROLES = tuple(r.value for r in Role)

DECISION_ACTIONS = ("approve", "review", "block")

ALERT_STATUSES = (
    "open",
    "investigating",
    "confirmed_fraud",
    "false_positive",
    "escalated",
)

MERCHANT_CATEGORIES = (
    "retail",
    "travel",
    "digital_goods",
    "crypto_exchange",
    "gaming",
    "utilities",
    "wire_transfer",
)

HIGH_RISK_CATEGORIES = frozenset(
    {"crypto_exchange", "wire_transfer", "gaming", "digital_goods"}
)

CHANNELS = ("card_present", "online", "wire", "wallet")

CARD_NOT_PRESENT_CHANNELS = frozenset({"online", "wire", "wallet"})

DEFAULT_COST_POLICY = {
    "chargeback_multiplier": 1.25,
    "fp_friction_cost": 25.0,
    "manual_review_cost": 8.0,
    "review_catch_rate": 0.85,
    "review_threshold": 0.35,
    "block_threshold": 0.75,
}

NUMERIC_FEATURE_COLUMNS = [
    "amount",
    "log_amount",
    "amount_ratio_to_avg",
    "velocity_1h",
    "velocity_24h",
    "velocity_burst_ratio",
    "country_mismatch",
    "untrusted_device",
    "hour_of_day",
    "is_night",
    "high_risk_category",
    "is_card_not_present",
]

CATEGORICAL_FEATURE_COLUMNS = [
    "merchant_category",
    "channel",
]

MODEL_FEATURE_COLUMNS = NUMERIC_FEATURE_COLUMNS + CATEGORICAL_FEATURE_COLUMNS

DRIFT_MONITORED_COLUMNS = [
    "amount",
    "amount_ratio_to_avg",
    "velocity_1h",
    "velocity_24h",
]
