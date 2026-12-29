"""Transparent, configurable hybrid recommendation engine for healthcare providers.

Ranks ONLY verified and active providers (excluding fictional demo rows by default).
Never fabricates ratings, credentials, or missing field values: missing inputs are
explicitly reported and excluded from the weighted denominator before renormalization.
"""

from collections.abc import Sequence
from decimal import Decimal

from app.schemas.provider import (
    ProviderRecommendationRequest,
    ProviderSummary,
    RecommendationFactor,
    RecommendationWeights,
    RecommendedProvider,
)

RECOMMENDATION_DISCLAIMER = (
    "Recommendations are ranked using transparent criteria (specialization relevance, "
    "upcoming availability, consultation fee, and location). They are not medical "
    "endorsements or clinical diagnoses."
)


def _normalize_text(value: str | None) -> str:
    return value.strip().lower() if value else ""


def _specialization_factor(
    provider: ProviderSummary, target_specs: list[str], base_weight: float
) -> tuple[RecommendationFactor, bool]:
    if not target_specs:
        return (
            RecommendationFactor(
                factor="specialization",
                status="missing",
                score=None,
                base_weight=base_weight,
                effective_weight=0.0,
                explanation="No target specialization provided",
            ),
            True,
        )
    provider_specs = {_normalize_text(s.name) for s in provider.specializations if s.name}
    if not provider_specs:
        return (
            RecommendationFactor(
                factor="specialization",
                status="missing",
                score=None,
                base_weight=base_weight,
                effective_weight=0.0,
                explanation="Provider has no listed specializations",
            ),
            True,
        )

    matched = 0
    for target in target_specs:
        if any(target in p_spec or p_spec in target for p_spec in provider_specs):
            matched += 1
    score = round(matched / len(target_specs), 4)
    if matched:
        explanation = f"Matches {matched} of {len(target_specs)} requested specialization(s)"
    else:
        explanation = "No direct match to requested specialization(s)"
    return (
        RecommendationFactor(
            factor="specialization",
            status="scored",
            score=score,
            base_weight=base_weight,
            effective_weight=base_weight,
            explanation=explanation,
        ),
        False,
    )


def _availability_factor(
    provider: ProviderSummary, base_weight: float
) -> tuple[RecommendationFactor, bool]:
    slots = provider.upcoming_slot_count
    if slots <= 0:
        return (
            RecommendationFactor(
                factor="availability",
                status="scored",
                score=0.0,
                base_weight=base_weight,
                effective_weight=base_weight,
                explanation="No upcoming open appointment slots",
            ),
            False,
        )
    # Caps smoothly at 5+ open slots so bulk schedules do not drown other factors.
    score = round(min(slots / 5.0, 1.0), 4)
    return (
        RecommendationFactor(
            factor="availability",
            status="scored",
            score=score,
            base_weight=base_weight,
            effective_weight=base_weight,
            explanation=f"{slots} upcoming open appointment slot(s)",
        ),
        False,
    )


def _affordability_factor(
    provider: ProviderSummary,
    max_fee: Decimal | None,
    min_observed: Decimal | None,
    max_observed: Decimal | None,
    base_weight: float,
) -> tuple[RecommendationFactor, bool]:
    fee = provider.consultation_fee
    if fee is None:
        return (
            RecommendationFactor(
                factor="affordability",
                status="missing",
                score=None,
                base_weight=base_weight,
                effective_weight=0.0,
                explanation="Consultation fee not listed",
            ),
            True,
        )
    if max_fee is not None and max_fee > 0:
        score = round(max(0.0, min(1.0, float(1 - (fee / max_fee)))), 4)
        explanation = f"{provider.currency} {fee} vs your budget cap {provider.currency} {max_fee}"
    elif min_observed is not None and max_observed is not None and max_observed > min_observed:
        span = max_observed - min_observed
        score = round(float((max_observed - fee) / span), 4)
        explanation = f"{provider.currency} {fee} relative to listed providers"
    else:
        score = 1.0
        explanation = f"{provider.currency} {fee} (single comparable price listed)"
    return (
        RecommendationFactor(
            factor="affordability",
            status="scored",
            score=score,
            base_weight=base_weight,
            effective_weight=base_weight,
            explanation=explanation,
        ),
        False,
    )


def _location_factor(
    provider: ProviderSummary, target_location: str, base_weight: float
) -> tuple[RecommendationFactor, bool]:
    if not target_location:
        return (
            RecommendationFactor(
                factor="location",
                status="missing",
                score=None,
                base_weight=base_weight,
                effective_weight=0.0,
                explanation="No preferred location provided",
            ),
            True,
        )
    provider_loc = _normalize_text(provider.location)
    if not provider_loc:
        return (
            RecommendationFactor(
                factor="location",
                status="missing",
                score=None,
                base_weight=base_weight,
                effective_weight=0.0,
                explanation="Provider location not listed",
            ),
            True,
        )
    if provider_loc == target_location:
        score = 1.0
        explanation = f"Exact location match ({provider.location})"
    elif target_location in provider_loc or provider_loc in target_location:
        score = 0.7
        explanation = f"Partial location match ({provider.location})"
    elif "video" in provider.consultation_methods or "audio" in provider.consultation_methods:
        score = 0.4
        explanation = "Different location, but remote consultation is available"
    else:
        score = 0.0
        explanation = f"Different location ({provider.location})"
    return (
        RecommendationFactor(
            factor="location",
            status="scored",
            score=score,
            base_weight=base_weight,
            effective_weight=base_weight,
            explanation=explanation,
        ),
        False,
    )


def recommend_providers(
    providers: Sequence[ProviderSummary],
    request: ProviderRecommendationRequest,
    weights: RecommendationWeights | None = None,
) -> tuple[list[RecommendedProvider], int, RecommendationWeights]:
    """Filter eligible verified active providers and return ranked recommendations."""
    active_weights = weights or RecommendationWeights()
    target_specs = [_normalize_text(s) for s in request.specializations if _normalize_text(s)]
    target_loc = _normalize_text(request.location)

    # Strict eligibility filtering: only verified & active providers are ever recommended.
    eligible: list[ProviderSummary] = []
    for provider in providers:
        if provider.verification_status != "verified" or not provider.is_active:
            continue
        if provider.is_demo and not request.include_demo:
            continue
        if (
            request.preferred_method
            and request.preferred_method not in provider.consultation_methods
        ):
            continue
        if request.max_fee is not None:
            if provider.consultation_fee is None or provider.consultation_fee > request.max_fee:
                continue
        if request.available_only and provider.upcoming_slot_count <= 0:
            continue
        eligible.append(provider)

    fees = [p.consultation_fee for p in eligible if p.consultation_fee is not None]
    min_fee = min(fees) if fees else None
    max_fee = max(fees) if fees else None

    ranked: list[RecommendedProvider] = []
    for provider in eligible:
        raw_factors = [
            _specialization_factor(provider, target_specs, active_weights.specialization),
            _availability_factor(provider, active_weights.availability),
            _affordability_factor(
                provider, request.max_fee, min_fee, max_fee, active_weights.affordability
            ),
            _location_factor(provider, target_loc, active_weights.location),
        ]

        missing_fields: list[str] = []
        scored_weight_sum = 0.0
        for factor, is_missing in raw_factors:
            if is_missing:
                missing_fields.append(factor.factor)
            else:
                scored_weight_sum += factor.base_weight

        adjusted_factors: list[RecommendationFactor] = []
        total_score: float | None = None
        if scored_weight_sum > 0:
            weighted_sum = 0.0
            for factor, is_missing in raw_factors:
                if is_missing or factor.score is None:
                    adjusted_factors.append(factor.model_copy(update={"effective_weight": 0.0}))
                else:
                    eff = round(factor.base_weight / scored_weight_sum, 4)
                    weighted_sum += factor.score * (factor.base_weight / scored_weight_sum)
                    adjusted_factors.append(factor.model_copy(update={"effective_weight": eff}))
            total_score = round(min(max(weighted_sum, 0.0), 1.0), 4)
        else:
            adjusted_factors = [f for f, _ in raw_factors]

        ranked.append(
            RecommendedProvider(
                provider=provider,
                score=total_score,
                score_percent=round(total_score * 100) if total_score is not None else None,
                factors=adjusted_factors,
                missing_fields=missing_fields,
            )
        )

    if request.sort == "fee_asc":
        ranked.sort(
            key=lambda item: (
                item.provider.consultation_fee is None,
                item.provider.consultation_fee or Decimal(0),
                -(item.score or 0.0),
            )
        )
    elif request.sort == "fee_desc":
        ranked.sort(
            key=lambda item: (
                item.provider.consultation_fee is None,
                -(item.provider.consultation_fee or Decimal(0)),
                -(item.score or 0.0),
            )
        )
    else:
        ranked.sort(
            key=lambda item: (
                item.score is None,
                -(item.score or 0.0),
                item.provider.full_name.lower(),
            )
        )

    return ranked[: request.limit], len(eligible), active_weights
