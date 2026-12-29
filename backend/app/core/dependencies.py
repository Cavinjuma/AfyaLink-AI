"""Authentication and authorisation dependencies."""

from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import Settings
from app.core.security import InvalidToken, KeysUnavailable, jwks_client, verify_token
from app.integrations.supabase import supabase_client
from app.repositories.appointments import AppointmentRepository
from app.repositories.assessments import AssessmentRepository
from app.repositories.profiles import ProfileRepository
from app.repositories.providers import ProviderRepository
from app.schemas.profile import Me

bearer = HTTPBearer(auto_error=False)


def app_settings(request: Request) -> Settings:
    return request.app.state.settings


SettingsDep = Annotated[Settings, Depends(app_settings)]


def signing_keys(settings: SettingsDep):
    if not settings.supabase_url:
        raise HTTPException(503, "Authentication is not configured")
    return jwks_client(settings.supabase_url)


def current_user_id(
    settings: SettingsDep,
    keys: Annotated[object, Depends(signing_keys)],
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> UUID:
    unauthorised = HTTPException(401, "Sign in required", {"WWW-Authenticate": "Bearer"})
    if credentials is None:
        raise unauthorised
    try:
        return verify_token(credentials.credentials, settings.supabase_url, keys)
    except InvalidToken:
        raise unauthorised from None
    except KeysUnavailable:
        raise HTTPException(503, "Authentication service unavailable") from None


def profile_repository(settings: SettingsDep) -> ProfileRepository:
    key = settings.supabase_secret_key.get_secret_value()
    if not settings.supabase_url or not key:
        raise HTTPException(503, "Database is not configured")
    return ProfileRepository(supabase_client(settings.supabase_url, key))


RepositoryDep = Annotated[ProfileRepository, Depends(profile_repository)]


def current_user(
    user_id: Annotated[UUID, Depends(current_user_id)], repository: RepositoryDep
) -> Me:
    """The role always comes from the database."""
    row = repository.get_profile(user_id)
    if row is None:
        raise HTTPException(403, "No profile for this account")
    return Me(**row)


CurrentUser = Annotated[Me, Depends(current_user)]


def require_patient(user: CurrentUser) -> Me:
    if user.role != "patient":
        raise HTTPException(403, "Patient account required")
    return user


CurrentPatient = Annotated[Me, Depends(require_patient)]


def require_provider(user: CurrentUser) -> Me:
    if user.role != "provider":
        raise HTTPException(403, "Provider account required")
    return user


CurrentProviderUser = Annotated[Me, Depends(require_provider)]


def require_admin(user: CurrentUser) -> Me:
    if user.role != "admin":
        raise HTTPException(403, "Administrator account required")
    return user


CurrentAdmin = Annotated[Me, Depends(require_admin)]


def assessment_repository(settings: SettingsDep) -> AssessmentRepository:
    key = settings.supabase_secret_key.get_secret_value()
    if not settings.supabase_url or not key:
        raise HTTPException(503, "Database is not configured")
    return AssessmentRepository(supabase_client(settings.supabase_url, key))


AssessmentRepositoryDep = Annotated[
    AssessmentRepository,
    Depends(assessment_repository),
]


def provider_repository(settings: SettingsDep) -> ProviderRepository:
    key = settings.supabase_secret_key.get_secret_value()
    if not settings.supabase_url or not key:
        raise HTTPException(503, "Database is not configured")
    return ProviderRepository(supabase_client(settings.supabase_url, key))


ProviderRepositoryDep = Annotated[
    ProviderRepository,
    Depends(provider_repository),
]


def appointment_repository(settings: SettingsDep) -> AppointmentRepository:
    key = settings.supabase_secret_key.get_secret_value()
    if not settings.supabase_url or not key:
        raise HTTPException(503, "Database is not configured")
    return AppointmentRepository(supabase_client(settings.supabase_url, key))


AppointmentRepositoryDep = Annotated[
    AppointmentRepository,
    Depends(appointment_repository),
]
