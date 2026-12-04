import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { request } from "@/lib/api/client";
import { installFetchMock, json } from "@/test/fetchMock";
import { createQueryClient } from "../queryClient";

const Users = () => {
  const query = useQuery({ queryKey: ["users"], queryFn: () => request("/users") });
  return <p>{query.status}</p>;
};

const renderWithClient = () => {
  const client = createQueryClient({ retryDelay: 0 });
  render(
    <QueryClientProvider client={client}>
      <Users />
    </QueryClientProvider>,
  );
  return client;
};

describe("query retry rules (D-112)", () => {
  it.each([403, 404, 429, 400, 409])("AC-54: a %i is requested once, never retried", async (status) => {
    const api = installFetchMock().on("GET", "/api/users", json(status, { error: "x" }));
    renderWithClient();

    expect(await screen.findByText("error")).toBeInTheDocument();
    expect(api.calls("GET", "/api/users")).toHaveLength(1);
  });

  it("AC-54: a 500 is retried at most twice", async () => {
    const api = installFetchMock().on("GET", "/api/users", json(500, { error: "Internal server error" }));
    renderWithClient();

    expect(await screen.findByText("error")).toBeInTheDocument();
    expect(api.calls("GET", "/api/users")).toHaveLength(3);
  });

  it("AC-54: a network failure is retried, then succeeds", async () => {
    let attempt = 0;
    installFetchMock().on("GET", "/api/users", () =>
      attempt++ === 0 ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve(json(200, [])),
    );
    renderWithClient();

    expect(await screen.findByText("success")).toBeInTheDocument();
  });
});
