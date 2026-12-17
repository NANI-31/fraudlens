"""Pydantic v2 schemas for cost policy simulation, analytics, and drift monitoring."""

from pydantic import BaseModel, Field, model_validator


class CostPolicyConfig(BaseModel):
    chargeback_multiplier: float = Field(default=1.25, ge=1.0, le=5.0)
    fp_friction_cost: float = Field(default=25.0, ge=0.0, le=500.0)
    manual_review_cost: float = Field(default=8.0, ge=0.0, le=200.0)
    review_catch_rate: float = Field(default=0.85, gt=0.0, le=1.0)
    review_threshold: float = Field(default=0.15, ge=0.05, le=0.90)
    block_threshold: float = Field(default=0.30, ge=0.10, le=0.99)

    @model_validator(mode="after")
    def validate_threshold_order(self):
        if self.review_threshold >= self.block_threshold:
            raise ValueError("review_threshold must be strictly less than block_threshold.")
        return self


class ThresholdSimulateIn(BaseModel):
    chargeback_multiplier: float = Field(default=1.25, ge=1.0, le=5.0)
    fp_friction_cost: float = Field(default=25.0, ge=0.0, le=500.0)
    manual_review_cost: float = Field(default=8.0, ge=0.0, le=200.0)
    review_catch_rate: float = Field(default=0.85, gt=0.0, le=1.0)
