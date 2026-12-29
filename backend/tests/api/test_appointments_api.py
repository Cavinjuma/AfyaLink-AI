"""API tests for appointment booking, concurrency protection, cancellation, rebooking, and roles."""

import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from threading import Lock
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.dependencies import appointment_repository, profile_repository, signing_keys
from app.main import create_app
from app.repositories.appointments import (
    AppointmentNotCancellableError,
    AppointmentNotUpdatableError,
    ProviderNotBookableError,
    SlotUnavailableError,
)
from app.schemas.appointment import Appointment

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


class AppointmentDouble:
    """Thread-safe double mirroring PostgreSQL row locking & partial unique index."""

    def __init__(self):
        self._lock = Lock()
        self.providers = {}
        self.slots = {}
        self.appointments: dict[uuid.UUID, Appointment] = {}
        self.audits = []

    def add_provider(self, *, user_id=None, verified=True, active=True, demo=False, fee="1500"):
        pid = uuid.uuid4()
        self.providers[pid] = {
            "id": pid,
            "user_id": user_id or uuid.uuid4(),
            "full_name": "Dr. Test Provider",
            "professional_title": "GP",
            "verification_status": "verified" if verified else "pending",
            "is_active": active,
            "is_demo": demo,
            "consultation_fee": Decimal(fee) if fee is not None else None,
            "currency": "KES",
        }
        return pid

    def add_slot(self, provider_id, *, hours_from_now=24):
        sid = uuid.uuid4()
        starts = datetime.now(UTC) + timedelta(hours=hours_from_now)
        self.slots[sid] = {
            "id": sid,
            "provider_id": provider_id,
            "starts_at": starts,
            "ends_at": starts + timedelta(minutes=30),
        }
        return sid

    def book_slot(self, patient_id, slot_id):
        with self._lock:
            slot = self.slots.get(slot_id)
            if not slot or slot["starts_at"] <= datetime.now(UTC):
                raise SlotUnavailableError("unavailable")
            provider = self.providers[slot["provider_id"]]
            if (
                provider["verification_status"] != "verified"
                or not provider["is_active"]
                or provider["is_demo"]
                or provider["consultation_fee"] is None
                or provider["user_id"] == patient_id
            ):
                raise ProviderNotBookableError("not bookable")
            if any(
                a.slot_id == slot_id and a.status != "cancelled" for a in self.appointments.values()
            ):
                raise SlotUnavailableError("already booked")
            aid = uuid.uuid4()
            appt = Appointment(
                id=aid,
                patient_id=patient_id,
                provider_id=provider["id"],
                slot_id=slot_id,
                status="confirmed",
                fee_amount=provider["consultation_fee"],
                fee_currency=provider["currency"],
                created_at=datetime.now(UTC),
                cancelled_at=None,
                provider_name=provider["full_name"],
                provider_title=provider["professional_title"],
                slot_starts_at=slot["starts_at"],
                slot_ends_at=slot["ends_at"],
            )
            self.appointments[aid] = appt
            return appt

    def cancel(self, patient_id, appointment_id):
        with self._lock:
            appt = self.appointments.get(appointment_id)
            if not appt or appt.patient_id != patient_id or appt.status != "confirmed":
                raise AppointmentNotCancellableError("not cancellable")
            slot = self.slots[appt.slot_id]
            if slot["starts_at"] <= datetime.now(UTC):
                raise AppointmentNotCancellableError("past")
            updated = appt.model_copy(
                update={"status": "cancelled", "cancelled_at": datetime.now(UTC)}
            )
            self.appointments[appointment_id] = updated
            return updated

    def update_status_as_provider(self, provider_user_id, appointment_id, status):
        with self._lock:
            appt = self.appointments.get(appointment_id)
            if not appt or appt.status != "confirmed":
                raise AppointmentNotUpdatableError("not updatable")
            provider = self.providers[appt.provider_id]
            if provider["user_id"] != provider_user_id:
                raise AppointmentNotUpdatableError("wrong provider")
            updated = appt.model_copy(update={"status": status})
            self.appointments[appointment_id] = updated
            return updated

    def get_appointment(self, appointment_id):
        return self.appointments.get(appointment_id)

    def get_provider_id_for_user(self, user_id):
        return next((p["id"] for p in self.providers.values() if p["user_id"] == user_id), None)

    def list_appointments(
        self, *, patient_id=None, provider_id=None, status=None, limit=20, offset=0
    ):
        rows = list(self.appointments.values())
        if patient_id is not None:
            rows = [r for r in rows if r.patient_id == patient_id]
        if provider_id is not None:
            rows = [r for r in rows if r.provider_id == provider_id]
        if status is not None:
            rows = [r for r in rows if r.status == status]
        rows.sort(key=lambda r: r.created_at, reverse=True)
        return rows[offset : offset + limit], len(rows)

    def record_audit(self, actor_id, action, entity_id, metadata=None):
        self.audits.append(
            {
                "actor_id": actor_id,
                "action": action,
                "entity_id": entity_id,
                "metadata": metadata or {},
            }
        )


@pytest.fixture
def env():
    profiles = ProfileDouble()
    store = AppointmentDouble()
    app = create_app(Settings(_env_file=None, supabase_url=URL))
    keys = SimpleNamespace(get_signing_key_from_jwt=lambda _: SimpleNamespace(key=KEY.public_key()))
    app.dependency_overrides[signing_keys] = lambda: keys
    app.dependency_overrides[profile_repository] = lambda: profiles
    app.dependency_overrides[appointment_repository] = lambda: store
    return TestClient(app), profiles, store


def auth(user_id):
    claims = {
        "sub": str(user_id),
        "aud": "authenticated",
        "iss": f"{URL}/auth/v1",
        "exp": int(time.time()) + 60,
    }
    return {"Authorization": f"Bearer {jwt.encode(claims, KEY, algorithm='ES256')}"}


def test_booking_requires_patient_auth(env):
    client, profiles, store = env
    pid = store.add_provider()
    sid = store.add_slot(pid)
    assert client.post("/api/v1/appointments", json={"slot_id": str(sid)}).status_code == 401
    assert (
        client.post(
            "/api/v1/appointments",
            headers=auth(profiles.add("provider")),
            json={"slot_id": str(sid)},
        ).status_code
        == 403
    )


def test_book_duplicate_cancel_and_rebook(env):
    client, profiles, store = env
    alice, bob = profiles.add("patient"), profiles.add("patient")
    pid = store.add_provider(fee="2500")
    sid = store.add_slot(pid)

    booked = client.post("/api/v1/appointments", headers=auth(alice), json={"slot_id": str(sid)})
    assert booked.status_code == 201
    aid = booked.json()["id"]
    assert booked.json()["status"] == "confirmed"
    assert Decimal(str(booked.json()["fee_amount"])) == Decimal("2500")

    # Duplicate booking rejected
    dup = client.post("/api/v1/appointments", headers=auth(bob), json={"slot_id": str(sid)})
    assert dup.status_code == 409

    # Cross-patient read/cancel denied
    assert client.get(f"/api/v1/appointments/{aid}", headers=auth(bob)).status_code == 404
    assert client.patch(f"/api/v1/appointments/{aid}/cancel", headers=auth(bob)).status_code == 404

    # Alice cancels -> slot released
    cancelled = client.patch(f"/api/v1/appointments/{aid}/cancel", headers=auth(alice))
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    # Cancelling twice fails
    assert (
        client.patch(f"/api/v1/appointments/{aid}/cancel", headers=auth(alice)).status_code == 409
    )

    # Bob can now rebook the released slot
    rebooked = client.post("/api/v1/appointments", headers=auth(bob), json={"slot_id": str(sid)})
    assert rebooked.status_code == 201
    assert rebooked.json()["patient_id"] == str(bob)
    assert len(store.audits) == 3


def test_simultaneous_booking_attempts_yield_exactly_one_success(env):
    client, profiles, store = env
    patients = [profiles.add("patient") for _ in range(6)]
    pid = store.add_provider()
    sid = store.add_slot(pid)

    def attempt(uid):
        return client.post(
            "/api/v1/appointments", headers=auth(uid), json={"slot_id": str(sid)}
        ).status_code

    with ThreadPoolExecutor(max_workers=6) as pool:
        statuses = list(pool.map(attempt, patients))

    assert statuses.count(201) == 1
    assert statuses.count(409) == 5


@pytest.mark.parametrize(
    "kwargs",
    [
        {"verified": False},
        {"active": False},
        {"demo": True},
        {"fee": None},
    ],
    ids=["unverified", "inactive", "demo", "missing-fee"],
)
def test_ineligible_providers_cannot_be_booked(env, kwargs):
    client, profiles, store = env
    patient = profiles.add("patient")
    pid = store.add_provider(**kwargs)
    sid = store.add_slot(pid)

    res = client.post("/api/v1/appointments", headers=auth(patient), json={"slot_id": str(sid)})
    assert res.status_code == 409


def test_provider_manages_own_appointment_status_only(env):
    client, profiles, store = env
    patient = profiles.add("patient")
    prov_user = profiles.add("provider")
    other_prov_user = profiles.add("provider")
    pid = store.add_provider(user_id=prov_user)
    store.add_provider(user_id=other_prov_user)
    sid = store.add_slot(pid)

    aid = client.post(
        "/api/v1/appointments", headers=auth(patient), json={"slot_id": str(sid)}
    ).json()["id"]

    # Owning provider sees appointment
    mine = client.get("/api/v1/appointments", headers=auth(prov_user))
    assert mine.status_code == 200
    assert mine.json()["total"] == 1

    # Other provider cannot read or mutate it
    assert (
        client.get(f"/api/v1/appointments/{aid}", headers=auth(other_prov_user)).status_code == 404
    )
    assert (
        client.patch(
            f"/api/v1/appointments/{aid}/status",
            headers=auth(other_prov_user),
            json={"status": "completed"},
        ).status_code
        == 404
    )

    # Owning provider marks completed
    done = client.patch(
        f"/api/v1/appointments/{aid}/status",
        headers=auth(prov_user),
        json={"status": "completed"},
    )
    assert done.status_code == 200
    assert done.json()["status"] == "completed"

    # Cannot transition a completed appointment again
    assert (
        client.patch(
            f"/api/v1/appointments/{aid}/status",
            headers=auth(prov_user),
            json={"status": "no_show"},
        ).status_code
        == 409
    )
