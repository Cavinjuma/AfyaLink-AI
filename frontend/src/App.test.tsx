import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import App from "./App";
import { AuthProvider } from "./context/AuthContext";
import { changedFields } from "./pages/patient/Profile";
import { api } from "./services/api";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Test double for the Supabase auth client. */
function fakeClient(session: object | null) {
  return {
    auth: {
      onAuthStateChange: (callback: (event: string, s: object | null) => void) => {
        callback("INITIAL_SESSION", session);
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      signInWithPassword: vi.fn().mockResolvedValue({ error: { message: "Invalid login" } }),
      signUp: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      signOut: vi.fn(),
    },
  };
}

function open(path: string, client = fakeClient(null)) {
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
  return client;
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

test("a signed-out visitor is sent to sign in", () => {
  open("/dashboard");
  expect(screen.getByRole("heading", { name: "Sign in" })).toBeTruthy();
});

test("a failed sign-in shows the reason", async () => {
  const client = open("/login");
  type("Email", "a@example.com");
  type("Password", "wrong-password");
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Invalid login");
  expect(client.auth.signInWithPassword).toHaveBeenCalledOnce();
});

test("registration validates the password before calling Supabase", async () => {
  const client = open("/register");
  type("Full name", "Test Person");
  type("Email", "a@example.com");
  type("Password", "short");
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(await screen.findByText("Use at least 10 characters")).toBeTruthy();
  expect(client.auth.signUp).not.toHaveBeenCalled();
});

test("registration sends no role and asks the user to confirm by email", async () => {
  const client = open("/register");
  type("Full name", "Test Person");
  type("Email", "a@example.com");
  type("Password", "long-enough-password");
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(await screen.findByText(/Check your email/)).toBeTruthy();
  expect(client.auth.signUp.mock.calls[0][0].options.data).toEqual({ full_name: "Test Person" });
});

test("the dashboard shows the name the API returns", async () => {
  const me = { id: "1", role: "patient", full_name: "Test Person", phone: null };
  vi.spyOn(api, "get").mockImplementation(async (url) => ({
    data:
      url === "/auth/me"
        ? me
        : url === "/patients/me/assessments"
          ? { items: [], total: 0, limit: 3, offset: 0 }
          : url === "/appointments"
            ? { items: [], total: 0, limit: 3, offset: 0 }
            : {
                ...me,
                date_of_birth: null,
                sex: null,
                county: null,
                medical_history: [],
                allergies: [],
                health_data_consent: false,
              },
  }));
  open("/dashboard", fakeClient({ user: { id: "1" } }));
  expect(await screen.findByText("Hello, Test Person")).toBeTruthy();
  await waitFor(() => expect(screen.getByText(/Still to add: phone number/)).toBeTruthy());
});

test("only edited profile fields are submitted", () => {
  const values = {
    full_name: "A",
    phone: "",
    county: "",
    date_of_birth: "",
    sex: "",
    medical_history: "",
    allergies: " penicillin \n\n latex",
  };
  expect(changedFields(values, { allergies: true, phone: true })).toEqual({
    allergies: ["penicillin", "latex"],
    phone: null,
  });
});
