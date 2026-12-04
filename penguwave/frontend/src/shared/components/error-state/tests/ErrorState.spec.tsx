import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ErrorState } from "../ErrorState";
import shared from "@/shared/components/shared.module.css";

describe("ErrorState", () => {
  it("AC-51: has role alert and shows the message", () => {
    render(<ErrorState message="Something went wrong. Try again later." />);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong. Try again later.");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("AC-51: Retry calls onRetry, by mouse and by keyboard", async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    render(<ErrorState message="Failed" onRetry={onRetry} />);

    await user.click(screen.getByRole("button", { name: "Retry" }));
    await user.tab();
    await user.tab({ shift: true });
    await user.keyboard("{Enter}");
    expect(onRetry).toHaveBeenCalledTimes(2);
  });

  it("AC-52: applies its class, forwards attributes and merges className", () => {
    render(<ErrorState message="Failed" className="extra" id="error" />);
    const error = screen.getByRole("alert");
    expect(error).toHaveClass(shared.inlineRow, "extra");
    expect(error).toHaveAttribute("id", "error");
  });

  it("AC-52: renders hostile text literally", () => {
    const { container } = render(<ErrorState message="<img src=x onerror=alert(1)>" />);
    expect(screen.getByRole("alert")).toHaveTextContent("<img src=x onerror=alert(1)>");
    expect(container.querySelector("img")).toBeNull();
  });
});
