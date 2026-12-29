"""Pydantic schemas for appointments and booking workflows."""

from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

AppointmentStatus = Literal["confirmed", "cancelled", "completed", "no_show"]
ProviderStatusTransition = Literal["completed", "no_show"]


class AppointmentCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    slot_id: UUID


class AppointmentStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: ProviderStatusTransition


class Appointment(BaseModel):
    id: UUID
    patient_id: UUID
    provider_id: UUID
    slot_id: UUID
    status: AppointmentStatus
    fee_amount: Decimal
    fee_currency: str
    created_at: datetime
    cancelled_at: datetime | None = None
    # Enriched context from joined provider & slot rows when available
    provider_name: str | None = None
    provider_title: str | None = None
    slot_starts_at: datetime | None = None
    slot_ends_at: datetime | None = None


class AppointmentListResponse(BaseModel):
    items: list[Appointment]
    total: int
    limit: int
    offset: int
