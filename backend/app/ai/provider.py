import json
from abc import ABC, abstractmethod

import httpx

from app.core.config import Settings
from app.schemas.assessment import StructuredAssessment


class ProviderUnavailable(RuntimeError):
    pass


class AssessmentProvider(ABC):
    @abstractmethod
    async def extract(self, messages: list[dict[str, str]]) -> StructuredAssessment:
        raise NotImplementedError


class OpenAICompatibleProvider(AssessmentProvider):
    def __init__(self, settings: Settings):
        key = settings.ai_api_key.get_secret_value()
        if not key or not settings.ai_base_url or not settings.ai_model:
            raise ProviderUnavailable("AI provider is not configured")
        self._key = key
        self._base_url = settings.ai_base_url.rstrip("/")
        self._model = settings.ai_model
        self._timeout = settings.ai_timeout_seconds

    async def extract(self, messages: list[dict[str, str]]) -> StructuredAssessment:
        system = (
            "You are a preliminary symptom triage assistant for AfyaLink AI. "
            "You do not diagnose or prescribe. Return only a JSON object with keys "
            "symptoms, duration, severity (1-10), red_flags, follow_up_questions, "
            "preliminary_guidance. Ask for missing details and recommend emergency "
            "services for danger signs. Kenya context: advise 999/112/911 for emergencies."
        )
        payload = {
            "model": self._model,
            "temperature": 0,
            "response_format": {"type": "json_object"},
            "messages": [{"role": "system", "content": system}, *messages],
        }
        try:
            async with httpx.AsyncClient(timeout=self._timeout) as client:
                response = await client.post(
                    f"{self._base_url}/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self._key}",
                        "Content-Type": "application/json",
                    },
                    json=payload,
                )
                response.raise_for_status()
        except httpx.HTTPError as exc:
            raise ProviderUnavailable("AI provider request failed") from exc
        try:
            content = response.json()["choices"][0]["message"]["content"]
            return StructuredAssessment.model_validate(json.loads(content))
        except (KeyError, IndexError, TypeError, json.JSONDecodeError, ValueError) as exc:
            raise ProviderUnavailable("AI provider returned invalid output") from exc


def provider_for(settings: Settings) -> AssessmentProvider:
    if settings.ai_provider not in ("openai", "openai-compatible"):
        raise ProviderUnavailable("AI provider is not configured")
    return OpenAICompatibleProvider(settings)
