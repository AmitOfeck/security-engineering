import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Form } from "../Form";
import styles from "../Form.module.css";

describe("Form (D-128)", () => {
  it("renders the fields and forwards form attributes and className", async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    const { container } = render(
      <Form aria-label="Sign in" className="extra" onSubmit={onSubmit}>
        <button type="submit">Go</button>
      </Form>,
    );
    expect(screen.getByRole("form", { name: "Sign in" })).toHaveClass(styles.form, "extra");
    await userEvent.setup().click(screen.getByRole("button", { name: "Go" }));
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(container.querySelector("h2")).toBeNull();
  });

  it("shows the title as a heading", () => {
    render(<Form title="New User" />);
    expect(screen.getByRole("heading", { level: 2, name: "New User" })).toHaveClass(styles.title);
  });

  it("announces the error as an alert, and shows none without one", () => {
    const { rerender } = render(<Form error={null} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    rerender(<Form error="Email already exists" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Email already exists");
  });

  it("shows a hostile error as text", () => {
    const { container } = render(<Form error="<img src=x onerror=alert(1)>" />);
    expect(screen.getByRole("alert")).toHaveTextContent("<img src=x onerror=alert(1)>");
    expect(container.querySelector("img")).toBeNull();
  });
});
