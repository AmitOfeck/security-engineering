import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { makeEvent } from "../../test/events";
import { installFetchMock, json } from "../../test/fetchMock";
import { CurrentLocation, renderWithProviders } from "../../test/renderApp";
import EventDetailPage from "./EventDetailPage";

const payload = '<img src=x onerror="alert(1)">';

function renderDetail(pathname: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/events/:id" element={<EventDetailPage />} />
      <Route path="*" element={<CurrentLocation />} />
    </Routes>,
    { pathname },
  );
}

describe("EventDetailPage (K30)", () => {
  it("AC-30: requests the event and shows the F4 fields and the raw JSON", async () => {
    const event = makeEvent({ id: "evt-001", tags: ["phishing", "lateral-movement"] });
    const api = installFetchMock().on("GET", "/api/events/evt-001", json(200, event));
    renderDetail("/events/evt-001");

    expect(await screen.findByRole("heading", { level: 1, name: "Hostile event" })).toBeInTheDocument();
    expect(api.requests.map((r) => r.url)).toEqual(["/api/events/evt-001"]);
    expect(screen.getByText("HIGH")).toBeInTheDocument();
    expect(screen.getByText("A description")).toBeInTheDocument();
    expect(screen.getByText("host-1 (10.0.0.1)")).toBeInTheDocument();
    expect(screen.getByText("203.0.113.5")).toBeInTheDocument();
    expect(screen.getByText("2026-01-01 00:00:00 UTC")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Raw Event Data" })).toBeInTheDocument();
    expect(JSON.parse(screen.getByText(/"id": "evt-001"/).textContent ?? "")).toEqual(event);
  });

  it("AC-30: a tag opens the list filtered by that tag", async () => {
    installFetchMock().on("GET", "/api/events/evt-001", json(200, makeEvent({ tags: ["lateral-movement"] })));
    renderDetail("/events/evt-001");

    await userEvent.click(await screen.findByRole("link", { name: "lateral-movement" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/events?tag=lateral-movement");
  });

  it("AC-31: a 404 shows the same fixed page whatever the server says", async () => {
    const pages: string[] = [];
    for (const message of ["Event not found", "Some other text"]) {
      installFetchMock().on("GET", "/api/events/evt-404", json(404, { error: message }));
      const { container, unmount } = renderDetail("/events/evt-404");
      expect(await screen.findByRole("alert")).toHaveTextContent("Event not found");
      expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
      pages.push(container.innerHTML);
      unmount();
    }
    expect(pages[0]).toBe(pages[1]);
  });

  it("AC-32: the route /events/a%2Fb requests /api/events/a%2Fb", async () => {
    const api = installFetchMock().on("GET", "/api/events/a%2Fb", json(200, makeEvent({ id: "a/b" })));
    renderDetail("/events/a%2Fb");

    await screen.findByRole("heading", { level: 1 });
    expect(api.requests[0].url).toBe("/api/events/a%2Fb");
  });

  it("AC-33: hostile event text is shown as text", async () => {
    installFetchMock().on("GET", "/api/events/evt-001", json(200, makeEvent({ title: payload, description: payload, tags: [payload] })));
    const { container } = renderDetail("/events/evt-001");

    expect(await screen.findByRole("heading", { level: 1, name: payload })).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("AC-37: shows LoadingState, then ErrorState with Retry on a 500", async () => {
    const api = installFetchMock().on("GET", "/api/events/evt-001", json(500, { error: "Internal server error" }));
    renderDetail("/events/evt-001");

    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again later.");
    expect(api.calls("GET", "/api/events/evt-001")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("AC-37: a 429 shows the wait", async () => {
    installFetchMock().on("GET", "/api/events/evt-001", json(429, { error: "Too many requests" }, { "Retry-After": "5" }));
    renderDetail("/events/evt-001");

    expect(await screen.findByRole("alert")).toHaveTextContent("Too many requests. Try again in 5 seconds.");
  });
});
