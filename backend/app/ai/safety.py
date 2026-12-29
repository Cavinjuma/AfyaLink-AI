"""Compatibility re-exports for the deterministic clinical safety engine."""

from app.ai.safety_engine import (
    ESCALATION_INSTRUCTIONS,
    NON_DIAGNOSTIC_DISCLAIMER,
    SAFETY_RULE_VERSION,
    SAFETY_RULES,
    evaluate_safety,
    max_safety_level,
    safety_override,
)

__all__ = [
    "ESCALATION_INSTRUCTIONS",
    "NON_DIAGNOSTIC_DISCLAIMER",
    "SAFETY_RULE_VERSION",
    "SAFETY_RULES",
    "evaluate_safety",
    "max_safety_level",
    "safety_override",
]
