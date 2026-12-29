from uuid import UUID

from supabase import Client


class AssessmentRepository:
    def __init__(self, client: Client):
        self._db = client

    def create_session(self, patient_id: UUID) -> dict:
        row = (
            self._db.table("symptom_sessions")
            .insert({"patient_id": str(patient_id), "status": "active"})
            .execute()
            .data[0]
        )
        return row

    def add_message(self, session_id: UUID, sender: str, content: str) -> dict:
        return (
            self._db.table("symptom_messages")
            .insert({"session_id": str(session_id), "sender": sender, "content": content})
            .execute()
            .data[0]
        )

    def get_session(self, patient_id: UUID, session_id: UUID) -> dict | None:
        rows = (
            self._db.table("symptom_sessions")
            .select("id,status,created_at,completed_at")
            .eq("id", str(session_id))
            .eq("patient_id", str(patient_id))
            .execute()
            .data
        )
        return rows[0] if rows else None

    def list_messages(self, session_id: UUID) -> list[dict]:
        return (
            self._db.table("symptom_messages")
            .select("id,sender,content,created_at")
            .eq("session_id", str(session_id))
            .order("created_at")
            .execute()
            .data
        )

    def get_result(self, session_id: UUID) -> dict | None:
        rows = (
            self._db.table("assessment_results")
            .select("structured_result,safety_level")
            .eq("session_id", str(session_id))
            .execute()
            .data
        )
        if not rows:
            return None
        return {**rows[0]["structured_result"], "safety_level": rows[0]["safety_level"]}

    def save_result(
        self,
        session_id: UUID,
        structured_result: dict,
        safety_level: str,
        model_name: str,
    ) -> dict:
        status = "escalated" if safety_level in ("urgent", "emergency") else "active"
        update = {"status": status}
        self._db.table("symptom_sessions").update(update).eq("id", str(session_id)).execute()
        row = (
            self._db.table("assessment_results")
            .upsert(
                {
                    "session_id": str(session_id),
                    "structured_result": structured_result,
                    "safety_level": safety_level,
                    "safety_rule_version": "afyalink-safety-v1",
                    "model_name": model_name,
                    "prompt_version": "afyalink-assessment-v1",
                }
            )
            .execute()
            .data[0]
        )
        return row
