# AfyaLink AI

An intelligent patient healthcare access platform, designed first for Kenya.

> **Not a medical service.** This is an MVP in development. It is not certified or authorised
> for clinical use, gives no diagnosis or treatment, and claims no regulatory compliance.

## Status

| Phase | Scope | State |
|---|---|---|
| 1 | Foundation: API health check, React app, tests | Done |
| 2 | Database, authentication, roles, patient profile | Schema on Supabase; token checks, roles and profile API built and tested, not yet run end to end |
| 3 | Patient interface | Landing, sign-up, sign-in, password reset, dashboard and profile built and locally verified; live Supabase end-to-end check requires project credentials |
| 4 | AI health assessment and safety engine | Complete for MVP (Anthropic & OpenAI-compatible adapters, versioned prompts, deterministic safety engine `afyalink-safety-v2`, monotonic escalation, persistence, history, summary, retry on 503, rate limiting, audit logging, UI & tests); live provider & Supabase credentials required for end-to-end verification |
| 5 | Provider directory and recommendations | Complete for MVP (directory search/filters/pagination, specializations, availability reads, provider self-management, admin verification console, configurable weighted recommendation engine, UI & tests) |
| 6 | Appointments | Complete for MVP (atomic booking RPC, concurrency & duplicate protection, fee snapshots, cancellation/rebooking, provider status updates, UI & tests) |
| 7 | Testing and hardening | Not started |
| 8 | Deployment | Not started |

Patients can register, sign in, reset a password and keep a profile ([docs/API.md](docs/API.md)).
Security and AI provider constraints: [docs/SECURITY.md](docs/SECURITY.md).

## Stack

React, TypeScript, Vite, Tailwind CSS, TanStack Query, Axios, Zod; Python, FastAPI, Pydantic.
Planned: Supabase (PostgreSQL, Auth) and a configurable LLM provider.
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Prerequisites

- Python 3.12+
- Node.js 22.12+

## Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload
```

API: http://localhost:8000/api/v1/health. Interactive docs: http://localhost:8000/docs
(disabled when `APP_ENV=production`).

## Frontend

```bash
cd frontend
npm ci
cp .env.example .env
npm run dev
```

Open http://localhost:5173.

## Supabase Auth settings

In the dashboard, under Authentication > URL Configuration, set the Site URL to
`http://localhost:5173` and add `http://localhost:5173/dashboard` and
`http://localhost:5173/reset-password` to the redirect URLs.

Supabase's built-in email service only delivers to members of your Supabase organisation and is
tightly rate limited. To register other addresses, set up custom SMTP.

## Configuration

| Variable | Where | Purpose |
|---|---|---|
| `APP_ENV` | backend | `development`, `test` or `production` |
| `CORS_ORIGINS` | backend | Allowed frontend origins, comma separated |
| `SUPABASE_URL` | backend | Supabase project URL |
| `SUPABASE_SECRET_KEY` | backend | Secret key, backend only |
| `VITE_SUPABASE_URL` | frontend | Supabase project URL (public) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | frontend | Publishable key (public) |
| `VITE_API_BASE_URL` | frontend | Base URL of the API (public) |

Never commit `.env` files. This repository is public.

## Tests

```bash
cd backend && pytest && ruff check . && ruff format --check .
cd frontend && npm test && npm run build
```

## Database and deployment

Migrations, how to apply them and how to run database tests: [docs/DATABASE.md](docs/DATABASE.md).
Deployment arrives with phase 8.

## Known limitations

- Payment processing is not implemented yet (consultation fees are recorded as booking snapshots only).
- Live AI assessment calls and Supabase persistence require project/provider credentials; automated tests use real signatures and mocked HTTP/DB doubles.
- In-memory rate limiter is single-process only; use a shared store before scaling workers.
- Clinical safety rules (`afyalink-safety-v2`) are marked `unreviewed`.
- No terms of use or privacy policy yet; consent wording is a draft.
- The health check reports that the API process is running, nothing more.
- No end-to-end (Playwright) tests or CI yet.
