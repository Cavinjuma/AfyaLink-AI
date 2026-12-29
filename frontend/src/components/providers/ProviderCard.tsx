import { BadgeCheck, CalendarClock, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import type { ProviderSummary, RecommendedProvider } from "../../services/api";
import { Card } from "../common/ui";

const METHOD_LABEL: Record<string, string> = {
  video: "Video",
  audio: "Audio",
  chat: "Chat",
  in_person: "In person",
};

export function ProviderCard({
  provider,
  recommendation,
}: {
  provider: ProviderSummary;
  recommendation?: RecommendedProvider;
}) {
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-navy">{provider.full_name}</h3>
            {provider.verification_status === "verified" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-teal/10 px-2 py-0.5 text-xs font-medium text-teal-dark">
                <BadgeCheck size={13} aria-hidden /> Verified
              </span>
            )}
            {provider.is_demo && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                DEMO · Not bookable
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600">{provider.professional_title}</p>
          {provider.specializations.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {provider.specializations.map((spec) => (
                <span
                  key={spec.id}
                  className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700"
                >
                  {spec.name}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="text-right">
          <p className="text-base font-semibold text-navy">
            {provider.consultation_fee !== null
              ? `${provider.currency} ${provider.consultation_fee.toLocaleString()}`
              : "Fee not listed"}
          </p>
          {recommendation && recommendation.score_percent !== null && (
            <p className="mt-0.5 text-xs font-medium text-teal-dark">
              Match score: {recommendation.score_percent}%
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1">
          <MapPin size={13} aria-hidden />
          {provider.location ?? "Location not listed"}
        </span>
        <span className="inline-flex items-center gap-1">
          <CalendarClock size={13} aria-hidden />
          {provider.upcoming_slot_count > 0
            ? `${provider.upcoming_slot_count} open slot(s)`
            : "No open slots"}
        </span>
        {provider.consultation_methods.length > 0 && (
          <span>
            {provider.consultation_methods.map((m) => METHOD_LABEL[m] ?? m).join(" · ")}
          </span>
        )}
      </div>

      {recommendation && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
          <p className="font-semibold text-navy">Why recommended</p>
          <ul className="mt-1 space-y-0.5">
            {recommendation.factors.map((f) => (
              <li key={f.factor}>
                <span className="capitalize font-medium">{f.factor}</span>:{" "}
                {f.status === "missing" ? "not scored" : `${Math.round((f.score ?? 0) * 100)}%`} —{" "}
                {f.explanation}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <span className="text-xs text-slate-500">
          {provider.is_bookable ? "Eligible for booking (Phase 6)" : "Not currently bookable"}
        </span>
        <Link
          to={`/providers/${provider.id}`}
          className="text-sm font-medium text-teal-dark underline"
        >
          View profile &amp; availability
        </Link>
      </div>
    </Card>
  );
}
