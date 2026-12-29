# API

Base path `/api/v1`. Errors are `{"error": {"code", "message"}}`.
Interactive schema at `/docs` outside production.

Protected routes need `Authorization: Bearer <Supabase access token>`.

| Method and path | Who | Result |
|---|---|---|
| `GET /health` | Anyone | `{"status","service","version"}`; does not check dependencies |
| `GET /auth/me` | Signed in | `id`, `role`, `full_name`, `phone` |
| `GET /patients/me` | Patient | The above plus `date_of_birth`, `sex`, `county`, `medical_history`, `allergies` |
| `PATCH /patients/me` | Patient | Partial update; returns the updated profile |
| `POST /patients/me/consents` | Patient | `{"granted": true or false}` records or withdraws health-data consent |

`PATCH` accepts `full_name`, `phone`, `date_of_birth`, `sex` (`female`, `male`, `intersex`,
`undisclosed`), `county`, `medical_history` and `allergies` (lists of up to 50 strings, each up to
200 characters). Unknown fields are rejected. Send `[]` to clear a list.

| Status | Meaning |
|---|---|
| 401 | Missing, expired or invalid token |
| 403 | Wrong role, no profile, or health data sent without consent |
| 422 | Invalid input (values are not echoed) |
| 503 | Supabase not configured, or signing keys unreachable |

Assessment, provider, recommendation and appointment endpoints are not implemented yet.
