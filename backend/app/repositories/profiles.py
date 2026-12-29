"""Profile data access. Uses the secret key, so callers must authorise first."""

from uuid import UUID

from supabase import Client

PATIENT_FIELDS = "date_of_birth,sex,county,medical_history,allergies"
# Draft wording shown on the profile screen. Change the version whenever the wording changes.
CONSENT_VERSION = "health-data-draft-1"
AI_CONSENT_VERSION = "ai-processing-draft-1"


class ProfileRepository:
    def __init__(self, client: Client):
        self._db = client

    def get_profile(self, user_id: UUID) -> dict | None:
        rows = (
            self._db.table("profiles")
            .select("id,role,full_name,phone")
            .eq("id", str(user_id))
            .execute()
            .data
        )
        return rows[0] if rows else None

    def get_patient_profile(self, user_id: UUID) -> dict:
        rows = (
            self._db.table("patient_profiles")
            .select(PATIENT_FIELDS)
            .eq("user_id", str(user_id))
            .execute()
            .data
        )
        return rows[0] if rows else {}

    def update_patient(self, user_id: UUID, changes: dict) -> None:
        self._db.rpc(
            "update_patient_profile", {"p_patient": str(user_id), "p_changes": changes}
        ).execute()

    def has_health_consent(self, user_id: UUID) -> bool:
        rows = (
            self._db.table("consent_records")
            .select("granted,policy_version")
            .eq("user_id", str(user_id))
            .eq("consent_type", "health_data")
            .order("recorded_at", desc=True)
            .limit(1)
            .execute()
            .data
        )
        return bool(rows) and rows[0]["granted"] and rows[0]["policy_version"] == CONSENT_VERSION

    def record_health_consent(self, user_id: UUID, granted: bool) -> None:
        self._db.table("consent_records").insert(
            {
                "user_id": str(user_id),
                "consent_type": "health_data",
                "policy_version": CONSENT_VERSION,
                "granted": granted,
            }
        ).execute()

    def has_ai_consent(self, user_id: UUID) -> bool:
        rows = (
            self._db.table("consent_records")
            .select("granted,policy_version")
            .eq("user_id", str(user_id))
            .eq("consent_type", "ai_processing")
            .order("recorded_at", desc=True)
            .limit(1)
            .execute()
            .data
        )
        return bool(rows) and rows[0]["granted"] and rows[0]["policy_version"] == AI_CONSENT_VERSION

    def record_ai_consent(self, user_id: UUID, granted: bool) -> None:
        self._db.table("consent_records").insert(
            {
                "user_id": str(user_id),
                "consent_type": "ai_processing",
                "policy_version": AI_CONSENT_VERSION,
                "granted": granted,
            }
        ).execute()
