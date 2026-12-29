import type { ReactNode } from "react";
import { BrandLockup } from "../../components/common/BrandMark";
import { Card, Notice } from "../../components/common/ui";
import { useAuth } from "../../context/AuthContext";

export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  const { client } = useAuth();
  return (
    <main className="relative flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-teal-soft/70 via-surface to-surface px-4 py-10 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-teal/15 blur-3xl"
      />
      <div className="relative w-full max-w-md space-y-5 sm:space-y-6">
        <div className="flex flex-col items-center text-center">
          <BrandLockup to="/" />
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-navy sm:text-3xl">{title}</h1>
        </div>
        <Card className="p-5 shadow-md shadow-navy/5 sm:p-7">
          {client ? (
            children
          ) : (
            <Notice tone="error">
              Sign-in is not configured. Set the Supabase variables in the frontend .env file.
            </Notice>
          )}
        </Card>
        <p className="text-center text-xs leading-relaxed text-slate-500">
          Not a medical service. For emergencies in Kenya, call <strong>999</strong> or{" "}
          <strong>112</strong>.
        </p>
      </div>
    </main>
  );
}
