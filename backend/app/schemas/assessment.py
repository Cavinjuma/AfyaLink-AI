from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

SafetyLevel = Literal["routine", "needs_review", "urgent", "emergency"]
MessageText = StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)


class StartAssessmentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    message: str = Field(min_length=1, max_length=4000)


class AssessmentMessageRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    message: str = Field(min_length=1, max_length=4000)


class StructuredAssessment(BaseModel):
    symptoms: list[str] = Field(default_factory=list, max_length=20)
    duration: str | None = Field(default=None, max_length=200)
    severity: int = Field(default=1, ge=1, le=10)
    red_flags: list[str] = Field(default_factory=list, max_length=20)
    follow_up_questions: list[str] = Field(default_factory=list, max_length=10)
    preliminary_guidance: str = Field(min_length=1, max_length=2000)


class AssessmentResult(StructuredAssessment):
    safety_level: SafetyLevel


class AssessmentSession(BaseModel):
    id: UUID
    status: Literal["active", "completed", "escalated"]
    created_at: datetime
    completed_at: datetime | None = None
    messages: list["AssessmentMessage"] = Field(default_factory=list)
    result: AssessmentResult | None = None


class AssessmentMessage(BaseModel):
    id: UUID
    sender: Literal["patient", "assistant", "system"]
    content: str
    created_at: datetime
