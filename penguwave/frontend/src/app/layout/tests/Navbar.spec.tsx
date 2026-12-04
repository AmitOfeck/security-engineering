import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import type { Permission, Role } from "@shared/types";
import { AuthContext, type AuthState } from "@/lib/auth";
import Navbar from "../Navbar";

const user = (role: Role, permissions: Permission[]): AuthState => {
  return {
    status: "authenticated",
    user: { id: "usr-x", email: `${role}@penguwave.io`, role, status: "active", permissions },
  };
};

const ADMIN = user("admin", ["events:read:all", "users:manage"]);

const renderAt = (pathname: string, auth: AuthState) => {
  render(
    <AuthContext value={auth}>
      <MemoryRouter initialEntries={[pathname]}>
        <Navbar />
      </MemoryRouter>
    </AuthContext>,
  );
};

describe("Navbar", () => {
  it.each([
    ["admin", ADMIN, ["PenguWave 🐧", "Events", "Users"], true],
    ["analyst", user("analyst", ["events:read:own"]), ["PenguWave 🐧", "Events"], true],
    ["viewer", user("viewer", ["events:read:own"]), ["PenguWave 🐧", "Events"], true],
    ["signed out", { status: "anonymous" } as AuthState, ["PenguWave 🐧"], false],
  ])("AC-21: %s sees the links for their permissions", (_name, auth, links, signedIn) => {
    renderAt("/events", auth);
    const nav = screen.getByRole("navigation");

    expect(within(nav).getAllByRole("link").map((l) => l.textContent)).toEqual(links);
    expect(within(nav).queryByRole("button", { name: "Logout" }) !== null).toBe(signedIn);
    if (auth.status === "authenticated") {
      expect(within(nav).getByText(auth.user.email)).toBeInTheDocument();
    }
  });

  it.each([
    ["/events", "Events", "Users"],
    ["/events/evt-001", "Events", "Users"],
    ["/users", "Users", "Events"],
  ])("AC-21 (K31): on %s only the %s link has aria-current", (pathname, current, other) => {
    renderAt(pathname, ADMIN);

    expect(screen.getByRole("link", { name: current })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: other })).not.toHaveAttribute("aria-current");
  });
});
