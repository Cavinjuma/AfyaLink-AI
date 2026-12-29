import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Card, Loading, Notice, inputClass } from "../../components/common/ui";
import {
  continueAssessment,
  errorMessage,
  setAiConsent,
  startAssessment,
  type AssessmentSession,
} from "../../services/api";
import { api } from "../../services/api";

export default function Assessment() {
  const queries = useQueryClient();
  const consent = useQuery({
    queryKey: ["ai-consent"],
    queryFn: async () => {
      const { data } = await api.get("/patients/me/ai-consents");
      return data as { granted: boolean };
    },
  });
  const consentMutation = useMutation({
    mutationFn: setAiConsent,
    onSuccess: () => queries.invalidateQueries({ queryKey: ["ai-consent"] }),
  });
  const [session, setSession] = useState<AssessmentSession | null>(null);
  const [message, setMessage] = useState("");

  const start = useMutation({
    mutationFn: startAssessment,
    onSuccess: (next) => {
      setSession(next);
      setMessage("");
    },
  });
  const continueTurn = useMutation({
    mutationFn: (text: string) => continueAssessment(session!.id, text),
    onSuccess: (next) => {
      setSession(next);
      setMessage("");
    },
  });

  if (consent.isPending) return <Loading />;
  if (consent.isError) return <Notice tone="error">{errorMessage(consent.error)}</Notice>;

  return (
    <>
      <h1 className="text-2xl font-bold">Health assessment</h1>
      <p className="text-sm">
        Preliminary guidance only. AfyaLink AI does not diagnose or prescribe treatment.
      </p>
      <Card>
        <h2 className="font-semibold">AI processing consent</h2>
        <label className="mt-2 flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={consent.data.granted}
            disabled={consentMutation.isPending}
            onChange={(event) => consentMutation.mutate(event.target.checked)}
          />
          I consent to sending my messages to the configured AI provider for a preliminary
          assessment. Do not enter identifying information. You can withdraw consent at any time.
        </label>
        {consentMutation.isError && (
          <Notice tone="error">{errorMessage(consentMutation.error)}</Notice>
        )}
      </Card>

      {consent.data.granted && (
        <Card>
          {!session ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                start.mutate(message);
              }}
              className="space-y-3"
            >
              <label className="block text-sm font-medium">
                Describe what you are experiencing
                <textarea
                  required
                  maxLength={4000}
                  rows={5}
                  className={inputClass}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                />
              </label>
              {start.isError && <Notice tone="error">{errorMessage(start.error)}</Notice>}
              <Button type="submit" disabled={!message.trim() || start.isPending}>
                {start.isPending ? "Assessing…" : "Start assessment"}
              </Button>
            </form>
          ) : (
            <div className="space-y-4">
              {session.messages.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-lg p-3 ${
                    item.sender === "patient" ? "ml-8 bg-slate-100" : "mr-8 bg-teal/10"
                  }`}
                >
                  <p className="text-xs font-semibold">
                    {item.sender === "patient" ? "You" : "AfyaLink AI"}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{item.content}</p>
                </div>
              ))}
              {session.result && (
                <Notice
                  tone={
                    session.result.safety_level === "routine"
                      ? "success"
                      : "error"
                  }
                >
                  Safety level: {session.result.safety_level.replace("_", " ")}
                </Notice>
              )}
              {session.status !== "escalated" && (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    continueTurn.mutate(message);
                  }}
                  className="space-y-3"
                >
                  <label className="block text-sm font-medium">
                    Add more detail or answer a follow-up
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
                    <Notice tone="error">{errorMessage(continueTurn.error)}</Notice>
                  )}
                  <Button type="submit" disabled={!message.trim() || continueTurn.isPending}>
                    {continueTurn.isPending ? "Checking…" : "Continue"}
                  </Button>
                </form>
              )}
            </div>
          )}
        </Card>
      )}
    </>
  );
}
