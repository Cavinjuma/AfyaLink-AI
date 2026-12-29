import type { AssessmentResult } from "../../services/api";

function ListRow({ label, items }: { label: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 flex flex-wrap gap-1.5">
        {items.map((item) => (
          <span key={item} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-800">
            {item}
          </span>
        ))}
      </dd>
    </div>
  );
}

export function StructuredSummary({ result }: { result: AssessmentResult }) {
  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-navy">Structured assessment summary</h3>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200">
          Completeness: {result.assessment_completeness}
        </span>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Duration</dt>
          <dd className="mt-0.5 text-slate-900">{result.duration ?? "Not reported"}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Reported severity (1–10)
          </dt>
          <dd className="mt-0.5 text-slate-900">
            {result.severity !== null ? `${result.severity} / 10` : "Not reported"}
          </dd>
        </div>
        <ListRow label="Primary symptoms" items={result.symptoms} />
        <ListRow label="Associated symptoms" items={result.associated_symptoms} />
        <ListRow label="Patient context" items={result.patient_context} />
        <ListRow label="Red flags noted" items={result.red_flags} />
        <ListRow label="Still missing" items={result.missing_information} />
      </dl>

      {result.model_name && (
        <p className="border-t border-slate-200 pt-2 text-xs text-slate-500">
          Source: {result.model_name}
          {result.prompt_version ? ` · Prompt: ${result.prompt_version}` : ""}
        </p>
      )}
    </div>
  );
}
