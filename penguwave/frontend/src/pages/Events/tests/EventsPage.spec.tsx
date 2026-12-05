import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { eventPage, makeEvent } from "@/test/events";
import { installFetchMock, json } from "@/test/fetchMock";
import { CurrentLocation, renderWithProviders } from "@/test/renderApp";
import { useNavigate } from "react-router-dom";
import EventsPage from "../EventsPage";

const payload = '<img src=x onerror="alert(1)">';

const BackButton = () => {
  const navigate = useNavigate();
  return <button onClick={() => navigate(-1)}>Back</button>;
};

const renderEvents = (search = "") => {
  return renderWithProviders(
    <>
      <EventsPage />
      <CurrentLocation />
      <BackButton />
    </>,
    { pathname: "/events", search },
  );
};

/** jsdom's Blob has no text(); FileReader works. */
const readText = (blob: Blob): Promise<string> => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });
};

const location = () => screen.getByTestId("location").textContent;

const serve = (body: unknown, status = 200, headers: Record<string, string> = {}) => {
  return installFetchMock().on("GET", "/api/events", json(status, body, headers));
};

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
    expect(within(row!).getByText("2026-01-01 00:00:00 UTC")).toBeInTheDocument();
  });

  it("AC-25: no source file imports the bundled mock events (K6)", () => {
    const sources = import.meta.glob("/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true });
    const importers = Object.entries(sources)
      .filter(([path, text]) => !path.endsWith(".spec.tsx") && String(text).includes("mock_events"))
      .map(([path]) => path);
    expect(importers).toEqual([]);
  });

  it("AC-33: renders hostile event text as text in the table", async () => {
    serve(eventPage([makeEvent({ title: payload, assetHostname: payload })]));
    const { container } = renderEvents();

    expect(await screen.findAllByText(payload)).toHaveLength(2);
    expect(container.querySelector("img")).toBeNull();
  });

  it("AC-30: a title links to the event's own page, with the id encoded", async () => {
    serve(eventPage([makeEvent({ id: "evt/1?x" })]));
    renderEvents();

    expect(await screen.findByRole("link", { name: "Hostile event" })).toHaveAttribute("href", "/events/evt%2F1%3Fx");
  });

  it("AC-34: Tab reaches the title link, Enter opens the event, and Back returns to the same filters", async () => {
    // 25 matches, so page 2 exists and is kept (D-141).
    serve(eventPage([makeEvent({ id: "evt-001" })], 25, 2));
    renderEvents("?severity=HIGH&page=2");
    const link = await screen.findByRole("link", { name: "Hostile event" });
    const user = userEvent.setup();

    link.focus();
    expect(link).toHaveFocus();
    await user.tab({ shift: true });
    await user.tab();
    expect(link).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(location()).toBe("/events/evt-001");

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(location()).toBe("/events?severity=HIGH&page=2");
    expect(screen.getByRole("combobox", { name: "Severity" })).toHaveValue("HIGH");
  });

  it("AC-28: renders the search term and the server's total as text", async () => {
    const api = serve(eventPage([], 0));
    const { container } = renderEvents();
    await userEvent.type(screen.getByRole("searchbox", { name: "Search events" }), "<b>x</b>");

    await vi.waitFor(() => expect(api.requests.at(-1)?.query.get("search")).toBe("<b>x</b>"));
    expect(await screen.findByText(/Showing results for:/)).toHaveTextContent("Showing results for: <b>x</b> (0 events)");
    expect(container.querySelector("b")).toBeNull();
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

  it("AC-36: export requests the filtered events without paging and downloads the array", async () => {
    const all = [makeEvent({ id: "evt-1" }), makeEvent({ id: "evt-2" })];
    const api = installFetchMock().on("GET", "/api/events", (r) =>
      r.query.has("page") ? json(200, eventPage([makeEvent()], 2)) : json(200, all),
    );
    renderEvents("?severity=HIGH&tag=malware&page=1");
    await screen.findByText("Hostile event");

    const blobs: Blob[] = [];
    const original = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
    Object.assign(URL, {
      createObjectURL: vi.fn((blob: Blob) => (blobs.push(blob), "blob:test")),
      revokeObjectURL: vi.fn(),
    });
    let downloaded = "";
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloaded = this.download;
    });

    await userEvent.click(screen.getByRole("button", { name: "Export Events (JSON)" }));
    await vi.waitFor(() => expect(click).toHaveBeenCalledOnce());

    expect(api.requests.at(-1)?.url).toBe("/api/events?severity=HIGH&tag=malware");
    expect(downloaded).toBe("penguwave_events_export.json");
    expect(JSON.parse(await readText(blobs[0]))).toEqual(all);
    expect(screen.queryByText(/newest 100/)).not.toBeInTheDocument();

    click.mockRestore();
    Object.assign(URL, original);
  });

  it("AC-36: with more than 100 matches the page says the file holds the newest 100", async () => {
    serve(eventPage([makeEvent()], 120));
    renderEvents();

    expect(await screen.findByText("The file holds the newest 100 of the 120 matching events.")).toBeInTheDocument();
  });

  it("AC-36: a failed export shows its message", async () => {
    installFetchMock().on("GET", "/api/events", (r) =>
      r.query.has("page") ? json(200, eventPage([makeEvent()])) : json(429, { error: "Too many requests" }, { "Retry-After": "9" }),
    );
    renderEvents();
    await screen.findByText("Hostile event");

    await userEvent.click(screen.getByRole("button", { name: "Export Events (JSON)" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many requests. Try again in 9 seconds.");
  });
});

describe("EventsPage filters in the URL (D-54)", () => {
  it("AC-26: filters from the URL are sent to the API and shown in the controls", async () => {
    const api = serve(eventPage([makeEvent()], 45, 2));
    renderEvents("?severity=HIGH&search=phish&tag=malware&page=2");
    await screen.findByText("Hostile event");

    expect(api.requests[0].url).toBe("/api/events?severity=HIGH&search=phish&tag=malware&page=2&pageSize=20");
    expect(screen.getByRole("combobox", { name: "Severity" })).toHaveValue("HIGH");
    expect(screen.getByRole("searchbox", { name: "Search events" })).toHaveValue("phish");
    expect(screen.getByText("Tag:")).toHaveTextContent("Tag: malware");
  });

  it("AC-26: changing a filter resets the page, an empty filter is not sent, and Back restores the previous filters", async () => {
    const api = serve(eventPage([makeEvent()], 45, 2));
    renderEvents("?tag=malware&page=2");
    await screen.findByText("Hostile event");
    const user = userEvent.setup();

    await user.selectOptions(screen.getByRole("combobox", { name: "Severity" }), "LOW");
    expect(location()).toBe("/events?severity=LOW&tag=malware");
    await vi.waitFor(() => expect(api.requests.at(-1)?.url).toBe("/api/events?severity=LOW&tag=malware&page=1&pageSize=20"));

    await user.click(screen.getByRole("button", { name: "Clear tag" }));
    expect(location()).toBe("/events?severity=LOW");
    await vi.waitFor(() => expect(api.requests.at(-1)?.url).toBe("/api/events?severity=LOW&page=1&pageSize=20"));

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(location()).toBe("/events?severity=LOW&tag=malware");
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(location()).toBe("/events?tag=malware&page=2");
    expect(screen.getByRole("combobox", { name: "Severity" })).toHaveValue("ALL");
  });

  it("AC-27: invalid values are dropped from the request and the URL", async () => {
    const api = serve(eventPage([]));
    renderEvents(`?severity=foo&page=10001&tag=Bad!&search=${"x".repeat(300)}`);

    await vi.waitFor(() => expect(location()).toBe(`/events?search=${"x".repeat(200)}`));
    expect(api.requests.every((r) => !r.query.has("severity") && !r.query.has("tag") && r.query.get("page") === "1")).toBe(true);
    expect(api.requests.every((r) => r.query.get("search")?.length === 200)).toBe(true);
  });

  it("AC-28: typing a search sends one request after the pause and replaces the history entry", async () => {
    const api = serve(eventPage([makeEvent()], 1));
    renderEvents("?severity=HIGH");
    await screen.findByText("Hostile event");
    const user = userEvent.setup();

    await user.type(screen.getByRole("searchbox", { name: "Search events" }), "phish");
    expect(await screen.findByText(/Showing results for:/)).toHaveTextContent("Showing results for: phish (1 events)");

    const searches = api.requests.filter((r) => r.query.has("search"));
    expect(searches.map((r) => r.query.get("search"))).toEqual(["phish"]);
    expect(location()).toBe("/events?severity=HIGH&search=phish");
    // replace: Back leaves the page's first entry instead of undoing the search.
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(location()).toBe("/events?severity=HIGH&search=phish");
  });
});

describe("EventsPage pagination", () => {
  it("AC-29: Next and Previous change the page, and the last page disables Next", async () => {
    const api = installFetchMock().on("GET", "/api/events", (r) => {
      const page = Number(r.query.get("page"));
      return json(200, eventPage([makeEvent({ id: `evt-${page}`, title: `Event on page ${page}` })], 45, page));
    });
    renderEvents("?page=2");
    const user = userEvent.setup();

    expect(await screen.findByText("Event on page 2")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Pagination" })).toHaveTextContent("Page 2 of 3");

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Event on page 3")).toBeInTheDocument();
    expect(location()).toBe("/events?page=3");
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Previous" }));
    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(await screen.findByText("Event on page 1")).toBeInTheDocument();
    expect(location()).toBe("/events");
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(api.requests.map((r) => r.query.get("page"))).toEqual(["2", "3", "2", "1"]);
  });

  it("AC-7 (spec 6): a page past the end is replaced with the last page, without a history entry (D-141)", async () => {
    const api = installFetchMock().on("GET", "/api/events", (r) => {
      const page = Number(r.query.get("page"));
      const items = page === 1 ? [makeEvent({ id: "evt-1", title: "Event on page 1" })] : [];
      return json(200, eventPage(items, 12, page));
    });
    renderEvents("?page=5");
    const user = userEvent.setup();

    expect(await screen.findByText("Event on page 1")).toBeInTheDocument();
    expect(location()).toBe("/events");
    expect(screen.getByRole("navigation", { name: "Pagination" })).toHaveTextContent("Page 1 of 1");
    expect(api.requests.map((r) => r.query.get("page"))).toEqual(["5", "1"]);

    // The replaced entry is gone: Back does not return to ?page=5.
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(location()).toBe("/events");
  });

});
