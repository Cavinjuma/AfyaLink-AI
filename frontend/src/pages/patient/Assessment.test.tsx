import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AxiosError, type AxiosResponse } from "axios";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import App from "../../App";
import { AuthProvider } from "../../context/AuthContext";
import { api } from "../../services/api";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function fakeClient() {
  return {
    auth: {
      onAuthStateChange: (callback: (event: string, s: object | null) => void) => {
        callback("INITIAL_SESSION", { user: { id: "1" } });
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      signOut: vi.fn(),
    },
  };
}

function open(path: string) {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queries}>
      <AuthProvider client={fakeClient() as never}>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

const ME = { id: "1", role: "patient", full_name: "Test Patient", phone: null };

test("assessment form stays hidden until AI consent is granted", async () => {
  vi.spyOn(api, "get").mockImplementation(async (url) => ({
    data: url === "/auth/me" ? ME : { granted: false },
  }));
  open("/assessment");
  expect(await screen.findByText("AI processing consent")).toBeTruthy();
  expect(screen.queryByLabelText(/Describe what you are experiencing/)).toBeNull();
});

test("emergency result renders Kenya emergency banner and rule metadata", async () => {
  vi.spyOn(api, "get").mockImplementation(async (url) => ({
    data: url === "/auth/me" ? ME : { granted: true },
  }));
  vi.spyOn(api, "post").mockResolvedValue({
    data: {
      id: "sess-1",
      status: "escalated",
      created_at: "2026-12-29T12:00:00Z",
      completed_at: null,
      messages: [
        {
          id: "m-1",
          sender: "patient",
          content: "I have chest pain",
          created_at: "2026-12-29T12:00:00Z",
        },
        {
          id: "m-2",
          sender: "assistant",
          content: "Seek emergency medical care immediately. In Kenya, call 999 or 112.",
          created_at: "2026-12-29T12:00:01Z",
        },
      ],
      result: {
        symptoms: [],
        associated_symptoms: [],
        duration: null,
        severity: null,
        patient_context: [],
        missing_information: [],
        red_flags: ["Severe or concerning chest pain"],
        follow_up_question: null,
        follow_up_questions: [],
        assessment_completeness: "sufficient",
        preliminary_guidance: "Seek emergency medical care immediately.",
        safety_level: "emergency",
        triggered_rules: [
          {
            rule_id: "EMERG_CARDIAC",
            level: "emergency",
            label: "Severe or concerning chest pain",
          },
        ],
        escalation_instructions:
          "Seek emergency medical care immediately. In Kenya, call 999 or 112.",
        safety_rule_version: "afyalink-safety-v2",
        clinical_review_status: "unreviewed",
        model_name: "rule-engine",
        prompt_version: "afyalink-assessment-v1",
      },
    },
  });

  open("/assessment");
  const textarea = await screen.findByLabelText(/Describe what you are experiencing/);
  fireEvent.change(textarea, { target: { value: "I have chest pain" } });
  fireEvent.click(screen.getByRole("button", { name: "Start assessment" }));

  expect(await screen.findByText(/Emergency warning detected/)).toBeTruthy();
  expect(screen.getByText(/EMERG_CARDIAC/)).toBeTruthy();
  expect(screen.getByText(/afyalink-safety-v2/)).toBeTruthy();
});

test("AI 503 failure offers controlled retry on the saved session", async () => {
  vi.spyOn(api, "get").mockImplementation(async (url) => ({
    data: url === "/auth/me" ? ME : { granted: true },
  }));

  const error = new AxiosError("Service unavailable");
  error.response = {
    status: 503,
    data: { error: { code: "http_error", message: "AI provider is not configured" } },
    headers: { "x-assessment-session-id": "saved-session-123" },
  } as unknown as AxiosResponse;

  const postSpy = vi.spyOn(api, "post").mockRejectedValueOnce(error).mockResolvedValueOnce({
    data: {
      id: "saved-session-123",
      status: "active",
      created_at: "2026-12-29T12:00:00Z",
      completed_at: null,
      messages: [
        {
          id: "m-1",
          sender: "patient",
          content: "Mild headache",
          created_at: "2026-12-29T12:00:00Z",
        },
        {
          id: "m-2",
          sender: "assistant",
          content: "Thanks for sharing.",
          created_at: "2026-12-29T12:00:01Z",
        },
      ],
      result: {
        symptoms: ["headache"],
        associated_symptoms: [],
        duration: null,
        severity: null,
        patient_context: [],
        missing_information: ["duration"],
        red_flags: [],
        follow_up_question: "How long?",
        follow_up_questions: ["How long?"],
        assessment_completeness: "incomplete",
        preliminary_guidance: "Thanks for sharing.",
        safety_level: "routine",
        triggered_rules: [],
        escalation_instructions:
          "No configured emergency or urgent warning rule was triggered. This does NOT mean your symptoms are safe.",
        safety_rule_version: "afyalink-safety-v2",
        clinical_review_status: "unreviewed",
        model_name: "stub-model",
        prompt_version: "afyalink-assessment-v1",
      },
    },
  });

  open("/assessment");
  const textarea = await screen.findByLabelText(/Describe what you are experiencing/);
  fireEvent.change(textarea, { target: { value: "Mild headache" } });
  fireEvent.click(screen.getByRole("button", { name: "Start assessment" }));

  const retryButton = await screen.findByRole("button", { name: /Retry saved message/i });
  fireEvent.click(retryButton);

  expect(await screen.findByText(/No configured warning rule matched/)).toBeTruthy();
  expect(postSpy.mock.calls[1][0]).toBe("/assessments/saved-session-123/retry");
});

test("assessment history renders persisted sessions", async () => {
  vi.spyOn(api, "get").mockImplementation(async (url) => {
    if (url === "/auth/me") return { data: ME };
    return {
      data: {
        items: [
          {
            id: "sess-99",
            status: "completed",
            created_at: "2026-12-29T12:00:00Z",
            completed_at: "2026-12-29T12:05:00Z",
            safety_level: "needs_review",
            symptoms: ["headache", "dizziness"],
            message_count: 4,
          },
        ],
        total: 1,
        limit: 10,
        offset: 0,
      },
    };
  });

  open("/assessments");
  expect(await screen.findByText("headache, dizziness")).toBeTruthy();
  expect(screen.getByText("needs review")).toBeTruthy();
});
