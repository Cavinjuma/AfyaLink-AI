import { Link } from "react-router-dom";
import { ServiceStatus } from "../components/common/ServiceStatus";
import { Card } from "../components/common/ui";
import { useAuth } from "../context/AuthContext";

export default function Landing() {
  const { session } = useAuth();
  return (
    <main className="mx-auto max-w-2xl space-y-8 px-4 py-16">
      <header>
        <h1 className="text-3xl font-bold">AfyaLink AI</h1>
        <p className="mt-2">
          A healthcare access platform for Kenya, in early development. Today you can create a
          demonstration account and keep a profile.
        </p>
      </header>
      <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
        This is a demonstration, not a medical service. Please use made-up health information. In
        an emergency, contact emergency services or go to the nearest hospital.
      </p>
      <div className="flex flex-wrap gap-3">
        {session ? (
          <Link to="/dashboard" className="rounded-lg bg-navy px-4 py-2 text-white">
            Open dashboard
          </Link>
        ) : (
          <>
            <Link to="/register" className="rounded-lg bg-navy px-4 py-2 text-white">
              Create account
            </Link>
            <Link to="/login" className="rounded-lg border border-navy px-4 py-2">
              Sign in
            </Link>
          </>
        )}
      </div>
      <Card>
        <ServiceStatus />
      </Card>
    </main>
  );
}
