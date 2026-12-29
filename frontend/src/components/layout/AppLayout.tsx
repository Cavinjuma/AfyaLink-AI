import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Stethoscope,
  UserRound,
  UsersRound,
} from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { errorMessage, fetchMe } from "../../services/api";
import { Button, Loading, Notice } from "../common/ui";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${isActive ? "bg-navy text-white" : "text-slate-700 hover:bg-slate-100"}`;

const PATIENT_ONLY_PREFIXES = ["/dashboard", "/profile", "/assessment", "/assessments", "/appointments"];

export function AppLayout() {
  const { client } = useAuth();
  const location = useLocation();
  const me = useQuery({ queryKey: ["me"], queryFn: fetchMe });
  const signOut = () => client?.auth.signOut({ scope: "local" });

  const role = me.data?.role;
  const path = location.pathname;
  const blocked =
    (role === "provider" &&
      (path.startsWith("/admin") || PATIENT_ONLY_PREFIXES.some((p) => path.startsWith(p)))) ||
    (role === "admin" &&
      (path === "/provider" || PATIENT_ONLY_PREFIXES.some((p) => path.startsWith(p)))) ||
    (role === "patient" && (path === "/provider" || path.startsWith("/admin")));

  return (
    <div className="min-h-screen md:flex">
      <nav
        aria-label="Main"
        className="flex flex-wrap items-center gap-2 bg-white p-4 shadow-sm md:w-60 md:flex-col md:items-stretch"
      >
        <span className="mr-auto text-lg font-bold text-navy md:mb-4 md:mr-0">AfyaLink AI</span>
        {role === "patient" && (
          <>
            <NavLink to="/dashboard" className={linkClass}>
              <LayoutDashboard size={18} aria-hidden /> Dashboard
            </NavLink>
            <NavLink to="/assessment" className={linkClass}>
              <Stethoscope size={18} aria-hidden /> Health assessment
            </NavLink>
            <NavLink to="/providers" className={linkClass}>
              <UsersRound size={18} aria-hidden /> Find providers
            </NavLink>
            <NavLink to="/appointments" className={linkClass}>
              <CalendarDays size={18} aria-hidden /> Appointments
            </NavLink>
            <NavLink to="/profile" className={linkClass}>
              <UserRound size={18} aria-hidden /> Profile
            </NavLink>
          </>
        )}
        {role === "provider" && (
          <>
            <NavLink to="/provider" className={linkClass}>
              <Stethoscope size={18} aria-hidden /> Provider portal
            </NavLink>
            <NavLink to="/providers" className={linkClass}>
              <UsersRound size={18} aria-hidden /> Directory
            </NavLink>
          </>
        )}
        {role === "admin" && (
          <>
            <NavLink to="/admin" className={linkClass}>
              <ShieldCheck size={18} aria-hidden /> Verification
            </NavLink>
            <NavLink to="/providers" className={linkClass}>
              <UsersRound size={18} aria-hidden /> Directory
            </NavLink>
          </>
        )}
        <button
          type="button"
          onClick={signOut}
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          <LogOut size={18} aria-hidden /> Sign out
        </button>
      </nav>
      <main className="mx-auto w-full max-w-4xl space-y-6 p-4 md:p-8">
        {me.isPending ? (
          <Loading />
        ) : me.isError ? (
          <>
            <Notice tone="error">{errorMessage(me.error)}</Notice>
            <Button onClick={() => me.refetch()}>Try again</Button>
          </>
        ) : blocked ? (
          <Notice tone="error">This screen is not available for {role} accounts.</Notice>
        ) : (
          <Outlet />
        )}
      </main>
    </div>
  );
}
