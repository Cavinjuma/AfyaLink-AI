"""Appointment booking, listing, cancellation, and provider status management endpoints."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query

from app.core.dependencies import (
    AppointmentRepositoryDep,
    CurrentPatient,
    CurrentProviderUser,
    CurrentUser,
)
from app.repositories.appointments import (
    AppointmentNotCancellableError,
    AppointmentNotUpdatableError,
    ProviderNotBookableError,
    SlotUnavailableError,
)
from app.schemas.appointment import (
    Appointment,
    AppointmentCreateRequest,
    AppointmentListResponse,
    AppointmentStatus,
    AppointmentStatusUpdateRequest,
)

router = APIRouter(prefix="/appointments", tags=["appointments"])


def _parse_id(raw_id: str) -> UUID:
    try:
        return UUID(raw_id)
    except ValueError:
        raise HTTPException(404, "Appointment not found") from None


def _safe_audit(store, actor_id: UUID, action: str, appointment_id: UUID, metadata: dict) -> None:
    if hasattr(store, "record_audit"):
        store.record_audit(actor_id, action, appointment_id, metadata)


@router.post("", response_model=Appointment, status_code=201)
def create_appointment(
    body: AppointmentCreateRequest,
    user: CurrentPatient,
    store: AppointmentRepositoryDep,
) -> Appointment:
    try:
        appointment = store.book_slot(user.id, body.slot_id)
    except SlotUnavailableError as exc:
        raise HTTPException(409, "This appointment slot is no longer available") from exc
    except ProviderNotBookableError as exc:
        raise HTTPException(409, "This provider is not currently accepting bookings") from exc

    _safe_audit(
        store,
        user.id,
        "appointment_booked",
        appointment.id,
        {
            "provider_id": str(appointment.provider_id),
            "slot_id": str(appointment.slot_id),
            "fee_currency": appointment.fee_currency,
            "fee_amount": str(appointment.fee_amount),
        },
    )
    return appointment


@router.get("", response_model=AppointmentListResponse)
def list_appointments(
    user: CurrentUser,
    store: AppointmentRepositoryDep,
    status: Annotated[AppointmentStatus | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> AppointmentListResponse:
    if user.role == "patient":
        items, total = store.list_appointments(
            patient_id=user.id, status=status, limit=limit, offset=offset
        )
    elif user.role == "provider":
        provider_id = store.get_provider_id_for_user(user.id)
        if provider_id is None:
            return AppointmentListResponse(items=[], total=0, limit=limit, offset=offset)
        items, total = store.list_appointments(
            provider_id=provider_id, status=status, limit=limit, offset=offset
        )
    else:
        items, total = store.list_appointments(status=status, limit=limit, offset=offset)

    return AppointmentListResponse(items=items, total=total, limit=limit, offset=offset)


@router.get("/{appointment_id}", response_model=Appointment)
def get_appointment(
    appointment_id: str,
    user: CurrentUser,
    store: AppointmentRepositoryDep,
) -> Appointment:
    aid = _parse_id(appointment_id)
    appointment = store.get_appointment(aid)
    if appointment is None:
        raise HTTPException(404, "Appointment not found")

    if user.role == "patient" and appointment.patient_id != user.id:
        raise HTTPException(404, "Appointment not found")
    if user.role == "provider":
        provider_id = store.get_provider_id_for_user(user.id)
        if provider_id != appointment.provider_id:
            raise HTTPException(404, "Appointment not found")

    return appointment


@router.patch("/{appointment_id}/cancel", response_model=Appointment)
def cancel_appointment(
    appointment_id: str,
    user: CurrentPatient,
    store: AppointmentRepositoryDep,
) -> Appointment:
    aid = _parse_id(appointment_id)
    existing = store.get_appointment(aid)
    if existing is None or existing.patient_id != user.id:
        raise HTTPException(404, "Appointment not found")

    try:
        cancelled = store.cancel(user.id, aid)
    except AppointmentNotCancellableError as exc:
        raise HTTPException(409, "This appointment can no longer be cancelled") from exc

    _safe_audit(
        store,
        user.id,
        "appointment_cancelled",
        cancelled.id,
        {"slot_id": str(cancelled.slot_id)},
    )
    return cancelled


@router.patch("/{appointment_id}/status", response_model=Appointment)
def update_appointment_status(
    appointment_id: str,
    body: AppointmentStatusUpdateRequest,
    user: CurrentProviderUser,
    store: AppointmentRepositoryDep,
) -> Appointment:
    aid = _parse_id(appointment_id)
    provider_id = store.get_provider_id_for_user(user.id)
    existing = store.get_appointment(aid)
    if existing is None or provider_id is None or existing.provider_id != provider_id:
        raise HTTPException(404, "Appointment not found")

    try:
        updated = store.update_status_as_provider(user.id, aid, body.status)
    except AppointmentNotUpdatableError as exc:
        raise HTTPException(409, "Only confirmed appointments can be updated") from exc

    _safe_audit(
        store,
        user.id,
        "appointment_status_updated",
        updated.id,
        {"status": updated.status},
    )
    return updated
