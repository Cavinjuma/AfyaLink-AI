import { AlertTriangle, Info, ShieldAlert } from "lucide-react";
import type { AssessmentResult, SafetyLevel } from "../../services/api";

const CONFIG: Record<
  SafetyLevel,
  { title: string; className: string; icon: typeof AlertTriangle; role: "alert" | "status" }
> = {
  emergency: {
    title: "Emergency warning detected",
    className: "border-red-300 bg-red-50 text-red-950",
    icon: ShieldAlert,
    role: "alert",
  },
  urgent: {
    title: "Urgent review recommended",
    className: "border-orange-300 bg-orange-50 text-orange-950",
    icon: AlertTriangle,
    role: "alert",
  },
  needs_review: {
    title: "Clinician review recommended",
    className: "border-amber-300 bg-amber-50 text-amber-950",
    icon: AlertTriangle,
    role: "alert",
  },
  routine: {
    title: "No configured warning rule matched",
    className: "border-sky-200 bg-sky-50 text-sky-950",
    icon: Info,
    role: "status",
  },
};

export function SafetyBanner({ result }: { result: AssessmentResult }) {
  const cfg = CONFIG[result.safety_level];
  const Icon = cfg.icon;
  const fallbackInstruction =
    result.safety_level === "routine"
      ? "No configured warning rule matched. This does NOT mean you are safe or rule out a serious condition. Consult a qualified healthcare professional for diagnosis or if symptoms worsen."
      : "Seek prompt evaluation by a qualified healthcare professional. In Kenya, call 999 or 112 for emergencies.";

  return (
    <div role={cfg.role} className={`rounded-xl border p-4 text-sm ${cfg.className}`}>
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 shrink-0" size={18} aria-hidden />
        <div className="space-y-1">
          <p className="font-semibold">
            {cfg.title} ({result.safety_level.replace("_", " ")})
          </p>
          <p>{result.escalation_instructions || fallbackInstruction}</p>
          {result.triggered_rules.length > 0 && (
            <p className="text-xs opacity-90">
              Matched rules: {result.triggered_rules.map((r) => `${r.label} [${r.rule_id}]`).join(", ")}
            </p>
          )}
          <p className="text-xs opacity-75">
            Rule version: {result.safety_rule_version} · Clinical review: {result.clinical_review_status}
          </p>
        </div>
      </div>
    </div>
  );
}
