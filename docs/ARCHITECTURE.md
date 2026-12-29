# Architecture

AfyaLink AI is a modular monolith.

```
React (Vite)  ->  FastAPI /api/v1  ->  Supabase (PostgreSQL, Auth)
                                   ->  LLM provider                  [planned]
```

- The browser reaches application data only through FastAPI, which authorises each request.
- AI processing will live in `backend/app/ai`, apart from ordinary business logic.
- The clinical safety engine will be deterministic and independent of the LLM.
- Folders from the target structure are created when they first hold real code.

## Decisions

| Decision | Reason |
|---|---|
| PyJWT instead of Python-JOSE | Actively maintained; the brief allows an alternative |
| TypeScript 6.0 rather than 7.x | Cautious choice; 7.x is a new compiler and was not evaluated |
| Errors are `{"error": {"code", "message"}}` | One shape for the frontend to handle |
| Validation errors never echo input; unhandled errors log only the type | Input may hold medical data |
| Wildcard CORS origins are rejected at startup | Prevents accidental open access |
