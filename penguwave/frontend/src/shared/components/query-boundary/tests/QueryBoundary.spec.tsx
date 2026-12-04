import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UseQueryResult } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { ApiError, GENERIC_MESSAGE } from "@/lib/api/errors";
import { QueryBoundary } from "../QueryBoundary";

// Only the fields QueryBoundary reads.
const pending = () => ({ isPending: true, isError: false }) as unknown as UseQueryResult<string>;
const failed = (error: Error, refetch = vi.fn()) =>
  ({ isPending: false, isError: true, error, refetch }) as unknown as UseQueryResult<string>;
const succeeded = (data: string) =>
  ({ isPending: false, isError: false, data }) as unknown as UseQueryResult<string>;

const show = (data: string) => <p>Data: {data}</p>;

describe("QueryBoundary (D-125)", () => {
  it("shows LoadingState while the query is pending", () => {
    render(<QueryBoundary query={pending()}>{show}</QueryBoundary>);
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
  });

  it("renders the children with the data on success", () => {
    render(<QueryBoundary query={succeeded("ready")}>{show}</QueryBoundary>);
    expect(screen.getByText("Data: ready")).toBeInTheDocument();
  });

  it("shows the mapped message, never the server text, and Retry refetches", async () => {
    const refetch = vi.fn();
    render(<QueryBoundary query={failed(new ApiError(500, "stack trace at db.js"), refetch)}>{show}</QueryBoundary>);
    expect(screen.getByRole("alert")).toHaveTextContent(GENERIC_MESSAGE);
    expect(screen.queryByText(/stack trace/)).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it("shows the fixed not-found text without Retry on a 404 (D-5)", () => {
    render(
      <QueryBoundary query={failed(new ApiError(404, "Event not found"))} notFoundMessage="Nothing here">
        {show}
      </QueryBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Nothing here");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("treats a 404 like any error when no not-found text is given", () => {
    render(<QueryBoundary query={failed(new ApiError(404))}>{show}</QueryBoundary>);
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
