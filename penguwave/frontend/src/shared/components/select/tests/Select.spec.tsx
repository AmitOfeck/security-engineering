import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Select } from "../Select";
import styles from "../Select.module.css";
import shared from "@/shared/components/shared.module.css";

const options = (
  <>
    <option value="ALL">All</option>
    <option value="HIGH">High</option>
    <option value="LOW">Low</option>
  </>
);

describe("Select", () => {
  it("AC-11: applies size classes, forwards attributes, merges className", () => {
    const { container, rerender } = render(<Select label="Severity">{options}</Select>);
    const select = screen.getByRole("combobox", { name: "Severity" });
    expect(select).toHaveClass(styles.select, styles.md);

    rerender(
      <Select label="Severity" size="sm" className="extra" disabled>
        {options}
      </Select>
    );
    expect(select).toHaveClass(styles.sm);
    expect(select).toBeDisabled();
    expect(container.firstChild).toHaveClass(styles.field, "extra");
  });

  it("AC-12: is found by its hidden label, takes focus and changes value", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Select label="Severity" hideLabel defaultValue="ALL" onChange={onChange}>
        {options}
      </Select>
    );
    expect(screen.getByText("Severity")).toHaveClass(shared.visuallyHidden);
    const select = screen.getByRole("combobox", { name: "Severity" });

    await user.tab();
    expect(select).toHaveFocus();
    await user.selectOptions(select, "HIGH");
    expect(select).toHaveValue("HIGH");
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("AC-13: renders a hostile label and option literally", () => {
    const { container } = render(
      <Select label="<img src=x onerror=alert(1)>">
        <option>{"<script>alert(1)</script>"}</option>
      </Select>
    );
    expect(screen.getByRole("option")).toHaveTextContent("<script>alert(1)</script>");
    expect(container.querySelector("img, script")).toBeNull();
  });
});
