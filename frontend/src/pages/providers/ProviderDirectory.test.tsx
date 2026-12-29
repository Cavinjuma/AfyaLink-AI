import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import App from "../../App";
import { AuthProvider } from "../../context/AuthContext";
import { api } from "../../services/api";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function open(path: string) {
  const client = {
    auth: {
      onAuthStateChange: (callback: (event: string, s: object | null) => void) => {
        callback("INITIAL_SESSION", { user: { id: "1" } });
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      signOut: vi.fn(),
    },
  };
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queries}>
      <AuthProvider client={client as never}>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

const ME = { id: "1", role: "patient", full_name: "Test Patient", phone: null };
const SAMPLE_PROVIDER = {
  id: "p-1",
  full_name: "Dr. Example Clinician",
  professional_title: "General Practitioner",
  verification_status: "verified",
  is_active: true,
  is_demo: true,
  is_bookable: false,
  consultation_fee: 1500,
  currency: "KES",
  consultation_methods: ["video", "in_person"],
  location: "Nairobi",
  specializations: [{ id: "s-1", name: "General Practice" }],
  upcoming_slot_count: 2,
};

test("provider directory renders verified cards and demo label", async () => {
  vi.spyOn(api, "get").mockImplementation(async (url) => {
    if (url === "/auth/me") return { data: ME };
    if (url === "/providers/specializations") return { data: [{ id: "s-1", name: "General Practice" }] };
    return { data: { items: [SAMPLE_PROVIDER], total: 1, limit: 10, offset: 0 } };
  });

  open("/providers");
  expect(await screen.findByText("Dr. Example Clinician")).toBeTruthy();
  expect(screen.getByText(/DEMO · Not bookable/)).toBeTruthy();
  expect(screen.getByText(/KES 1,500/)).toBeTruthy();
});

test("recommendations view displays score and factor breakdown", async () => {
  vi.spyOn(api, "get").mockImplementation(async (url) => {
    if (url === "/auth/me") return { data: ME };
    if (url === "/providers/specializations") return { data: [{ id: "s-1", name: "General Practice" }] };
    return { data: { items: [], total: 0, limit: 10, offset: 0 } };
  });
  vi.spyOn(api, "post").mockResolvedValue({
    data: {
      items: [
        {
          provider: { ...SAMPLE_PROVIDER, is_demo: false, is_bookable: true },
          score: 0.85,
          score_percent: 85,
          missing_fields: [],
          factors: [
            {
              factor: "specialization",
              status: "scored",
              score: 1,
              base_weight: 0.35,
              effective_weight: 0.35,
              explanation: "Matches 1 of 1 requested specialization(s)",
            },
          ],
        },
      ],
      total_eligible: 1,
      weights_used: {
        specialization: 0.35,
        availability: 0.25,
        affordability: 0.2,
        location: 0.2,
      },
      disclaimer: "Recommendations are ranked using transparent criteria.",
    },
  });

  open("/providers");
  const button = await screen.findByRole("button", { name: /Rank recommendations/i });
  fireEvent.click(button);

  expect(await screen.findByText(/Match score: 85%/)).toBeTruthy();
  expect(screen.getByText(/Matches 1 of 1 requested specialization/)).toBeTruthy();
});
