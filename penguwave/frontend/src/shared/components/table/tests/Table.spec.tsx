import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { Table } from "../Table";
import styles from "../Table.module.css";
import shared from "@/shared/components/shared.module.css";

const body = (
  <>
    <thead>
      <tr>
        <th>Email</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>admin@penguwave.io</td>
      </tr>
    </tbody>
  </>
);

describe("Table", () => {
  it("AC-11: applies density classes, forwards attributes, merges className", () => {
    const { rerender } = render(<Table caption="Users">{body}</Table>);
    const table = screen.getByRole("table", { name: "Users" });
    expect(table).toHaveClass(styles.table, styles.normal);

    rerender(
      <Table caption="Users" density="compact" className="extra" aria-describedby="hint">
        {body}
      </Table>
    );
    expect(table).toHaveClass(styles.compact, "extra");
    expect(table).toHaveAttribute("aria-describedby", "hint");
  });

  it("AC-12: is named by its caption, also when the caption is hidden", () => {
    render(
      <Table caption="Users" hideCaption>
        {body}
      </Table>
    );
    const table = screen.getByRole("table", { name: "Users" });
    expect(screen.getByText("Users")).toHaveClass(shared.visuallyHidden);
    expect(within(table).getByRole("columnheader", { name: "Email" })).toBeInTheDocument();
    expect(within(table).getByRole("cell", { name: "admin@penguwave.io" })).toBeInTheDocument();
  });

  it("AC-13: renders a hostile caption literally", () => {
    const { container } = render(<Table caption="<img src=x onerror=alert(1)>">{body}</Table>);
    expect(screen.getByRole("table", { name: "<img src=x onerror=alert(1)>" })).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });
});
