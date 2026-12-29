import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { api } from "../../services/api";
import { ServiceStatus } from "./ServiceStatus";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderStatus() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ServiceStatus />
    </QueryClientProvider>,
  );
}

test("shows the version reported by the API", async () => {
  vi.spyOn(api, "get").mockResolvedValue({
    data: { status: "ok", service: "afyalink-api", version: "0.1.0" },
  });
  renderStatus();
  expect(await screen.findByText("Service online (version 0.1.0)")).toBeTruthy();
});

test("shows an error when the API is unreachable", async () => {
  vi.spyOn(api, "get").mockRejectedValue(new Error("network"));
  renderStatus();
  expect((await screen.findByRole("alert")).textContent).toContain("cannot be reached");
});

test("rejects a malformed health response", async () => {
  vi.spyOn(api, "get").mockResolvedValue({ data: "<html></html>" });
  renderStatus();
  expect(await screen.findByRole("alert")).toBeTruthy();
});
