from fastapi import APIRouter, HTTPException

from app.core.dependencies import CurrentPatient, RepositoryDep
from app.repositories.profiles import ProfileRepository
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
