"""Administrative endpoints for provider verification and platform oversight."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query

from app.core.dependencies import CurrentAdmin, ProviderRepositoryDep
from app.schemas.provider import ProviderDetail, ProviderVerificationUpdate, VerificationStatus

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/providers", response_model=list[ProviderDetail])
def admin_list_providers(
    _: CurrentAdmin,
    store: ProviderRepositoryDep,
    verification_status: Annotated[VerificationStatus | None, Query()] = None,
) -> list[ProviderDetail]:
    return store.list_all_providers(verification_status=verification_status)


@router.patch("/providers/{provider_id}/verification", response_model=ProviderDetail)
def admin_verify_provider(
    provider_id: str,
    body: ProviderVerificationUpdate,
    admin: CurrentAdmin,
    store: ProviderRepositoryDep,
) -> ProviderDetail:
    try:
        pid = UUID(provider_id)
    except ValueError:
        raise HTTPException(404, "Provider not found") from None

    updated = store.set_verification_status(
        pid,
        admin.id,
        body.verification_status,
        body.is_active,
    )
    if updated is None:
        raise HTTPException(404, "Provider not found")
    return updated
