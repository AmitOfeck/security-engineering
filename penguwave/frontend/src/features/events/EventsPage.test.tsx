import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { eventPage, makeEvent } from "../../test/events";
import { installFetchMock, json } from "../../test/fetchMock";
import { renderWithProviders } from "../../test/renderApp";
import EventsPage from "./EventsPage";

const payload = '<img src=x onerror="alert(1)">';

function renderEvents() {
  return renderWithProviders(<EventsPage />, { pathname: "/events" });
}

function serve(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return installFetchMock().on("GET", "/api/events", json(status, body, headers));
}

describe("EventsPage", () => {
  it("AC-25: requests the first page from the API and shows the columns with a severity badge", async () => {
    const api = serve(eventPage([makeEvent()]));
    renderEvents();

    await screen.findByText("Hostile event");
    const table = screen.getByRole("table", { name: "Security events" });
    expect(api.requests.map((r) => r.url)).toEqual(["/api/events?page=1&pageSize=20"]);
    const row = within(table).getByText("Hostile event").closest("tr");
    expect(row).not.toBeNull();
    expect(within(row!).getByText("HIGH")).toBeInTheDocument();
    expect(within(row!).getByText("host-1")).toBeInTheDocument();
    expect(within(row!).getByText("203.0.113.5")).toBeInTheDocument();
  });

  it("AC-25: no source file imports the bundled mock events (K6)", () => {
    const sources = import.meta.glob("/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true });
    const importers = Object.entries(sources)
      .filter(([path, text]) => !path.endsWith(".test.tsx") && String(text).includes("mock_events"))
      .map(([path]) => path);
    expect(importers).toEqual([]);
  });

  it("AC-33: renders a hostile event description as text", async () => {
    serve(eventPage([makeEvent({ description: payload, title: payload })]));
    const { container } = renderEvents();
    await userEvent.click(await screen.findByRole("cell", { name: payload }));

    expect(screen.getByText(payload, { selector: ".event-description" })).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("AC-28: renders the search term and the server's total as text", async () => {
    const api = serve(eventPage([], 0));
    const { container } = renderEvents();
    await userEvent.type(screen.getByRole("searchbox", { name: "Search events" }), "<b>x</b>");

    expect(await screen.findByText(/Showing results for:/)).toHaveTextContent("Showing results for: <b>x</b> (0 events)");
    expect(container.querySelector("b")).toBeNull();
    expect(api.requests.at(-1)?.query.get("search")).toBe("<b>x</b>");
  });

  it("AC-37: shows LoadingState while the page loads", async () => {
    installFetchMock().on("GET", "/api/events", () => new Promise<Response>(() => {}));
    renderEvents();
    expect(await screen.findByRole("status")).toHaveTextContent("Loading…");
  });

  it("AC-37: shows the empty state when no event matches", async () => {
    serve(eventPage([]));
    renderEvents();
    expect(await screen.findByText("No events found.")).toHaveAttribute("role", "status");
  });

  it("AC-37, AC-54: a 500 is retried twice, then shows the generic message with Retry", async () => {
    const api = serve({ error: "Internal server error" }, 500);
    renderEvents();

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again later.");
    expect(api.calls("GET", "/api/events")).toHaveLength(3);

    api.on("GET", "/api/events", json(200, eventPage([makeEvent()])));
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Hostile event")).toBeInTheDocument();
  });

  it("AC-37: a 429 shows the wait and is not retried", async () => {
    const api = serve({ error: "Too many requests" }, 429, { "Retry-After": "30" });
    renderEvents();

    expect(await screen.findByRole("alert")).toHaveTextContent("Too many requests. Try again in 30 seconds.");
    expect(api.calls("GET", "/api/events")).toHaveLength(1);
  });

  it("AC-24: a 403 shows the no-access message and is not retried", async () => {
    const api = serve({ error: "Insufficient permissions" }, 403);
    renderEvents();

    expect(await screen.findByRole("alert")).toHaveTextContent("You do not have access to this page.");
    expect(api.calls("GET", "/api/events")).toHaveLength(1);
  });

  it("AC-16 (5a), AC-17 (5a): the severity filter is sent to the API", async () => {
    const api = serve(eventPage([makeEvent()]));
    renderEvents();
    await screen.findByText("Hostile event");

    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Severity" }), "LOW");
    await vi.waitFor(() => expect(api.requests.at(-1)?.query.get("severity")).toBe("LOW"));
  });

  it("AC-9 (5a): revokes the export URL only after the download starts", async () => {
    serve(eventPage([makeEvent()]));
    renderEvents();
    await screen.findByText("Hostile event");

    vi.useFakeTimers();
    const createObjectURL = vi.fn(() => "blob:test");
    const revokeObjectURL = vi.fn();
    const original = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    fireEvent.click(screen.getByRole("button", { name: "Export Events (JSON)" }));

    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:test");

    click.mockRestore();
    Object.assign(URL, original);
    vi.useRealTimers();
  });
});
