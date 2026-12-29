import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.main import create_app


def client(**overrides) -> TestClient:
    return TestClient(create_app(Settings(_env_file=None, **overrides)))


def test_health_returns_ok():
    response = client().get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "afyalink-api", "version": "0.1.0"}


def test_unknown_route_uses_standard_error_shape():
    response = client().get("/api/v1/nope")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "http_error"


def test_cors_allows_configured_origin_only():
    api = client(cors_origins="https://app.example.com")
    allowed = api.get("/api/v1/health", headers={"Origin": "https://app.example.com"})
    denied = api.get("/api/v1/health", headers={"Origin": "https://evil.example.com"})
    assert allowed.headers["access-control-allow-origin"] == "https://app.example.com"
    assert "access-control-allow-origin" not in denied.headers


def test_wildcard_cors_is_rejected():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, cors_origins="*")


def test_api_docs_disabled_in_production():
    assert client(app_env="production").get("/docs").status_code == 404
