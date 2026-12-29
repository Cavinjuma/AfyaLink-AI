"""Coordinates deterministic safety evaluation with structured LLM symptom extraction."""

from collections.abc import Sequence
from dataclasses import dataclass

from app.ai.llm_provider import AssessmentProvider
from app.ai.prompts import PROMPT_VERSION
from app.ai.safety_engine import evaluate_safety
from app.ai.symptom_extractor import extract_symptoms
from app.schemas.assessment import (
    AssessmentStatus,
    SafetyEvaluation,
    SafetyLevel,
    StructuredAssessment,
)

RULE_ENGINE_MODEL_NAME = "rule-engine"


@dataclass(frozen=True)
class OrchestrationOutcome:
    structured: StructuredAssessment
    safety: SafetyEvaluation
    assistant_message: str
    model_name: str
    prompt_version: str
    status: AssessmentStatus


def _build_assistant_message(structured: StructuredAssessment, safety: SafetyEvaluation) -> str:
    if safety.safety_level in ("emergency", "urgent"):
        return safety.escalation_instructions

    parts = [structured.preliminary_guidance.strip()]
    if structured.follow_up_question and structured.assessment_completeness != "sufficient":
        parts.append(f"Follow-up question: {structured.follow_up_question.strip()}")
    parts.append(safety.escalation_instructions)
    return "\n\n".join(parts)


async def run_assessment_turn(
    *,
    conversation_messages: Sequence[dict[str, str]],
    patient_messages: Sequence[str],
    provider_factory,
    prior_level: SafetyLevel | None = None,
) -> OrchestrationOutcome:
    """Process one turn of a patient health assessment safely.

    1. Evaluate deterministic safety rules BEFORE invoking any external LLM.
       Emergency/urgent cases short-circuit immediately without needing the LLM.
    2. Invoke the configured LLM provider for structured symptom extraction.
    3. Re-evaluate deterministic safety rules on all patient text plus extracted
       red flags, symptoms, and severity, guaranteeing monotonic non-downgrade.
    """
    pre_safety = evaluate_safety(patient_messages, prior_level=prior_level)
    if pre_safety.safety_level in ("emergency", "urgent"):
        triggered_labels = [rule.label for rule in pre_safety.triggered_rules]
        structured = StructuredAssessment(
            symptoms=[],
            associated_symptoms=[],
            duration=None,
            severity=None,
            patient_context=[],
            missing_information=[],
            red_flags=triggered_labels,
            follow_up_question=None,
            follow_up_questions=[],
            assessment_completeness="sufficient",
            preliminary_guidance=pre_safety.escalation_instructions,
        )
        return OrchestrationOutcome(
            structured=structured,
            safety=pre_safety,
            assistant_message=pre_safety.escalation_instructions,
            model_name=RULE_ENGINE_MODEL_NAME,
            prompt_version=PROMPT_VERSION,
            status="escalated",
        )

    provider: AssessmentProvider = provider_factory()
    structured = await extract_symptoms(provider, list(conversation_messages))

    post_safety = evaluate_safety(
        patient_messages,
        structured_red_flags=structured.red_flags,
        structured_symptoms=structured.symptoms,
        prior_level=pre_safety.safety_level,
        reported_severity=structured.severity,
    )

    if post_safety.safety_level in ("emergency", "urgent"):
        merged_flags = list(
            dict.fromkeys([*structured.red_flags, *(r.label for r in post_safety.triggered_rules)])
        )
        structured = structured.model_copy(
            update={
                "red_flags": merged_flags,
                "follow_up_question": None,
                "follow_up_questions": [],
                "preliminary_guidance": post_safety.escalation_instructions,
            }
        )
        status: AssessmentStatus = "escalated"
    else:
        status = "active"

    return OrchestrationOutcome(
        structured=structured,
        safety=post_safety,
        assistant_message=_build_assistant_message(structured, post_safety),
        model_name=provider.model_name,
        prompt_version=provider.prompt_version,
        status=status,
    )
