import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button, Card, Loading, Notice } from "../../components/common/ui";
import { errorMessage, fetchAppointments, fetchAssessments, fetchProfile } from "../../services/api";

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
      <>
        <Notice tone="error">{errorMessage(profile.error)}</Notice>
        <Button onClick={() => profile.refetch()}>Try again</Button>
      </>
    );

  const p = profile.data;
  const missing = [
    !p.full_name && "name",
    !p.phone && "phone number",
    !p.county && "county",
    !p.date_of_birth && "date of birth",
  ].filter(Boolean);

  return (
    <>
      <h1 className="text-2xl font-bold text-navy">Hello{p.full_name ? `, ${p.full_name}` : ""}</h1>
      <Card>
        <h2 className="font-semibold text-navy">Your profile</h2>
        <p className="mt-2 text-sm text-slate-700">
          {missing.length ? `Still to add: ${missing.join(", ")}.` : "Your basic details are complete."}
        </p>
        <Link to="/profile" className="mt-3 inline-block text-sm font-medium text-teal-dark underline">
          {missing.length ? "Complete your profile" : "Edit your profile"}
        </Link>
      </Card>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-navy">Health assessments</h2>
          <Link to="/assessments" className="text-sm font-medium text-teal-dark underline">
            View all
          </Link>
        </div>
        <p className="mt-2 text-sm text-slate-700">
          Start a consent-based preliminary symptom assessment.
        </p>
        {recent.isSuccess && recent.data.items.length > 0 && (
          <ul className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-sm">
            {recent.data.items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-800">
                  {item.symptoms.length > 0 ? item.symptoms.join(", ") : "Pending summary"}{" "}
                  <span className="text-xs text-slate-500">
                    ({item.safety_level ? item.safety_level.replace("_", " ") : item.status})
                  </span>
                </span>
                <Link to={`/assessments/${item.id}`} className="text-xs text-teal-dark underline">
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
        <Link to="/assessment" className="mt-3 inline-block text-sm font-medium text-teal-dark underline">
          Open health assessment
        </Link>
      </Card>
      <Card>
        <h2 className="font-semibold text-navy">Find healthcare providers</h2>
        <p className="mt-2 text-sm text-slate-700">
          Browse verified providers, compare consultation fees, check open slots, and view
          transparent recommendation rankings.
        </p>
        <Link to="/providers" className="mt-3 inline-block text-sm font-medium text-teal-dark underline">
          Browse providers
        </Link>
      </Card>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-navy">Upcoming appointments</h2>
          <Link to="/appointments" className="text-sm font-medium text-teal-dark underline">
            Manage all
          </Link>
        </div>
        {upcoming.isSuccess && upcoming.data.items.length > 0 ? (
          <ul className="mt-3 space-y-2 text-sm">
            {upcoming.data.items.map((appt) => (
              <li key={appt.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-800">
                  {appt.provider_name ?? "Healthcare provider"}
                  {appt.slot_starts_at && (
                    <span className="text-xs text-slate-500">
                      {" "}
                      · {new Date(appt.slot_starts_at).toLocaleString()}
                    </span>
                  )}
                </span>
                <span className="text-xs font-medium text-teal-dark">
                  {appt.fee_currency} {appt.fee_amount.toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        ) : upcoming.isError ? (
          <div className="mt-2">
            <Notice tone="error">{errorMessage(upcoming.error)}</Notice>
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-700">No upcoming appointments booked yet.</p>
        )}
      </Card>
    </>
  );
}
