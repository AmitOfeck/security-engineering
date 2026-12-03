import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EventsPage from "./EventsPage";

const { payload } = vi.hoisted(() => ({ payload: '<img src=x onerror="alert(1)">' }));

vi.mock("../../data/mock_events.json", () => ({
  default: [
    {
      id: "evt-test",
      timestamp: "2026-01-01T00:00:00Z",
      severity: "HIGH",
      title: "Hostile event",
      description: payload,
      assetHostname: "host-1",
      assetIp: "10.0.0.1",
      sourceIp: "203.0.113.5",
      tags: ["test"],
      userId: "usr-001",
    },
  ],
}));

describe("EventsPage", () => {
  it("AC-2: renders a hostile event description as text", async () => {
    const { container } = render(<EventsPage />);
    await userEvent.click(screen.getByText("Hostile event"));

    expect(screen.getByText(payload, { selector: ".event-description" })).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("AC-3: renders the search term as text", async () => {
    const { container } = render(<EventsPage />);
    await userEvent.type(screen.getByPlaceholderText("Search events..."), "<b>x</b>");

    expect(screen.getByText(/Showing results for:/)).toHaveTextContent(
      "Showing results for: <b>x</b> (0 events)"
    );
    expect(container.querySelector("b")).toBeNull();
  });
});
