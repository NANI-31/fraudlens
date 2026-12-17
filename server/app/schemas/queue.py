"""Pydantic v2 schemas for investigation queue, alerts, and feedback resolution."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.transaction import RiskDriver, TransactionItemOut


class InvestigationVerdictIn(BaseModel):
    outcome: Literal["confirmed_fraud", "false_positive", "escalated"]
    reason_code: str = Field(..., min_length=2, max_length=64)
    notes: str = Field(default="", max_length=1000)


class InvestigationOut(BaseModel):
    id: str
    alert_id: str
    transaction_id: str
    investigator_id: str
    outcome: str
    reason_code: str
    notes: str
    llm_case_brief: str | None = None
    resolved_at: datetime


class AlertItemOut(BaseModel):
    id: str
    transaction_id: str
    account_id: str
    amount: float
    decision: str
    risk_tier: str
    combined_risk_score: float
    fraud_probability: float
    anomaly_score: float
    priority_score: float
    status: str
    assigned_to: str | None = None
    created_at: datetime
    updated_at: datetime


class AlertListOut(BaseModel):
    items: list[AlertItemOut]
    total: int
    skip: int
    limit: int


class AlertDetailOut(BaseModel):
    alert: AlertItemOut
    transaction: TransactionItemOut | None = None
    top_drivers: list[RiskDriver] = Field(default_factory=list)
    anomaly_reasons: list[str] = Field(default_factory=list)
    cluster_label: str | None = None
    investigation: InvestigationOut | None = None


class CaseBriefOut(BaseModel):
    alert_id: str
    transaction_id: str
    brief: str
    source: str
