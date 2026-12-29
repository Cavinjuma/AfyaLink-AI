from fastapi import APIRouter, HTTPException, Query

from app.core.dependencies import AssessmentRepositoryDep, CurrentPatient, RepositoryDep
from app.repositories.profiles import ProfileRepository
from app.schemas.assessment import AssessmentHistoryResponse, AssessmentSessionSummary
from app.schemas.profile import ConsentRequest, Me, PatientResponse, PatientUpdate

router = APIRouter(prefix="/patients", tags=["patients"])

HEALTH_FIELDS = ("date_of_birth", "sex", "medical_history", "allergies")

# There is no patient id in these routes: a caller can only ever reach their own record.


def _response(user: Me, repository: ProfileRepository) -> PatientResponse:
    return PatientResponse(
        **user.model_dump(),
        **repository.get_patient_profile(user.id),
        health_data_consent=repository.has_health_consent(user.id),
    )


@router.get("/me", response_model=PatientResponse)
def read_me(user: CurrentPatient, repository: RepositoryDep) -> PatientResponse:
    return _response(user, repository)


@router.patch("/me", response_model=PatientResponse)
def update_me(
    changes: PatientUpdate, user: CurrentPatient, repository: RepositoryDep
) -> PatientResponse:
    values = changes.model_dump(mode="json", exclude_unset=True)
    # Clearing health data is always allowed; adding it needs consent.
    adds_health_data = any(values.get(field) for field in HEALTH_FIELDS)
    if adds_health_data and not repository.has_health_consent(user.id):
        raise HTTPException(403, "Consent is needed before saving health information")
    repository.update_patient(user.id, values)
    return _response(Me(**repository.get_profile(user.id)), repository)


@router.post("/me/consents", response_model=PatientResponse, status_code=201)
def record_consent(
    body: ConsentRequest, user: CurrentPatient, repository: RepositoryDep
) -> PatientResponse:
    repository.record_health_consent(user.id, body.granted)
    if not body.granted:
        repository.update_patient(
            user.id,
            {
                "date_of_birth": None,
                "sex": None,
                "medical_history": [],
                "allergies": [],
            },
        )
    return _response(user, repository)


@router.post("/me/ai-consents")
def record_ai_consent(
    body: ConsentRequest, user: CurrentPatient, repository: RepositoryDep
) -> dict:
    repository.record_ai_consent(user.id, body.granted)
    return {"granted": body.granted}


@router.get("/me/ai-consents")
def read_ai_consent(user: CurrentPatient, repository: RepositoryDep) -> dict:
    return {"granted": repository.has_ai_consent(user.id)}


@router.get("/me/assessments", response_model=AssessmentHistoryResponse)
def list_my_assessments(
    user: CurrentPatient,
    store: AssessmentRepositoryDep,
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
) -> AssessmentHistoryResponse:
    rows = store.list_sessions(user.id, limit=limit, offset=offset)
    total = store.count_sessions(user.id)
    items: list[AssessmentSessionSummary] = []
    for row in rows:
        result = store.get_result(row["id"])
        messages = store.list_messages(row["id"])
        items.append(
            AssessmentSessionSummary(
                id=row["id"],
                status=row["status"],
                created_at=row["created_at"],
                completed_at=row.get("completed_at"),
                safety_level=result["safety_level"] if result else None,
                symptoms=result.get("symptoms", []) if result else [],
                message_count=len(messages),
            )
        )
    return AssessmentHistoryResponse(items=items, total=total, limit=limit, offset=offset)
