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
        callback("INITIAL_SESSION", { user: { id: "u-1" } });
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

const ME = { id: "u-1", role: "patient", full_name: "Test Patient", phone: null };
const FUTURE_START = new Date(Date.now() + 86_400_000 * 2).toISOString();
const FUTURE_END = new Date(Date.now() + 86_400_000 * 2 + 1_800_000).toISOString();

const APPOINTMENT = {
  id: "appt-1",
  patient_id: "u-1",
  provider_id: "p-1",
  slot_id: "slot-1",
  status: "confirmed",
  fee_amount: 2000,
  fee_currency: "KES",
  created_at: new Date().toISOString(),
  cancelled_at: null,
  provider_name: "Dr. Real Clinician",
  provider_title: "General Practitioner",
  slot_starts_at: FUTURE_START,
  slot_ends_at: FUTURE_END,
};

test("appointments page renders confirmed booking and supports cancellation", async () => {
  vi.spyOn(api, "get").mockImplementation(async (url) => {
    if (url === "/auth/me") return { data: ME };
    return { data: { items: [APPOINTMENT], total: 1, limit: 10, offset: 0 } };
  });
  const patchSpy = vi.spyOn(api, "patch").mockResolvedValue({
    data: { ...APPOINTMENT, status: "cancelled", cancelled_at: new Date().toISOString() },
  });

  open("/appointments");
  expect(await screen.findByText("Dr. Real Clinician")).toBeTruthy();
  expect(screen.getByText(/KES 2,000/)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Cancel appointment" }));
  expect(await screen.findByText(/Appointment cancelled/)).toBeTruthy();
  expect(patchSpy).toHaveBeenCalledWith("/appointments/appt-1/cancel");
});

test("booking an open slot on provider profile calls POST /appointments", async () => {
  vi.spyOn(api, "get").mockImplementation(async (url) => {
    if (url === "/auth/me") return { data: ME };
    if (url === "/providers/p-1/availability") {
      return {
        data: [
          {
            id: "slot-1",
            provider_id: "p-1",
            starts_at: FUTURE_START,
            ends_at: FUTURE_END,
          },
        ],
      };
    }
    return {
      data: {
        id: "p-1",
        user_id: "prov-1",
        full_name: "Dr. Real Clinician",
        professional_title: "General Practitioner",
        registration_number: "KMPDC-100",
        verification_status: "verified",
        verified_at: new Date().toISOString(),
        biography: "Experienced GP.",
        is_active: true,
        is_demo: false,
        is_bookable: true,
        consultation_fee: 2000,
        currency: "KES",
        consultation_methods: ["video"],
        location: "Nairobi",
        specializations: [],
        upcoming_slot_count: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    };
  });
  const postSpy = vi.spyOn(api, "post").mockResolvedValue({ data: APPOINTMENT });

  open("/providers/p-1");
  const bookButton = await screen.findByRole("button", { name: "Book slot" });
  fireEvent.click(bookButton);

  expect(await screen.findByText(/Appointment confirmed/)).toBeTruthy();
  expect(postSpy).toHaveBeenCalledWith("/appointments", { slot_id: "slot-1" });
});
