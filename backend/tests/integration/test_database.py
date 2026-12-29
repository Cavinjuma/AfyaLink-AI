"""Schema, RLS and booking tests against a real PostgreSQL server.

Set TEST_DATABASE_ADMIN_URL to a superuser connection on a disposable server.
"""

import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier

import pytest

psycopg = pytest.importorskip("psycopg")

ADMIN_URL = os.getenv("TEST_DATABASE_ADMIN_URL")
pytestmark = pytest.mark.skipif(not ADMIN_URL, reason="TEST_DATABASE_ADMIN_URL not set")
ROOT = Path(__file__).resolve().parents[3]


@pytest.fixture
def url():
    name = f"afyalink_test_{uuid.uuid4().hex[:10]}"
    with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
        admin.execute(f'create database "{name}"')
    target = psycopg.conninfo.make_conninfo(ADMIN_URL, dbname=name)
    with psycopg.connect(target) as conn:
        conn.execute((ROOT / "backend/tests/fixtures/supabase_stub.sql").read_text())
        for migration in sorted((ROOT / "database/migrations").glob("*.sql")):
            conn.execute(migration.read_text())
    yield target
    with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
        admin.execute(f'drop database "{name}" with (force)')


@pytest.fixture
def db(url):
    with psycopg.connect(url, autocommit=True) as conn:
        yield conn


def new_user(db, metadata="{}"):
    user_id = uuid.uuid4()
    db.execute("insert into auth.users values (%s, %s::jsonb)", (user_id, metadata))
    return user_id


def new_slot(db, status="verified", active=True, demo=False, hours=24):
    provider_user = new_user(db)
    provider_id = db.execute(
        """insert into providers (user_id, full_name, professional_title, registration_number,
             verification_status, is_active, is_demo, consultation_fee)
           values (%s, 'Test fixture', 'Test', %s, %s, %s, %s, 1500) returning id""",
        (provider_user, str(provider_user), status, active, demo),
    ).fetchone()[0]
    slot_id = db.execute(
        """insert into availability_slots (provider_id, starts_at, ends_at)
           values (%s, now() + %s * interval '1 hour', now() + %s * interval '1 hour')
           returning id""",
        (provider_id, hours, hours + 1),
    ).fetchone()[0]
    return provider_user, provider_id, slot_id


def book(db, patient, slot):
    return db.execute("select id from book_appointment(%s, %s)", (patient, slot)).fetchone()[0]


def as_user(db, user_id):
    db.execute("reset role")
    db.execute("select set_config('request.jwt.claim.sub', %s, false)", (str(user_id),))
    db.execute("set role authenticated")


def count(db, table):
    return db.execute(f"select count(*) from {table}").fetchone()[0]


def test_signup_cannot_choose_its_own_role(db):
    user = new_user(db, '{"role": "admin"}')
    row = db.execute("select role from profiles where id = %s", (user,)).fetchone()
    assert row[0] == "patient"


def test_patients_cannot_read_each_others_records(db):
    alice, bob = new_user(db), new_user(db)
    session = db.execute(
        "insert into symptom_sessions (patient_id) values (%s) returning id", (alice,)
    ).fetchone()[0]
    db.execute(
        "insert into symptom_messages (session_id, sender, content) values (%s,'patient','x')",
        (session,),
    )
    db.execute("insert into patient_profiles (user_id) values (%s)", (alice,))
    book(db, alice, new_slot(db)[2])
    tables = ["symptom_sessions", "symptom_messages", "patient_profiles", "appointments"]

    as_user(db, alice)
    assert [count(db, t) for t in tables] == [1, 1, 1, 1]
    as_user(db, bob)
    assert [count(db, t) for t in tables] == [0, 0, 0, 0]


def test_provider_sees_own_appointments_but_not_assessments(db):
    patient = new_user(db)
    db.execute("insert into symptom_sessions (patient_id) values (%s)", (patient,))
    provider_user, _, slot = new_slot(db)
    book(db, patient, slot)

    as_user(db, provider_user)
    assert count(db, "appointments") == 1
    assert count(db, "symptom_sessions") == 0


@pytest.mark.parametrize(
    "statement",
    [
        "update profiles set role = 'admin'",
        "update providers set verification_status = 'verified'",
        "select book_appointment(gen_random_uuid(), gen_random_uuid())",
        "insert into audit_logs (action, entity_type) values ('x', 'y')",
    ],
)
def test_signed_in_clients_cannot_write_or_call_booking(db, statement):
    as_user(db, new_user(db))
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        db.execute(statement)


def test_anonymous_role_has_no_access(db):
    db.execute("set role anon")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        db.execute("select * from providers")


def test_backend_cannot_rewrite_audit_trail(db):
    db.execute("set role service_role")
    db.execute("insert into audit_logs (action, entity_type) values ('x', 'y')")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        db.execute("delete from audit_logs")


def test_booking_duplicate_cancel_and_rebook(db):
    first, second = new_user(db), new_user(db)
    _, provider, slot = new_slot(db)
    appointment = book(db, first, slot)
    with pytest.raises(psycopg.errors.RaiseException, match="slot_unavailable"):
        book(db, second, slot)

    db.execute("update providers set consultation_fee = 9999 where id = %s", (provider,))
    fee = db.execute("select fee_amount from appointments where id = %s", (appointment,))
    assert fee.fetchone()[0] == 1500

    with pytest.raises(psycopg.errors.RaiseException, match="not_cancellable"):
        db.execute("select cancel_appointment(%s, %s)", (second, appointment))
    db.execute("select cancel_appointment(%s, %s)", (first, appointment))
    assert book(db, second, slot) != appointment


@pytest.mark.parametrize(
    "options",
    [{"status": "pending"}, {"status": "suspended"}, {"active": False}, {"demo": True}],
)
def test_ineligible_providers_cannot_be_booked(db, options):
    slot = new_slot(db, **options)[2]
    with pytest.raises(psycopg.errors.RaiseException, match="provider_not_bookable"):
        book(db, new_user(db), slot)


def test_past_slot_cannot_be_booked(db):
    slot = new_slot(db, hours=-2)[2]
    with pytest.raises(psycopg.errors.RaiseException, match="slot_unavailable"):
        book(db, new_user(db), slot)


def test_overlapping_slots_are_rejected(db):
    _, provider, _ = new_slot(db)
    with pytest.raises(psycopg.errors.ExclusionViolation):
        db.execute(
            """insert into availability_slots (provider_id, starts_at, ends_at)
               select provider_id, starts_at, ends_at from availability_slots
               where provider_id = %s""",
            (provider,),
        )


def test_simultaneous_bookings_yield_exactly_one(url, db):
    patients = [new_user(db) for _ in range(12)]
    slot = new_slot(db)[2]
    barrier = Barrier(len(patients))

    def attempt(patient):
        with psycopg.connect(url, autocommit=True) as conn:
            barrier.wait()
            try:
                book(conn, patient, slot)
                return "booked"
            except psycopg.errors.RaiseException as exc:
                return exc.diag.message_primary

    with ThreadPoolExecutor(max_workers=len(patients)) as pool:
        results = list(pool.map(attempt, patients))

    assert sorted(results) == ["booked"] + ["slot_unavailable"] * 11
    assert count(db, "appointments") == 1


@pytest.mark.parametrize("role", ["anon", "authenticated"])
def test_clients_cannot_call_profile_update(db, role):
    db.execute(f"set role {role}")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        db.execute("select update_patient_profile(gen_random_uuid(), '{}')")


def test_profile_update_is_partial_and_audited_without_values(db):
    patient = new_user(db)
    update = "select update_patient_profile(%s, %s::jsonb)"
    db.execute(update, (patient, '{"county": "Nairobi", "allergies": ["penicillin"]}'))
    db.execute(update, (patient, '{"phone": "0700000000"}'))
    row = db.execute("select county, allergies from patient_profiles").fetchone()
    assert row == ("Nairobi", ["penicillin"])
    audit = db.execute("select string_agg(metadata::text, '') from audit_logs").fetchone()[0]
    assert "allergies" in audit and "penicillin" not in audit


def test_profile_update_refused_for_non_patient(db):
    provider_user = new_slot(db)[0]
    db.execute("update profiles set role = 'provider' where id = %s", (provider_user,))
    with pytest.raises(psycopg.errors.RaiseException, match="not_a_patient"):
        db.execute("select update_patient_profile(%s, '{}')", (provider_user,))
