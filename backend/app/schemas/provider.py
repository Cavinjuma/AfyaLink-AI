"""Pydantic schemas for healthcare providers, availability, verification, and recommendations."""

from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

ConsultationMethod = Literal["video", "audio", "chat", "in_person"]
VerificationStatus = Literal["pending", "verified", "rejected", "suspended"]
ProviderSort = Literal["name", "fee_asc", "fee_desc"]
RecommendationSort = Literal["score", "fee_asc", "fee_desc"]


class Specialization(BaseModel):
    id: UUID
    name: str


class AvailabilitySlot(BaseModel):
    id: UUID
    provider_id: UUID
    starts_at: datetime
    ends_at: datetime


class AvailabilitySlotCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    starts_at: datetime
    ends_at: datetime

    @field_validator("ends_at")
    @classmethod
    def end_after_start(cls, value: datetime, info) -> datetime:
        starts_at = info.data.get("starts_at")
        if starts_at is not None and value <= starts_at:
            raise ValueError("ends_at must be after starts_at")
        return value


class ProviderSummary(BaseModel):
    id: UUID
    full_name: str
    professional_title: str
    verification_status: VerificationStatus
    is_active: bool
    is_demo: bool
    is_bookable: bool
    consultation_fee: Decimal | None = None
    currency: str = "KES"
    consultation_methods: list[ConsultationMethod] = Field(default_factory=list)
    location: str | None = None
    specializations: list[Specialization] = Field(default_factory=list)
    upcoming_slot_count: int = 0


class ProviderDetail(ProviderSummary):
    user_id: UUID
    registration_number: str
    verified_at: datetime | None = None
    biography: str | None = None
    created_at: datetime
    updated_at: datetime


class ProviderListResponse(BaseModel):
    items: list[ProviderSummary]
    total: int
    limit: int
    offset: int


class ProviderCreateRequest(BaseModel):
    """Self-registration payload for a provider profile.

    Providers always start as pending/inactive; verification fields are rejected.
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    full_name: str = Field(min_length=2, max_length=200)
    professional_title: str = Field(min_length=2, max_length=120)
    registration_number: str = Field(min_length=2, max_length=100)
    biography: str | None = Field(default=None, max_length=4000)
    consultation_fee: Decimal | None = Field(default=None, ge=0, le=1000000)
    currency: str = Field(default="KES", min_length=3, max_length=3)
    consultation_methods: list[ConsultationMethod] = Field(default_factory=list, max_length=4)
    location: str | None = Field(default=None, max_length=120)
    specialization_ids: list[UUID] = Field(default_factory=list, max_length=10)

    @field_validator("currency")
    @classmethod
    def upper_currency(cls, value: str) -> str:
        return value.upper()


class ProviderUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    full_name: str | None = Field(default=None, min_length=2, max_length=200)
    professional_title: str | None = Field(default=None, min_length=2, max_length=120)
    biography: str | None = Field(default=None, max_length=4000)
    consultation_fee: Decimal | None = Field(default=None, ge=0, le=1000000)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    consultation_methods: list[ConsultationMethod] | None = Field(default=None, max_length=4)
    location: str | None = Field(default=None, max_length=120)
    specialization_ids: list[UUID] | None = Field(default=None, max_length=10)

    @field_validator("currency")
    @classmethod
    def upper_currency(cls, value: str | None) -> str | None:
        return value.upper() if value is not None else None


class ProviderVerificationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    verification_status: Literal["verified", "rejected", "suspended"]
    is_active: bool = False


class RecommendationWeights(BaseModel):
    specialization: float = Field(default=0.35, ge=0, le=1)
    availability: float = Field(default=0.25, ge=0, le=1)
    affordability: float = Field(default=0.20, ge=0, le=1)
    location: float = Field(default=0.20, ge=0, le=1)


class RecommendationFactor(BaseModel):
    factor: Literal["specialization", "availability", "affordability", "location"]
    status: Literal["scored", "missing"]
    score: float | None = Field(default=None, ge=0, le=1)
    base_weight: float
    effective_weight: float
    explanation: str


class ProviderRecommendationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    specializations: list[str] = Field(default_factory=list, max_length=10)
    location: str | None = Field(default=None, max_length=120)
    max_fee: Decimal | None = Field(default=None, ge=0, le=1000000)
    preferred_method: ConsultationMethod | None = None
    available_only: bool = False
    sort: RecommendationSort = "score"
    limit: int = Field(default=10, ge=1, le=50)
    include_demo: bool = False


class RecommendedProvider(BaseModel):
    provider: ProviderSummary
    score: float | None = Field(default=None, ge=0, le=1)
    score_percent: int | None = Field(default=None, ge=0, le=100)
    factors: list[RecommendationFactor]
    missing_fields: list[str] = Field(default_factory=list)


class ProviderRecommendationResponse(BaseModel):
    items: list[RecommendedProvider]
    total_eligible: int
    weights_used: RecommendationWeights
    disclaimer: str
