"""API tests for provider discovery, self-management, admin verification, and recommendations."""

import time
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.dependencies import profile_repository, provider_repository, signing_keys
from app.main import create_app
from app.schemas.provider import AvailabilitySlot, ProviderDetail, ProviderSummary, Specialization

URL = "https://project.example.supabase.co"
KEY = ec.generate_private_key(ec.SECP256R1())


class ProfileDouble:
    def __init__(self):
        self.profiles = {}

    def add(self, role="patient"):
        uid = uuid.uuid4()
        self.profiles[uid] = {"id": uid, "role": role, "full_name": "Test User", "phone": None}
        return uid

    def get_profile(self, user_id):
        return self.profiles.get(user_id)


class ProviderDouble:
    def __init__(self):
        self.specs = [
            Specialization(id=uuid.uuid4(), name="General Practice"),
            Specialization(id=uuid.uuid4(), name="Cardiology"),
        ]
        self.providers: dict[uuid.UUID, ProviderDetail] = {}
        self.slots: dict[uuid.UUID, list[AvailabilitySlot]] = {}
        self.audits: list[dict] = []

    def seed(
        self,
        *,
        name,
        user_id=None,
        status="verified",
        active=True,
        demo=False,
        fee="1500",
        location="Nairobi",
        methods=None,
        spec_names=None,
        open_slots=2,
    ):
        pid = uuid.uuid4()
        uid = user_id or uuid.uuid4()
        now = datetime.now(UTC)
        specs = [s for s in self.specs if s.name in (spec_names or [])]
        fee_dec = Decimal(fee) if fee is not None else None
        detail = ProviderDetail(
            id=pid,
            user_id=uid,
            full_name=name,
            professional_title="Medical Officer",
            registration_number=f"REG-{str(pid)[:8]}",
            verification_status=status,
            verified_at=now if status == "verified" else None,
            biography="Test bio",
            consultation_fee=fee_dec,
            currency="KES",
            consultation_methods=methods if methods is not None else ["video", "in_person"],
            location=location,
            is_active=active,
            is_demo=demo,
            is_bookable=(status == "verified" and active and not demo and fee_dec is not None),
            specializations=specs,
            upcoming_slot_count=open_slots,
            created_at=now,
            updated_at=now,
        )
        self.providers[pid] = detail
        self.slots[pid] = [
            AvailabilitySlot(
                id=uuid.uuid4(),
                provider_id=pid,
                starts_at=now + timedelta(days=i + 1),
                ends_at=now + timedelta(days=i + 1, minutes=30),
            )
            for i in range(open_slots)
        ]
        return detail

    def list_specializations(self):
        return self.specs

    def _to_summary(self, p: ProviderDetail) -> ProviderSummary:
        return ProviderSummary(**p.model_dump(include=ProviderSummary.model_fields.keys()))

    def list_public_providers(self):
        return [
            self._to_summary(p)
            for p in self.providers.values()
            if p.verification_status == "verified" and p.is_active
        ]

    def list_all_providers(self, verification_status=None):
        items = list(self.providers.values())
        if verification_status:
            items = [p for p in items if p.verification_status == verification_status]
        return items

    def get_provider(self, provider_id):
        return self.providers.get(provider_id)

    def get_provider_by_user(self, user_id):
        return next((p for p in self.providers.values() if p.user_id == user_id), None)

    def list_open_availability(self, provider_id):
        return self.slots.get(provider_id, [])

    def create_provider_profile(self, user_id, data, specialization_ids):
        pid = uuid.uuid4()
        now = datetime.now(UTC)
        specs = [s for s in self.specs if s.id in specialization_ids]
        detail = ProviderDetail(
            id=pid,
            user_id=user_id,
            full_name=data["full_name"],
            professional_title=data["professional_title"],
            registration_number=data["registration_number"],
            verification_status="pending",
            verified_at=None,
            biography=data.get("biography"),
            consultation_fee=data.get("consultation_fee"),
            currency=data.get("currency", "KES"),
            consultation_methods=data.get("consultation_methods", []),
            location=data.get("location"),
            is_active=False,
            is_demo=False,
            is_bookable=False,
            specializations=specs,
            upcoming_slot_count=0,
            created_at=now,
            updated_at=now,
        )
        self.providers[pid] = detail
        self.slots[pid] = []
        return detail

    def update_provider_profile(self, provider_id, changes, specialization_ids=None):
        current = self.providers[provider_id]
        updated = current.model_dump()
        updated.update(changes)
        if specialization_ids is not None:
            updated["specializations"] = [s for s in self.specs if s.id in specialization_ids]
        updated["is_bookable"] = (
            updated["verification_status"] == "verified"
            and updated["is_active"]
            and not updated["is_demo"]
            and updated["consultation_fee"] is not None
        )
        detail = ProviderDetail(**updated)
        self.providers[provider_id] = detail
        return detail

    def add_availability_slot(self, provider_id, starts_at, ends_at):
        slot = AvailabilitySlot(
            id=uuid.uuid4(), provider_id=provider_id, starts_at=starts_at, ends_at=ends_at
        )
        self.slots.setdefault(provider_id, []).append(slot)
        p = self.providers[provider_id]
        self.providers[provider_id] = p.model_copy(
            update={"upcoming_slot_count": len(self.slots[provider_id])}
        )
        return slot

    def set_verification_status(self, provider_id, admin_id, verification_status, is_active):
        current = self.providers.get(provider_id)
        if not current:
            return None
        active = is_active if verification_status == "verified" else False
        updated = current.model_copy(
            update={
                "verification_status": verification_status,
                "is_active": active,
                "verified_at": datetime.now(UTC) if verification_status == "verified" else None,
                "is_bookable": (
                    verification_status == "verified"
                    and active
                    and not current.is_demo
                    and current.consultation_fee is not None
                ),
            }
        )
        self.providers[provider_id] = updated
        self.audits.append(
            {
                "actor_id": admin_id,
                "provider_id": provider_id,
                "verification_status": verification_status,
                "is_active": active,
            }
        )
        return updated


@pytest.fixture
def env():
    profiles = ProfileDouble()
    store = ProviderDouble()
    app = create_app(Settings(_env_file=None, supabase_url=URL))
    keys = SimpleNamespace(get_signing_key_from_jwt=lambda _: SimpleNamespace(key=KEY.public_key()))
    app.dependency_overrides[signing_keys] = lambda: keys
    app.dependency_overrides[profile_repository] = lambda: profiles
    app.dependency_overrides[provider_repository] = lambda: store
    return TestClient(app), profiles, store


def auth(user_id):
    claims = {
        "sub": str(user_id),
        "aud": "authenticated",
        "iss": f"{URL}/auth/v1",
        "exp": int(time.time()) + 60,
    }
    return {"Authorization": f"Bearer {jwt.encode(claims, KEY, algorithm='ES256')}"}


def test_directory_requires_authentication(env):
    client, _, _ = env
    assert client.get("/api/v1/providers").status_code == 401
    assert client.get("/api/v1/providers/specializations").status_code == 401


def test_specializations_and_directory_filters(env):
    client, profiles, store = env
    patient = profiles.add("patient")
    headers = auth(patient)

    store.seed(
        name="Dr. Alpha",
        fee="1200",
        location="Nairobi",
        spec_names=["Cardiology"],
        methods=["video"],
        open_slots=3,
    )
    store.seed(
        name="Dr. Beta",
        fee="3000",
        location="Kisumu",
        spec_names=["General Practice"],
        methods=["in_person"],
        open_slots=0,
    )
    store.seed(name="Dr. Pending", status="pending", active=False, spec_names=["Cardiology"])
    store.seed(name="Dr. Demo", demo=True, spec_names=["Cardiology"])

    specs = client.get("/api/v1/providers/specializations", headers=headers)
    assert specs.status_code == 200
    assert len(specs.json()) == 2

    all_res = client.get("/api/v1/providers", headers=headers)
    assert all_res.status_code == 200
    names = [p["full_name"] for p in all_res.json()["items"]]
    assert names == ["Dr. Alpha", "Dr. Beta"]

    cardio = client.get("/api/v1/providers?specialization=Cardiology", headers=headers)
    assert [p["full_name"] for p in cardio.json()["items"]] == ["Dr. Alpha"]

    by_method = client.get("/api/v1/providers?method=video", headers=headers)
    assert [p["full_name"] for p in by_method.json()["items"]] == ["Dr. Alpha"]

    avail = client.get("/api/v1/providers?available_only=true", headers=headers)
    assert [p["full_name"] for p in avail.json()["items"]] == ["Dr. Alpha"]

    fee_desc = client.get("/api/v1/providers?sort=fee_desc", headers=headers)
    assert [p["full_name"] for p in fee_desc.json()["items"]] == ["Dr. Beta", "Dr. Alpha"]

    bad_range = client.get("/api/v1/providers?min_fee=5000&max_fee=1000", headers=headers)
    assert bad_range.status_code == 422

    # Demo hidden unless explicitly requested, and still marked not bookable
    with_demo = client.get("/api/v1/providers?include_demo=true", headers=headers)
    demo_row = next(p for p in with_demo.json()["items"] if p["full_name"] == "Dr. Demo")
    assert demo_row["is_demo"] is True
    assert demo_row["is_bookable"] is False


def test_unverified_provider_detail_is_hidden_from_patients(env):
    client, profiles, store = env
    patient = profiles.add("patient")
    pending = store.seed(name="Hidden Doc", status="pending", active=False)

    assert client.get(f"/api/v1/providers/{pending.id}", headers=auth(patient)).status_code == 404
    assert (
        client.get(
            f"/api/v1/providers/{pending.id}/availability", headers=auth(patient)
        ).status_code
        == 404
    )


def test_provider_self_registration_and_admin_verification_workflow(env):
    client, profiles, store = env
    patient = profiles.add("patient")
    provider_user = profiles.add("provider")
    admin = profiles.add("admin")

    # Provider cannot self-verify
    forged = client.post(
        "/api/v1/providers/me",
        headers=auth(provider_user),
        json={
            "full_name": "Dr. Real",
            "professional_title": "GP",
            "registration_number": "KMPDC-001",
            "verification_status": "verified",
        },
    )
    assert forged.status_code == 422

    created = client.post(
        "/api/v1/providers/me",
        headers=auth(provider_user),
        json={
            "full_name": "Dr. Real",
            "professional_title": "GP",
            "registration_number": "KMPDC-001",
            "location": "Nairobi",
            "consultation_fee": 2000,
            "consultation_methods": ["video"],
            "specialization_ids": [str(store.specs[0].id)],
        },
    )
    assert created.status_code == 201
    pid = created.json()["id"]
    assert created.json()["verification_status"] == "pending"
    assert created.json()["is_active"] is False

    # Past slot rejected
    past = (datetime.now(UTC) - timedelta(hours=2)).isoformat()
    past_end = (datetime.now(UTC) - timedelta(hours=1)).isoformat()
    assert (
        client.post(
            "/api/v1/providers/me/availability",
            headers=auth(provider_user),
            json={"starts_at": past, "ends_at": past_end},
        ).status_code
        == 422
    )

    # Future slot accepted
    future_start = (datetime.now(UTC) + timedelta(days=2)).isoformat()
    future_end = (datetime.now(UTC) + timedelta(days=2, minutes=30)).isoformat()
    slot = client.post(
        "/api/v1/providers/me/availability",
        headers=auth(provider_user),
        json={"starts_at": future_start, "ends_at": future_end},
    )
    assert slot.status_code == 201

    # Non-admins cannot verify
    assert (
        client.patch(
            f"/api/v1/admin/providers/{pid}/verification",
            headers=auth(patient),
            json={"verification_status": "verified", "is_active": True},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/v1/admin/providers/{pid}/verification",
            headers=auth(provider_user),
            json={"verification_status": "verified", "is_active": True},
        ).status_code
        == 403
    )

    # Admin verifies & activates
    verified = client.patch(
        f"/api/v1/admin/providers/{pid}/verification",
        headers=auth(admin),
        json={"verification_status": "verified", "is_active": True},
    )
    assert verified.status_code == 200
    assert verified.json()["verification_status"] == "verified"
    assert verified.json()["is_bookable"] is True
    assert len(store.audits) == 1

    # Now visible in directory & recommendations
    recs = client.post(
        "/api/v1/recommendations/providers",
        headers=auth(patient),
        json={"specializations": ["General Practice"], "location": "Nairobi"},
    )
    assert recs.status_code == 200
    assert recs.json()["total_eligible"] == 1
    assert recs.json()["items"][0]["provider"]["id"] == pid
