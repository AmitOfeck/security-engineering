import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetSessionForTests, startSession } from "../auth/session";
import { getAccessToken } from "../auth/token";
import { installFetchMock, json, type FetchMock } from "../test/fetchMock";
import { renderWithProviders } from "../test/renderApp";
import App from "./App";

const ADMIN = {
  id: "usr-001",
  email: "admin@penguwave.io",
  role: "admin",
  status: "active",
  permissions: ["events:read:all", "users:manage"],
};
const session = () =>
  json(200, { token: "token-123", user: { id: ADMIN.id, email: ADMIN.email, role: ADMIN.role } });
const NO_SESSION = json(401, { error: "Authentication required" });
const SESSION = session();

afterEach(() => {
  resetSessionForTests();
});

function renderApp(pathname: string) {
  return renderWithProviders(<App />, { pathname });
}

function signedIn(): FetchMock {
  return installFetchMock().on("POST", "/api/auth/refresh", SESSION).on("GET", "/api/auth/me", json(200, ADMIN));
}

describe("route gate (K7)", () => {
  it("AC-4: nothing protected renders until the refresh and /me finish", async () => {
    let finishRefresh: (response: Response) => void = () => {};
    const api = installFetchMock()
      .on("POST", "/api/auth/refresh", () => new Promise<Response>((resolve) => (finishRefresh = resolve)))
      .on("GET", "/api/auth/me", json(200, ADMIN));
    void startSession();
    renderApp("/events");

    expect(document.body.textContent).toBe("");
    expect(api.calls("GET", "/api/auth/me")).toHaveLength(0);

    await act(async () => finishRefresh(session()));
    expect(await screen.findByRole("heading", { name: "Security Events" })).toBeInTheDocument();
  });

  it("AC-5: a 401 from the refresh on load shows /login and sends no other request", async () => {
    const api = installFetchMock().on("POST", "/api/auth/refresh", NO_SESSION);
    await startSession();
    renderApp("/events");

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(api.requests.map((r) => `${r.method} ${r.path}`)).toEqual(["POST /api/auth/refresh"]);
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it.each([["/events"], ["/events/evt-001"], ["/users"], ["/events?severity=HIGH"]])(
    "AC-6: a signed-out visitor opening %s signs in and returns there",
    async (target) => {
      const api = installFetchMock().on("POST", "/api/auth/refresh", NO_SESSION);
      await startSession();
      renderApp(target);
      api.on("POST", "/api/auth/login", SESSION).on("GET", "/api/auth/me", json(200, ADMIN));

      const user = userEvent.setup();
      await user.type(await screen.findByLabelText("Email"), ADMIN.email);
      await user.type(screen.getByLabelText("Password"), "a-long-test-password");
      await user.click(screen.getByRole("button", { name: "Sign in" }));

      await screen.findByRole("navigation");
      expect(screen.queryByRole("heading", { name: "Sign in" })).not.toBeInTheDocument();
      // /events/evt-001 has no page until T22, so the signed-in 404 shows.
      const expected = { "/events": "Security Events", "/events?severity=HIGH": "Security Events", "/users": "User Management", "/events/evt-001": "404" }[target];
      expect(await screen.findByRole("heading", { name: expected })).toBeInTheDocument();
    },
  );

  it("AC-15: a refresh refused during use shows /login with the session-ended message", async () => {
    let refreshes = 0;
    installFetchMock()
      .on("POST", "/api/auth/refresh", () => (++refreshes === 1 ? session() : NO_SESSION.clone()))
      .on("GET", "/api/auth/me", NO_SESSION);
    await startSession();
    renderApp("/events");

    // /me gets 401, the refresh for its retry is refused: the session has ended.
    expect(await screen.findByRole("alert")).toHaveTextContent("Your session has ended. Sign in again.");
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
    expect(refreshes).toBe(2);
  });

  it("AC-55: / goes to /events", async () => {
    signedIn();
    await startSession();
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "Security Events" })).toBeInTheDocument();
  });

  it("AC-55: an unknown path shows the 404 page to a signed-in user", async () => {
    signedIn();
    await startSession();
    renderApp("/nowhere");
    expect(await screen.findByRole("heading", { name: "404" })).toBeInTheDocument();
  });

  it("AC-10: after a login and a reload, storage is empty, no URL holds a secret, and console was never called", async () => {
    const consoleCalls = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m));
    const api = installFetchMock().on("POST", "/api/auth/refresh", NO_SESSION);
    await startSession();
    const { unmount } = renderApp("/events");
    api.on("POST", "/api/auth/login", SESSION).on("GET", "/api/auth/me", json(200, ADMIN));

    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Email"), ADMIN.email);
    await user.type(screen.getByLabelText("Password"), "a-long-test-password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByRole("heading", { name: "Security Events" });

    // Reload: the module state goes, the refresh cookie restores the session.
    unmount();
    resetSessionForTests();
    api.on("POST", "/api/auth/refresh", SESSION);
    await startSession();
    renderApp("/events");
    await screen.findByRole("heading", { name: "Security Events" });

    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    for (const r of api.requests) {
      expect(r.url).not.toMatch(/token-123|a-long-test-password/);
    }
    expect(window.location.href).not.toMatch(/token-123|a-long-test-password/);
    for (const spy of consoleCalls) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});
