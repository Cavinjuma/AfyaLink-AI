"""Healthcare provider directory, availability, and provider self-management endpoints."""

from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query

from app.core.dependencies import CurrentProviderUser, CurrentUser, ProviderRepositoryDep
from app.schemas.provider import (
    AvailabilitySlot,
    AvailabilitySlotCreate,
    ConsultationMethod,
    ProviderCreateRequest,
    ProviderDetail,
    ProviderListResponse,
    ProviderSort,
    ProviderUpdateRequest,
    Specialization,
)

router = APIRouter(prefix="/providers", tags=["providers"])


def _parse_provider_id(provider_id: str) -> UUID:
    try:
        return UUID(provider_id)
    except ValueError:
        raise HTTPException(404, "Provider not found") from None


@router.get("/specializations", response_model=list[Specialization])
def list_specializations(
    _: CurrentUser,
    store: ProviderRepositoryDep,
) -> list[Specialization]:
    return store.list_specializations()


@router.get("/me", response_model=ProviderDetail)
def get_my_provider_profile(
    user: CurrentProviderUser,
    store: ProviderRepositoryDep,
) -> ProviderDetail:
    provider = store.get_provider_by_user(user.id)
    if provider is None:
        raise HTTPException(404, "Provider profile not found")
    return provider


@router.post("/me", response_model=ProviderDetail, status_code=201)
def create_my_provider_profile(
    body: ProviderCreateRequest,
    user: CurrentProviderUser,
    store: ProviderRepositoryDep,
) -> ProviderDetail:
    if store.get_provider_by_user(user.id) is not None:
        raise HTTPException(409, "Provider profile already exists")
    data = body.model_dump(exclude={"specialization_ids"})
    return store.create_provider_profile(user.id, data, body.specialization_ids)


@router.patch("/me", response_model=ProviderDetail)
def update_my_provider_profile(
    body: ProviderUpdateRequest,
    user: CurrentProviderUser,
    store: ProviderRepositoryDep,
) -> ProviderDetail:
    provider = store.get_provider_by_user(user.id)
    if provider is None:
        raise HTTPException(404, "Provider profile not found")
    changes = body.model_dump(exclude_unset=True, exclude={"specialization_ids"})
    return store.update_provider_profile(
        provider.id,
        changes,
        specialization_ids=body.specialization_ids
        if "specialization_ids" in body.model_fields_set
        else None,
    )


@router.post("/me/availability", response_model=AvailabilitySlot, status_code=201)
def add_my_availability_slot(
    body: AvailabilitySlotCreate,
    user: CurrentProviderUser,
    store: ProviderRepositoryDep,
) -> AvailabilitySlot:
    provider = store.get_provider_by_user(user.id)
    if provider is None:
        raise HTTPException(404, "Provider profile not found")
    if body.starts_at <= datetime.now(UTC):
        raise HTTPException(422, "Availability slot must start in the future")
    return store.add_availability_slot(provider.id, body.starts_at, body.ends_at)


@router.get("", response_model=ProviderListResponse)
def list_providers(
    _: CurrentUser,
    store: ProviderRepositoryDep,
    search: str | None = Query(default=None, max_length=120),
    specialization: str | None = Query(default=None, max_length=120),
    location: str | None = Query(default=None, max_length=120),
    min_fee: Annotated[Decimal | None, Query(ge=0)] = None,
    max_fee: Annotated[Decimal | None, Query(ge=0)] = None,
    method: Annotated[ConsultationMethod | None, Query()] = None,
    available_only: bool = Query(default=False),
    include_demo: bool = Query(default=False),
    sort: Annotated[ProviderSort, Query()] = "name",
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
) -> ProviderListResponse:
    if min_fee is not None and max_fee is not None and min_fee > max_fee:
        raise HTTPException(422, "min_fee cannot exceed max_fee")

    items = store.list_public_providers()

    # Keep fictional demo rows hidden unless explicitly requested.
    if not include_demo:
        items = [p for p in items if not p.is_demo]

    if search:
        q = search.strip().lower()
        items = [
            p
            for p in items
            if q in p.full_name.lower()
            or q in p.professional_title.lower()
            or (p.location and q in p.location.lower())
            or any(q in s.name.lower() for s in p.specializations)
        ]

    if specialization:
        spec_q = specialization.strip().lower()
        items = [p for p in items if any(spec_q in s.name.lower() for s in p.specializations)]

    if location:
        loc_q = location.strip().lower()
        items = [p for p in items if p.location and loc_q in p.location.lower()]

    if min_fee is not None:
        items = [
            p for p in items if p.consultation_fee is not None and p.consultation_fee >= min_fee
        ]

    if max_fee is not None:
        items = [
            p for p in items if p.consultation_fee is not None and p.consultation_fee <= max_fee
        ]

    if method is not None:
        items = [p for p in items if method in p.consultation_methods]

    if available_only:
        items = [p for p in items if p.upcoming_slot_count > 0]

    if sort == "fee_asc":
        items.sort(
            key=lambda p: (
                p.consultation_fee is None,
                p.consultation_fee or Decimal(0),
                p.full_name.lower(),
            )
        )
    elif sort == "fee_desc":
        items.sort(
            key=lambda p: (
                p.consultation_fee is None,
                -(p.consultation_fee or Decimal(0)),
                p.full_name.lower(),
            )
        )
    else:
        items.sort(key=lambda p: p.full_name.lower())

    total = len(items)
    page = items[offset : offset + limit]
    return ProviderListResponse(items=page, total=total, limit=limit, offset=offset)


@router.get("/{provider_id}", response_model=ProviderDetail)
def get_provider(
    provider_id: str,
    user: CurrentUser,
    store: ProviderRepositoryDep,
) -> ProviderDetail:
    pid = _parse_provider_id(provider_id)
    provider = store.get_provider(pid)
    if provider is None:
        raise HTTPException(404, "Provider not found")
    is_public = provider.verification_status == "verified" and provider.is_active
    if not is_public and provider.user_id != user.id and user.role != "admin":
        raise HTTPException(404, "Provider not found")
    return provider


@router.get("/{provider_id}/availability", response_model=list[AvailabilitySlot])
def get_provider_availability(
    provider_id: str,
    user: CurrentUser,
    store: ProviderRepositoryDep,
) -> list[AvailabilitySlot]:
    pid = _parse_provider_id(provider_id)
    provider = store.get_provider(pid)
    if provider is None:
        raise HTTPException(404, "Provider not found")
    is_public = provider.verification_status == "verified" and provider.is_active
    if not is_public and provider.user_id != user.id and user.role != "admin":
        raise HTTPException(404, "Provider not found")
    return store.list_open_availability(pid)
