import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, Stethoscope, UserRound, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { Button, Card, Loading, Notice, PageHeader } from "../../components/common/ui";
import {
  errorMessage,
  fetchAppointments,
  fetchAssessments,
  fetchProfile,
} from "../../services/api";

export default function Dashboard() {
  const profile = useQuery({ queryKey: ["profile"], queryFn: fetchProfile });
  const recent = useQuery({
    queryKey: ["assessments", 3, 0],
    queryFn: () => fetchAssessments(3, 0),
  });
  const upcoming = useQuery({
    queryKey: ["appointments", "confirmed", 3, 0],
    queryFn: () => fetchAppointments({ status: "confirmed", limit: 3, offset: 0 }),
  });

  if (profile.isPending) return <Loading />;
  if (profile.isError)
    return (
      <div className="space-y-3">
        <Notice tone="error">{errorMessage(profile.error)}</Notice>
        <Button type="button" onClick={() => profile.refetch()}>
          Try again
        </Button>
      </div>
    );

  const p = profile.data;
  const fields = [p.full_name, p.phone, p.county, p.date_of_birth];
  const completedCount = fields.filter(Boolean).length;
  const completionPct = Math.round((completedCount / fields.length) * 100);
  const missing = [
    !p.full_name && "name",
    !p.phone && "phone number",
    !p.county && "county",
    !p.date_of_birth && "date of birth",
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title={`Hello${p.full_name ? `, ${p.full_name}` : ""}`}
        description="Your healthcare access hub — start an assessment, discover verified providers, or review appointments."
        actions={
          <Link
            to="/assessment"
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal to-teal-dark px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-teal/20 hover:opacity-95"
          >
            <Stethoscope size={16} aria-hidden /> New assessment
          </Link>
        }
      />

      {/* Top row: Profile progress + Quick provider entry */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-soft text-teal-dark">
                  <UserRound size={18} aria-hidden />
                </span>
                <h2 className="font-semibold text-navy">Your profile</h2>
              </div>
              <span className="tabular-nums text-xs font-semibold text-teal-dark">
                {completionPct}%
              </span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-teal to-teal-dark transition-all"
                style={{ width: `${completionPct}%` }}
              />
            </div>
            <p className="mt-3 text-sm text-slate-600">
              {missing.length
                ? `Still to add: ${missing.join(", ")}.`
                : "Your basic details are complete."}
            </p>
          </div>
          <Link
            to="/profile"
            className="inline-flex items-center gap-1 text-sm font-semibold text-teal-dark hover:underline"
          >
            {missing.length ? "Complete your profile" : "Edit your profile"}
            <ArrowRight size={14} aria-hidden />
          </Link>
        </Card>

        <Card className="flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy/10 text-navy">
                <UsersRound size={18} aria-hidden />
              </span>
              <h2 className="font-semibold text-navy">Find healthcare providers</h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Browse verified providers, compare KES consultation fees, check open slots, and view
              transparent recommendation rankings.
            </p>
          </div>
          <Link
            to="/providers"
            className="inline-flex items-center gap-1 text-sm font-semibold text-teal-dark hover:underline"
          >
            Browse providers
            <ArrowRight size={14} aria-hidden />
          </Link>
        </Card>
      </div>

      {/* Bottom row: Recent assessments + Upcoming appointments */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-soft text-teal-dark">
                  <Stethoscope size={18} aria-hidden />
                </span>
                <h2 className="font-semibold text-navy">Health assessments</h2>
              </div>
              <Link to="/assessments" className="text-xs font-semibold text-teal-dark hover:underline">
                View all
              </Link>
            </div>
            <p className="mt-3 text-sm text-slate-600">
              Start a consent-based preliminary symptom assessment.
            </p>
            {recent.isSuccess && recent.data.items.length > 0 && (
              <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/60 px-3 text-sm">
                {recent.data.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800">
                        {item.symptoms.length > 0 ? item.symptoms.join(", ") : "Pending summary"}
                      </p>
                      <p className="text-xs capitalize text-slate-500">
                        {item.safety_level ? item.safety_level.replace("_", " ") : item.status}
                      </p>
                    </div>
                    <Link
                      to={`/assessments/${item.id}`}
                      className="shrink-0 text-xs font-semibold text-teal-dark hover:underline"
                    >
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {recent.isError && (
              <div className="mt-3">
                <Notice tone="error">{errorMessage(recent.error)}</Notice>
              </div>
            )}
          </div>
          <Link
            to="/assessment"
            className="inline-flex items-center gap-1 text-sm font-semibold text-teal-dark hover:underline"
          >
            Open health assessment
            <ArrowRight size={14} aria-hidden />
          </Link>
        </Card>

        <Card className="flex flex-col justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy/10 text-navy">
                  <CalendarDays size={18} aria-hidden />
                </span>
                <h2 className="font-semibold text-navy">Upcoming appointments</h2>
              </div>
              <Link
                to="/appointments"
                className="text-xs font-semibold text-teal-dark hover:underline"
              >
                Manage all
              </Link>
            </div>
            {upcoming.isSuccess && upcoming.data.items.length > 0 ? (
              <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/60 px-3 text-sm">
                {upcoming.data.items.map((appt) => (
                  <li key={appt.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800">
                        {appt.provider_name ?? "Healthcare provider"}
                      </p>
                      {appt.slot_starts_at && (
                        <p className="text-xs text-slate-500">
                          {new Date(appt.slot_starts_at).toLocaleString()}
                        </p>
                      )}
                    </div>
                    <span className="tabular-nums shrink-0 text-xs font-semibold text-teal-dark">
                      {appt.fee_currency} {appt.fee_amount.toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            ) : upcoming.isError ? (
              <div className="mt-3">
                <Notice tone="error">{errorMessage(upcoming.error)}</Notice>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-600">No upcoming appointments booked yet.</p>
            )}
          </div>
          <Link
            to="/appointments"
            className="inline-flex items-center gap-1 text-sm font-semibold text-teal-dark hover:underline"
          >
            View appointments
            <ArrowRight size={14} aria-hidden />
          </Link>
        </Card>
      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        Demonstration MVP — not a medical diagnosis service. In a medical emergency in Kenya, call{" "}
        <strong>999</strong> or <strong>112</strong> immediately.
      </p>
    </>
  );
}
