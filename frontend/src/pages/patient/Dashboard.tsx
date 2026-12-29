import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button, Card, Loading, Notice } from "../../components/common/ui";
import { errorMessage, fetchProfile } from "../../services/api";

export default function Dashboard() {
  const profile = useQuery({ queryKey: ["profile"], queryFn: fetchProfile });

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
      <h1 className="text-2xl font-bold">Hello{p.full_name ? `, ${p.full_name}` : ""}</h1>
      <Card>
        <h2 className="font-semibold">Your profile</h2>
        <p className="mt-2">
          {missing.length ? `Still to add: ${missing.join(", ")}.` : "Your basic details are complete."}
        </p>
        <Link to="/profile" className="mt-3 inline-block text-teal-dark underline">
          {missing.length ? "Complete your profile" : "Edit your profile"}
        </Link>
      </Card>
      <Card>
        <h2 className="font-semibold">Health assessment</h2>
        <p className="mt-2">Start a consent-based preliminary symptom assessment.</p>
        <Link to="/assessment" className="mt-3 inline-block text-teal-dark underline">
          Open health assessment
        </Link>
      </Card>
      <Card>
        <h2 className="font-semibold">Coming later</h2>
        <p className="mt-2">Finding providers, appointments and notifications are not available yet.</p>
      </Card>
    </>
  );
}
