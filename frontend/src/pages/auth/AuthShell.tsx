import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { BrandLockup } from "../../components/common/BrandMark";
import { Card, Notice } from "../../components/common/ui";
import { useAuth } from "../../context/AuthContext";

type AuthShellProps = {
  title: string;
  children: ReactNode;
  modal?: boolean;
  onClose?: () => void;
};

export function AuthShell({ title, children, modal = false, onClose }: AuthShellProps) {
  const { client } = useAuth();

  useEffect(() => {
    if (!modal) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [modal, onClose]);

  const content = (
    <div className="relative w-full max-w-md space-y-5 sm:space-y-6">
      {modal && (
        <button
          type="button"
          aria-label="Close dialog"
          onClick={onClose}
          className="absolute -top-1 right-0 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-600 shadow-sm backdrop-blur-md hover:bg-slate-50 hover:text-navy"
        >
          <X size={18} aria-hidden />
        </button>
      )}
      <div className="flex flex-col items-center text-center">
        <BrandLockup to="/" />
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-navy sm:text-3xl">{title}</h1>
      </div>
      <Card className="p-5 shadow-xl shadow-navy/10 sm:p-7">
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
  );

  if (modal) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-navy/45 px-4 py-8 backdrop-blur-sm motion-safe:animate-[fade-in_180ms_ease-out]"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose?.();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="my-auto w-full max-w-md motion-safe:animate-[dialog-in_240ms_cubic-bezier(0.16,1,0.3,1)]"
        >
          {content}
        </div>
      </div>
    );
  }

  return (
    <main className="relative flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-teal-soft/70 via-surface to-surface px-4 py-10 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-teal/15 blur-3xl"
      />
      {content}
    </main>
  );
}
