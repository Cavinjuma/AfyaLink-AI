import { ArrowRight, Globe2, Heart, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { BrandMark } from "../components/common/BrandMark";
import { ServiceStatus } from "../components/common/ServiceStatus";
import { Card } from "../components/common/ui";
import { useAuth } from "../context/AuthContext";

const HIGHLIGHTS = [
  {
    title: "Private by design",
    body: "Consent-first health records with strict role and row-level access controls.",
    icon: ShieldCheck,
  },
  {
    title: "Built for Kenya",
    body: "KES pricing, county-aware discovery, and 999 / 112 emergency escalations.",
    icon: Globe2,
  },
  {
    title: "Clear & supportive",
    body: "Plain-language guidance that supports — never replaces — qualified clinicians.",
    icon: Heart,
  },
];

export default function Landing() {
  const { session } = useAuth();

  return (
    <main className="relative min-h-[100dvh] overflow-hidden bg-gradient-to-b from-teal-soft/80 via-surface to-surface">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -right-28 h-80 w-80 rounded-full bg-teal/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-28 h-80 w-80 rounded-full bg-navy/10 blur-3xl"
      />

      <div className="relative mx-auto flex min-h-[100dvh] max-w-5xl flex-col justify-center gap-8 px-4 py-10 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-16">
        <div className="flex justify-center sm:absolute sm:top-8 sm:left-6 sm:justify-start">
          <BrandMark size="sm" />
          <span className="ml-2.5 self-center text-base font-bold tracking-tight text-navy">
            AfyaLink <span className="text-teal-dark">AI</span>
          </span>
        </div>

        <header className="text-center">
          <div className="mx-auto mb-5 hidden justify-center sm:flex">
            <BrandMark size="lg" />
          </div>

          <span className="inline-flex items-center gap-2 rounded-full border border-teal/25 bg-white/80 px-3.5 py-1 text-xs font-semibold text-teal-dark shadow-xs backdrop-blur-xs">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal" aria-hidden="true" />
            Early development · Kenya
          </span>

          <h1 className="mt-4 text-[clamp(2.25rem,8vw,3.5rem)] font-extrabold leading-[1.05] tracking-tight text-navy">
            AfyaLink <span className="text-teal-dark">AI</span>
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Understand your symptoms, discover verified healthcare professionals, compare
            consultation fees, and manage appointments — all in one calm, mobile-friendly place.
          </p>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            {session ? (
              <Link
                to="/dashboard"
                className="group inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-navy px-7 py-3 text-sm font-semibold text-white shadow-md shadow-navy/20 hover:bg-navy-dark"
              >
                Open dashboard
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            ) : (
              <>
                <Link
                  to="/register"
                  className="group inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal to-teal-dark px-7 py-3 text-sm font-semibold text-white shadow-md shadow-teal/25 hover:opacity-95"
                >
                  Create account
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-7 py-3 text-sm font-semibold text-navy shadow-xs hover:border-navy/40 hover:bg-slate-50"
                >
                  Sign in
                </Link>
              </>
            )}
          </div>
        </header>

        <ul className="grid gap-3 sm:grid-cols-3 sm:gap-4">
          {HIGHLIGHTS.map(({ title, body, icon: Icon }) => (
            <li
              key={title}
              className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-center shadow-sm backdrop-blur-xs sm:p-5 sm:text-left"
            >
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-teal-soft text-teal-dark sm:mx-0">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-semibold text-navy">{title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{body}</p>
            </li>
          ))}
        </ul>

        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <ServiceStatus />
          </Card>

          <p className="text-center text-xs leading-relaxed text-slate-500">
            Demonstration MVP — not a medical diagnosis or treatment service. Use non-identifying
            test data only. In an emergency in Kenya, call <strong>999</strong> or{" "}
            <strong>112</strong> immediately.
          </p>
        </div>
      </div>
    </main>
  );
}
