import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../ErrorBoundary";

const Broken = (): never => {
  throw new Error("secret internal detail at db.query");
};

describe("ErrorBoundary", () => {
  it("AC-50: a child that throws shows the fixed message and Reload, and no error text", async () => {
    // React itself reports the caught error in development; silence it here.
    const reactLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const onReload = vi.fn();
    const { container } = render(
      <ErrorBoundary onReload={onReload}>
        <Broken />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong on this page.");
    expect(container.textContent).not.toContain("secret");
    expect(container.textContent).not.toContain("db.query");
    await userEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(onReload).toHaveBeenCalledOnce();
    reactLog.mockRestore();
  });

  it("AC-52: renders its children when nothing throws", () => {
    render(
      <ErrorBoundary>
        <p>Fine</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText("Fine")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
