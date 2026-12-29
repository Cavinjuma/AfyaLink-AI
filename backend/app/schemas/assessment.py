"""Pydantic schemas for AI health assessments and safety evaluations."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

SafetyLevel = Literal["routine", "needs_review", "urgent", "emergency"]
AssessmentStatus = Literal["active", "completed", "escalated"]
CompletenessStatus = Literal["incomplete", "sufficient"]
ClinicalReviewStatus = Literal["unreviewed"]


class StartAssessmentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    message: str = Field(min_length=1, max_length=4000)


class AssessmentMessageRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    message: str = Field(min_length=1, max_length=4000)


class SafetyRuleMatch(BaseModel):
    rule_id: str
    level: SafetyLevel
    label: str


class SafetyEvaluation(BaseModel):
    safety_level: SafetyLevel
    triggered_rules: list[SafetyRuleMatch] = Field(default_factory=list)
    escalation_instructions: str
    rule_version: str
    clinical_review_status: ClinicalReviewStatus = "unreviewed"
    disclaimer: str


class StructuredAssessment(BaseModel):
    """Structured symptom extraction validated from the configured LLM or rule engine.

    Missing patient-reported values remain None or empty — never invented.
    """

    symptoms: list[str] = Field(default_factory=list, max_length=20)
    associated_symptoms: list[str] = Field(default_factory=list, max_length=20)
    duration: str | None = Field(default=None, max_length=200)
    severity: int | None = Field(default=None, ge=1, le=10)
    patient_context: list[str] = Field(default_factory=list, max_length=20)
    missing_information: list[str] = Field(default_factory=list, max_length=20)
    red_flags: list[str] = Field(default_factory=list, max_length=20)
    follow_up_question: str | None = Field(default=None, max_length=500)
    follow_up_questions: list[str] = Field(default_factory=list, max_length=10)
    assessment_completeness: CompletenessStatus = "incomplete"
    preliminary_guidance: str = Field(min_length=1, max_length=2000)


class AssessmentResult(StructuredAssessment):
    safety_level: SafetyLevel
    triggered_rules: list[SafetyRuleMatch] = Field(default_factory=list)
    escalation_instructions: str = ""
    safety_rule_version: str = "afyalink-safety-v2"
    clinical_review_status: ClinicalReviewStatus = "unreviewed"
    model_name: str | None = None
    prompt_version: str | None = None


class AssessmentMessage(BaseModel):
    id: UUID
    sender: Literal["patient", "assistant", "system"]
    content: str
    created_at: datetime


class AssessmentSession(BaseModel):
    id: UUID
    status: AssessmentStatus
    created_at: datetime
    completed_at: datetime | None = None
    messages: list[AssessmentMessage] = Field(default_factory=list)
    result: AssessmentResult | None = None


class AssessmentSessionSummary(BaseModel):
    id: UUID
    status: AssessmentStatus
    created_at: datetime
    completed_at: datetime | None = None
    safety_level: SafetyLevel | None = None
    symptoms: list[str] = Field(default_factory=list)
    message_count: int = 0


class AssessmentHistoryResponse(BaseModel):
    items: list[AssessmentSessionSummary]
    total: int
    limit: int
    offset: int


class AssessmentSummaryResponse(BaseModel):
    session_id: UUID
    status: AssessmentStatus
    created_at: datetime
    completed_at: datetime | None = None
    message_count: int
    result: AssessmentResult | None = None
    disclaimer: str
