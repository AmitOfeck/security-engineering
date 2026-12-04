import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DataTable } from "../DataTable";
import type { Column } from "../types";

interface Row {
  id: string;
  name: string;
}

const ROWS: Row[] = [
  { id: "a", name: "Alpha" },
  { id: "b", name: "<img src=x onerror=alert(1)>" },
];

const COLUMNS: Column<Row>[] = [
  { key: "name", header: "Name", renderCell: (row) => row.name },
  { key: "id", header: "Id", renderCell: (row) => row.id, cellClassName: "mono" },
];

const renderTable = (props: Partial<Parameters<typeof DataTable<Row>>[0]> = {}) =>
  render(<DataTable<Row> caption="Things" columns={COLUMNS} data={ROWS} getRowId={(row) => row.id} {...props} />);

describe("DataTable (D-123)", () => {
  it("renders one header cell per column and one row per item, named by its caption", () => {
    renderTable();
    const table = screen.getByRole("table", { name: "Things" });
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Name", "Id"]);
    expect(within(table).getAllByRole("row")).toHaveLength(1 + ROWS.length);
  });

  it("renders each cell through its column and applies the cell class", () => {
    renderTable();
    const cell = screen.getByRole("cell", { name: "a" });
    expect(cell).toHaveClass("mono");
  });

  it("shows hostile text as text", () => {
    const { container } = renderTable();
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("shows one loading row across every column instead of the data", () => {
    renderTable({ isLoading: true });
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getByRole("cell")).toHaveAttribute("colspan", "2");
  });

  it("shows the empty content when there is no data", () => {
    renderTable({ data: [], emptyContent: "Nothing here." });
    expect(screen.getByText("Nothing here.")).toHaveAttribute("role", "status");
  });

  it("shows only the header when empty and no empty content is given", () => {
    renderTable({ data: [] });
    expect(screen.getAllByRole("row")).toHaveLength(1);
  });
});
