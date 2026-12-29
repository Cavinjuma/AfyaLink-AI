from app.ai.safety import safety_override


def test_emergency_language_overrides_routine():
    assert safety_override("I have chest pain and cannot breathe") == "emergency"


def test_suicidal_language_is_emergency():
    assert safety_override("I want to die") == "emergency"


def test_urgent_language_is_detected():
    assert safety_override("I have a high fever and severe pain") == "urgent"


def test_provider_level_is_preserved_when_no_rule_matches():
    assert safety_override("Mild headache", "needs_review") == "needs_review"


def test_emergency_rule_is_not_weakened_by_provider_result():
    assert safety_override("I collapsed", "routine") == "emergency"
