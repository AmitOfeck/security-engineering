import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Pagination } from "../Pagination";
import shared from "@/shared/components/shared.module.css";

describe("Pagination (D-129)", () => {
  it("shows the page out of the page count, at least one page", () => {
    const { rerender } = render(<Pagination page={2} total={45} pageSize={20} onPageChange={() => {}} />);
    expect(screen.getByRole("navigation", { name: "Pagination" })).toHaveTextContent("Page 2 of 3");
    rerender(<Pagination page={1} total={0} pageSize={20} onPageChange={() => {}} />);
    expect(screen.getByRole("navigation")).toHaveTextContent("Page 1 of 1");
  });

  it("disables Previous on the first page and Next on the last", () => {
    const { rerender } = render(<Pagination page={1} total={40} pageSize={20} onPageChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
    rerender(<Pagination page={2} total={40} pageSize={20} onPageChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("reports the next and previous page", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(<Pagination page={2} total={60} pageSize={20} onPageChange={onPageChange} className="extra" />);
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(onPageChange.mock.calls).toEqual([[3], [1]]);
    expect(screen.getByRole("navigation")).toHaveClass(shared.inlineRow, "extra");
  });
});
