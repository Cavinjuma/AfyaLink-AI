# API

Base path `/api/v1`. Errors are `{"error": {"code", "message"}}`.
Interactive schema at `/docs` outside production.

Protected routes need `Authorization: Bearer <Supabase access token>`.

| Method and path | Who | Result |
|---|---|---|
| `GET /health` | Anyone | `{"status","service","version"}`; does not check dependencies |
| `GET /auth/me` | Signed in | `id`, `role`, `full_name`, `phone` |
| `GET /patients/me` | Patient | The above plus `date_of_birth`, `sex`, `county`, `medical_history`, `allergies`, `health_data_consent` |
| `PATCH /patients/me` | Patient | Partial update; returns the updated profile |
| `POST /patients/me/consents` | Patient | `{"granted": true or false}` records or withdraws health-data consent |
| `GET /patients/me/ai-consents` | Patient | `{"granted": true or false}` current AI processing consent |
| `POST /patients/me/ai-consents` | Patient | `{"granted": true or false}` records or withdraws AI processing consent |
| `GET /patients/me/assessments` | Patient | Paginated history (`limit`, `offset`, `items`, `total`) |
| `POST /assessments` | Patient (AI consent, rate-limited) | Starts an assessment session (`201`); returns messages and structured result |
| `POST /assessments/{id}/messages` | Patient (AI consent, rate-limited) | Continues an active/escalated assessment session |
| `POST /assessments/{id}/retry` | Patient (AI consent, rate-limited) | Retries the latest saved patient message without duplicating it |
| `GET /assessments/{id}` | Patient (owner) | Full session transcript, status, and structured result |
| `POST /assessments/{id}/complete` | Patient (owner) | Marks the session completed (sets `completed_at`; keeps `escalated` status if escalated) |
| `GET /assessments/{id}/summary` | Patient (owner) | Structured summary, safety evaluation, message count, and non-diagnostic disclaimer |
| `GET /providers/specializations` | Signed in | List of medical specializations |
| `GET /providers` | Signed in | Paginated verified active providers (`search`, `specialization`, `location`, `min_fee`, `max_fee`, `method`, `available_only`, `include_demo`, `sort`, `limit`, `offset`) |
| `GET /providers/{id}` | Signed in | Provider details (unverified/inactive visible only to owner or admin) |
| `GET /providers/{id}/availability` | Signed in | Future unbooked appointment slots |
| `POST /recommendations/providers` | Patient | Weighted provider ranking with transparent factor breakdown & disclaimer |
| `GET /providers/me` | Provider | Own provider profile |
| `POST /providers/me` | Provider | Submit profile (always starts `pending`, inactive, non-demo) |
| `PATCH /providers/me` | Provider | Update editable profile fields (cannot self-verify) |
| `POST /providers/me/availability` | Provider | Add future availability slot |
| `GET /admin/providers` | Admin | List providers (optional `verification_status` filter) |
| `PATCH /admin/providers/{id}/verification` | Admin | Verify, reject, or suspend provider (audited) |
| `POST /appointments` | Patient | Book a future open slot atomically (`201`, fee snapshot, no fake payment) |
| `GET /appointments` | Signed in | List own appointments (patient/provider) or all (admin), paginated |
| `GET /appointments/{id}` | Participant / Admin | Appointment details |
| `PATCH /appointments/{id}/cancel` | Patient (owner) | Cancel confirmed future appointment and release slot |
| `PATCH /appointments/{id}/status` | Provider (owner) | Mark confirmed appointment `completed` or `no_show` |

`PATCH /patients/me` accepts `full_name`, `phone`, `date_of_birth`, `sex` (`female`, `male`, `intersex`,
`undisclosed`), `county`, `medical_history` and `allergies` (lists of up to 50 strings, each up to
200 characters). Unknown fields are rejected. Send `[]` to clear a list.

Assessment message bodies accept `{"message": "..."}` (1–4000 characters, whitespace-stripped,
unknown fields rejected).

When an AI provider request fails during `POST /assessments` or `POST /assessments/{id}/messages`,
the backend preserves the patient's message and returns `503` with header
`X-Assessment-Session-Id: <uuid>` (exposed via CORS) so the client can invoke
`POST /assessments/{id}/retry`.

| Status | Meaning |
|---|---|
| 401 | Missing, expired or invalid token |
| 403 | Wrong role, no profile, or required consent missing |
| 404 | Assessment session not found or owned by another patient |
| 409 | Completed assessment cannot accept new messages, or no pending message to retry |
| 422 | Invalid input (values are not echoed) |
| 429 | Per-user rate limit exceeded on AI endpoints (`Retry-After` header included) |
| 503 | Supabase not configured, signing keys unreachable, or AI provider unavailable |

All MVP endpoint groups are implemented. Payment processing is intentionally excluded until a live payment provider is integrated.
