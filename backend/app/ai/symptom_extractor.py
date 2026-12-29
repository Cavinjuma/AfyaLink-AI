"""Structured symptom extraction helpers wrapping the configured LLM provider."""

from app.ai.llm_provider import AssessmentProvider
from app.schemas.assessment import StructuredAssessment


def _dedupe(items: list[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for item in items:
        cleaned = item.strip()
        if not cleaned:
            continue
        key = cleaned.lower()
        if key not in seen:
            seen.add(key)
            result.append(cleaned)
    return result


def normalize_extraction(extracted: StructuredAssessment) -> StructuredAssessment:
    """Clean duplicates and explicitly list missing core fields without inventing values."""
    symptoms = _dedupe(extracted.symptoms)
    associated = _dedupe(extracted.associated_symptoms)
    context = _dedupe(extracted.patient_context)
    red_flags = _dedupe(extracted.red_flags)
    missing = _dedupe(extracted.missing_information)
    follow_ups = _dedupe(extracted.follow_up_questions)

    if not extracted.duration and "duration" not in {m.lower() for m in missing}:
        missing.append("duration")
    if extracted.severity is None and "severity" not in {m.lower() for m in missing}:
        missing.append("severity")

    follow_up_question = extracted.follow_up_question
    if not follow_up_question and follow_ups:
        follow_up_question = follow_ups[0]
    elif follow_up_question and follow_up_question not in follow_ups:
        follow_ups = [follow_up_question, *follow_ups][:10]

    completeness = extracted.assessment_completeness
    if not symptoms or not extracted.duration:
        completeness = "incomplete"

    return extracted.model_copy(
        update={
            "symptoms": symptoms,
            "associated_symptoms": associated,
            "patient_context": context,
            "red_flags": red_flags,
            "missing_information": missing,
            "follow_up_question": follow_up_question,
            "follow_up_questions": follow_ups,
            "assessment_completeness": completeness,
        }
    )


async def extract_symptoms(
    provider: AssessmentProvider, messages: list[dict[str, str]]
) -> StructuredAssessment:
    """Call the LLM provider and normalize the validated structured assessment."""
    raw = await provider.extract(messages)
    return normalize_extraction(raw)
