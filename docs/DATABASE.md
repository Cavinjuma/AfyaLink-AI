# Database

PostgreSQL on Supabase. Schema: `database/migrations/`.

**State:** both migrations are applied to the AfyaLink Supabase project (Frankfurt). Tests run on
local PostgreSQL 16 with a stand-in for Supabase's `auth` schema and roles.

## Tables

| Table | Holds | Relationships | Signed-in client may read |
|---|---|---|---|
| `profiles` | Role, name, phone | 1:1 `auth.users` | Own; admins all |
| `patient_profiles` | History, allergies, preferences | 1:1 `profiles` | Own |
| `providers` | Registration, verification, fee | 1:1 `profiles` | Verified and active, or own; admins all |
| `specializations` | Specialty names | | All |
| `provider_specializations` | Link table | `providers`, `specializations` | For visible providers |
| `symptom_sessions` | Assessment status | patient `profiles` | Own |
| `symptom_messages` | Conversation | `symptom_sessions` | Own |
| `assessment_results` | Structured result, safety level, model, versions | 1:1 session | Own |
| `availability_slots` | Bookable times, no overlaps | `providers` | For visible providers |
| `appointments` | Booking and fee snapshot | patient, provider, slot | Patient or booked provider |
| `consent_records` | Consent history | `profiles` | Own |
| `audit_logs` | Append-only actions | none by design | Admins |

## Security model

Clients cannot write any table. The backend writes with the service-role key after its own
authorisation checks. RLS bypasses that key, so backend authorisation is essential. The key must
never reach the frontend or the repository.

New accounts are always `patient`. Role metadata sent at sign-up is ignored.

Providers cannot read assessments. Sharing one with a clinician needs a consent design first.

## Booking integrity

`book_appointment` locks the slot row, checks that the provider is verified, active, not demo
data and has a fee, then inserts with a fee snapshot. A partial unique index allows one
non-cancelled appointment per slot. `cancel_appointment` allows the patient to cancel any time
before the start; this cut-off is a provisional business rule.

## Open items

- Retention and account deletion: appointments block deleting a patient's account. A retention
  policy (with anonymisation) must be decided before real use.
- No sample data is seeded.

## Applying

Paste the migration into the Supabase SQL editor, or run `supabase db push` after placing it in
a linked Supabase CLI project. Use a new, dedicated project.

## Testing

Needs a disposable PostgreSQL server and superuser connection (never a real database):

```bash
cd backend
export TEST_DATABASE_ADMIN_URL=postgresql://postgres:PASSWORD@localhost:5432/postgres
pytest tests/integration
```

Without the variable these tests are skipped.
