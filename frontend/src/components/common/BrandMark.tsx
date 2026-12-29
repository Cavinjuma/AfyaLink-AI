import { Link } from "react-router-dom";

export function BrandMark({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const box =
    size === "lg"
      ? "h-16 w-16 rounded-2xl shadow-lg shadow-teal/25"
      : size === "sm"
        ? "h-8 w-8 rounded-lg shadow-sm"
        : "h-10 w-10 rounded-xl shadow-md shadow-teal/20";
  const icon = size === "lg" ? "h-8 w-8" : size === "sm" ? "h-4 w-4" : "h-5 w-5";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-teal to-teal-dark text-white ${box}`}
      aria-hidden="true"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={icon}
      >
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        <path d="M12 5v14" />
        <path d="M5 12h14" />
      </svg>
    </span>
  );
}

export function BrandLockup({ to = "/" }: { to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 text-navy hover:opacity-90">
      <BrandMark size="sm" />
      <span className="text-lg font-bold tracking-tight">
        AfyaLink <span className="text-teal-dark">AI</span>
      </span>
    </Link>
  );
}
