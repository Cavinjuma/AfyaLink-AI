# Security and privacy

Not reviewed for regulatory compliance. Do not use with real patient information.

## In place
- Supabase tokens verified against the project's public keys (ES256/RS256), with expiry,
  audience and issuer checks. Role claims are ignored; roles come from `profiles`.
- Patient routes take no patient id, so a caller can only reach their own record; assessment
  routes enforce patient ownership and return `404` for non-owned sessions.
- Row Level Security on every table; signed-in clients are read-only.
- Profile updates are atomic and audited by field name only.
- Assessment audit events record only IDs, action, safety level, rule IDs, rule version, model
  name, and prompt version — never patient message text or symptoms.
- Unknown input fields rejected; validation errors do not echo values.
- Secret keys (`SUPABASE_SECRET_KEY`, `AI_API_KEY`) are backend-only and never sent to the browser.
- Adding health information requires recorded `health_data` consent; calling the AI assessment
  engine requires recorded `ai_processing` consent. Both can be withdrawn at any time.
- Safe AI logging: logs contain provider/model/status/error type/latency only, never medical text.
- Per-user sliding-window rate limiting on assessment write endpoints (`AI_RATE_LIMIT_PER_MINUTE`).
- Deterministic safety engine evaluates all patient messages monotonically before and after the LLM;
  AI guidance can never override emergency or urgent escalation rules.

## Not yet done
- Distributed rate limiting (current limiter is single-process in-memory; replace with Redis or
  similar before multi-worker production deployment).
- Terms and privacy policy, legal review of consent wording, data retention and account deletion.
- Review against Kenya's Data Protection Act and Digital Health Act. The database is in
  Frankfurt, so cross-border transfer rules need to be part of that review.
- End-to-end check of sign-in, profile, and live AI assessment calls against live Supabase and
  LLM provider credentials.

## AI providers (implemented adapters, unverified without live credentials)
Both `anthropic` (Claude Messages API) and `openai` / `openai-compatible` adapters are implemented
behind `app.ai.llm_provider.AssessmentProvider` with versioned prompts
(`backend/app/ai/prompts/assessment_v1.txt`). No live API key is configured in this environment,
so live provider calls have not been verified end to end.

Anthropic's Usage Policy treats health uses as high risk: a qualified professional must be able to
review and change outputs that can affect someone's health, and people must be told AI was used.
The current design collects and organises symptoms only, applies fixed rules for emergency/urgent
instructions, and never diagnoses or prescribes. Review the full policy and data terms before any
real use. Demonstration data only.

Gemini was ruled out: its API terms bar clinical practice and medical advice.

## Clinical safety
No qualified reviewer is available. All rules in `backend/app/ai/safety_engine.py`
(`afyalink-safety-v2`) stay marked `unreviewed` and must not be used with real patients.
