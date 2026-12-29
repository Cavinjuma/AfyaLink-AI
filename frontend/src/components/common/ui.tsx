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
      className={`rounded-lg bg-navy px-4 py-2 font-medium text-white hover:bg-navy/90 disabled:opacity-60 ${props.className ?? ""}`}
    />
  );
}

export function SecondaryButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`rounded-lg border border-navy bg-white px-4 py-2 font-medium text-navy hover:bg-slate-50 disabled:opacity-60 ${props.className ?? ""}`}
    />
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl bg-white p-6 shadow-sm ${className}`}>{children}</section>;
}

const noticeStyles = {
  error: "bg-red-50 text-red-900 border border-red-200",
  warning: "bg-amber-50 text-amber-900 border border-amber-200",
  info: "bg-sky-50 text-sky-900 border border-sky-200",
  success: "bg-teal/10 text-teal-dark border border-teal/20",
};

export function Notice({
  tone,
  children,
}: {
  tone: "error" | "success" | "warning" | "info";
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "error" || tone === "warning" ? "alert" : "status"}
      className={`rounded-lg px-3 py-2 text-sm ${noticeStyles[tone]}`}
    >
      {children}
    </div>
  );
}

export const Loading = () => <p role="status">Loading…</p>;
