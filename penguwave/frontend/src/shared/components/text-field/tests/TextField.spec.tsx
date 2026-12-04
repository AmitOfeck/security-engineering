import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TextField } from "../TextField";
import styles from "@/shared/components/field.module.css";
import shared from "@/shared/components/shared.module.css";

describe("TextField", () => {
  it("AC-11: applies size classes, forwards attributes, merges className", () => {
    const { container, rerender } = render(<TextField label="Email" />);
    const input = screen.getByLabelText("Email");
    expect(input).toHaveClass(styles.control, styles.md);

    rerender(
      <TextField label="Email" size="sm" className="extra" type="email" required disabled />
    );
    expect(input).toHaveClass(styles.sm);
    expect(input).toHaveAttribute("type", "email");
    expect(input).toBeRequired();
    expect(input).toBeDisabled();
    expect(container.firstChild).toHaveClass(styles.field, "extra");
  });

  it("AC-12: is found by its label, also when the label is hidden, and takes typing", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<TextField label="Search events" />);
    expect(screen.getByText("Search events")).not.toHaveClass(shared.visuallyHidden);

    rerender(<TextField label="Search events" hideLabel />);
    expect(screen.getByText("Search events")).toHaveClass(shared.visuallyHidden);
    const input = screen.getByRole("textbox", { name: "Search events" });

    await user.tab();
    expect(input).toHaveFocus();
    await user.keyboard("ssh");
    expect(input).toHaveValue("ssh");
  });

  it("AC-13: renders a hostile label literally", () => {
    const { container } = render(<TextField label="<script>alert(1)</script>" />);
    expect(screen.getByLabelText("<script>alert(1)</script>")).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
  });

  it("links the hint to the input as its description", () => {
    render(<TextField label="Password" hint="15-128 characters" aria-describedby="other" />);
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAccessibleDescription("15-128 characters");
    expect(input.getAttribute("aria-describedby")).toMatch(/^other .+-hint$/);
    expect(screen.getByText("15-128 characters")).toHaveClass(shared.mutedText);
  });
});
