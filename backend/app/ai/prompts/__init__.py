"""Version-controlled AI prompt loader."""

from functools import lru_cache
from pathlib import Path

PROMPT_VERSION = "afyalink-assessment-v1"
_PROMPTS_DIR = Path(__file__).resolve().parent


@lru_cache(maxsize=4)
def load_assessment_prompt(version: str = PROMPT_VERSION) -> str:
    """Load the system prompt file for the specified version."""
    filename = {
        "afyalink-assessment-v1": "assessment_v1.txt",
    }.get(version)
    if filename is None:
        raise ValueError(f"Unknown prompt version: {version}")
    return (_PROMPTS_DIR / filename).read_text(encoding="utf-8").strip()
