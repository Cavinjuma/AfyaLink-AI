import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Button,
  Card,
  Loading,
  Notice,
  SecondaryButton,
  inputClass,
} from "../../components/common/ui";
import { SafetyBanner } from "../../components/health-assessment/SafetyBanner";
import { StructuredSummary } from "../../components/health-assessment/StructuredSummary";
import {
  completeAssessment,
  continueAssessment,
  errorMessage,
  fetchAssessment,
  retryAssessment,
  type AssessmentSession,
} from "../../services/api";

export default function AssessmentDetail() {
  const { id } = useParams<{ id: string }>();
  const queries = useQueryClient();
  const [message, setMessage] = useState("");

  const sessionQuery = useQuery({
    queryKey: ["assessment", id],
    queryFn: () => fetchAssessment(id!),
    enabled: Boolean(id),
  });

  const onUpdate = (next: AssessmentSession) => {
    queries.setQueryData(["assessment", id], next);
    queries.invalidateQueries({ queryKey: ["assessments"] });
    setMessage("");
  };

  const reply = useMutation({
    mutationFn: (text: string) => continueAssessment(id!, text),
    onSuccess: onUpdate,
  });

  const retry = useMutation({
    mutationFn: () => retryAssessment(id!),
    onSuccess: onUpdate,
  });

  const complete = useMutation({
    mutationFn: () => completeAssessment(id!),
    onSuccess: onUpdate,
  });

  if (sessionQuery.isPending) return <Loading />;
  if (sessionQuery.isError) {
    return (
      <>
        <Notice tone="error">{errorMessage(sessionQuery.error)}</Notice>
        <Link to="/assessments" className="text-sm text-teal-dark underline">
          Back to history
        </Link>
      </>
    );
  }

  const session = sessionQuery.data;
  const lastIsPatient =
    session.messages.length > 0 &&
    session.messages[session.messages.length - 1].sender === "patient";
  const busy = reply.isPending || retry.isPending || complete.isPending;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/assessments"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-dark underline"
        >
          <ArrowLeft size={16} aria-hidden /> Back to history
        </Link>
        <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase text-navy shadow-sm">
          {session.status}
        </span>
      </div>

      <h1 className="text-2xl font-bold text-navy">Assessment details</h1>
      <p className="text-xs text-slate-600">
        Started: {new Date(session.created_at).toLocaleString()}
        {session.completed_at
          ? ` · Completed: ${new Date(session.completed_at).toLocaleString()}`
          : ""}
      </p>

      {session.result && <SafetyBanner result={session.result} />}
      {session.result && <StructuredSummary result={session.result} />}

      <Card>
        <h2 className="mb-3 font-semibold text-navy">Conversation</h2>
        <div className="space-y-3">
          {session.messages.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl p-3.5 ${
                item.sender === "patient" ? "ml-6 bg-slate-100" : "mr-6 bg-teal/10"
              }`}
            >
              <p className="text-xs font-semibold text-navy">
                {item.sender === "patient" ? "You" : "AfyaLink AI"}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm">{item.content}</p>
            </div>
          ))}
        </div>

        {session.status !== "completed" && !session.completed_at && lastIsPatient && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
            <p>Your latest message has not been processed yet.</p>
            {retry.isError && (
              <div className="mt-2">
                <Notice tone="error">{errorMessage(retry.error)}</Notice>
              </div>
            )}
            <SecondaryButton
              type="button"
              disabled={busy}
              onClick={() => retry.mutate()}
              className="mt-2 inline-flex items-center gap-1.5 text-xs"
            >
              <RefreshCw size={14} aria-hidden />
              {retry.isPending ? "Retrying…" : "Retry processing"}
            </SecondaryButton>
          </div>
        )}

        {session.status === "active" && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              reply.mutate(message);
            }}
            className="mt-5 space-y-3 border-t border-slate-100 pt-4"
          >
            <label className="block text-sm font-medium">
              Continue this assessment
              <textarea
                required
                maxLength={4000}
                rows={3}
                className={inputClass}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
            </label>
            {reply.isError && <Notice tone="error">{errorMessage(reply.error)}</Notice>}
            {complete.isError && <Notice tone="error">{errorMessage(complete.error)}</Notice>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={!message.trim() || busy}>
                {reply.isPending ? "Sending…" : "Send reply"}
              </Button>
              <SecondaryButton type="button" disabled={busy} onClick={() => complete.mutate()}>
                {complete.isPending ? "Completing…" : "Complete assessment"}
              </SecondaryButton>
            </div>
          </form>
        )}
      </Card>
    </>
  );
}
