from fastapi import APIRouter

from app.api.v1 import (
    admin,
    appointments,
    assessments,
    auth,
    health,
    patients,
    providers,
    recommendations,
)

router = APIRouter(prefix="/api/v1")
router.include_router(health.router)
router.include_router(auth.router)
router.include_router(patients.router)
router.include_router(assessments.router)
router.include_router(providers.router)
router.include_router(recommendations.router)
router.include_router(appointments.router)
router.include_router(admin.router)
