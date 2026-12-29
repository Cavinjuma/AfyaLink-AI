import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, Loading, Notice, SecondaryButton } from "../../components/common/ui";
import { errorMessage, fetchAssessments, type SafetyLevel } from "../../services/api";

const PAGE_SIZE = 10;

const SAFETY_BADGE: Record<SafetyLevel, string> = {
  emergency: "bg-red-100 text-red-900",
  urgent: "bg-orange-100 text-orange-900",
  needs_review: "bg-amber-100 text-amber-900",
  routine: "bg-sky-100 text-sky-900",
};

export default function AssessmentHistory() {
  const [offset, setOffset] = useState(0);
  const query = useQuery({
    queryKey: ["assessments", PAGE_SIZE, offset],
    queryFn: () => fetchAssessments(PAGE_SIZE, offset),
  });

  if (query.isPending) return <Loading />;
  if (query.isError) {
    return (
      <>
        <Notice tone="error">{errorMessage(query.error)}</Notice>
        <Button onClick={() => query.refetch()}>Try again</Button>
      </>
    );
  }

  const { items, total } = query.data;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy">Assessment history</h1>
          <p className="text-sm text-slate-600">
            {total} {total === 1 ? "session" : "sessions"} stored in your account.
          </p>
        </div>
        <Link
          to="/assessment"
          className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy/90"
        >
          <Plus size={16} aria-hidden /> New assessment
        </Link>
      </div>

      {items.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-600">You have not started any health assessments yet.</p>
          <Link to="/assessment" className="mt-3 inline-block text-sm font-medium text-teal-dark underline">
            Start your first assessment
          </Link>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-navy">
                      {item.status}
                    </span>
                    {item.safety_level && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${SAFETY_BADGE[item.safety_level]}`}
                      >
                        {item.safety_level.replace("_", " ")}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-800">
                    {item.symptoms.length > 0
                      ? item.symptoms.join(", ")
                      : "Pending structured summary"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {new Date(item.created_at).toLocaleString()} · {item.message_count}{" "}
                    {item.message_count === 1 ? "message" : "messages"}
                  </p>
                </div>
                <Link
                  to={`/assessments/${item.id}`}
                  className="text-sm font-medium text-teal-dark underline"
                >
                  View details
                </Link>
              </div>
            </Card>
          ))}

          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between pt-2 text-sm">
              <SecondaryButton
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
              >
                Previous
              </SecondaryButton>
              <span className="text-slate-600">
                Showing {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}
              </span>
              <SecondaryButton
                type="button"
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
              >
                Next
              </SecondaryButton>
            </div>
          )}
        </div>
      )}
    </>
  );
}
