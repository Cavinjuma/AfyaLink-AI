"""Token verification uses real signatures. The database is replaced by an in-memory double."""

import time
import uuid
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.dependencies import assessment_repository, profile_repository, signing_keys
from app.main import create_app

URL = "https://project.example.supabase.co"
KEY = ec.generate_private_key(ec.SECP256R1())


class Repository:
    def __init__(self):
        self.profiles, self.patients, self.consents = {}, {}, {}
        self.ai_consents = {}

    def add(self, role="patient"):
        user_id = uuid.uuid4()
        self.profiles[user_id] = {"id": user_id, "role": role, "full_name": None, "phone": None}
        return user_id

    def get_profile(self, user_id):
        return self.profiles.get(user_id)

    def get_patient_profile(self, user_id):
        return self.patients.get(user_id, {})

    def update_patient(self, user_id, changes):
        for key, value in changes.items():
            target = self.profiles if key in ("full_name", "phone") else self.patients
            target.setdefault(user_id, {})[key] = value

    def has_health_consent(self, user_id):
        return self.consents.get(user_id, False)

    def record_health_consent(self, user_id, granted):
        self.consents[user_id] = granted

    def has_ai_consent(self, user_id):
        return self.ai_consents.get(user_id, False)

    def record_ai_consent(self, user_id, granted):
        self.ai_consents[user_id] = granted


class AssessmentStore:
    def __init__(self):
        self.sessions = {}
        self.messages = {}
        self.results = {}

    def create_session(self, patient_id):
        from uuid import uuid4

        sid = uuid4()
        self.sessions[sid] = {
            "id": sid,
            "patient_id": patient_id,
            "status": "active",
            "created_at": "2026-12-29T12:00:00Z",
            "completed_at": None,
        }
        self.messages[sid] = []
        return self.sessions[sid]

    def add_message(self, session_id, sender, content):
        row = {
            "id": uuid.uuid4(),
            "sender": sender,
            "content": content,
            "created_at": "2026-12-29T12:00:00Z",
        }
        self.messages.setdefault(session_id, []).append(row)
        return row

    def get_session(self, patient_id, session_id):
        session = self.sessions.get(session_id)
        if not session or session["patient_id"] != patient_id:
            return None
        return session

    def list_messages(self, session_id):
        return self.messages.get(session_id, [])

    def get_result(self, session_id):
        return self.results.get(session_id)

    def save_result(self, session_id, structured_result, safety_level, model_name):
        self.results[session_id] = {**structured_result, "safety_level": safety_level}
        self.sessions[session_id]["status"] = (
            "escalated" if safety_level in ("urgent", "emergency") else "active"
        )


@pytest.fixture
def repo():
    return Repository()


@pytest.fixture
def assessment_store():
    return AssessmentStore()


@pytest.fixture
def api(repo, assessment_store):
    app = create_app(Settings(_env_file=None, supabase_url=URL))
    keys = SimpleNamespace(get_signing_key_from_jwt=lambda _: SimpleNamespace(key=KEY.public_key()))
    app.dependency_overrides[signing_keys] = lambda: keys
    app.dependency_overrides[profile_repository] = lambda: repo
    app.dependency_overrides[assessment_repository] = lambda: assessment_store
    return TestClient(app, raise_server_exceptions=False)


def auth(user_id, key=KEY, algorithm="ES256", **overrides):
    claims = {
        "sub": str(user_id),
        "aud": "authenticated",
        "iss": f"{URL}/auth/v1",
        "exp": int(time.time()) + 60,
    } | overrides
    return {"Authorization": f"Bearer {jwt.encode(claims, key, algorithm=algorithm)}"}


def test_valid_token_returns_own_identity(api, repo):
    user = repo.add()
    response = api.get("/api/v1/auth/me", headers=auth(user))
    assert response.status_code == 200
    assert response.json()["id"] == str(user)


def test_missing_token_is_rejected(api):
    assert api.get("/api/v1/auth/me").status_code == 401
    assert api.get("/api/v1/patients/me").status_code == 401


@pytest.mark.parametrize(
    "overrides",
    [
        {"exp": 1},
        {"aud": "anon"},
        {"iss": "https://other.supabase.co/auth/v1"},
        {"sub": "not-a-uuid"},
        {"key": ec.generate_private_key(ec.SECP256R1())},
        {"key": "a-shared-secret-that-is-long-enough-32b", "algorithm": "HS256"},
    ],
    ids=["expired", "audience", "issuer", "subject", "wrong-key", "hmac"],
)
def test_bad_tokens_are_rejected(api, repo, overrides):
    user = repo.add()
    assert api.get("/api/v1/auth/me", headers=auth(user, **overrides)).status_code == 401


def test_role_claim_in_token_is_ignored(api, repo):
    user = repo.add()
    response = api.get("/api/v1/auth/me", headers=auth(user, role="admin", user_role="admin"))
    assert response.json()["role"] == "patient"


@pytest.mark.parametrize("role", ["provider", "admin"])
def test_patient_routes_require_patient_role(api, repo, role):
    headers = auth(repo.add(role))
    assert api.get("/api/v1/patients/me", headers=headers).status_code == 403
    update = api.patch("/api/v1/patients/me", headers=headers, json={"county": "Kisumu"})
    assert update.status_code == 403


def test_account_without_profile_is_refused(api):
    assert api.get("/api/v1/auth/me", headers=auth(uuid.uuid4())).status_code == 403


def test_patient_updates_only_their_own_record(api, repo):
    alice, bob = repo.add(), repo.add()
    repo.consents[alice] = True
    response = api.patch(
        "/api/v1/patients/me",
        headers=auth(alice),
        json={"full_name": "Test Patient", "allergies": ["penicillin"]},
    )
    assert response.status_code == 200
    assert response.json()["allergies"] == ["penicillin"]
    assert api.get("/api/v1/patients/me", headers=auth(bob)).json()["allergies"] == []


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"role": "admin"},
        {"id": str(uuid.uuid4())},
        {"date_of_birth": "2999-01-01"},
        {"phone": "call me"},
        {"allergies": None},
        {"medical_history": ["x" * 201]},
    ],
)
def test_invalid_updates_are_rejected_without_echoing_input(api, repo, body):
    response = api.patch("/api/v1/patients/me", headers=auth(repo.add()), json=body)
    assert response.status_code == 422
    assert "x" * 201 not in response.text and "call me" not in response.text


def test_database_failure_returns_no_detail(api, repo):
    def broken(_):
        raise RuntimeError("secret medical detail")

    user = repo.add()
    repo.get_profile = broken
    response = api.get("/api/v1/auth/me", headers=auth(user))
    assert response.status_code == 500
    assert "secret" not in response.text


def test_unconfigured_server_says_so():
    api = TestClient(create_app(Settings(_env_file=None, supabase_url="")))
    assert api.get("/api/v1/auth/me").status_code == 503


def test_health_data_needs_consent_but_can_always_be_cleared(api, repo):
    headers = auth(repo.add())
    url = "/api/v1/patients/me"
    add = {"allergies": ["latex"]}
    assert api.patch(url, headers=headers, json=add).status_code == 403
    assert api.patch(url, headers=headers, json={"county": "Meru"}).status_code == 200

    granted = api.post(f"{url}/consents", headers=headers, json={"granted": True})
    assert granted.status_code == 201 and granted.json()["health_data_consent"] is True
    assert api.patch(url, headers=headers, json=add).status_code == 200

    withdrawn = api.post(f"{url}/consents", headers=headers, json={"granted": False})
    assert withdrawn.status_code == 201
    assert withdrawn.json()["allergies"] == []
    assert withdrawn.json()["medical_history"] == []
    assert withdrawn.json()["date_of_birth"] is None
    assert withdrawn.json()["sex"] is None
    assert api.patch(url, headers=headers, json=add).status_code == 403
    assert api.patch(url, headers=headers, json={"allergies": []}).status_code == 200


@pytest.mark.parametrize("role", ["provider", "admin"])
def test_only_patients_record_health_consent(api, repo, role):
    response = api.post(
        "/api/v1/patients/me/consents", headers=auth(repo.add(role)), json={"granted": True}
    )
    assert response.status_code == 403


def test_assessment_requires_ai_consent(api, repo):
    user = repo.add()
    response = api.post(
        "/api/v1/assessments/sessions",
        headers=auth(user),
        json={"message": "I have a mild headache"},
    )
    assert response.status_code == 403


def test_emergency_assessment_is_rule_driven(api, repo):
    user = repo.add()
    repo.ai_consents[user] = True
    response = api.post(
        "/api/v1/assessments/sessions",
        headers=auth(user),
        json={"message": "I have severe chest pain and cannot breathe"},
    )
    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "escalated"
    assert body["result"]["safety_level"] == "emergency"
    assert "999" in body["result"]["preliminary_guidance"]
