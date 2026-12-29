from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

Role = Literal["patient", "provider", "admin"]
Sex = Literal["female", "male", "intersex", "undisclosed"]
Entry = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class Me(BaseModel):
    id: UUID
    role: Role
    full_name: str | None = None
    phone: str | None = None


class PatientProfile(Me):
    date_of_birth: date | None = None
    sex: Sex | None = None
    county: str | None = None
    medical_history: list[str] = []
    allergies: list[str] = []


class PatientResponse(PatientProfile):
    health_data_consent: bool


class ConsentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    granted: bool


class PatientUpdate(BaseModel):
    """Partial update. Unknown fields, including `role`, are rejected."""

    model_config = ConfigDict(extra="forbid")

    full_name: Entry | None = None
    phone: Annotated[str, StringConstraints(pattern=r"^\+?[0-9 ]{7,20}$")] | None = None
    date_of_birth: date | None = None
    sex: Sex | None = None
    county: Entry | None = None
    medical_history: list[Entry] | None = Field(default=None, max_length=50)
    allergies: list[Entry] | None = Field(default=None, max_length=50)

    @field_validator("date_of_birth")
    @classmethod
    def plausible_date(cls, value: date | None) -> date | None:
        if value and not date(1900, 1, 1) <= value <= date.today():
            raise ValueError("date_of_birth is out of range")
        return value

    @model_validator(mode="after")
    def check_changes(self):
        if not self.model_fields_set:
            raise ValueError("no fields to update")
        for name in ("medical_history", "allergies"):
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"{name} must be a list; send [] to clear it")
        return self
