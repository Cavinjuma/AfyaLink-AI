# AI Design — AfyaLink AI

> **Safety notice.** AfyaLink AI is an early-stage MVP for demonstration and development. It does
> **not** diagnose diseases, prescribe medication, or replace qualified healthcare professionals.
> All clinical safety rules are currently marked **`unreviewed`** and must not be used with real
> patients until reviewed and approved by qualified clinicians.

## Architecture Overview

AI processing is isolated under `backend/app/ai/`:

| Module | Responsibility |
|---|---|
| `prompts/assessment_v1.txt` & `prompts/__init__.py` | Version-controlled system prompt (`afyalink-assessment-v1`) forbidding diagnosis/prescribing and enforcing structured JSON output. |
| `llm_provider.py` | Abstract `AssessmentProvider` interface + `AnthropicProvider` (Claude Messages API) and `OpenAICompatibleProvider` adapters, with timeouts, bounded transient retries, JSON fence stripping, Pydantic validation, and safe non-sensitive logging. |
| `symptom_extractor.py` | Deduplicates extracted lists, surfaces missing core fields (`duration`, `severity`) without inventing values, and determines completeness. |
| `safety_engine.py` | Deterministic, LLM-independent safety engine (`afyalink-safety-v2`) implementing named rules across `emergency`, `urgent`, `needs_review`, and `routine`. |
| `orchestrator.py` | Coordinates pre-LLM safety gating, structured extraction, post-LLM monotonic safety re-evaluation, and safe assistant reply assembly. |
| `provider.py` / `safety.py` | Compatibility re-exports. |

## End-to-End Turn Flow

1. **Consent & Rate-Limit Gate** — API rejects requests without recorded `ai_processing` consent (`403`) and enforces per-user sliding-window rate limiting (`429`).
2. **Persistence First** — Patient message is persisted to `symptom_messages` before calling any external service.
3. **Pre-LLM Safety Gate** — `evaluate_safety()` checks all patient messages in the session plus the session's previous `safety_level`. Any `emergency` or `urgent` match short-circuits immediately with deterministic Kenya emergency instructions (`999`/`112`) without calling or exposing data to an LLM.
4. **Structured Extraction** — If no emergency/urgent rule triggered, the configured LLM extracts `StructuredAssessment` validated with Pydantic. Missing fields remain `null` or `[]` — never invented.
5. **Post-LLM Safety Re-evaluation** — `evaluate_safety()` runs again on all patient messages plus extracted `red_flags`, `symptoms`, and `severity` (`>= 8` escalates to at least `needs_review`). Safety level is **monotonic**: a subsequent message can never downgrade a previously higher level.
6. **Controlled Failure Handling** — If the LLM is unconfigured, times out, returns invalid JSON/schema, or fails HTTP checks, the API raises `503` with header `X-Assessment-Session-Id` so the patient can call `POST /api/v1/assessments/{id}/retry` without duplicating their message. No fabricated AI response is ever returned.
7. **Audit Trail** — Lifecycle events are recorded in `audit_logs` containing only IDs, action, safety level, rule IDs, rule version, model name, and prompt version — never medical text.

## Clinical Safety Engine (`afyalink-safety-v2`)

Every rule returns `rule_id`, `level`, and `label`, alongside `clinical_review_status: "unreviewed"`.

### Emergency (`999` / `112` in Kenya)
- `EMERG_RESPIRATORY` — severe difficulty breathing, gasping, blue lips, choking, shortness of breath at rest
- `EMERG_CARDIAC` — chest pain, crushing chest, chest tightness, pressure in chest, heart attack
- `EMERG_NEURO_STROKE` — stroke, face drooping, one-sided weakness, arm weakness, sudden numbness, slurred speech
- `EMERG_HEADACHE` — sudden severe headache, thunderclap headache, worst headache of my life
- `EMERG_CONSCIOUSNESS` — loss of consciousness, unconscious, unresponsive, collapsed, passed out
- `EMERG_BLEEDING` — severe/heavy/uncontrolled bleeding, coughing up blood, vomiting blood
- `EMERG_ANAPHYLAXIS` — anaphylaxis, throat/tongue swelling, severe allergic reaction
- `EMERG_SELF_HARM` — suicidal ideation, self-harm crisis
- `EMERG_POISONING` — overdose, poisoning, swallowed/drank poison

### Urgent (Same-day evaluation)
- `URGENT_HIGH_FEVER` — high fever / fever above 39°C
- `URGENT_BLOOD_OUTPUT` — blood in stool or urine
- `URGENT_SEVERE_PAIN` — severe, unbearable, or excruciating pain
- `URGENT_PREGNANCY` — pregnancy with bleeding, severe/abdominal pain, or reduced movement
- `URGENT_SEIZURE` — seizure or convulsion
- `URGENT_DEHYDRATION` — cannot keep fluids down, severe dehydration, not passing urine
- `URGENT_CONFUSION` — sudden confusion, disoriented, stiff neck with fever

### Needs Review (Timely clinician consultation)
- `REVIEW_PERSISTENT` — persistent, worsening, recurrent, not improving, or lasting 2+ weeks / 1+ months
- `REVIEW_HIGH_SEVERITY` — reported severity `>= 8` out of 10

### Routine
- Explicitly tells the patient that no configured warning rule matched — and that this **does not** mean they are safe or rule out a serious condition.

## Provider Configuration

| Env Variable | Purpose |
|---|---|
| `AI_PROVIDER` | `disabled`, `anthropic`, `openai`, or `openai-compatible` |
| `AI_API_KEY` | Provider secret key (backend only) |
| `AI_BASE_URL` | Optional for `anthropic` (defaults to `https://api.anthropic.com`); required for OpenAI-compatible |
| `AI_MODEL` | Model identifier tracked in `assessment_results.model_name` |
| `AI_TIMEOUT_SECONDS` | Per-attempt HTTP timeout (default `30`) |
| `AI_MAX_RETRIES` | Retries on transient `TimeoutException`, `ConnectError`, `429`/`502`/`503`/`504` (default `1`) |
| `AI_RATE_LIMIT_PER_MINUTE` | Per-patient sliding-window limit on assessment write endpoints (default `20`) |

## Safe Logging Policy

Logs under `afyalink.ai` record only provider name, model name, HTTP status code, exception class name, retry attempt, and elapsed milliseconds. Patient messages, symptoms, API keys, and raw LLM responses are never logged.

## Provider Recommendation Engine (`backend/app/ai/recommendation_engine.py`)

Ranks **only** verified, active healthcare providers (`verification_status == "verified"` and `is_active == True`). Fictional `is_demo` profiles are excluded by default (`include_demo: false`) and always remain non-bookable.

Configurable default weights (`Settings` / `.env`):

| Factor | Env Variable | Default Weight |
|---|---|---|
| Specialization relevance | `REC_WEIGHT_SPECIALIZATION` | `0.35` (35%) |
| Upcoming availability | `REC_WEIGHT_AVAILABILITY` | `0.25` (25%) |
| Consultation affordability | `REC_WEIGHT_AFFORDABILITY` | `0.20` (20%) |
| Location suitability | `REC_WEIGHT_LOCATION` | `0.20` (20%) |

Key guarantees:
- **No fabricated ratings or credentials.**
- **Explicit missing-field handling:** If `consultation_fee`, `location`, or `specializations` is missing (on the request or provider), that factor is marked `status: "missing"`, listed in `missing_fields`, and excluded from the weighted denominator before renormalization.
- **Zero open slots is known zero (`0.0`), not missing.**
- **Remote consultation credit:** When location differs, providers offering `video` or `audio` receive a partial location score (`0.4`).
- **Sorting:** Supports `score` (default), `fee_asc`, and `fee_desc`.

## Future Modules (Not Yet Implemented)

- **Appointment Booking Transactions (Phase 6)** — Atomic slot locking, double-booking prevention, cancellation, and rebooking.
- **Medical Knowledge RAG** — Future pipeline for approved clinical guidelines (e.g. WHO and Kenya national guidelines) using document chunking, embeddings, `pgvector` similarity retrieval, and source-attributed responses.
