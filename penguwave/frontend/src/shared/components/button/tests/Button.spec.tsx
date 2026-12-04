import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "../Button";
import styles from "../Button.module.css";

describe("Button", () => {
  it("AC-11: applies default and variant classes, forwards attributes, merges className", () => {
    const { rerender } = render(<Button>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveClass(styles.button, styles.secondary, styles.md);

    rerender(
      <Button variant="danger" size="sm" className="extra" disabled aria-describedby="hint">
        Save
      </Button>
    );
    expect(button).toHaveClass(styles.danger, styles.sm, "extra");
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-describedby", "hint");

    rerender(<Button variant="primary">Save</Button>);
    expect(button).toHaveClass(styles.primary);
  });

  it("AC-12: is a button of type button, triggered by Enter and Space", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Run</Button>);
    const button = screen.getByRole("button", { name: "Run" });
    expect(button).toHaveAttribute("type", "button");

    await user.tab();
    expect(button).toHaveFocus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("AC-13: renders hostile text literally", () => {
    const { container } = render(<Button>{"<img src=x onerror=alert(1)>"}</Button>);
    expect(screen.getByRole("button")).toHaveTextContent("<img src=x onerror=alert(1)>");
    expect(container.querySelector("img")).toBeNull();
  });
});
