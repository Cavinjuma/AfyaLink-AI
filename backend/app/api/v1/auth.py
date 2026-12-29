from fastapi import APIRouter

from app.core.dependencies import CurrentUser
from app.schemas.profile import Me

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/me", response_model=Me)
def me(user: CurrentUser) -> Me:
    return user
