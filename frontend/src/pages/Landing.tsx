import {
  ArrowRight,
  CheckCircle2,
  CircleHelp,
  HeartPulse,
  MapPin,
  Menu,
  ShieldCheck,
  Sparkles,
  UsersRound,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BrandMark } from "../components/common/BrandMark";
import { ServiceStatus } from "../components/common/ServiceStatus";
import { Card } from "../components/common/ui";
import { useAuth } from "../context/AuthContext";
import Login from "./auth/Login";
import Register from "./auth/Register";

const JOURNEY = [
  {
    number: "01",
    title: "Tell us how you feel",
    body: "Use plain language to describe your symptoms. Afyalink organizes the details and highlights what deserves urgent attention.",
    icon: CircleHelp,
  },
  {
    number: "02",
    title: "Understand your next step",
    body: "Receive supportive, plain-language guidance designed to inform the conversation — never replace a qualified clinician.",
    icon: Sparkles,
  },
  {
    number: "03",
    title: "Connect with care",
    body: "Find verified healthcare professionals, compare consultation fees, and choose the care method that works for you.",
    icon: UsersRound,
  },
];

const TRUST_POINTS = [
  "Consent-first health information",
  "Role-based access and protected records",
  "Kenyan emergency escalation guidance",
  "Clear fees before you book",
];

export default function Landing() {
  const { session } = useAuth();
  const [authDialog, setAuthDialog] = useState<"login" | "register" | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [mobileMenuOpen]);

  const openRegister = () => setAuthDialog("register");
  const openLogin = () => setAuthDialog("login");

  return (
    <main className="min-h-screen overflow-hidden bg-[#f8f6ef] text-navy">
      <header className="relative z-30 border-b border-navy/10 bg-[#f8f6ef]/95 backdrop-blur-md">
        <nav
          aria-label="Primary"
          className="mx-auto flex min-h-[76px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8"
        >
          <Link to="/" aria-label="Afyalink home">
            <BrandMark size="sm" />
          </Link>

          <div className="hidden items-center gap-8 md:flex">
            <a href="#solution" className="text-sm font-medium text-navy/70 hover:text-navy">
              The solution
            </a>
            <a href="#how-it-works" className="text-sm font-medium text-navy/70 hover:text-navy">
              How it works
            </a>
            <a href="#safety" className="text-sm font-medium text-navy/70 hover:text-navy">
              Safety & trust
            </a>
          </div>

          <div className="hidden items-center gap-3 md:flex">
            {session ? (
              <Link
                to="/dashboard"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-navy px-5 text-sm font-semibold text-white"
              >
                Open dashboard <ArrowRight size={16} aria-hidden />
              </Link>
            ) : (
              <>
                <button type="button" onClick={openLogin} className="px-3 py-2 text-sm font-semibold">
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={openRegister}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-teal px-5 text-sm font-semibold text-white shadow-md shadow-teal/20 hover:bg-teal-dark"
                >
                  Create account <ArrowRight size={16} aria-hidden />
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-navy/15 md:hidden"
          >
            {mobileMenuOpen ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
          </button>
        </nav>

        {mobileMenuOpen && (
          <div className="border-t border-navy/10 bg-[#f8f6ef] px-4 py-5 md:hidden">
            <div className="mx-auto flex max-w-7xl flex-col gap-4">
              <a href="#solution" onClick={() => setMobileMenuOpen(false)}>
                The solution
              </a>
              <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>
                How it works
              </a>
              <a href="#safety" onClick={() => setMobileMenuOpen(false)}>
                Safety & trust
              </a>
              {!session && (
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openLogin();
                    }}
                    className="min-h-11 rounded-full border border-navy/20"
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openRegister();
                    }}
                    className="min-h-11 rounded-full bg-teal text-sm font-semibold text-white"
                  >
                    Create account
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <section className="relative overflow-hidden bg-green-200 to-green-100 via-green-200 bg-gradient-to-b py-20 sm:py-28">
        <div
          aria-hidden
          className="absolute inset-0 opacity-50"
        />
        <div className="relative mx-auto grid min-h-[680px] max-w-7xl lg:grid-cols-[1.02fr_.98fr]">
          <div className="flex items-center px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
            <div className="max-w-2xl">
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-teal/25 bg-white/80 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-teal-dark">
                <MapPin size={14} aria-hidden />
                Your health, your context
              </div>
              <h1 className="text-[clamp(3rem,7vw,5.9rem)] font-extrabold leading-[0.92] tracking-[-0.055em] text-navy">
                Better health starts with{" "}
                <span className="relative inline-block text-teal-dark">
                  clarity.
                  <svg
                    viewBox="0 0 280 18"
                    className="absolute -bottom-3 left-0 h-3 w-full text-[#d8a35d]"
                    aria-hidden
                  >
                    <path
                      d="M3 13C74 2 180 3 277 10"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="7"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>
              <p className="mt-8 max-w-xl text-lg leading-relaxed text-slate-600 sm:text-xl">
                Afyalink brings symptom understanding, trusted provider discovery, transparent
                fees, and appointment management into one calm digital experience — because every
                Kenyan deserves a clear path to care.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                {session ? (
                  <Link
                    to="/dashboard"
                    className="inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-navy px-7 text-sm font-semibold text-white shadow-lg"
                  >
                    Open dashboard <ArrowRight size={18} aria-hidden />
                  </Link>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={openRegister}
                      className="inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-teal px-7 text-sm font-semibold text-white shadow-lg shadow-teal/25 hover:bg-teal-dark"
                    >
                      Start with Afyalink <ArrowRight size={18} aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={openLogin}
                      className="inline-flex min-h-14 items-center justify-center rounded-full border border-navy/20 bg-white px-7 text-sm font-semibold text-navy"
                    >
                      I already have an account
                    </button>
                  </>
                )}
              </div>
              <p className="mt-5 flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck size={15} aria-hidden />
                Supportive guidance only — not a diagnosis or replacement for clinical care.
              </p>
            </div>
          </div>

          <div className="relative min-h-[520px] overflow-hidden lg:min-h-full">
            <img
              src="https://africanewsherald.com/wp-content/uploads/2025/01/image_d81089e2fed9469c41043991cbeb6426-scaled-860x480.jpg"
              alt="A Kenyan healthcare professional using a phone"
              className="absolute inset-0 h-full w-full object-contain"
              fetchPriority="high"
            />
            <div className="absolute bg-green-200 to-green-100 via-green-200 bg-gradient-to-b py-20 sm:py-28" />
            <div className="absolute right-5 bottom-5 left-5 rounded-2xl border border-white/20 bg-navy/80 p-5 text-white backdrop-blur-md sm:right-8 sm:bottom-8 sm:left-8">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#d8a35d] text-navy">
                  <HeartPulse size={20} aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-semibold">Care should not feel like a maze.</p>
                  <p className="mt-1 text-sm leading-relaxed text-white/75">
                    From the first symptom to the right appointment, Afyalink keeps the next step
                    understandable.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="solution" className="from *:bg-green-200 to-green-300 relative bg-gradient-to-b py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-[.82fr_1.18fr] lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-dark">
                Why Afyalink
              </p>
              <h2 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
                Healthcare access becomes human when the path is clear.
              </h2>
              <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg">
                Across Kenya, people may face uncertainty, fragmented information, unclear costs,
                and difficult journeys to the right clinician. Afyalink brings those moments
                together in a practical, respectful digital experience.
              </p>
              <div className="mt-8 grid grid-cols-2 gap-4">
                <div className="rounded-2xl bg-teal-soft p-5">
                  <p className="text-2xl font-extrabold text-teal-dark">One</p>
                  <p className="mt-1 text-sm text-slate-600">guided journey from concern to care</p>
                </div>
                <div className="rounded-2xl bg-[#f6ead7] p-5">
                  <p className="text-2xl font-extrabold text-[#8c5d1d]">Kenya</p>
                  <p className="mt-1 text-sm text-slate-600">local context, fees, and emergency cues</p>
                </div>
              </div>
            </div>

            <div className="relative">
              <img
                src="/afyalink-patient.jpg"
                alt="A confident Kenyan woman representing patient-centered care"
                className="h-[520px] w-full rounded-[2rem] object-cover shadow-2xl shadow-navy/15"
                loading="lazy"
              />
              <div className="absolute -bottom-6 -left-3 max-w-xs rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:left-8">
                <p className="text-sm font-semibold text-navy">Designed around real decisions</p>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  What should I do now? Who can help? What will it cost? How do I book?
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="relative bg-green-300 py-20 sm:py-28">
        <div
          aria-hidden
          className="absolute inset-0 opacity-50"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, rgba(18,59,93,.12) 1px, transparent 0)",
            backgroundSize: "24px 24px",
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-dark">
              A simple path to care
            </p>
            <h2 className="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">
              From concern to conversation in three steps.
            </h2>
          </div>
          <ol className="mt-14 grid gap-5 md:grid-cols-3">
            {JOURNEY.map(({ number, title, body, icon: Icon }) => (
              <li
                key={number}
                className="group relative rounded-[1.75rem] border border-navy/10 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
              >
                <span className="absolute top-6 right-7 text-5xl font-black text-navy/[0.06]">
                  {number}
                </span>
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-soft text-teal-dark">
                  <Icon size={22} aria-hidden />
                </span>
                <h3 className="mt-8 text-xl font-bold">{title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="safety" className="bg-green-300 py-20 text-white sm:py-28">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:items-center lg:px-8">
          <div className="relative">
            <img
              src="/afyalink-community.jpg"
              alt="A community member representing accessible digital healthcare"
              className="h-[480px] w-full rounded-[2rem] object-cover"
              loading="lazy"
            />
            <div className="absolute -right-3 bottom-6 rounded-2xl bg-[#d8a35d] p-5 text-navy shadow-xl sm:right-[-1.5rem]">
              <ShieldCheck size={26} aria-hidden />
              <p className="mt-2 text-sm font-bold">Privacy is part of the care.</p>
            </div>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#f0c17e]">
              Safety & trust
            </p>
            <h2 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Technology should support people — not pressure them.
            </h2>
            <p className="mt-5 text-base leading-relaxed text-white/70 sm:text-lg">
              Afyalink is built as a supportive platform. It makes information easier to
              understand, keeps user consent central, and encourages timely professional help when
              symptoms require it.
            </p>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2">
              {TRUST_POINTS.map((point) => (
                <li key={point} className="flex items-start gap-3 text-sm text-white/85">
                  <CheckCircle2
                    size={18}
                    className="mt-0.5 shrink-0 text-[#f0c17e]"
                    aria-hidden
                  />
                  {point}
                </li>
              ))}
            </ul>
            <div className="mt-8 rounded-2xl border border-white/15 bg-white/5 p-5">
              <p className="text-sm leading-relaxed text-white/75">
                In an emergency in Kenya, call <strong className="text-white">999</strong> or{" "}
                <strong className="text-white">112</strong> immediately. Afyalink does not diagnose,
                prescribe, or replace emergency services.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-green-200 py-20">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-navy/65">
              Your next step
            </p>
            <h2 className="mt-3 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              A clearer health journey can begin today.
            </h2>
          </div>
          {!session && (
            <button
              type="button"
              onClick={openRegister}
              className="inline-flex min-h-14 shrink-0 items-center gap-2 rounded-full bg-navy px-7 text-sm font-semibold text-white shadow-lg"
            >
              Create my account <ArrowRight size={18} aria-hidden />
            </button>
          )}
        </div>
      </section>

      <footer className="bg-[#f8f6ef]">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 border-b border-navy/10 pb-8 sm:flex-row sm:items-center sm:justify-between">
            <BrandMark size="sm" />
          </div>
          <div className="flex flex-col gap-4 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p>Afyalink MVP — supportive guidance, not clinical care.</p>
            <p>Built with ❤️ by Dev. <a href="https://jumacavinotieno.vercel.app/" target="_blank" rel="noopener noreferrer" className="text-slate-600 hover:text-navy">Juma Cavin Otieno</a></p>
            <Card className="border-0 p-0 shadow-none">
              <ServiceStatus />
            </Card>
          </div>
        </div>
      </footer>

      {authDialog === "login" && (
        <Login modal onClose={() => setAuthDialog(null)} onSwitch={() => setAuthDialog("register")} />
      )}
      {authDialog === "register" && (
        <Register
          modal
          onClose={() => setAuthDialog(null)}
          onSwitch={() => setAuthDialog("login")}
        />
      )}
    </main>
  );
}
