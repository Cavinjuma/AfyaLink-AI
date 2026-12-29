"""Deterministic clinical safety engine, independent of any LLM.

All rules are marked ``unreviewed`` until reviewed and approved by appropriately
qualified healthcare professionals. Workflow categories are NOT medical diagnoses.
No match never means a patient is safe.
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass

from app.schemas.assessment import SafetyEvaluation, SafetyLevel, SafetyRuleMatch

SAFETY_RULE_VERSION = "afyalink-safety-v2"
NON_DIAGNOSTIC_DISCLAIMER = (
    "This is preliminary workflow guidance only, not a medical diagnosis or prescription. "
    "These automated rules have not been clinically reviewed."
)

_LEVEL_RANK: dict[SafetyLevel, int] = {
    "routine": 0,
    "needs_review": 1,
    "urgent": 2,
    "emergency": 3,
}

ESCALATION_INSTRUCTIONS: dict[SafetyLevel, str] = {
    "emergency": (
        "Seek emergency medical care immediately. In Kenya, call 999 or 112 or go to the "
        "nearest emergency department. Do not drive yourself if it is unsafe. "
        "This is an automated safety escalation, not a diagnosis."
    ),
    "urgent": (
        "Arrange prompt, same-day evaluation by a qualified healthcare professional at a "
        "clinic or hospital. If symptoms worsen or any emergency warning signs appear, "
        "call 999 or 112 immediately. This is not a diagnosis."
    ),
    "needs_review": (
        "Arrange a timely consultation with a qualified healthcare professional to review "
        "these symptoms. Seek urgent or emergency care (999/112 in Kenya) if symptoms "
        "worsen rapidly or new warning signs develop. This is not a diagnosis."
    ),
    "routine": (
        "No configured emergency or urgent warning rule was triggered from the text reviewed. "
        "This does NOT mean your symptoms are safe or rule out a serious condition. "
        "Consult a qualified healthcare professional for diagnosis or treatment, and seek "
        "urgent care (999/112 in Kenya) if symptoms worsen."
    ),
}


@dataclass(frozen=True)
class SafetyRule:
    rule_id: str
    level: SafetyLevel
    label: str
    patterns: tuple[re.Pattern[str], ...]


def _compile(*raw_patterns: str) -> tuple[re.Pattern[str], ...]:
    return tuple(re.compile(p, re.IGNORECASE) for p in raw_patterns)


SAFETY_RULES: tuple[SafetyRule, ...] = (
    # --- Emergency rules ---
    SafetyRule(
        rule_id="EMERG_RESPIRATORY",
        level="emergency",
        label="Severe breathing difficulty",
        patterns=_compile(
            r"\b(severe difficulty breathing|cannot breathe|can't breathe|unable to breathe|"
            r"trouble breathing|gasping for air|blue lips|turning blue|choking|"
            r"shortness of breath at rest)\b",
        ),
    ),
    SafetyRule(
        rule_id="EMERG_CARDIAC",
        level="emergency",
        label="Severe or concerning chest pain",
        patterns=_compile(
            r"\b(chest pain|crushing chest|chest tightness|pressure in (?:my )?chest|"
            r"heart attack)\b",
        ),
    ),
    SafetyRule(
        rule_id="EMERG_NEURO_STROKE",
        level="emergency",
        label="Possible stroke or sudden neurological deficit",
        patterns=_compile(
            r"\b(stroke|face drooping|facial droop|one[- ]sided weakness|weakness on one side|"
            r"arm weakness|sudden numbness|slurred speech|cannot speak|can't speak)\b",
        ),
    ),
    SafetyRule(
        rule_id="EMERG_HEADACHE",
        level="emergency",
        label="Sudden severe headache",
        patterns=_compile(
            r"\b(sudden severe headache|thunderclap headache|worst headache of my life|"
            r"explosive headache)\b",
        ),
    ),
    SafetyRule(
        rule_id="EMERG_CONSCIOUSNESS",
        level="emergency",
        label="Loss of consciousness or unresponsiveness",
        patterns=_compile(
            r"\b(loss of consciousness|lost consciousness|unconscious|unresponsive|"
            r"collapsed|passed out|fainted and won't wake)\b",
        ),
    ),
    SafetyRule(
        rule_id="EMERG_BLEEDING",
        level="emergency",
        label="Severe bleeding",
        patterns=_compile(
            r"\b(severe bleeding|heavy bleeding|uncontrolled bleeding|won't stop bleeding|"
            r"coughing up blood|vomiting blood)\b",
        ),
    ),
    SafetyRule(
        rule_id="EMERG_ANAPHYLAXIS",
        level="emergency",
        label="Possible severe allergic reaction",
        patterns=_compile(
            r"\b(anaphylaxis|throat swelling|tongue swelling|swollen throat|swollen tongue|"
            r"severe allergic reaction)\b",
        ),
    ),
    SafetyRule(
        rule_id="EMERG_SELF_HARM",
        level="emergency",
        label="Self-harm or suicidal crisis",
        patterns=_compile(
            r"\b(suicidal|suicide|want to die|kill myself|end my life|harm myself)\b",
        ),
    ),
    SafetyRule(
        rule_id="EMERG_POISONING",
        level="emergency",
        label="Suspected poisoning or overdose",
        patterns=_compile(
            r"\b(overdose|swallowed poison|drank poison|poisoning)\b",
        ),
    ),
    # --- Urgent rules ---
    SafetyRule(
        rule_id="URGENT_HIGH_FEVER",
        level="urgent",
        label="High fever",
        patterns=_compile(
            r"\b(high fever|fever (?:above|over) (?:39|40)|very high temperature)\b",
        ),
    ),
    SafetyRule(
        rule_id="URGENT_BLOOD_OUTPUT",
        level="urgent",
        label="Blood in stool or urine",
        patterns=_compile(
            r"\b(blood in (?:my )?(?:stool|urine|poop|pee)|bloody stool|bloody urine)\b",
        ),
    ),
    SafetyRule(
        rule_id="URGENT_SEVERE_PAIN",
        level="urgent",
        label="Severe pain",
        patterns=_compile(
            r"\b(severe pain|unbearable pain|excruciating pain|worst pain)\b",
        ),
    ),
    SafetyRule(
        rule_id="URGENT_PREGNANCY",
        level="urgent",
        label="Pregnancy with bleeding or pain",
        patterns=_compile(
            r"\b(pregnant.{0,40}(?:bleeding|severe pain|abdominal pain|reduced movement)|"
            r"(?:bleeding|severe pain).{0,40}pregnant)\b",
        ),
    ),
    SafetyRule(
        rule_id="URGENT_SEIZURE",
        level="urgent",
        label="Seizure or convulsion",
        patterns=_compile(
            r"\b(seizure|seizures|convulsion|convulsions|fitting)\b",
        ),
    ),
    SafetyRule(
        rule_id="URGENT_DEHYDRATION",
        level="urgent",
        label="Possible severe dehydration",
        patterns=_compile(
            r"\b(cannot keep fluids down|can't keep fluids down|severe dehydration|"
            r"not passing urine)\b",
        ),
    ),
    SafetyRule(
        rule_id="URGENT_CONFUSION",
        level="urgent",
        label="Sudden confusion or neck stiffness with fever",
        patterns=_compile(
            r"\b(sudden confusion|disoriented|stiff neck.{0,30}fever|fever.{0,30}stiff neck)\b",
        ),
    ),
    # --- Needs review rules ---
    SafetyRule(
        rule_id="REVIEW_PERSISTENT",
        level="needs_review",
        label="Persistent, worsening, or prolonged symptoms",
        patterns=_compile(
            r"\b(persistent|worsening|getting worse|recurrent|not improving|"
            r"for (?:[2-9]|[1-9][0-9]+) weeks|for (?:[1-9][0-9]*) months)\b",
        ),
    ),
)


def max_safety_level(a: SafetyLevel, b: SafetyLevel) -> SafetyLevel:
    return a if _LEVEL_RANK[a] >= _LEVEL_RANK[b] else b


def evaluate_safety(
    patient_messages: Sequence[str],
    *,
    structured_red_flags: Sequence[str] = (),
    structured_symptoms: Sequence[str] = (),
    prior_level: SafetyLevel | None = None,
    reported_severity: int | None = None,
) -> SafetyEvaluation:
    """Evaluate all patient-reported text and structured hints against fixed rules.

    Monotonic: a previously higher safety level (e.g. from an earlier turn) can
    never be downgraded by a subsequent message.
    """
    combined_parts = [*patient_messages, *structured_red_flags, *structured_symptoms]
    text = "\n".join(part for part in combined_parts if part)

    level: SafetyLevel = prior_level or "routine"
    matches: list[SafetyRuleMatch] = []

    for rule in SAFETY_RULES:
        if any(pattern.search(text) for pattern in rule.patterns):
            matches.append(
                SafetyRuleMatch(rule_id=rule.rule_id, level=rule.level, label=rule.label)
            )
            level = max_safety_level(level, rule.level)

    if reported_severity is not None and reported_severity >= 8:
        level = max_safety_level(level, "needs_review")
        matches.append(
            SafetyRuleMatch(
                rule_id="REVIEW_HIGH_SEVERITY",
                level="needs_review",
                label="Patient reported severity 8 or higher",
            )
        )

    return SafetyEvaluation(
        safety_level=level,
        triggered_rules=matches,
        escalation_instructions=ESCALATION_INSTRUCTIONS[level],
        rule_version=SAFETY_RULE_VERSION,
        clinical_review_status="unreviewed",
        disclaimer=NON_DIAGNOSTIC_DISCLAIMER,
    )


def safety_override(message: str, provider_level: SafetyLevel | None = None) -> SafetyLevel:
    """Backward-compatible helper returning only the resulting safety level."""
    return evaluate_safety([message], prior_level=provider_level).safety_level
