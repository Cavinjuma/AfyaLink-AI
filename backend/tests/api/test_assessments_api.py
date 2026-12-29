"""API tests for the full AI health assessment lifecycle, security, and failure handling."""

import time
import uuid
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import patch

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.ai.llm_provider import ProviderUnavailable
from app.core.config import Settings
from app.core.dependencies import assessment_repository, profile_repository, signing_keys
from app.core.rate_limit import ai_rate_limiter
from app.main import create_app
from app.schemas.assessment import StructuredAssessment

URL = "https://project.example.supabase.co"
KEY = ec.generate_private_key(ec.SECP256R1())


class ProfileDouble:
    def __init__(self):
        self.profiles = {}
        self.ai_consents = {}

    def add(self, role="patient"):
        uid = uuid.uuid4()
        self.profiles[uid] = {"id": uid, "role": role, "full_name": "Test User", "phone": None}
        return uid

    def get_profile(self, user_id):
        return self.profiles.get(user_id)

    def has_ai_consent(self, user_id):
        return self.ai_consents.get(user_id, False)

    def record_ai_consent(self, user_id, granted):
        self.ai_consents[user_id] = granted


class AssessmentDouble:
    def __init__(self):
        self.sessions = {}
        self.messages = {}
        self.results = {}
        self.audits = []

    def create_session(self, patient_id):
        sid = uuid.uuid4()
        row = {
            "id": sid,
            "patient_id": patient_id,
            "status": "active",
            "created_at": datetime.now(UTC).isoformat(),
            "completed_at": None,
        }
        self.sessions[sid] = row
        self.messages[sid] = []
        return row

    def add_message(self, session_id, sender, content):
        row = {
            "id": uuid.uuid4(),
            "sender": sender,
            "content": content,
            "created_at": datetime.now(UTC).isoformat(),
        }
        self.messages.setdefault(session_id, []).append(row)
        return row

    def get_session(self, patient_id, session_id):
        row = self.sessions.get(session_id)
        if not row or row["patient_id"] != patient_id:
            return None
        return row

    def list_sessions(self, patient_id, limit=20, offset=0):
        rows = [s for s in self.sessions.values() if s["patient_id"] == patient_id]
        rows.sort(key=lambda s: s["created_at"], reverse=True)
        return rows[offset : offset + limit]

    def count_sessions(self, patient_id):
        return sum(1 for s in self.sessions.values() if s["patient_id"] == patient_id)

    def list_messages(self, session_id):
        return self.messages.get(session_id, [])

    def get_result(self, session_id):
        return self.results.get(session_id)

    def save_result(
        self,
        session_id,
        structured_result,
        safety_level,
        model_name,
        *,
        safety_rule_version="afyalink-safety-v2",
        prompt_version="afyalink-assessment-v1",
        triggered_rules=None,
        escalation_instructions="",
        clinical_review_status="unreviewed",
        status=None,
    ):
        self.results[session_id] = {
            **structured_result,
            "safety_level": safety_level,
            "safety_rule_version": safety_rule_version,
            "model_name": model_name,
            "prompt_version": prompt_version,
            "triggered_rules": triggered_rules or [],
            "escalation_instructions": escalation_instructions,
            "clinical_review_status": clinical_review_status,
        }
        self.sessions[session_id]["status"] = status or (
            "escalated" if safety_level in ("urgent", "emergency") else "active"
        )
        return self.results[session_id]

    def complete_session(self, patient_id, session_id):
        row = self.get_session(patient_id, session_id)
        if not row:
            return None
        if row["completed_at"] is None:
            row["completed_at"] = datetime.now(UTC).isoformat()
            row["status"] = "escalated" if row["status"] == "escalated" else "completed"
        return row

    def record_audit(self, actor_id, action, entity_id, metadata=None):
        self.audits.append(
            {
                "actor_id": actor_id,
                "action": action,
                "entity_id": entity_id,
                "metadata": metadata or {},
            }
        )


class StubProvider:
    provider_name = "stub"
    model_name = "stub-model-v1"
    prompt_version = "afyalink-assessment-v1"

    def __init__(self, outcome):
        self._outcome = outcome

    async def extract(self, messages):
        if isinstance(self._outcome, Exception):
            raise self._outcome
        return self._outcome


@pytest.fixture(autouse=True)
def reset_limiter():
    ai_rate_limiter.reset()


@pytest.fixture
def env():
    profiles = ProfileDouble()
    store = AssessmentDouble()
    settings = Settings(_env_file=None, supabase_url=URL, ai_rate_limit_per_minute=20)
    app = create_app(settings)
    keys = SimpleNamespace(get_signing_key_from_jwt=lambda _: SimpleNamespace(key=KEY.public_key()))
    app.dependency_overrides[signing_keys] = lambda: keys
    app.dependency_overrides[profile_repository] = lambda: profiles
    app.dependency_overrides[assessment_repository] = lambda: store
    return TestClient(app), profiles, store


def auth(user_id):
    claims = {
        "sub": str(user_id),
        "aud": "authenticated",
        "iss": f"{URL}/auth/v1",
        "exp": int(time.time()) + 60,
    }
    return {"Authorization": f"Bearer {jwt.encode(claims, KEY, algorithm='ES256')}"}


def sample_structured(**overrides) -> StructuredAssessment:
    base = {
        "symptoms": ["headache"],
        "associated_symptoms": ["dizziness"],
        "duration": None,
        "severity": None,
        "patient_context": [],
        "missing_information": ["duration"],
        "red_flags": [],
        "follow_up_question": "How long have you had this headache?",
        "follow_up_questions": ["How long have you had this headache?"],
        "assessment_completeness": "incomplete",
        "preliminary_guidance": "Thank you for describing your symptoms.",
    }
    return StructuredAssessment(**(base | overrides))


def test_assessment_requires_ai_consent(env):
    client, profiles, _ = env
    patient = profiles.add()
    res = client.post("/api/v1/assessments", headers=auth(patient), json={"message": "Mild cough"})
    assert res.status_code == 403


@pytest.mark.parametrize("role", ["provider", "admin"])
def test_non_patients_cannot_use_assessment_endpoints(env, role):
    client, profiles, _ = env
    headers = auth(profiles.add(role))
    assert (
        client.post("/api/v1/assessments", headers=headers, json={"message": "hi"}).status_code
        == 403
    )
    assert client.get("/api/v1/patients/me/assessments", headers=headers).status_code == 403


def test_emergency_short_circuits_without_llm_and_audits_without_medical_text(env):
    client, profiles, store = env
    patient = profiles.add()
    profiles.ai_consents[patient] = True
    text = "I have crushing chest pain and cannot breathe"

    res = client.post("/api/v1/assessments", headers=auth(patient), json={"message": text})
    assert res.status_code == 201
    body = res.json()
    assert body["status"] == "escalated"
    assert body["result"]["safety_level"] == "emergency"
    assert body["result"]["model_name"] == "rule-engine"
    assert "999" in body["result"]["escalation_instructions"]
    assert body["result"]["clinical_review_status"] == "unreviewed"
    # Audit logs must never contain raw patient message text
    assert text not in str(store.audits)


def test_multiturn_conversation_persists_and_completes(env):
    client, profiles, store = env
    patient = profiles.add()
    profiles.ai_consents[patient] = True
    headers = auth(patient)

    with patch(
        "app.api.v1.assessments.provider_for",
        return_value=StubProvider(sample_structured()),
    ):
        start = client.post(
            "/api/v1/assessments",
            headers=headers,
            json={"message": "I have a headache and feel dizzy"},
        )
    assert start.status_code == 201
    sid = start.json()["id"]
    assert start.json()["status"] == "active"
    assert start.json()["result"]["safety_level"] == "routine"
    assert "duration" in start.json()["result"]["missing_information"]

    with patch(
        "app.api.v1.assessments.provider_for",
        return_value=StubProvider(
            sample_structured(
                duration="3 days",
                severity=5,
                missing_information=[],
                follow_up_question=None,
                follow_up_questions=[],
                assessment_completeness="sufficient",
            )
        ),
    ):
        follow = client.post(
            f"/api/v1/assessments/{sid}/messages",
            headers=headers,
            json={"message": "It has lasted 3 days and is about 5 out of 10"},
        )
    assert follow.status_code == 200
    assert follow.json()["result"]["duration"] == "3 days"
    assert follow.json()["result"]["severity"] == 5
    assert len(follow.json()["messages"]) == 4

    summary = client.get(f"/api/v1/assessments/{sid}/summary", headers=headers)
    assert summary.status_code == 200
    assert summary.json()["message_count"] == 4
    assert "not a medical diagnosis" in summary.json()["disclaimer"].lower()

    done = client.post(f"/api/v1/assessments/{sid}/complete", headers=headers)
    assert done.status_code == 200
    assert done.json()["status"] == "completed"
    assert done.json()["completed_at"] is not None

    # Completed sessions cannot accept new messages
    rejected = client.post(
        f"/api/v1/assessments/{sid}/messages",
        headers=headers,
        json={"message": "One more thing"},
    )
    assert rejected.status_code == 409

    # History endpoint lists it
    history = client.get("/api/v1/patients/me/assessments", headers=headers)
    assert history.status_code == 200
    assert history.json()["total"] == 1
    assert history.json()["items"][0]["id"] == sid
    assert history.json()["items"][0]["status"] == "completed"
    assert "headache" not in str(store.audits)


def test_safety_level_cannot_be_downgraded_on_subsequent_turn(env):
    client, profiles, _ = env
    patient = profiles.add()
    profiles.ai_consents[patient] = True
    headers = auth(patient)

    res1 = client.post(
        "/api/v1/assessments",
        headers=headers,
        json={"message": "I have high fever today"},
    )
    assert res1.status_code == 201
    sid = res1.json()["id"]
    assert res1.json()["result"]["safety_level"] == "urgent"
    assert res1.json()["status"] == "escalated"

    # Follow-up message has no trigger words; must stay urgent/escalated
    res2 = client.post(
        f"/api/v1/assessments/{sid}/messages",
        headers=headers,
        json={"message": "I also feel tired"},
    )
    assert res2.status_code == 200
    assert res2.json()["result"]["safety_level"] == "urgent"
    assert res2.json()["status"] == "escalated"


def test_provider_failure_preserves_session_and_supports_clean_retry(env):
    client, profiles, store = env
    patient = profiles.add()
    profiles.ai_consents[patient] = True
    headers = auth(patient)

    with patch(
        "app.api.v1.assessments.provider_for",
        return_value=StubProvider(ProviderUnavailable("AI provider request timed out")),
    ):
        failed = client.post(
            "/api/v1/assessments",
            headers=headers,
            json={"message": "Mild sore throat since yesterday"},
        )
    assert failed.status_code == 503
    sid = failed.headers.get("X-Assessment-Session-Id")
    assert sid
    assert len(store.list_messages(uuid.UUID(sid))) == 1

    with patch(
        "app.api.v1.assessments.provider_for",
        return_value=StubProvider(sample_structured(symptoms=["sore throat"], duration="1 day")),
    ):
        retried = client.post(f"/api/v1/assessments/{sid}/retry", headers=headers)
    assert retried.status_code == 200
    # Patient message was NOT duplicated on retry
    assert [m["sender"] for m in retried.json()["messages"]] == ["patient", "assistant"]
    assert retried.json()["result"]["symptoms"] == ["sore throat"]


def test_cross_patient_access_is_denied(env):
    client, profiles, _ = env
    alice, bob = profiles.add(), profiles.add()
    profiles.ai_consents[alice] = True
    profiles.ai_consents[bob] = True

    res = client.post(
        "/api/v1/assessments",
        headers=auth(alice),
        json={"message": "I have chest pain"},
    )
    sid = res.json()["id"]

    assert client.get(f"/api/v1/assessments/{sid}", headers=auth(bob)).status_code == 404
    assert client.get(f"/api/v1/assessments/{sid}/summary", headers=auth(bob)).status_code == 404
    assert client.post(f"/api/v1/assessments/{sid}/complete", headers=auth(bob)).status_code == 404
    assert client.post(f"/api/v1/assessments/{sid}/retry", headers=auth(bob)).status_code == 404
    assert (
        client.post(
            f"/api/v1/assessments/{sid}/messages",
            headers=auth(bob),
            json={"message": "Trying to peek"},
        ).status_code
        == 404
    )
    assert client.get("/api/v1/patients/me/assessments", headers=auth(bob)).json()["total"] == 0


def test_ai_endpoint_rate_limit_returns_429():
    profiles = ProfileDouble()
    store = AssessmentDouble()
    settings = Settings(_env_file=None, supabase_url=URL, ai_rate_limit_per_minute=2)
    app = create_app(settings)
    keys = SimpleNamespace(get_signing_key_from_jwt=lambda _: SimpleNamespace(key=KEY.public_key()))
    app.dependency_overrides[signing_keys] = lambda: keys
    app.dependency_overrides[profile_repository] = lambda: profiles
    app.dependency_overrides[assessment_repository] = lambda: store
    client = TestClient(app)

    patient = profiles.add()
    profiles.ai_consents[patient] = True
    headers = auth(patient)

    assert (
        client.post(
            "/api/v1/assessments", headers=headers, json={"message": "chest pain"}
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/assessments", headers=headers, json={"message": "chest pain"}
        ).status_code
        == 201
    )
    third = client.post("/api/v1/assessments", headers=headers, json={"message": "chest pain"})
    assert third.status_code == 429
    assert "Retry-After" in third.headers
