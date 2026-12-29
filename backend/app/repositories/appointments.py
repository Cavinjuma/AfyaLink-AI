"""Persistence layer for atomic appointment booking, cancellation, and status updates.

Delegates locking and uniqueness enforcement to PostgreSQL SECURITY DEFINER RPCs
defined in database/migrations/.
"""

from decimal import Decimal
from uuid import UUID

from postgrest.exceptions import APIError
from supabase import Client

from app.schemas.appointment import Appointment


class SlotUnavailableError(RuntimeError):
    pass


class ProviderNotBookableError(RuntimeError):
    pass


class AppointmentNotCancellableError(RuntimeError):
    pass


class AppointmentNotUpdatableError(RuntimeError):
    pass


class AppointmentRepository:
    def __init__(self, client: Client):
        self._db = client

    def _enrich(self, rows: list[dict]) -> list[Appointment]:
        if not rows:
            return []
        provider_ids = list({str(r["provider_id"]) for r in rows})
        slot_ids = list({str(r["slot_id"]) for r in rows})

        provider_rows = (
            self._db.table("providers")
            .select("id,full_name,professional_title")
            .in_("id", provider_ids)
            .execute()
            .data
        )
        providers_map = {str(p["id"]): p for p in provider_rows}

        slot_rows = (
            self._db.table("availability_slots")
            .select("id,starts_at,ends_at")
            .in_("id", slot_ids)
            .execute()
            .data
        )
        slots_map = {str(s["id"]): s for s in slot_rows}

        enriched: list[Appointment] = []
        for row in rows:
            provider = providers_map.get(str(row["provider_id"])) or {}
            slot = slots_map.get(str(row["slot_id"])) or {}
            enriched.append(
                Appointment(
                    id=row["id"],
                    patient_id=row["patient_id"],
                    provider_id=row["provider_id"],
                    slot_id=row["slot_id"],
                    status=row["status"],
                    fee_amount=Decimal(str(row["fee_amount"])),
                    fee_currency=row["fee_currency"],
                    created_at=row["created_at"],
                    cancelled_at=row.get("cancelled_at"),
                    provider_name=provider.get("full_name"),
                    provider_title=provider.get("professional_title"),
                    slot_starts_at=slot.get("starts_at"),
                    slot_ends_at=slot.get("ends_at"),
                )
            )
        return enriched

    def book_slot(self, patient_id: UUID, slot_id: UUID) -> Appointment:
        try:
            response = self._db.rpc(
                "book_appointment",
                {"p_patient": str(patient_id), "p_slot": str(slot_id)},
            ).execute()
        except APIError as exc:
            message = str(exc).lower()
            if "provider_not_bookable" in message:
                raise ProviderNotBookableError("Provider is not eligible for booking") from exc
            if "slot_unavailable" in message or "23505" in message:
                raise SlotUnavailableError("Appointment slot is unavailable") from exc
            raise

        data = response.data
        row = data[0] if isinstance(data, list) else data
        return self._enrich([row])[0]

    def cancel(self, patient_id: UUID, appointment_id: UUID) -> Appointment:
        try:
            response = self._db.rpc(
                "cancel_appointment",
                {"p_patient": str(patient_id), "p_appointment": str(appointment_id)},
            ).execute()
        except APIError as exc:
            if "not_cancellable" in str(exc).lower():
                raise AppointmentNotCancellableError("Appointment cannot be cancelled") from exc
            raise

        data = response.data
        row = data[0] if isinstance(data, list) else data
        return self._enrich([row])[0]

    def update_status_as_provider(
        self,
        provider_user_id: UUID,
        appointment_id: UUID,
        status: str,
    ) -> Appointment:
        try:
            response = self._db.rpc(
                "provider_update_appointment_status",
                {
                    "p_provider_user": str(provider_user_id),
                    "p_appointment": str(appointment_id),
                    "p_status": status,
                },
            ).execute()
        except APIError as exc:
            if "appointment_not_updatable" in str(exc).lower():
                raise AppointmentNotUpdatableError("Appointment cannot be updated") from exc
            raise

        data = response.data
        row = data[0] if isinstance(data, list) else data
        return self._enrich([row])[0]

    def get_appointment(self, appointment_id: UUID) -> Appointment | None:
        rows = (
            self._db.table("appointments").select("*").eq("id", str(appointment_id)).execute().data
        )
        if not rows:
            return None
        return self._enrich(rows)[0]

    def get_provider_id_for_user(self, user_id: UUID) -> UUID | None:
        rows = self._db.table("providers").select("id").eq("user_id", str(user_id)).execute().data
        return UUID(str(rows[0]["id"])) if rows else None

    def list_appointments(
        self,
        *,
        patient_id: UUID | None = None,
        provider_id: UUID | None = None,
        status: str | None = None,
        limit: int = 20,
        offset: int = 0,
    ) -> tuple[list[Appointment], int]:
        query = self._db.table("appointments").select("*", count="exact")
        if patient_id is not None:
            query = query.eq("patient_id", str(patient_id))
        if provider_id is not None:
            query = query.eq("provider_id", str(provider_id))
        if status is not None:
            query = query.eq("status", status)
        response = query.order("created_at", desc=True).range(offset, offset + limit - 1).execute()
        rows = response.data or []
        total = response.count if response.count is not None else len(rows)
        return self._enrich(rows), total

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
                "entity_type": "appointment",
                "entity_id": str(entity_id),
                "metadata": metadata or {},
            }
        ).execute()
