import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { LoadingState } from "../LoadingState";
import styles from "../LoadingState.module.css";

describe("LoadingState", () => {
  it("AC-51: has role status and a default text", () => {
    render(<LoadingState />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
  });

  it("AC-52: applies its class, forwards attributes, merges className and takes its own text", () => {
    render(
      <LoadingState className="extra" id="loading">
        Loading events…
      </LoadingState>,
    );
    const loading = screen.getByRole("status");
    expect(loading).toHaveTextContent("Loading events…");
    expect(loading).toHaveClass(styles.loading, "extra");
    expect(loading).toHaveAttribute("id", "loading");
  });
});
