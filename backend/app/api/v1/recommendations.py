"""Hybrid provider recommendation endpoint."""

from fastapi import APIRouter

from app.ai.recommendation_engine import RECOMMENDATION_DISCLAIMER, recommend_providers
from app.core.dependencies import CurrentPatient, ProviderRepositoryDep, SettingsDep
from app.schemas.provider import (
    ProviderRecommendationRequest,
    ProviderRecommendationResponse,
    RecommendationWeights,
)

router = APIRouter(prefix="/recommendations", tags=["recommendations"])


@router.post("/providers", response_model=ProviderRecommendationResponse)
def recommend_healthcare_providers(
    body: ProviderRecommendationRequest,
    _: CurrentPatient,
    store: ProviderRepositoryDep,
    settings: SettingsDep,
) -> ProviderRecommendationResponse:
    weights = RecommendationWeights(
        specialization=settings.rec_weight_specialization,
        availability=settings.rec_weight_availability,
        affordability=settings.rec_weight_affordability,
        location=settings.rec_weight_location,
    )
    providers = store.list_public_providers()
    ranked, total_eligible, weights_used = recommend_providers(providers, body, weights=weights)
    return ProviderRecommendationResponse(
        items=ranked,
        total_eligible=total_eligible,
        weights_used=weights_used,
        disclaimer=RECOMMENDATION_DISCLAIMER,
    )
