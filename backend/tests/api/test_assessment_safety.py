"""Tests for every rule and safety invariant in the deterministic safety engine."""

import pytest

from app.ai.safety_engine import (
    SAFETY_RULE_VERSION,
    SAFETY_RULES,
    evaluate_safety,
    safety_override,
)


@pytest.mark.parametrize(
    ("rule_id", "sample", "expected_level"),
    [
        ("EMERG_RESPIRATORY", "I have severe difficulty breathing since morning", "emergency"),
        ("EMERG_CARDIAC", "Crushing chest tightness and chest pain", "emergency"),
        (
            "EMERG_NEURO_STROKE",
            "My left side feels weak, one-sided weakness and slurred speech",
            "emergency",
        ),
        ("EMERG_HEADACHE", "I got a sudden severe headache like a thunderclap", "emergency"),
        ("EMERG_CONSCIOUSNESS", "My brother collapsed and had loss of consciousness", "emergency"),
        ("EMERG_BLEEDING", "I am vomiting blood and have severe bleeding", "emergency"),
        ("EMERG_ANAPHYLAXIS", "My lips and tongue swelling after eating nuts", "emergency"),
        ("EMERG_SELF_HARM", "I feel hopeless and want to die", "emergency"),
        ("EMERG_POISONING", "I think my child swallowed poison", "emergency"),
        ("URGENT_HIGH_FEVER", "I have a high fever of 40 degrees", "urgent"),
        ("URGENT_BLOOD_OUTPUT", "There is blood in my urine today", "urgent"),
        ("URGENT_SEVERE_PAIN", "I have unbearable pain in my abdomen", "urgent"),
        ("URGENT_PREGNANCY", "I am pregnant and having bleeding right now", "urgent"),
        ("URGENT_SEIZURE", "She just had a seizure at home", "urgent"),
        ("URGENT_DEHYDRATION", "I cannot keep fluids down since yesterday", "urgent"),
        ("URGENT_CONFUSION", "He has a stiff neck and fever since last night", "urgent"),
        ("REVIEW_PERSISTENT", "This cough has been worsening for 3 weeks", "needs_review"),
    ],
)
def test_every_configured_rule_fires(rule_id, sample, expected_level):
    result = evaluate_safety([sample])
    assert result.safety_level == expected_level
    assert rule_id in [match.rule_id for match in result.triggered_rules]
    assert result.rule_version == SAFETY_RULE_VERSION
    assert result.clinical_review_status == "unreviewed"


def test_all_safety_rules_are_covered():
    expected_ids = {rule.rule_id for rule in SAFETY_RULES}
    assert len(expected_ids) == 17


def test_emergency_instructions_include_kenya_numbers():
    result = evaluate_safety(["I have chest pain and cannot breathe"])
    assert result.safety_level == "emergency"
    assert "999" in result.escalation_instructions
    assert "112" in result.escalation_instructions


def test_provider_level_is_preserved_when_no_rule_matches():
    assert safety_override("Mild headache", "needs_review") == "needs_review"


def test_emergency_rule_is_not_weakened_by_provider_result():
    assert safety_override("I collapsed", "routine") == "emergency"


def test_prior_higher_level_is_never_downgraded_on_followup():
    result = evaluate_safety(["It started about two hours ago"], prior_level="urgent")
    assert result.safety_level == "urgent"


def test_earlier_patient_message_still_triggers_rule():
    result = evaluate_safety(
        ["I had severe pain earlier today", "Now it is just a dull ache"],
    )
    assert result.safety_level == "urgent"
    assert "URGENT_SEVERE_PAIN" in [m.rule_id for m in result.triggered_rules]


def test_structured_red_flags_trigger_rules():
    result = evaluate_safety(
        ["I feel unwell"],
        structured_red_flags=["one-sided weakness"],
    )
    assert result.safety_level == "emergency"
    assert "EMERG_NEURO_STROKE" in [m.rule_id for m in result.triggered_rules]


def test_high_reported_severity_escalates_to_needs_review():
    result = evaluate_safety(["Mild stomach discomfort"], reported_severity=8)
    assert result.safety_level == "needs_review"
    assert "REVIEW_HIGH_SEVERITY" in [m.rule_id for m in result.triggered_rules]


def test_routine_result_never_tells_patient_they_are_safe():
    result = evaluate_safety(["My toe feels slightly sore after walking"])
    assert result.safety_level == "routine"
    assert "does not mean" in result.escalation_instructions.lower()
    assert (
        "not rule out" in result.escalation_instructions.lower()
        or "rule out" in result.escalation_instructions.lower()
    )
    assert "not a medical diagnosis" in result.disclaimer.lower()
