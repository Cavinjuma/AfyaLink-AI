import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, Plus, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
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
  failedSessionId,
  fetchAiConsent,
  retryAssessment,
  setAiConsent,
  startAssessment,
  type AssessmentSession,
} from "../../services/api";

export default function Assessment() {
  const queries = useQueryClient();
  const consent = useQuery({ queryKey: ["ai-consent"], queryFn: fetchAiConsent });
  const consentMutation = useMutation({
    mutationFn: setAiConsent,
    onSuccess: () => queries.invalidateQueries({ queryKey: ["ai-consent"] }),
  });

  const [session, setSession] = useState<AssessmentSession | null>(null);
  const [message, setMessage] = useState("");
  const [retrySessionId, setRetrySessionId] = useState<string | null>(null);

  const onSessionUpdated = (next: AssessmentSession) => {
    setSession(next);
    setMessage("");
    setRetrySessionId(null);
    queries.invalidateQueries({ queryKey: ["assessments"] });
  };

  const start = useMutation({
    mutationFn: startAssessment,
    onSuccess: onSessionUpdated,
    onError: (err) => {
      const sid = failedSessionId(err);
      if (sid) setRetrySessionId(sid);
    },
  });

  const continueTurn = useMutation({
    mutationFn: (text: string) => continueAssessment(session!.id, text),
    onSuccess: onSessionUpdated,
    onError: (err) => {
      const sid = failedSessionId(err);
      if (sid) setRetrySessionId(sid);
    },
  });

  const retry = useMutation({
    mutationFn: (sid: string) => retryAssessment(sid),
    onSuccess: onSessionUpdated,
  });

  const complete = useMutation({
    mutationFn: () => completeAssessment(session!.id),
    onSuccess: onSessionUpdated,
  });

  const resetToNew = () => {
    setSession(null);
    setMessage("");
    setRetrySessionId(null);
    start.reset();
    continueTurn.reset();
    retry.reset();
    complete.reset();
  };

  if (consent.isPending) return <Loading />;
  if (consent.isError) return <Notice tone="error">{errorMessage(consent.error)}</Notice>;

  const busy = start.isPending || continueTurn.isPending || retry.isPending || complete.isPending;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy">Health assessment</h1>
          <p className="text-sm text-slate-600">
            Preliminary symptom collection only. AfyaLink AI does not diagnose or prescribe.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/assessments"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-navy hover:bg-slate-50"
          >
            <History size={16} aria-hidden /> History
          </Link>
          {session && (
            <SecondaryButton type="button" onClick={resetToNew} className="inline-flex items-center gap-1.5 text-sm">
              <Plus size={16} aria-hidden /> New assessment
            </SecondaryButton>
          )}
        </div>
      </div>

      <Notice tone="warning">
        In a medical emergency in Kenya, call <strong>999</strong> or <strong>112</strong> or go to
        the nearest hospital immediately. Do not rely on this tool for urgent care.
      </Notice>

      <Card>
        <h2 className="font-semibold text-navy">AI processing consent</h2>
        <label className="mt-2 flex items-start gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="mt-1"
            checked={consent.data.granted}
            disabled={consentMutation.isPending}
            onChange={(event) => consentMutation.mutate(event.target.checked)}
          />
          <span>
            I consent to sending my symptom messages to the configured AI provider for preliminary
            structured collection. Do not enter identifying personal information. You can withdraw
            consent at any time.
          </span>
        </label>
        {consentMutation.isError && (
          <div className="mt-3">
            <Notice tone="error">{errorMessage(consentMutation.error)}</Notice>
          </div>
        )}
      </Card>

      {consent.data.granted && (
        <Card>
          {!session ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                retry.reset();
                start.mutate(message);
              }}
              className="space-y-4"
            >
              <label className="block text-sm font-medium text-slate-800">
                Describe what you are experiencing
                <textarea
                  required
                  maxLength={4000}
                  rows={5}
                  placeholder="For example: I have had a headache for three days and occasionally feel dizzy."
                  className={inputClass}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                />
              </label>

              {start.isError && (
                <Notice tone="error">
                  <p>{errorMessage(start.error)}</p>
                  {retrySessionId && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="text-xs">
                        Your message was saved safely. You can retry without re-sending it.
                      </span>
                      <SecondaryButton
                        type="button"
                        disabled={busy}
                        onClick={() => retry.mutate(retrySessionId)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-xs"
                      >
                        <RefreshCw size={14} aria-hidden />
                        {retry.isPending ? "Retrying…" : "Retry saved message"}
                      </SecondaryButton>
                    </div>
                  )}
                </Notice>
              )}
              {retry.isError && <Notice tone="error">{errorMessage(retry.error)}</Notice>}

              <Button type="submit" disabled={!message.trim() || busy}>
                {start.isPending ? "Assessing…" : "Start assessment"}
              </Button>
            </form>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-xs text-slate-600">
                <span>
                  Status: <strong className="uppercase text-navy">{session.status}</strong>
                </span>
                <Link to={`/assessments/${session.id}`} className="text-teal-dark underline">
                  Open permanent link
                </Link>
              </div>

              <div className="space-y-3" aria-label="Assessment conversation">
                {session.messages.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl p-3.5 ${
                      item.sender === "patient"
                        ? "ml-6 bg-slate-100 text-slate-900"
                        : "mr-6 bg-teal/10 text-slate-900"
                    }`}
                  >
                    <p className="text-xs font-semibold text-navy">
                      {item.sender === "patient" ? "You" : "AfyaLink AI"}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm">{item.content}</p>
                  </div>
                ))}
              </div>

              {session.result && (
                <div className="space-y-4">
                  <SafetyBanner result={session.result} />
                  <StructuredSummary result={session.result} />
                </div>
              )}

              {session.status === "active" && (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    retry.reset();
                    continueTurn.mutate(message);
                  }}
                  className="space-y-3 border-t border-slate-100 pt-4"
                >
                  <label className="block text-sm font-medium text-slate-800">
                    Add more detail or answer the follow-up question
                    <textarea
                      required
                      maxLength={4000}
                      rows={3}
                      className={inputClass}
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                    />
                  </label>
                  {continueTurn.isError && (
                    <Notice tone="error">
                      <p>{errorMessage(continueTurn.error)}</p>
                      {retrySessionId && (
                        <div className="mt-2">
                          <SecondaryButton
                            type="button"
                            disabled={busy}
                            onClick={() => retry.mutate(retrySessionId)}
                            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs"
                          >
                            <RefreshCw size={14} aria-hidden />
                            {retry.isPending ? "Retrying…" : "Retry saved message"}
                          </SecondaryButton>
                        </div>
                      )}
                    </Notice>
                  )}
                  {retry.isError && <Notice tone="error">{errorMessage(retry.error)}</Notice>}
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" disabled={!message.trim() || busy}>
                      {continueTurn.isPending ? "Checking…" : "Send reply"}
                    </Button>
                    <SecondaryButton
                      type="button"
                      disabled={busy}
                      onClick={() => complete.mutate()}
                    >
                      {complete.isPending ? "Completing…" : "Complete assessment"}
                    </SecondaryButton>
                  </div>
                </form>
              )}

              {session.status !== "active" && !session.completed_at && session.status === "escalated" && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <p className="text-sm text-slate-700">
                    This session was escalated by automated safety rules. Follow the instructions above.
                  </p>
                  <SecondaryButton type="button" disabled={busy} onClick={() => complete.mutate()}>
                    {complete.isPending ? "Closing…" : "Acknowledge & close"}
                  </SecondaryButton>
                </div>
              )}

              {complete.isError && <Notice tone="error">{errorMessage(complete.error)}</Notice>}
            </div>
          )}
        </Card>
      )}
    </>
  );
}
