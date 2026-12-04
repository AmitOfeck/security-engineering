import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Select } from "../Select";
import type { SelectOption } from "../types";
import styles from "@/shared/components/field.module.css";
import shared from "@/shared/components/shared.module.css";

type Level = "ALL" | "HIGH" | "LOW";

const OPTIONS: SelectOption<Level>[] = [
  { value: "ALL", label: "All" },
  { value: "HIGH", label: "High" },
  { value: "LOW", label: "Low" },
];

describe("Select", () => {
  it("AC-11: applies size classes, forwards attributes, merges className", () => {
    const { container, rerender } = render(
      <Select label="Severity" options={OPTIONS} value="ALL" onValueChange={vi.fn()} />,
    );
    const select = screen.getByRole("combobox", { name: "Severity" });
    expect(select).toHaveClass(styles.control, styles.md);

    rerender(
      <Select label="Severity" size="sm" className="extra" disabled options={OPTIONS} value="ALL" onValueChange={vi.fn()} />,
    );
    expect(select).toHaveClass(styles.sm);
    expect(select).toBeDisabled();
    expect(container.firstChild).toHaveClass(styles.field, "extra");
  });

  it("renders one option per entry, with its label, and shows the value", () => {
    render(<Select label="Severity" options={OPTIONS} value="HIGH" onValueChange={vi.fn()} />);
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["All", "High", "Low"]);
    expect(screen.getByRole("combobox")).toHaveValue("HIGH");
  });

  it("AC-12: is found by its hidden label, takes focus and reports the chosen value", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Select label="Severity" hideLabel options={OPTIONS} value="ALL" onValueChange={onValueChange} />);
    expect(screen.getByText("Severity")).toHaveClass(shared.visuallyHidden);
    const select = screen.getByRole("combobox", { name: "Severity" });

    await user.tab();
    expect(select).toHaveFocus();
    await user.selectOptions(select, "HIGH");
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("HIGH");
  });

  it("D-124: never reports a value that is not one of its options", () => {
    const onValueChange = vi.fn();
    render(<Select label="Severity" options={OPTIONS} value="ALL" onValueChange={onValueChange} />);
    const select = screen.getByRole("combobox");
    const forged = document.createElement("option");
    forged.value = "CRITICAL";
    select.appendChild(forged);
    fireEvent.change(select, { target: { value: "CRITICAL" } });
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("AC-13: renders a hostile label and option literally", () => {
    const { container } = render(
      <Select
        label="<img src=x onerror=alert(1)>"
        options={[{ value: "x", label: "<script>alert(1)</script>" }]}
        value="x"
        onValueChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("option")).toHaveTextContent("<script>alert(1)</script>");
    expect(container.querySelector("img, script")).toBeNull();
  });
});
