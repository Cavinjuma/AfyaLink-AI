"""Unit tests for the transparent hybrid provider recommendation engine."""

from decimal import Decimal
from uuid import uuid4

from app.ai.recommendation_engine import recommend_providers
from app.schemas.provider import (
    ProviderRecommendationRequest,
    ProviderSummary,
    RecommendationWeights,
    Specialization,
)


def _provider(
    name: str,
    *,
    verification_status="verified",
    is_active=True,
    is_demo=False,
    fee: Decimal | None = Decimal("1500"),
    location: str | None = "Nairobi",
    methods=None,
    specs=None,
    slots=3,
) -> ProviderSummary:
    return ProviderSummary(
        id=uuid4(),
        full_name=name,
        professional_title="Medical Officer",
        verification_status=verification_status,
        is_active=is_active,
        is_demo=is_demo,
        is_bookable=(
            verification_status == "verified" and is_active and not is_demo and fee is not None
        ),
        consultation_fee=fee,
        currency="KES",
        consultation_methods=methods if methods is not None else ["video", "in_person"],
        location=location,
        specializations=[Specialization(id=uuid4(), name=s) for s in (specs or [])],
        upcoming_slot_count=slots,
    )


def test_only_verified_active_non_demo_providers_are_eligible_by_default():
    eligible = _provider("Eligible One", specs=["General Practice"])
    pending = _provider("Pending Doc", verification_status="pending")
    inactive = _provider("Inactive Doc", is_active=False)
    demo = _provider("Demo Doc", is_demo=True)

    items, total, _ = recommend_providers(
        [eligible, pending, inactive, demo],
        ProviderRecommendationRequest(specializations=["General Practice"]),
    )
    assert total == 1
    assert [i.provider.full_name for i in items] == ["Eligible One"]

    # Explicitly opting in to demo returns demo still marked non-bookable
    items_with_demo, total_demo, _ = recommend_providers(
        [eligible, demo],
        ProviderRecommendationRequest(include_demo=True),
    )
    assert total_demo == 2
    demo_item = next(i for i in items_with_demo if i.provider.full_name == "Demo Doc")
    assert demo_item.provider.is_demo is True
    assert demo_item.provider.is_bookable is False


def test_ranks_by_weighted_specialization_availability_affordability_and_location():
    best = _provider(
        "Best Match",
        specs=["Cardiology"],
        location="Nairobi",
        fee=Decimal("1000"),
        slots=5,
    )
    expensive_other = _provider(
        "Lower Match",
        specs=["Dermatology"],
        location="Mombasa",
        methods=["in_person"],
        fee=Decimal("4000"),
        slots=0,
    )
    items, total, weights = recommend_providers(
        [expensive_other, best],
        ProviderRecommendationRequest(
            specializations=["Cardiology"],
            location="Nairobi",
            max_fee=Decimal("5000"),
        ),
    )
    assert total == 2
    assert items[0].provider.full_name == "Best Match"
    assert items[0].score is not None and items[1].score is not None
    assert items[0].score > items[1].score
    assert weights.specialization == 0.35
    assert weights.availability == 0.25
    assert weights.affordability == 0.20
    assert weights.location == 0.20


def test_missing_fields_are_explicitly_reported_and_renormalized():
    provider = _provider(
        "Minimal Info",
        specs=[],
        location=None,
        fee=None,
        slots=5,
    )
    items, _, _ = recommend_providers(
        [provider],
        ProviderRecommendationRequest(specializations=["Neurology"], location="Kisumu"),
    )
    item = items[0]
    assert set(item.missing_fields) == {"specialization", "affordability", "location"}
    # Only availability (score 1.0) had data, so normalized effective weight becomes 1.0
    avail = next(f for f in item.factors if f.factor == "availability")
    assert avail.effective_weight == 1.0
    assert item.score == 1.0


def test_remote_consultation_receives_partial_location_credit():
    remote = _provider("Remote Doc", location="Mombasa", methods=["video"], slots=2)
    in_person = _provider("Local Only", location="Mombasa", methods=["in_person"], slots=2)
    items, _, _ = recommend_providers(
        [in_person, remote],
        ProviderRecommendationRequest(location="Nairobi"),
    )
    assert items[0].provider.full_name == "Remote Doc"
    loc_remote = next(f for f in items[0].factors if f.factor == "location")
    loc_local = next(f for f in items[1].factors if f.factor == "location")
    assert loc_remote.score == 0.4
    assert loc_local.score == 0.0


def test_fee_sorting_and_custom_weights():
    cheap = _provider("Cheap", fee=Decimal("800"), slots=1, specs=["General Practice"])
    pricey = _provider("Pricey", fee=Decimal("3000"), slots=5, specs=["General Practice"])

    asc, _, _ = recommend_providers(
        [pricey, cheap],
        ProviderRecommendationRequest(sort="fee_asc"),
    )
    assert [i.provider.full_name for i in asc] == ["Cheap", "Pricey"]

    desc, _, _ = recommend_providers(
        [cheap, pricey],
        ProviderRecommendationRequest(sort="fee_desc"),
    )
    assert [i.provider.full_name for i in desc] == ["Pricey", "Cheap"]

    custom_items, _, used = recommend_providers(
        [cheap, pricey],
        ProviderRecommendationRequest(specializations=["General Practice"]),
        weights=RecommendationWeights(
            specialization=0.0, availability=1.0, affordability=0.0, location=0.0
        ),
    )
    assert used.availability == 1.0
    assert custom_items[0].provider.full_name == "Pricey"
