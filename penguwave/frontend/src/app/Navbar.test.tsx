import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import Navbar from "./Navbar";

function renderAt(pathname: string) {
  render(
    <MemoryRouter initialEntries={[pathname]}>
      <Navbar />
    </MemoryRouter>,
  );
}

describe("Navbar (K31)", () => {
  it.each([
    ["/events", "Events", "Users"],
    ["/events/evt-001", "Events", "Users"],
    ["/users", "Users", "Events"],
  ])("AC-21: on %s only the %s link has aria-current", (pathname, current, other) => {
    renderAt(pathname);

    expect(screen.getByRole("link", { name: current })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: other })).not.toHaveAttribute("aria-current");
  });
});
