import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Stethoscope,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { errorMessage, fetchMe } from "../../services/api";
import { BrandLockup } from "../common/BrandMark";
import { Button, Loading, Notice } from "../common/ui";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-[42px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
    isActive
      ? "bg-navy text-white shadow-xs"
      : "text-slate-700 hover:bg-teal-soft/70 hover:text-navy"
  }`;

const PATIENT_ONLY_PREFIXES = [
  "/dashboard",
  "/profile",
  "/assessment",
  "/assessments",
  "/appointments",
];

function NavItems({ role, onNavigate }: { role: string | undefined; onNavigate?: () => void }) {
  return (
    <div className="space-y-1">
      {role === "patient" && (
        <>
          <NavLink to="/dashboard" className={linkClass} onClick={onNavigate}>
            <LayoutDashboard size={18} aria-hidden /> Dashboard
          </NavLink>
          <NavLink to="/assessment" className={linkClass} onClick={onNavigate}>
            <Stethoscope size={18} aria-hidden /> Health assessment
          </NavLink>
          <NavLink to="/assessments" className={linkClass} onClick={onNavigate}>
            <History size={18} aria-hidden /> Assessment history
          </NavLink>
          <NavLink to="/providers" className={linkClass} onClick={onNavigate}>
            <UsersRound size={18} aria-hidden /> Find providers
          </NavLink>
          <NavLink to="/appointments" className={linkClass} onClick={onNavigate}>
            <CalendarDays size={18} aria-hidden /> Appointments
          </NavLink>
          <NavLink to="/profile" className={linkClass} onClick={onNavigate}>
            <UserRound size={18} aria-hidden /> Profile
          </NavLink>
        </>
      )}
      {role === "provider" && (
        <>
          <NavLink to="/provider" className={linkClass} onClick={onNavigate}>
            <Stethoscope size={18} aria-hidden /> Provider portal
          </NavLink>
          <NavLink to="/providers" className={linkClass} onClick={onNavigate}>
            <UsersRound size={18} aria-hidden /> Directory
          </NavLink>
        </>
      )}
      {role === "admin" && (
        <>
          <NavLink to="/admin" className={linkClass} onClick={onNavigate}>
            <ShieldCheck size={18} aria-hidden /> Verification
          </NavLink>
          <NavLink to="/providers" className={linkClass} onClick={onNavigate}>
            <UsersRound size={18} aria-hidden /> Directory
          </NavLink>
        </>
      )}
    </div>
  );
}

export function AppLayout() {
  const { client } = useAuth();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const me = useQuery({ queryKey: ["me"], queryFn: fetchMe });
  const signOut = () => client?.auth.signOut({ scope: "local" });

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const role = me.data?.role;
  const path = location.pathname;
  const blocked =
    (role === "provider" &&
      (path.startsWith("/admin") || PATIENT_ONLY_PREFIXES.some((p) => path.startsWith(p)))) ||
    (role === "admin" &&
      (path === "/provider" || PATIENT_ONLY_PREFIXES.some((p) => path.startsWith(p)))) ||
    (role === "patient" && (path === "/provider" || path.startsWith("/admin")));

  const roleBadge = role ? (
    <span className="inline-flex rounded-full bg-teal-soft px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-teal-dark">
      {role}
    </span>
  ) : null;

  return (
    <div className="min-h-screen bg-surface md:flex">
      {/* Mobile sticky top header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-md md:hidden">
        <BrandLockup to={role === "provider" ? "/provider" : role === "admin" ? "/admin" : "/dashboard"} />
        <button
          type="button"
          aria-label={drawerOpen ? "Close menu" : "Open menu"}
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen((v) => !v)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-navy hover:bg-slate-50"
        >
          {drawerOpen ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
        </button>
      </header>

      {/* Mobile slide-over drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            aria-label="Close navigation overlay"
            className="absolute inset-0 bg-navy/30 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <nav
            aria-label="Mobile"
            className="relative flex h-full w-72 max-w-[82vw] flex-col justify-between bg-white p-5 safe-area-bottom shadow-xl"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <BrandLockup to="/" />
                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setDrawerOpen(false)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                >
                  <X size={18} aria-hidden />
                </button>
              </div>
              {roleBadge && <div>{roleBadge}</div>}
              <NavItems role={role} onNavigate={() => setDrawerOpen(false)} />
            </div>
            <div className="border-t border-slate-200 pt-4">
              {me.data?.full_name && (
                <p className="mb-2 truncate px-1 text-xs font-medium text-slate-600">
                  {me.data.full_name}
                </p>
              )}
              <button
                type="button"
                onClick={signOut}
                className="flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-red-50 hover:text-red-800"
              >
                <LogOut size={18} aria-hidden /> Sign out
              </button>
            </div>
          </nav>
        </div>
      )}

      {/* Desktop sticky sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-72 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-slate-200/80 md:bg-white md:p-5">
        <div className="space-y-6">
          <div className="px-1">
            <BrandLockup to={role === "provider" ? "/provider" : role === "admin" ? "/admin" : "/dashboard"} />
          </div>
          <nav aria-label="Main">
            <NavItems role={role} />
          </nav>
        </div>

        <div className="space-y-3 border-t border-slate-200/80 pt-4">
          {me.data && (
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="truncate text-xs font-semibold text-navy">
                {me.data.full_name ?? "Signed in"}
              </span>
              {roleBadge}
            </div>
          )}
          <button
            type="button"
            onClick={signOut}
            className="flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-red-50 hover:text-red-800"
          >
            <LogOut size={18} aria-hidden /> Sign out
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 md:px-8 md:py-8">
        {me.isPending ? (
          <Loading />
        ) : me.isError ? (
          <div className="space-y-3">
            <Notice tone="error">{errorMessage(me.error)}</Notice>
            <Button type="button" onClick={() => me.refetch()}>
              Try again
            </Button>
          </div>
        ) : blocked ? (
          <Notice tone="error">This screen is not available for {role} accounts.</Notice>
        ) : (
          <Outlet />
        )}
      </main>
    </div>
  );
}
