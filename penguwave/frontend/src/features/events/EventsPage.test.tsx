import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EventsPage from "./EventsPage";

const { payload } = vi.hoisted(() => ({ payload: '<img src=x onerror="alert(1)">' }));

vi.mock("../../../data/mock_events.json", () => ({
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
    await userEvent.type(screen.getByRole("searchbox", { name: "Search events" }), "<b>x</b>");

    expect(screen.getByText(/Showing results for:/)).toHaveTextContent(
      "Showing results for: <b>x</b> (0 events)"
    );
    expect(container.querySelector("b")).toBeNull();
  });

  it("AC-9: revokes the export URL only after the download starts", () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn(() => "blob:test");
    const revokeObjectURL = vi.fn();
    const original = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<EventsPage />);
    fireEvent.click(screen.getByRole("button", { name: "Export Events (JSON)" }));

    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:test");

    click.mockRestore();
    Object.assign(URL, original);
    vi.useRealTimers();
  });

  it("AC-16, AC-17: filters by severity and shows the empty state", async () => {
    const user = userEvent.setup();
    render(<EventsPage />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Severity" }), "LOW");
    expect(screen.queryByText("Hostile event")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("No events found.");
  });

  it("AC-17: lists events in a named table and opens the detail view on click", async () => {
    const user = userEvent.setup();
    render(<EventsPage />);
    const table = screen.getByRole("table", { name: "Security events" });
    await user.click(within(table).getByText("Hostile event"));
    expect(screen.getByRole("heading", { name: "Hostile event" })).toBeInTheDocument();
  });
});
