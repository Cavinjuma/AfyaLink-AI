"""Persistence layer for symptom assessment sessions, messages, results, and audit logs.

Uses the backend secret key, so callers MUST authenticate and authorise first.
Never store patient message text or symptoms inside audit_logs.metadata.
"""

from datetime import UTC, datetime
from uuid import UUID

from supabase import Client

_SAFETY_META_KEY = "_safety"


def _unpack_result_row(row: dict) -> dict:
    raw = dict(row.get("structured_result") or {})
    safety_meta = raw.pop(_SAFETY_META_KEY, None) or {}
    return {
        **raw,
        "safety_level": row["safety_level"],
        "triggered_rules": safety_meta.get("triggered_rules", []),
        "escalation_instructions": safety_meta.get("escalation_instructions", ""),
        "safety_rule_version": row.get("safety_rule_version") or "afyalink-safety-v2",
        "clinical_review_status": safety_meta.get("clinical_review_status", "unreviewed"),
        "model_name": row.get("model_name"),
        "prompt_version": row.get("prompt_version"),
    }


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

    def list_sessions(self, patient_id: UUID, limit: int = 20, offset: int = 0) -> list[dict]:
        return (
            self._db.table("symptom_sessions")
            .select("id,status,created_at,completed_at")
            .eq("patient_id", str(patient_id))
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
            .data
        )

    def count_sessions(self, patient_id: UUID) -> int:
        response = (
            self._db.table("symptom_sessions")
            .select("id", count="exact")
            .eq("patient_id", str(patient_id))
            .execute()
        )
        return response.count if response.count is not None else len(response.data or [])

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
            .select("structured_result,safety_level,safety_rule_version,model_name,prompt_version")
            .eq("session_id", str(session_id))
            .execute()
            .data
        )
        if not rows:
            return None
        return _unpack_result_row(rows[0])

    def save_result(
        self,
        session_id: UUID,
        structured_result: dict,
        safety_level: str,
        model_name: str,
        *,
        safety_rule_version: str = "afyalink-safety-v2",
        prompt_version: str = "afyalink-assessment-v1",
        triggered_rules: list[dict] | None = None,
        escalation_instructions: str = "",
        clinical_review_status: str = "unreviewed",
        status: str | None = None,
    ) -> dict:
        next_status = status or (
            "escalated" if safety_level in ("urgent", "emergency") else "active"
        )
        self._db.table("symptom_sessions").update({"status": next_status}).eq(
            "id", str(session_id)
        ).execute()

        payload = {
            **structured_result,
            _SAFETY_META_KEY: {
                "triggered_rules": triggered_rules or [],
                "escalation_instructions": escalation_instructions,
                "clinical_review_status": clinical_review_status,
            },
        }
        row = (
            self._db.table("assessment_results")
            .upsert(
                {
                    "session_id": str(session_id),
                    "structured_result": payload,
                    "safety_level": safety_level,
                    "safety_rule_version": safety_rule_version,
                    "model_name": model_name,
                    "prompt_version": prompt_version,
                },
                on_conflict="session_id",
            )
            .execute()
            .data[0]
        )
        return _unpack_result_row(row)

    def complete_session(self, patient_id: UUID, session_id: UUID) -> dict | None:
        session = self.get_session(patient_id, session_id)
        if session is None:
            return None
        if session["completed_at"] is not None:
            return session
        completed_at = datetime.now(UTC).isoformat()
        next_status = "escalated" if session["status"] == "escalated" else "completed"
        rows = (
            self._db.table("symptom_sessions")
            .update({"status": next_status, "completed_at": completed_at})
            .eq("id", str(session_id))
            .eq("patient_id", str(patient_id))
            .execute()
            .data
        )
        return rows[0] if rows else None

    def record_audit(
        self,
        actor_id: UUID,
        action: str,
        entity_id: UUID,
        metadata: dict | None = None,
    ) -> None:
        self._db.table("audit_logs").insert(
            {
                "actor_id": str(actor_id),
                "action": action,
                "entity_type": "symptom_session",
                "entity_id": str(entity_id),
                "metadata": metadata or {},
            }
        ).execute()
