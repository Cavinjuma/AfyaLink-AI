"""Configurable LLM provider abstraction for structured symptom extraction.

Never returns fabricated medical responses when unconfigured or failing.
Never logs patient-supplied text, API keys, or raw provider bodies.
"""

import asyncio
import json
import logging
import re
from abc import ABC, abstractmethod
from time import monotonic

import httpx
from pydantic import ValidationError

from app.ai.prompts import PROMPT_VERSION, load_assessment_prompt
from app.core.config import Settings
from app.schemas.assessment import StructuredAssessment

logger = logging.getLogger("afyalink.ai")

_RETRYABLE_STATUS_CODES = frozenset({429, 502, 503, 504})
_ANTHROPIC_DEFAULT_BASE_URL = "https://api.anthropic.com"
_ANTHROPIC_API_VERSION = "2023-06-01"
_FENCE_RE = re.compile(r"^\s*```(?:json)?\s*\n(.*?)\n\s*```\s*$", re.DOTALL)


class ProviderUnavailable(RuntimeError):
    """Raised when the configured AI provider cannot fulfil a request safely."""


def _parse_structured_json(raw_text: str) -> StructuredAssessment:
    candidate = raw_text.strip()
    match = _FENCE_RE.match(candidate)
    if match:
        candidate = match.group(1).strip()
    data = json.loads(candidate)
    if not isinstance(data, dict):
        raise ValueError("Model output must be a JSON object")
    return StructuredAssessment.model_validate(data)


async def _post_with_retry(
    *,
    provider_name: str,
    model_name: str,
    url: str,
    headers: dict[str, str],
    payload: dict,
    timeout: float,
    max_retries: int,
) -> httpx.Response:
    attempts = max(1, max_retries + 1)
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        started = monotonic()
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                response = await client.post(url, headers=headers, json=payload)
            elapsed_ms = int((monotonic() - started) * 1000)
            if response.status_code in _RETRYABLE_STATUS_CODES and attempt < attempts:
                logger.warning(
                    "AI transient status provider=%s model=%s status=%d attempt=%d elapsed_ms=%d",
                    provider_name,
                    model_name,
                    response.status_code,
                    attempt,
                    elapsed_ms,
                )
                await asyncio.sleep(0.25 * attempt)
                continue
            response.raise_for_status()
            logger.info(
                "AI request ok provider=%s model=%s status=%d elapsed_ms=%d",
                provider_name,
                model_name,
                response.status_code,
                elapsed_ms,
            )
            return response
        except (httpx.TimeoutException, httpx.ConnectError) as exc:
            elapsed_ms = int((monotonic() - started) * 1000)
            last_error = exc
            logger.warning(
                "AI transport error provider=%s model=%s type=%s attempt=%d elapsed_ms=%d",
                provider_name,
                model_name,
                type(exc).__name__,
                attempt,
                elapsed_ms,
            )
            if attempt < attempts:
                await asyncio.sleep(0.25 * attempt)
                continue
        except httpx.HTTPStatusError as exc:
            elapsed_ms = int((monotonic() - started) * 1000)
            logger.warning(
                "AI HTTP error provider=%s model=%s status=%d elapsed_ms=%d",
                provider_name,
                model_name,
                exc.response.status_code,
                elapsed_ms,
            )
            raise ProviderUnavailable("AI provider request failed") from exc
        except httpx.HTTPError as exc:
            elapsed_ms = int((monotonic() - started) * 1000)
            logger.warning(
                "AI client error provider=%s model=%s type=%s elapsed_ms=%d",
                provider_name,
                model_name,
                type(exc).__name__,
                elapsed_ms,
            )
            raise ProviderUnavailable("AI provider request failed") from exc

    if isinstance(last_error, httpx.TimeoutException):
        raise ProviderUnavailable("AI provider request timed out") from last_error
    raise ProviderUnavailable("AI provider request failed") from last_error


class AssessmentProvider(ABC):
    """Abstract interface for LLM providers used in symptom extraction."""

    provider_name: str
    model_name: str
    prompt_version: str = PROMPT_VERSION

    @abstractmethod
    async def extract(self, messages: list[dict[str, str]]) -> StructuredAssessment:
        raise NotImplementedError


class OpenAICompatibleProvider(AssessmentProvider):
    """Adapter for OpenAI and OpenAI-compatible chat-completions endpoints."""

    provider_name = "openai-compatible"

    def __init__(self, settings: Settings):
        key = settings.ai_api_key.get_secret_value()
        if not key or not settings.ai_base_url or not settings.ai_model:
            raise ProviderUnavailable("AI provider is not configured")
        self._key = key
        self._base_url = settings.ai_base_url.rstrip("/")
        self.model_name = settings.ai_model
        self._timeout = settings.ai_timeout_seconds
        self._max_retries = settings.ai_max_retries
        self.prompt_version = PROMPT_VERSION

    async def extract(self, messages: list[dict[str, str]]) -> StructuredAssessment:
        system = load_assessment_prompt(self.prompt_version)
        payload = {
            "model": self.model_name,
            "temperature": 0,
            "response_format": {"type": "json_object"},
            "messages": [{"role": "system", "content": system}, *messages],
        }
        response = await _post_with_retry(
            provider_name=self.provider_name,
            model_name=self.model_name,
            url=f"{self._base_url}/chat/completions",
            headers={
                "Authorization": f"Bearer {self._key}",
                "Content-Type": "application/json",
            },
            payload=payload,
            timeout=self._timeout,
            max_retries=self._max_retries,
        )
        try:
            body = response.json()
            content = body["choices"][0]["message"]["content"]
            if isinstance(body.get("model"), str) and body["model"]:
                self.model_name = body["model"]
            return _parse_structured_json(content)
        except (
            KeyError,
            IndexError,
            TypeError,
            json.JSONDecodeError,
            ValidationError,
            ValueError,
        ) as exc:
            logger.warning(
                "AI invalid output provider=%s model=%s type=%s",
                self.provider_name,
                self.model_name,
                type(exc).__name__,
            )
            raise ProviderUnavailable("AI provider returned invalid output") from exc


class AnthropicProvider(AssessmentProvider):
    """Adapter for the Anthropic Claude Messages API."""

    provider_name = "anthropic"

    def __init__(self, settings: Settings):
        key = settings.ai_api_key.get_secret_value()
        if not key or not settings.ai_model:
            raise ProviderUnavailable("AI provider is not configured")
        self._key = key
        base = (settings.ai_base_url or _ANTHROPIC_DEFAULT_BASE_URL).rstrip("/")
        self._base_url = base
        self.model_name = settings.ai_model
        self._timeout = settings.ai_timeout_seconds
        self._max_retries = settings.ai_max_retries
        self.prompt_version = PROMPT_VERSION

    async def extract(self, messages: list[dict[str, str]]) -> StructuredAssessment:
        system = load_assessment_prompt(self.prompt_version)
        payload = {
            "model": self.model_name,
            "max_tokens": 1024,
            "temperature": 0,
            "system": system,
            "messages": messages,
        }
        response = await _post_with_retry(
            provider_name=self.provider_name,
            model_name=self.model_name,
            url=f"{self._base_url}/v1/messages",
            headers={
                "x-api-key": self._key,
                "anthropic-version": _ANTHROPIC_API_VERSION,
                "Content-Type": "application/json",
            },
            payload=payload,
            timeout=self._timeout,
            max_retries=self._max_retries,
        )
        try:
            body = response.json()
            blocks = body["content"]
            text_parts = [
                block["text"]
                for block in blocks
                if isinstance(block, dict) and block.get("type") == "text"
            ]
            if not text_parts:
                raise ValueError("No text block returned")
            if isinstance(body.get("model"), str) and body["model"]:
                self.model_name = body["model"]
            return _parse_structured_json("\n".join(text_parts))
        except (
            KeyError,
            IndexError,
            TypeError,
            json.JSONDecodeError,
            ValidationError,
            ValueError,
        ) as exc:
            logger.warning(
                "AI invalid output provider=%s model=%s type=%s",
                self.provider_name,
                self.model_name,
                type(exc).__name__,
            )
            raise ProviderUnavailable("AI provider returned invalid output") from exc


def provider_for(settings: Settings) -> AssessmentProvider:
    if settings.ai_provider == "anthropic":
        return AnthropicProvider(settings)
    if settings.ai_provider in ("openai", "openai-compatible"):
        return OpenAICompatibleProvider(settings)
    raise ProviderUnavailable("AI provider is not configured")
