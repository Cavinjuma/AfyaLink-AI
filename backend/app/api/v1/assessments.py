"""Assessment API endpoints for conversational symptom collection and safety triage."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.ai.llm_provider import ProviderUnavailable, provider_for
from app.ai.orchestrator import run_assessment_turn
from app.ai.safety_engine import NON_DIAGNOSTIC_DISCLAIMER
from app.core.dependencies import (
    AssessmentRepositoryDep,
    CurrentPatient,
    RepositoryDep,
    SettingsDep,
)
from app.core.rate_limit import ai_rate_limiter
from app.schemas.assessment import (
    AssessmentMessage,
    AssessmentMessageRequest,
    AssessmentResult,
    AssessmentSession,
    AssessmentSummaryResponse,
    StartAssessmentRequest,
)

router = APIRouter(prefix="/assessments", tags=["assessments"])


def _enforce_ai_rate_limit(user: CurrentPatient, settings: SettingsDep) -> None:
    allowed, retry_after = ai_rate_limiter.allow(
        f"assessment:{user.id}", settings.ai_rate_limit_per_minute
    )
    if not allowed:
        raise HTTPException(
            429,
            "Too many assessment requests. Please wait a moment and try again.",
            headers={"Retry-After": str(retry_after)},
        )


def _parse_session_id(session_id: str) -> UUID:
    try:
        return UUID(session_id)
    except ValueError:
        raise HTTPException(404, "Assessment session not found") from None


def _build_session_response(patient_id: UUID, session_id: UUID, store) -> AssessmentSession:
    session = store.get_session(patient_id, session_id)
    if session is None:
        raise HTTPException(404, "Assessment session not found")
    messages = [AssessmentMessage(**row) for row in store.list_messages(session_id)]
    result_row = store.get_result(session_id)
    result = AssessmentResult(**result_row) if result_row else None
    return AssessmentSession(**session, messages=messages, result=result)


def _require_ai_consent(user: CurrentPatient, repository: RepositoryDep) -> None:
    if not repository.has_ai_consent(user.id):
        raise HTTPException(403, "AI processing consent is required")


def _safe_audit(store, user_id: UUID, action: str, session_id: UUID, metadata: dict) -> None:
    if hasattr(store, "record_audit"):
        store.record_audit(user_id, action, session_id, metadata)


async def _execute_and_persist_turn(
    *,
    user_id: UUID,
    session_id: UUID,
    store,
    settings,
    prior_level: str | None = None,
) -> None:
    history = store.list_messages(session_id)
    conversation_messages = [
        {"role": "user" if row["sender"] == "patient" else "assistant", "content": row["content"]}
        for row in history
        if row["sender"] in ("patient", "assistant")
    ]
    patient_messages = [row["content"] for row in history if row["sender"] == "patient"]

    try:
        outcome = await run_assessment_turn(
            conversation_messages=conversation_messages,
            patient_messages=patient_messages,
            provider_factory=lambda: provider_for(settings),
            prior_level=prior_level,
        )
    except ProviderUnavailable as exc:
        _safe_audit(
            store,
            user_id,
            "assessment_ai_unavailable",
            session_id,
            {"provider": settings.ai_provider},
        )
        raise HTTPException(
            503,
            str(exc),
            headers={"X-Assessment-Session-Id": str(session_id)},
        ) from exc

    store.save_result(
        session_id,
        outcome.structured.model_dump(),
        outcome.safety.safety_level,
        outcome.model_name,
        safety_rule_version=outcome.safety.rule_version,
        prompt_version=outcome.prompt_version,
        triggered_rules=[r.model_dump() for r in outcome.safety.triggered_rules],
        escalation_instructions=outcome.safety.escalation_instructions,
        clinical_review_status=outcome.safety.clinical_review_status,
        status=outcome.status,
    )
    store.add_message(session_id, "assistant", outcome.assistant_message)
    _safe_audit(
        store,
        user_id,
        "assessment_turn_processed",
        session_id,
        {
            "safety_level": outcome.safety.safety_level,
            "safety_rule_version": outcome.safety.rule_version,
            "model_name": outcome.model_name,
            "prompt_version": outcome.prompt_version,
            "status": outcome.status,
            "triggered_rule_ids": [r.rule_id for r in outcome.safety.triggered_rules],
        },
    )


@router.post(
    "",
    response_model=AssessmentSession,
    status_code=201,
    dependencies=[Depends(_enforce_ai_rate_limit)],
)
async def start_assessment(
    body: StartAssessmentRequest,
    user: CurrentPatient,
    repository: RepositoryDep,
    store: AssessmentRepositoryDep,
    settings: SettingsDep,
) -> AssessmentSession:
    _require_ai_consent(user, repository)

    session = store.create_session(user.id)
    session_id = UUID(str(session["id"]))
    store.add_message(session_id, "patient", body.message)
    _safe_audit(store, user.id, "assessment_started", session_id, {})

    await _execute_and_persist_turn(
        user_id=user.id,
        session_id=session_id,
        store=store,
        settings=settings,
        prior_level=None,
    )
    return _build_session_response(user.id, session_id, store)


@router.post(
    "/{session_id}/messages",
    response_model=AssessmentSession,
    dependencies=[Depends(_enforce_ai_rate_limit)],
)
async def continue_assessment(
    session_id: str,
    body: AssessmentMessageRequest,
    user: CurrentPatient,
    repository: RepositoryDep,
    store: AssessmentRepositoryDep,
    settings: SettingsDep,
) -> AssessmentSession:
    _require_ai_consent(user, repository)
    sid = _parse_session_id(session_id)
    session = store.get_session(user.id, sid)
    if session is None:
        raise HTTPException(404, "Assessment session not found")
    if session["status"] == "completed" or session.get("completed_at") is not None:
        raise HTTPException(409, "Completed assessments cannot accept new messages")

    existing_result = store.get_result(sid)
    prior_level = existing_result["safety_level"] if existing_result else None

    store.add_message(sid, "patient", body.message)
    await _execute_and_persist_turn(
        user_id=user.id,
        session_id=sid,
        store=store,
        settings=settings,
        prior_level=prior_level,
    )
    return _build_session_response(user.id, sid, store)


@router.post(
    "/{session_id}/retry",
    response_model=AssessmentSession,
    dependencies=[Depends(_enforce_ai_rate_limit)],
)
async def retry_assessment(
    session_id: str,
    user: CurrentPatient,
    repository: RepositoryDep,
    store: AssessmentRepositoryDep,
    settings: SettingsDep,
) -> AssessmentSession:
    """Retry processing the latest saved patient message without duplicating it."""
    _require_ai_consent(user, repository)
    sid = _parse_session_id(session_id)
    session = store.get_session(user.id, sid)
    if session is None:
        raise HTTPException(404, "Assessment session not found")
    if session["status"] == "completed" or session.get("completed_at") is not None:
        raise HTTPException(409, "Completed assessments cannot be retried")

    messages = store.list_messages(sid)
    if not messages or messages[-1]["sender"] != "patient":
        raise HTTPException(409, "No pending patient message to retry")

    existing_result = store.get_result(sid)
    prior_level = existing_result["safety_level"] if existing_result else None
    await _execute_and_persist_turn(
        user_id=user.id,
        session_id=sid,
        store=store,
        settings=settings,
        prior_level=prior_level,
    )
    return _build_session_response(user.id, sid, store)


@router.get("/{session_id}", response_model=AssessmentSession)
def get_assessment(
    session_id: str,
    user: CurrentPatient,
    store: AssessmentRepositoryDep,
) -> AssessmentSession:
    sid = _parse_session_id(session_id)
    return _build_session_response(user.id, sid, store)


@router.post("/{session_id}/complete", response_model=AssessmentSession)
def complete_assessment(
    session_id: str,
    user: CurrentPatient,
    store: AssessmentRepositoryDep,
) -> AssessmentSession:
    sid = _parse_session_id(session_id)
    updated = store.complete_session(user.id, sid)
    if updated is None:
        raise HTTPException(404, "Assessment session not found")
    _safe_audit(
        store,
        user.id,
        "assessment_completed",
        sid,
        {"status": updated["status"]},
    )
    return _build_session_response(user.id, sid, store)


@router.get("/{session_id}/summary", response_model=AssessmentSummaryResponse)
def get_assessment_summary(
    session_id: str,
    user: CurrentPatient,
    store: AssessmentRepositoryDep,
) -> AssessmentSummaryResponse:
    sid = _parse_session_id(session_id)
    session = _build_session_response(user.id, sid, store)
    return AssessmentSummaryResponse(
        session_id=session.id,
        status=session.status,
        created_at=session.created_at,
        completed_at=session.completed_at,
        message_count=len(session.messages),
        result=session.result,
        disclaimer=NON_DIAGNOSTIC_DISCLAIMER,
    )
