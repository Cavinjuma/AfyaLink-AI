import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, Ref } from "react";

export const inputClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 focus:border-teal-dark focus:outline-2 focus:outline-teal-dark disabled:bg-slate-100";

export function Field({
  label,
  error,
  ref,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  ref?: Ref<HTMLInputElement>;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input ref={ref} className={inputClass} aria-invalid={!!error} {...props} />
      {error && <span className="mt-1 block text-red-700">{error}</span>}
    </label>
  );
}

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className="rounded-lg bg-navy px-4 py-2 font-medium text-white hover:bg-navy/90 disabled:opacity-60"
    />
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <section className="rounded-xl bg-white p-6 shadow-sm">{children}</section>;
}

export function Notice({ tone, children }: { tone: "error" | "success"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-lg px-3 py-2 text-sm ${
        tone === "error" ? "bg-red-50 text-red-800" : "bg-teal/10 text-teal-dark"
      }`}
    >
      {children}
    </p>
  );
}

export const Loading = () => <p role="status">Loading…</p>;
