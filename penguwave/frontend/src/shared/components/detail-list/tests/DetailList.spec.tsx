import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DetailList } from "../DetailList";
import type { DetailField } from "../types";

interface Item {
  name: string;
  note: string;
}

const FIELDS: DetailField<Item>[] = [
  { key: "name", label: "Name", renderValue: (item) => item.name },
  { key: "note", label: "Note", renderValue: (item) => item.note, valueClassName: "pre" },
];

const ITEM: Item = { name: "Alpha", note: "<img src=x onerror=alert(1)>" };

describe("DetailList (D-126)", () => {
  it("renders one term and one definition per field, in order", () => {
    const { container } = render(<DetailList fields={FIELDS} item={ITEM} />);
    expect([...container.querySelectorAll("dt")].map((dt) => dt.textContent)).toEqual(["Name", "Note"]);
    expect([...container.querySelectorAll("dd")].map((dd) => dd.textContent)).toEqual([
      "Alpha",
      "<img src=x onerror=alert(1)>",
    ]);
  });

  it("applies the value class and merges className", () => {
    const { container } = render(<DetailList fields={FIELDS} item={ITEM} className="extra" />);
    expect(container.querySelector("dl")).toHaveClass("extra");
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toHaveClass("pre");
  });

  it("shows hostile text as text", () => {
    const { container } = render(<DetailList fields={FIELDS} item={ITEM} />);
    expect(container.querySelector("img")).toBeNull();
  });
});
