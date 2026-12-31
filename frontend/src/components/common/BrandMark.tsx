import { Link } from "react-router-dom";

export function BrandMark({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const height = size === "lg" ? "h-14 sm:h-20" : size === "sm" ? "h-8" : "h-10";

  return (
    <img
      src="/afyalink-logo.png"
      alt="Afyalink"
      className={`${height} w-auto max-w-full object-contain`}
      draggable={false}
    />
  );
}

export function BrandLockup({ to = "/" }: { to?: string }) {
  return (
    <Link
      to={to}
      className="inline-flex max-w-full items-center text-navy hover:opacity-90"
      aria-label="Afyalink home"
    >
      <BrandMark size="sm" />
    </Link>
  );
}
