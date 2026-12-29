import re

from app.schemas.assessment import SafetyLevel

EMERGENCY_PATTERNS = (
    r"\b(chest pain|cannot breathe|can't breathe|trouble breathing)\b",
    r"\b(suicidal|suicide|want to die|kill myself)\b",
    r"\b(stroke|face drooping|one-sided weakness)\b",
    r"\b(severe bleeding|unconscious|collapsed|anaphylaxis)\b",
)

URGENT_PATTERNS = (
    r"\b(high fever|blood in (?:stool|urine)|severe pain)\b",
    r"\b(pregnant.{0,30}(bleeding|pain)|seizure)\b",
)

NEEDS_REVIEW_PATTERNS = (r"\b(persistent|worsening|recurrent|for (?:[2-9]|[1-9][0-9]+) weeks)\b",)


def safety_override(message: str, provider_level: SafetyLevel | None = None) -> SafetyLevel:
    text = message.lower()
    level = provider_level or "routine"
    if any(re.search(pattern, text) for pattern in EMERGENCY_PATTERNS):
        return "emergency"
    if any(re.search(pattern, text) for pattern in URGENT_PATTERNS):
        return "urgent"
    if any(re.search(pattern, text) for pattern in NEEDS_REVIEW_PATTERNS):
        return "needs_review"
    return level
