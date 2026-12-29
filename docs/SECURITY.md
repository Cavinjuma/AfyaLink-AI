# Security and privacy

Not reviewed for regulatory compliance. Do not use with real patient information.

## In place
- Supabase tokens verified against the project's public keys (ES256/RS256), with expiry,
  audience and issuer checks. Role claims are ignored; roles come from `profiles`.
- Patient routes take no patient id, so a caller can only reach their own record.
- Row Level Security on every table; signed-in clients are read-only.
- Profile updates are atomic and audited by field name only.
- Unknown input fields rejected; validation errors do not echo values.
- Secret key read from the environment, never sent to the browser.
- Adding health information requires recorded consent; clearing it is always allowed.

## Not yet done
- Rate limiting, terms and privacy policy, legal review of consent wording, data retention and
  account deletion.
- Review against Kenya's Data Protection Act and Digital Health Act. The database is in
  Frankfurt, so cross-border transfer rules need to be part of that review.
- End-to-end check of sign-in and profile calls against the live project.

## AI provider (chosen: Claude API, not yet integrated)
Anthropic's Usage Policy treats health uses as high risk: a qualified professional must be able to
review and change outputs that can affect someone's health, and people must be told AI was used.
Planned design: the AI only collects and organises symptoms, fixed rules give emergency
instructions, and personalised guidance waits for a clinician. This does not guarantee compliance.
Review the full policy and data terms before any real use. Demonstration data only.

Gemini was ruled out: its API terms bar clinical practice and medical advice.

## Clinical safety
No qualified reviewer is available. Emergency rules, once built, stay marked unreviewed and must
not be used with real patients.
