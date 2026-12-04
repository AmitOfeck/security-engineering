import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { installFetchMock, json } from "../../test/fetchMock";
import { renderWithProviders } from "../../test/renderApp";
import { USERS } from "../../test/users";
import UsersPage from "./UsersPage";


function renderUsers() {
  return renderWithProviders(<UsersPage />, { pathname: "/users" });
}

describe("UsersPage", () => {
  it("AC-38: shows the users from the API, with no password column", async () => {
    const api = installFetchMock().on("GET", "/api/users", json(200, USERS));
    renderUsers();

    expect(await screen.findByText("viewer@penguwave.io")).toBeInTheDocument();
    expect(api.requests.map((r) => r.url)).toEqual(["/api/users"]);
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Email", "Role", "Status", "Actions"]);
    expect(screen.getAllByRole("row")).toHaveLength(1 + USERS.length);
  });

  it("AC-38: no source file holds a hard-coded user or password (K1)", () => {
    const sources = import.meta.glob("/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true });
    const offenders = Object.entries(sources)
      .filter(([path]) => !/\.test\.tsx?$/.test(path) && !path.startsWith("/src/test/"))
      .filter(([, text]) => /admin123|pass456|view789|password:\s*["']/.test(String(text)))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });

  it("AC-47: shows LoadingState while loading", async () => {
    installFetchMock().on("GET", "/api/users", () => new Promise<Response>(() => {}));
    renderUsers();
    expect(await screen.findByRole("status")).toHaveTextContent("Loading…");
  });

  it("AC-47: shows ErrorState with Retry when loading fails", async () => {
    const api = installFetchMock().on("GET", "/api/users", json(500, { error: "Internal server error" }));
    renderUsers();

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again later.");
    api.on("GET", "/api/users", json(200, USERS));
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("admin@penguwave.io")).toBeInTheDocument();
  });

  it("AC-47: shows the empty state", async () => {
    installFetchMock().on("GET", "/api/users", json(200, []));
    renderUsers();
    expect(await screen.findByText("No users.")).toHaveAttribute("role", "status");
  });

  it("AC-46: Delete sends DELETE to the encoded id and refetches the list", async () => {
    const api = installFetchMock()
      .on("GET", "/api/users", json(200, [{ id: "a/b?c", email: "odd@penguwave.io", role: "viewer", status: "active" }]))
      .on("DELETE", "/api/users/a%2Fb%3Fc", json(200, { message: "User deleted" }));
    renderUsers();

    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    await vi.waitFor(() => expect(api.calls("GET", "/api/users")).toHaveLength(2));
    expect(api.calls("DELETE", "/api/users/a%2Fb%3Fc")).toHaveLength(1);
  });
});
