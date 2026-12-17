"""Pydantic v2 schemas for transaction scoring, ledger queries, and CSV batch jobs."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class TransactionIn(BaseModel):
    external_tx_id: str = Field(..., min_length=2, max_length=80)
    account_id: str = Field(..., min_length=2, max_length=64)
    amount: float = Field(..., gt=0.0)
    currency: str = Field(default="INR", min_length=3, max_length=3)
    merchant_category: Literal[
        "retail",
        "travel",
        "digital_goods",
        "crypto_exchange",
        "gaming",
        "utilities",
        "wire_transfer",
    ]
    channel: Literal["card_present", "online", "wire", "wallet"]
    country: str = Field(..., min_length=2, max_length=3)
    home_country: str = Field(..., min_length=2, max_length=3)
    device_trusted: bool = True
    occurred_at: datetime | None = None
    velocity_1h: int | None = Field(default=None, ge=0)
    velocity_24h: int | None = Field(default=None, ge=0)
    account_avg_amount: float | None = Field(default=None, gt=0.0)


class RiskDriver(BaseModel):
    feature: str
    value: str
    contribution: float
    direction: Literal["increases_risk", "reduces_risk"]


class RiskScoreOut(BaseModel):
    transaction_id: str
    account_id: str
    amount: float
    currency: str
    model_version: str
    fraud_probability: float = Field(..., ge=0.0, le=1.0)
    anomaly_score: float = Field(..., ge=0.0, le=1.0)
    combined_risk_score: float = Field(..., ge=0.0, le=1.0)
    decision: Literal["approve", "review", "block"]
    risk_tier: Literal["critical", "high", "medium", "low"]
    cluster_id: int
    cluster_label: str
    top_drivers: list[RiskDriver] = Field(default_factory=list)
    anomaly_reasons: list[str] = Field(default_factory=list)
    alert_created: bool = False
    alert_id: str | None = None
    velocity_1h: int
    velocity_24h: int
    account_avg_amount: float
    latency_ms: float


class TransactionItemOut(BaseModel):
    external_tx_id: str
    account_id: str
    amount: float
    currency: str
    merchant_category: str
    channel: str
    country: str
    home_country: str
    device_trusted: bool
    occurred_at: datetime
    velocity_1h: int
    velocity_24h: int
    amount_ratio_to_avg: float
    is_night: bool
    actual_fraud: int | None = None
    fraud_probability: float | None = None
    anomaly_score: float | None = None
    combined_risk_score: float | None = None
    decision: str | None = None
    risk_tier: str | None = None
    cluster_label: str | None = None
    top_drivers: list[RiskDriver] = Field(default_factory=list)
    anomaly_reasons: list[str] = Field(default_factory=list)


class TransactionListOut(BaseModel):
    items: list[TransactionItemOut]
    total: int
    skip: int
    limit: int


class ScoringJobOut(BaseModel):
    id: str
    job_type: str
    status: Literal["queued", "running", "completed", "failed"]
    total_rows: int
    processed_rows: int
    alerts_created: int
    progress: int
    error_message: str | None = None
    storage_key: str | None = None
    created_at: datetime
