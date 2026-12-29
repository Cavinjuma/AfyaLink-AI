import { useQuery } from "@tanstack/react-query";
import { LayoutDashboard, LogOut, Stethoscope, UserRound } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { errorMessage, fetchMe } from "../../services/api";
import { Button, Loading, Notice } from "../common/ui";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2 rounded-lg px-3 py-2 ${isActive ? "bg-navy text-white" : "hover:bg-slate-100"}`;

export function AppLayout() {
  const { client } = useAuth();
  const me = useQuery({ queryKey: ["me"], queryFn: fetchMe });
  const signOut = () => client?.auth.signOut({ scope: "local" });

  return (
    <div className="min-h-screen md:flex">
      <nav aria-label="Main" className="flex flex-wrap items-center gap-2 bg-white p-4 shadow-sm md:w-56 md:flex-col md:items-stretch">
        <span className="mr-auto text-lg font-bold md:mb-4 md:mr-0">AfyaLink AI</span>
        <NavLink to="/dashboard" className={linkClass}>
          <LayoutDashboard size={18} aria-hidden /> Dashboard
        </NavLink>
        <NavLink to="/profile" className={linkClass}>
          <UserRound size={18} aria-hidden /> Profile
        </NavLink>
        <NavLink to="/assessment" className={linkClass}>
          <Stethoscope size={18} aria-hidden /> Health assessment
        </NavLink>
        <button type="button" onClick={signOut} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-100">
          <LogOut size={18} aria-hidden /> Sign out
        </button>
      </nav>
      <main className="mx-auto w-full max-w-3xl space-y-6 p-4 md:p-8">
        {me.isPending ? (
          <Loading />
        ) : me.isError ? (
          <>
            <Notice tone="error">{errorMessage(me.error)}</Notice>
            <Button onClick={() => me.refetch()}>Try again</Button>
          </>
        ) : me.data.role !== "patient" ? (
          <Notice tone="error">Screens for {me.data.role} accounts are not built yet.</Notice>
        ) : (
          <Outlet />
        )}
      </main>
    </div>
  );
}
