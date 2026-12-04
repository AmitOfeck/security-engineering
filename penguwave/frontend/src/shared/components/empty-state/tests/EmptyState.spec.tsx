import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { EmptyState } from "../EmptyState";
import shared from "@/shared/components/shared.module.css";

describe("EmptyState", () => {
  it("AC-11: applies its class, forwards attributes, merges className", () => {
    render(
      <EmptyState className="extra" id="empty">
        No users.
      </EmptyState>
    );
    const empty = screen.getByText("No users.");
    expect(empty).toHaveClass(shared.statusText, "extra");
    expect(empty).toHaveAttribute("id", "empty");
  });

  it("AC-12: has role status", () => {
    render(<EmptyState>No events found.</EmptyState>);
    expect(screen.getByRole("status")).toHaveTextContent("No events found.");
  });

  it("AC-13: renders hostile text literally", () => {
    const { container } = render(<EmptyState>{"<img src=x onerror=alert(1)>"}</EmptyState>);
    expect(screen.getByRole("status")).toHaveTextContent("<img src=x onerror=alert(1)>");
    expect(container.querySelector("img")).toBeNull();
  });
});
