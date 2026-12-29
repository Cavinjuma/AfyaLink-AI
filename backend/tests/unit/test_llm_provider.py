"""Unit tests for LLM provider adapters, prompt loading, retries, and safe logging."""

import json
import logging
from unittest.mock import AsyncMock, patch

import httpx
import pytest

from app.ai.llm_provider import (
    AnthropicProvider,
    OpenAICompatibleProvider,
    ProviderUnavailable,
    provider_for,
)
from app.ai.prompts import PROMPT_VERSION, load_assessment_prompt
from app.ai.symptom_extractor import normalize_extraction
from app.core.config import Settings
from app.schemas.assessment import StructuredAssessment

VALID_JSON = {
    "symptoms": ["headache", "dizziness"],
    "associated_symptoms": ["nausea"],
    "duration": "3 days",
    "severity": 5,
    "patient_context": ["started after long travel"],
    "missing_information": ["hydration status"],
    "red_flags": [],
    "follow_up_question": "Have you noticed any fever or vision changes?",
    "follow_up_questions": ["Have you noticed any fever or vision changes?"],
    "assessment_completeness": "incomplete",
    "preliminary_guidance": "Thank you for sharing these details. Consider consulting a clinician.",
}


def _openai_settings(**overrides) -> Settings:
    base = {
        "_env_file": None,
        "ai_provider": "openai-compatible",
        "ai_api_key": "test-key",
        "ai_base_url": "https://llm.example/v1",
        "ai_model": "test-model",
        "ai_timeout_seconds": 5,
        "ai_max_retries": 1,
    }
    return Settings(**(base | overrides))


def _anthropic_settings(**overrides) -> Settings:
    base = {
        "_env_file": None,
        "ai_provider": "anthropic",
        "ai_api_key": "test-key",
        "ai_model": "claude-test",
        "ai_timeout_seconds": 5,
        "ai_max_retries": 1,
    }
    return Settings(**(base | overrides))


def _fake_response(status: int, payload: dict) -> httpx.Response:
    return httpx.Response(
        status_code=status,
        json=payload,
        request=httpx.Request("POST", "https://llm.example/test"),
    )


def test_prompt_file_loads_and_forbids_diagnosis():
    prompt = load_assessment_prompt(PROMPT_VERSION)
    assert "NEVER diagnose" in prompt
    assert "999" in prompt
    with pytest.raises(ValueError):
        load_assessment_prompt("does-not-exist")


def test_disabled_or_incomplete_provider_raises():
    with pytest.raises(ProviderUnavailable):
        provider_for(Settings(_env_file=None, ai_provider="disabled"))
    with pytest.raises(ProviderUnavailable):
        provider_for(_openai_settings(ai_api_key=""))
    with pytest.raises(ProviderUnavailable):
        provider_for(_anthropic_settings(ai_model=""))


@pytest.mark.anyio
async def test_openai_provider_parses_structured_output():
    reply = _fake_response(
        200,
        {
            "model": "test-model-001",
            "choices": [{"message": {"content": json.dumps(VALID_JSON)}}],
        },
    )
    provider = OpenAICompatibleProvider(_openai_settings())
    with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=reply)):
        result = await provider.extract([{"role": "user", "content": "headache for 3 days"}])
    assert result.symptoms == ["headache", "dizziness"]
    assert result.duration == "3 days"
    assert result.severity == 5
    assert provider.model_name == "test-model-001"


@pytest.mark.anyio
async def test_anthropic_provider_parses_fenced_json_and_sets_headers():
    fenced = f"```json\n{json.dumps(VALID_JSON)}\n```"
    reply = _fake_response(
        200,
        {
            "model": "claude-test-2026",
            "content": [{"type": "text", "text": fenced}],
        },
    )
    mock_post = AsyncMock(return_value=reply)
    provider = AnthropicProvider(_anthropic_settings())
    with patch("httpx.AsyncClient.post", new=mock_post):
        result = await provider.extract([{"role": "user", "content": "headache"}])
    assert result.symptoms == ["headache", "dizziness"]
    assert provider.model_name == "claude-test-2026"
    call_kwargs = mock_post.call_args.kwargs
    assert mock_post.call_args.args[0] == "https://api.anthropic.com/v1/messages"
    assert call_kwargs["headers"]["anthropic-version"] == "2023-06-01"
    assert "x-api-key" in call_kwargs["headers"]


@pytest.mark.anyio
async def test_invalid_json_or_schema_is_rejected_without_leaking_text(caplog):
    secret_text = "UNIQUE_PATIENT_SECRET_PHRASE"
    bad_reply = _fake_response(
        200,
        {"choices": [{"message": {"content": f"not json {secret_text}"}}]},
    )
    provider = OpenAICompatibleProvider(_openai_settings())
    with (
        caplog.at_level(logging.WARNING),
        patch("httpx.AsyncClient.post", new=AsyncMock(return_value=bad_reply)),
    ):
        with pytest.raises(ProviderUnavailable, match="invalid output"):
            await provider.extract([{"role": "user", "content": secret_text}])
    assert secret_text not in caplog.text


@pytest.mark.anyio
async def test_schema_validation_rejects_out_of_range_severity():
    bad_payload = {**VALID_JSON, "severity": 99}
    reply = _fake_response(
        200,
        {"choices": [{"message": {"content": json.dumps(bad_payload)}}]},
    )
    provider = OpenAICompatibleProvider(_openai_settings())
    with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=reply)):
        with pytest.raises(ProviderUnavailable, match="invalid output"):
            await provider.extract([{"role": "user", "content": "headache"}])


@pytest.mark.anyio
async def test_timeout_retries_then_raises_clean_error(caplog):
    secret_text = "SENSITIVE_SYMPTOM_TEXT"
    mock_post = AsyncMock(side_effect=httpx.ReadTimeout("timed out"))
    provider = OpenAICompatibleProvider(_openai_settings(ai_max_retries=1))
    with caplog.at_level(logging.WARNING), patch("httpx.AsyncClient.post", new=mock_post):
        with pytest.raises(ProviderUnavailable, match="timed out"):
            await provider.extract([{"role": "user", "content": secret_text}])
    assert mock_post.await_count == 2
    assert secret_text not in caplog.text


@pytest.mark.anyio
async def test_transient_503_retries_and_succeeds():
    fail = _fake_response(503, {"error": "overloaded"})
    ok = _fake_response(
        200,
        {"choices": [{"message": {"content": json.dumps(VALID_JSON)}}]},
    )
    mock_post = AsyncMock(side_effect=[fail, ok])
    provider = OpenAICompatibleProvider(_openai_settings(ai_max_retries=1))
    with patch("httpx.AsyncClient.post", new=mock_post):
        result = await provider.extract([{"role": "user", "content": "headache"}])
    assert result.symptoms == ["headache", "dizziness"]
    assert mock_post.await_count == 2


def test_normalize_extraction_lists_missing_fields_without_inventing_values():
    raw = StructuredAssessment(
        symptoms=["Headache", "headache", " "],
        duration=None,
        severity=None,
        follow_up_questions=["How long has this lasted?"],
        assessment_completeness="sufficient",
        preliminary_guidance="Share more context with a clinician.",
    )
    normalized = normalize_extraction(raw)
    assert normalized.symptoms == ["Headache"]
    assert normalized.duration is None
    assert normalized.severity is None
    assert "duration" in normalized.missing_information
    assert "severity" in normalized.missing_information
    assert normalized.follow_up_question == "How long has this lasted?"
    assert normalized.assessment_completeness == "incomplete"
