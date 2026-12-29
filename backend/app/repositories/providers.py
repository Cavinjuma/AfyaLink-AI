"""Persistence layer for healthcare providers, specializations, availability, and verification.

Uses the backend secret key, so callers MUST authenticate and authorise first.
"""

from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

from supabase import Client

from app.schemas.provider import (
    AvailabilitySlot,
    ProviderDetail,
    ProviderSummary,
    Specialization,
)

_ALLOWED_UPDATE_FIELDS = frozenset(
    {
        "full_name",
        "professional_title",
        "biography",
        "consultation_fee",
        "currency",
        "consultation_methods",
        "location",
    }
)


def _is_bookable(row: dict) -> bool:
    return (
        row.get("verification_status") == "verified"
        and bool(row.get("is_active"))
        and not bool(row.get("is_demo"))
        and row.get("consultation_fee") is not None
    )


class ProviderRepository:
    def __init__(self, client: Client):
        self._db = client

    def list_specializations(self) -> list[Specialization]:
        rows = self._db.table("specializations").select("id,name").order("name").execute().data
        return [Specialization(**row) for row in rows]

    def _specializations_by_provider(
        self, provider_ids: list[str]
    ) -> dict[str, list[Specialization]]:
        if not provider_ids:
            return {}
        links = (
            self._db.table("provider_specializations")
            .select("provider_id,specialization_id")
            .in_("provider_id", provider_ids)
            .execute()
            .data
        )
        if not links:
            return {}
        spec_ids = list({row["specialization_id"] for row in links})
        spec_rows = (
            self._db.table("specializations").select("id,name").in_("id", spec_ids).execute().data
        )
        specs_map = {str(row["id"]): Specialization(**row) for row in spec_rows}
        grouped: dict[str, list[Specialization]] = {}
        for link in links:
            spec = specs_map.get(str(link["specialization_id"]))
            if spec:
                grouped.setdefault(str(link["provider_id"]), []).append(spec)
        for items in grouped.values():
            items.sort(key=lambda s: s.name.lower())
        return grouped

    def _upcoming_slot_counts(self, provider_ids: list[str]) -> dict[str, int]:
        if not provider_ids:
            return {}
        now_iso = datetime.now(UTC).isoformat()
        slots = (
            self._db.table("availability_slots")
            .select("id,provider_id")
            .in_("provider_id", provider_ids)
            .gt("starts_at", now_iso)
            .execute()
            .data
        )
        if not slots:
            return {}
        slot_ids = [str(s["id"]) for s in slots]
        booked = (
            self._db.table("appointments")
            .select("slot_id")
            .in_("slot_id", slot_ids)
            .neq("status", "cancelled")
            .execute()
            .data
        )
        booked_ids = {str(row["slot_id"]) for row in booked}
        counts: dict[str, int] = {}
        for slot in slots:
            if str(slot["id"]) not in booked_ids:
                pid = str(slot["provider_id"])
                counts[pid] = counts.get(pid, 0) + 1
        return counts

    def _to_summary(
        self,
        row: dict,
        specs_by_provider: dict[str, list[Specialization]],
        counts: dict[str, int],
    ) -> ProviderSummary:
        pid = str(row["id"])
        fee = (
            Decimal(str(row["consultation_fee"]))
            if row.get("consultation_fee") is not None
            else None
        )
        return ProviderSummary(
            id=row["id"],
            full_name=row["full_name"],
            professional_title=row["professional_title"],
            verification_status=row["verification_status"],
            is_active=bool(row.get("is_active")),
            is_demo=bool(row.get("is_demo")),
            is_bookable=_is_bookable(row),
            consultation_fee=fee,
            currency=row.get("currency") or "KES",
            consultation_methods=row.get("consultation_methods") or [],
            location=row.get("location"),
            specializations=specs_by_provider.get(pid, []),
            upcoming_slot_count=counts.get(pid, 0),
        )

    def _to_detail(
        self,
        row: dict,
        specs_by_provider: dict[str, list[Specialization]],
        counts: dict[str, int],
    ) -> ProviderDetail:
        summary = self._to_summary(row, specs_by_provider, counts)
        return ProviderDetail(
            **summary.model_dump(),
            user_id=row["user_id"],
            registration_number=row["registration_number"],
            verified_at=row.get("verified_at"),
            biography=row.get("biography"),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )

    def list_public_providers(self) -> list[ProviderSummary]:
        """Return verified, active providers enriched with specializations and open slot counts."""
        rows = (
            self._db.table("providers")
            .select(
                "id,full_name,professional_title,verification_status,is_active,is_demo,"
                "consultation_fee,currency,consultation_methods,location,biography"
            )
            .eq("verification_status", "verified")
            .eq("is_active", True)
            .execute()
            .data
        )
        ids = [str(row["id"]) for row in rows]
        specs = self._specializations_by_provider(ids)
        counts = self._upcoming_slot_counts(ids)
        return [self._to_summary(row, specs, counts) for row in rows]

    def list_all_providers(self, verification_status: str | None = None) -> list[ProviderDetail]:
        query = self._db.table("providers").select("*")
        if verification_status:
            query = query.eq("verification_status", verification_status)
        rows = query.order("created_at", desc=True).execute().data
        ids = [str(row["id"]) for row in rows]
        specs = self._specializations_by_provider(ids)
        counts = self._upcoming_slot_counts(ids)
        return [self._to_detail(row, specs, counts) for row in rows]

    def get_provider(self, provider_id: UUID) -> ProviderDetail | None:
        rows = self._db.table("providers").select("*").eq("id", str(provider_id)).execute().data
        if not rows:
            return None
        pid = str(rows[0]["id"])
        specs = self._specializations_by_provider([pid])
        counts = self._upcoming_slot_counts([pid])
        return self._to_detail(rows[0], specs, counts)

    def get_provider_by_user(self, user_id: UUID) -> ProviderDetail | None:
        rows = self._db.table("providers").select("*").eq("user_id", str(user_id)).execute().data
        if not rows:
            return None
        pid = str(rows[0]["id"])
        specs = self._specializations_by_provider([pid])
        counts = self._upcoming_slot_counts([pid])
        return self._to_detail(rows[0], specs, counts)

    def list_open_availability(self, provider_id: UUID) -> list[AvailabilitySlot]:
        now_iso = datetime.now(UTC).isoformat()
        slots = (
            self._db.table("availability_slots")
            .select("id,provider_id,starts_at,ends_at")
            .eq("provider_id", str(provider_id))
            .gt("starts_at", now_iso)
            .order("starts_at")
            .execute()
            .data
        )
        if not slots:
            return []
        slot_ids = [str(s["id"]) for s in slots]
        booked = (
            self._db.table("appointments")
            .select("slot_id")
            .in_("slot_id", slot_ids)
            .neq("status", "cancelled")
            .execute()
            .data
        )
        booked_ids = {str(row["slot_id"]) for row in booked}
        return [AvailabilitySlot(**s) for s in slots if str(s["id"]) not in booked_ids]

    def _replace_specializations(self, provider_id: UUID, specialization_ids: list[UUID]) -> None:
        pid = str(provider_id)
        self._db.table("provider_specializations").delete().eq("provider_id", pid).execute()
        if specialization_ids:
            unique_ids = list(dict.fromkeys(str(sid) for sid in specialization_ids))
            self._db.table("provider_specializations").insert(
                [{"provider_id": pid, "specialization_id": sid} for sid in unique_ids]
            ).execute()

    def create_provider_profile(
        self,
        user_id: UUID,
        data: dict,
        specialization_ids: list[UUID],
    ) -> ProviderDetail:
        payload = {
            "user_id": str(user_id),
            "full_name": data["full_name"],
            "professional_title": data["professional_title"],
            "registration_number": data["registration_number"],
            "biography": data.get("biography"),
            "consultation_fee": (
                str(data["consultation_fee"]) if data.get("consultation_fee") is not None else None
            ),
            "currency": data.get("currency", "KES"),
            "consultation_methods": data.get("consultation_methods", []),
            "location": data.get("location"),
            # Always start unverified, inactive, and real (not demo).
            "verification_status": "pending",
            "is_active": False,
            "is_demo": False,
        }
        row = self._db.table("providers").insert(payload).execute().data[0]
        if specialization_ids:
            self._replace_specializations(UUID(str(row["id"])), specialization_ids)
        return self.get_provider(UUID(str(row["id"])))  # type: ignore[return-value]

    def update_provider_profile(
        self,
        provider_id: UUID,
        changes: dict,
        specialization_ids: list[UUID] | None = None,
    ) -> ProviderDetail:
        filtered = {k: v for k, v in changes.items() if k in _ALLOWED_UPDATE_FIELDS}
        if "consultation_fee" in filtered and filtered["consultation_fee"] is not None:
            filtered["consultation_fee"] = str(filtered["consultation_fee"])
        if filtered:
            filtered["updated_at"] = datetime.now(UTC).isoformat()
            self._db.table("providers").update(filtered).eq("id", str(provider_id)).execute()
        if specialization_ids is not None:
            self._replace_specializations(provider_id, specialization_ids)
        return self.get_provider(provider_id)  # type: ignore[return-value]

    def add_availability_slot(
        self, provider_id: UUID, starts_at: datetime, ends_at: datetime
    ) -> AvailabilitySlot:
        row = (
            self._db.table("availability_slots")
            .insert(
                {
                    "provider_id": str(provider_id),
                    "starts_at": starts_at.astimezone(UTC).isoformat(),
                    "ends_at": ends_at.astimezone(UTC).isoformat(),
                }
            )
            .execute()
            .data[0]
        )
        return AvailabilitySlot(**row)

    def set_verification_status(
        self,
        provider_id: UUID,
        admin_id: UUID,
        verification_status: str,
        is_active: bool,
    ) -> ProviderDetail | None:
        existing = self.get_provider(provider_id)
        if existing is None:
            return None
        now_iso = datetime.now(UTC).isoformat()
        update = {
            "verification_status": verification_status,
            "is_active": is_active if verification_status == "verified" else False,
            "verified_at": now_iso if verification_status == "verified" else None,
            "verified_by": str(admin_id),
            "updated_at": now_iso,
        }
        self._db.table("providers").update(update).eq("id", str(provider_id)).execute()
        self.record_audit(
            admin_id,
            "provider_verification_updated",
            provider_id,
            {
                "verification_status": verification_status,
                "is_active": update["is_active"],
            },
        )
        return self.get_provider(provider_id)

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
                "entity_type": "provider",
                "entity_id": str(entity_id),
                "metadata": metadata or {},
            }
        ).execute()
