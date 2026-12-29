"""Application settings, read from environment variables."""

from functools import lru_cache
from typing import Literal

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["development", "test", "production"] = "development"
    cors_origins: str = "http://localhost:5173"
    supabase_url: str = ""
    supabase_secret_key: SecretStr = SecretStr("")  # backend only; bypasses RLS
    ai_provider: Literal["anthropic", "openai", "openai-compatible", "disabled"] = "disabled"
    ai_api_key: SecretStr = SecretStr("")
    ai_base_url: str = ""
    ai_model: str = ""
    ai_timeout_seconds: float = 30
    ai_max_retries: int = 1
    ai_rate_limit_per_minute: int = 20
    rec_weight_specialization: float = 0.35
    rec_weight_availability: float = 0.25
    rec_weight_affordability: float = 0.20
    rec_weight_location: float = 0.20

    @field_validator("supabase_url")
    @classmethod
    def trim_slash(cls, value: str) -> str:
        return value.rstrip("/")

    @field_validator("cors_origins")
    @classmethod
    def reject_wildcard(cls, value: str) -> str:
        if "*" in value:
            raise ValueError("CORS_ORIGINS must list explicit origins, not '*'")
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
