from fastapi import APIRouter, HTTPException

from app.ai.provider import ProviderUnavailable, provider_for
from app.ai.safety import safety_override
from app.core.dependencies import (
    AssessmentRepositoryDep,
    CurrentPatient,
    RepositoryDep,
    SettingsDep,
)
from app.schemas.assessment import (
    AssessmentMessage,
    AssessmentMessageRequest,
    AssessmentResult,
    AssessmentSession,
    StartAssessmentRequest,
    StructuredAssessment,
)

router = APIRouter(prefix="/assessments", tags=["assessments"])


def response(patient_id, session_id, store) -> AssessmentSession:
    session = store.get_session(patient_id, session_id)
    if session is None:
        raise HTTPException(404, "Assessment session not found")
    messages = [AssessmentMessage(**row) for row in store.list_messages(session_id)]
    result_row = store.get_result(session_id)
    result = AssessmentResult(**result_row) if result_row else None
    return AssessmentSession(**session, messages=messages, result=result)


@router.post("/sessions", response_model=AssessmentSession, status_code=201)
async def start_assessment(
    body: StartAssessmentRequest,
    user: CurrentPatient,
    repository: RepositoryDep,
    store: AssessmentRepositoryDep,
    settings: SettingsDep,
) -> AssessmentSession:
    if not repository.has_ai_consent(user.id):
        raise HTTPException(403, "AI processing consent is required")

    session = store.create_session(user.id)
    session_id = session["id"]
    store.add_message(session_id, "patient", body.message)

    level = safety_override(body.message)
    if level in ("emergency", "urgent"):
        structured = StructuredAssessment(
            symptoms=[body.message],
            severity=10 if level == "emergency" else 8,
            red_flags=[body.message],
            follow_up_questions=[],
            preliminary_guidance=(
                "Seek urgent medical help now. In Kenya, call 999 or 112. "
                "Do not drive yourself if you are unsafe. This is not a diagnosis."
            ),
        )
        store.save_result(
            session_id,
            structured.model_dump(),
            level,
            "rule-engine",
        )
        store.add_message(
            session_id,
            "assistant",
            structured.preliminary_guidance,
        )
        return response(user.id, session_id, store)

    try:
        ai = provider_for(settings)
        structured = await ai.extract([{"role": "user", "content": body.message}])
    except ProviderUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc

    level = safety_override(body.message, level)
    store.save_result(
        session_id,
        structured.model_dump(),
        level,
        settings.ai_model or "ai-provider",
    )
    guidance = (
        structured.preliminary_guidance
        + "\n\nThis is preliminary guidance, not a diagnosis or prescription."
    )
    store.add_message(session_id, "assistant", guidance)
    return response(user.id, session_id, store)


@router.post("/sessions/{session_id}/messages", response_model=AssessmentSession)
async def continue_assessment(
    session_id: str,
    body: AssessmentMessageRequest,
    user: CurrentPatient,
    repository: RepositoryDep,
    store: AssessmentRepositoryDep,
    settings: SettingsDep,
) -> AssessmentSession:
    if not repository.has_ai_consent(user.id):
        raise HTTPException(403, "AI processing consent is required")
    from uuid import UUID

    try:
        sid = UUID(session_id)
    except ValueError:
        raise HTTPException(404, "Assessment session not found") from None
    if store.get_session(user.id, sid) is None:
        raise HTTPException(404, "Assessment session not found")
    store.add_message(sid, "patient", body.message)

    level = safety_override(body.message)
    if level in ("emergency", "urgent"):
        structured = StructuredAssessment(
            symptoms=[body.message],
            severity=10 if level == "emergency" else 8,
            red_flags=[body.message],
            preliminary_guidance="Seek urgent medical help now. In Kenya, call 999 or 112.",
        )
        store.save_result(sid, structured.model_dump(), level, "rule-engine")
        store.add_message(sid, "assistant", structured.preliminary_guidance)
        return response(user.id, sid, store)

    messages = [
        {"role": "user" if row["sender"] == "patient" else "assistant", "content": row["content"]}
        for row in store.list_messages(sid)
    ]
    try:
        structured = await provider_for(settings).extract(messages)
    except ProviderUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    level = safety_override(body.message, level)
    store.save_result(
        sid,
        structured.model_dump(),
        level,
        settings.ai_model or "ai-provider",
    )
    guidance = structured.preliminary_guidance + "\n\nThis is not a diagnosis."
    store.add_message(sid, "assistant", guidance)
    return response(user.id, sid, store)


@router.get("/sessions/{session_id}", response_model=AssessmentSession)
def get_assessment(
    session_id: str,
    user: CurrentPatient,
    store: AssessmentRepositoryDep,
    settings: SettingsDep,
) -> AssessmentSession:
    from uuid import UUID

    try:
        sid = UUID(session_id)
    except ValueError:
        raise HTTPException(404, "Assessment session not found") from None
    return response(user.id, sid, store)
