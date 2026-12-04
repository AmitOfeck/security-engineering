import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "./queryClient";
import { resetSessionForTests, startSession } from "../auth/session";
import { getAccessToken } from "../auth/token";
import { eventPage, makeEvent } from "../test/events";
import { installFetchMock, json, type FetchMock } from "../test/fetchMock";
import { CurrentLocation, renderWithProviders } from "../test/renderApp";
import { FakeBroadcastChannel } from "../test/browserFakes";
import { USERS } from "../test/users";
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

/** The fetch mock with an empty events list, which the events page asks for. */
function mockApi(): FetchMock {
  return installFetchMock()
    .on("GET", "/api/events", json(200, eventPage([])))
    .on("GET", "/api/events/evt-001", json(200, makeEvent({ id: "evt-001", title: "Event one" })))
    .on("GET", "/api/users", json(200, USERS));
}

function renderApp(pathname: string) {
  return renderWithProviders(<App />, { pathname });
}

function renderWithLocation(pathname: string, search = "") {
  return renderWithProviders(
    <>
      <App />
      <CurrentLocation />
    </>,
    { pathname, search },
  );
}

function signedIn(): FetchMock {
  return mockApi().on("POST", "/api/auth/refresh", SESSION).on("GET", "/api/auth/me", json(200, ADMIN));
}

describe("route gate (K7)", () => {
  it("AC-4: nothing protected renders until the refresh and /me finish", async () => {
    let finishRefresh: (response: Response) => void = () => {};
    const api = mockApi()
      .on("POST", "/api/auth/refresh", () => new Promise<Response>((resolve) => (finishRefresh = resolve)))
      .on("GET", "/api/auth/me", json(200, ADMIN));
    void startSession();
    renderApp("/events");

    expect(document.body.textContent).toBe("");
    expect(api.calls("GET", "/api/auth/me")).toHaveLength(0);
    expect(api.calls("GET", "/api/events")).toHaveLength(0);

    await act(async () => finishRefresh(session()));
    expect(await screen.findByRole("heading", { name: "Security Events" })).toBeInTheDocument();
  });

  it("AC-5: a 401 from the refresh on load shows /login and sends no other request", async () => {
    const api = mockApi().on("POST", "/api/auth/refresh", NO_SESSION);
    await startSession();
    renderApp("/events");

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(api.requests.map((r) => `${r.method} ${r.path}`)).toEqual(["POST /api/auth/refresh"]);
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it.each([["/events"], ["/events/evt-001"], ["/users"], ["/events?severity=HIGH"]])(
    "AC-6: a signed-out visitor opening %s signs in and returns there",
    async (target) => {
      const api = mockApi().on("POST", "/api/auth/refresh", NO_SESSION);
      await startSession();
      renderApp(target);
      api.on("POST", "/api/auth/login", SESSION).on("GET", "/api/auth/me", json(200, ADMIN));

      const user = userEvent.setup();
      await user.type(await screen.findByLabelText("Email"), ADMIN.email);
      await user.type(screen.getByLabelText("Password"), "a-long-test-password");
      await user.click(screen.getByRole("button", { name: "Sign in" }));

      await screen.findByRole("navigation");
      expect(screen.queryByRole("heading", { name: "Sign in" })).not.toBeInTheDocument();
      const expected = { "/events": "Security Events", "/events?severity=HIGH": "Security Events", "/users": "User Management", "/events/evt-001": "Event one" }[target];
      expect(await screen.findByRole("heading", { name: expected })).toBeInTheDocument();
    },
  );

  it("AC-15: a refresh refused during use shows /login with the session-ended message", async () => {
    let refreshes = 0;
    mockApi()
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
    const api = mockApi().on("POST", "/api/auth/refresh", NO_SESSION);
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

describe("logout (K21)", () => {
  async function logOut(api: FetchMock) {
    await startSession();
    renderApp("/events");
    await screen.findByRole("heading", { name: "Security Events" });
    expect(screen.getByText(ADMIN.email)).toBeInTheDocument();
    expect(queryClient.getQueryData(["me"])).toBeDefined();

    await userEvent.setup().click(screen.getByRole("button", { name: "Logout" }));

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
    // AuthProvider stays mounted, so an empty, disabled ['me'] query comes back; no data does.
    expect(queryClient.getQueryCache().getAll().filter((q) => q.state.data !== undefined)).toEqual([]);
    await vi.waitFor(() => expect(api.calls("POST", "/api/auth/logout")).toHaveLength(1));
    expect(api.calls("POST", "/api/auth/logout")[0].headers.authorization).toBeUndefined();
  }

  it("AC-16: clears the token and the cache, tells the server, and shows /login", async () => {
    await logOut(signedIn().on("POST", "/api/auth/logout", json(200, { message: "Logged out" })));
  });

  it("AC-16: does the same when the logout request fails with a network error", async () => {
    await logOut(signedIn().on("POST", "/api/auth/logout", () => Promise.reject(new TypeError("Failed to fetch"))));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("AC-10: after logout, storage is empty and console was never called", async () => {
    const consoleCalls = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m));
    await logOut(signedIn().on("POST", "/api/auth/logout", json(200, { message: "Logged out" })));

    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    for (const spy of consoleCalls) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});

describe("users page permission (K3)", () => {
  const member = (role: string) => ({ ...ADMIN, id: "usr-x", email: `${role}@penguwave.io`, role, permissions: ["events:read:own"] });

  it.each([["analyst"], ["viewer"]])("AC-22: the %s sees the no-access message and no users request is sent", async (role) => {
    const api = mockApi()
      .on("POST", "/api/auth/refresh", session())
      .on("GET", "/api/auth/me", json(200, member(role)));
    await startSession();
    renderApp("/users");

    expect(await screen.findByRole("alert")).toHaveTextContent("You do not have access to this page.");
    expect(screen.queryByRole("heading", { name: "User Management" })).not.toBeInTheDocument();
    expect(api.calls("GET", "/api/users")).toHaveLength(0);
  });

  it("AC-23: a 403 from /api/users refetches /me, and the page and link follow the new permissions", async () => {
    let demoted = false;
    const api = mockApi()
      .on("POST", "/api/auth/refresh", session())
      .on("GET", "/api/auth/me", () => json(200, demoted ? { ...ADMIN, role: "analyst", permissions: ["events:read:own"] } : ADMIN))
      .on("GET", "/api/users", () => {
        demoted = true;
        return json(403, { error: "Forbidden" });
      });
    await startSession();
    renderApp("/users");

    await vi.waitFor(() => {
      expect(api.calls("GET", "/api/auth/me")).toHaveLength(2);
      expect(screen.getByRole("link", { name: "Events" })).toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent("You do not have access to this page.");
    });
    expect(screen.queryByRole("link", { name: "Users" })).not.toBeInTheDocument();
    expect(api.calls("GET", "/api/users")).toHaveLength(1);
    expect(screen.queryByText("viewer@penguwave.io")).not.toBeInTheDocument();
  });

  it("AC-22: the admin sees the users page", async () => {
    signedIn();
    await startSession();
    renderApp("/users");

    expect(await screen.findByRole("heading", { name: "User Management" })).toBeInTheDocument();
  });
});

describe("switching users (D-52)", () => {
  it("AC-17: after the admin logs out and the analyst logs in, only the analyst's events are shown or cached", async () => {
    const ANALYST = { ...ADMIN, id: "usr-002", email: "analyst@penguwave.io", role: "analyst", permissions: ["events:read:own"] };
    const adminEvents = Array.from({ length: 20 }, (_, i) => makeEvent({ id: `evt-a${i}`, title: `Admin event ${i}` }));
    const analystEvents = Array.from({ length: 17 }, (_, i) => makeEvent({ id: `evt-b${i}`, title: `Analyst event ${i}` }));
    const api = installFetchMock()
      .on("POST", "/api/auth/refresh", session())
      .on("POST", "/api/auth/logout", json(200, { message: "Logged out" }))
      .on("GET", "/api/auth/me", (r) => json(200, r.headers.authorization === "Bearer analyst-token" ? ANALYST : ADMIN))
      .on("GET", "/api/events", (r) =>
        r.headers.authorization === "Bearer analyst-token"
          ? json(200, eventPage(analystEvents))
          : json(200, eventPage(adminEvents, 50)),
      );
    await startSession();
    renderApp("/events");
    await screen.findByText("Admin event 0");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Logout" }));
    api.on("POST", "/api/auth/login", json(200, { token: "analyst-token", user: { id: ANALYST.id, email: ANALYST.email, role: "analyst" } }));
    await user.type(await screen.findByLabelText("Email"), ANALYST.email);
    await user.type(screen.getByLabelText("Password"), "a-long-test-password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Analyst event 0")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(1 + 17);
    expect(screen.queryByText(/Admin event/)).not.toBeInTheDocument();
    const cached = JSON.stringify(queryClient.getQueryCache().getAll().map((q) => q.state.data));
    expect(cached).not.toContain("Admin event");
    expect(cached).not.toContain(ADMIN.email);
  });

  const ANALYST_ME = { ...ADMIN, id: "usr-002", email: "analyst@penguwave.io", role: "analyst", permissions: ["events:read:own"] };
  const analystLogin = () =>
    json(200, { token: "analyst-token", user: { id: ANALYST_ME.id, email: ANALYST_ME.email, role: "analyst" } });

  async function signInAsAnalyst(api: FetchMock) {
    api
      .on("POST", "/api/auth/login", analystLogin())
      .on("GET", "/api/auth/me", (r) => json(200, r.headers.authorization === "Bearer analyst-token" ? ANALYST_ME : ADMIN));
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Email"), ANALYST_ME.email);
    await user.type(screen.getByLabelText("Password"), "a-long-test-password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("heading", { name: "Security Events" })).toBeInTheDocument();
  }

  it("QA F-2: after the admin logs out on /users, the next user lands on /events, not on the admin's page", async () => {
    const api = signedIn().on("POST", "/api/auth/logout", json(200, { message: "Logged out" }));
    await startSession();
    renderWithLocation("/users");
    await screen.findByRole("heading", { name: "User Management" });

    await userEvent.setup().click(screen.getByRole("button", { name: "Logout" }));
    await signInAsAnalyst(api);

    expect(screen.getByTestId("location")).toHaveTextContent(/^\/events$/);
  });

  it("QA F-2: after a logout in another tab, the next user lands on /events", async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    const api = signedIn();
    await startSession();
    renderWithLocation("/users");
    await screen.findByRole("heading", { name: "User Management" });

    act(() => new FakeBroadcastChannel("penguwave-auth").postMessage({ type: "logout" }));
    await signInAsAnalyst(api);

    expect(screen.getByTestId("location")).toHaveTextContent(/^\/events$/);
    FakeBroadcastChannel.open.clear();
  });

  it("QA F-2: an expired session still returns the same user to the page they were on", async () => {
    const api = signedIn();
    await startSession();
    renderWithLocation("/events", "?severity=HIGH");
    await screen.findByRole("heading", { name: "Security Events" });

    api.on("POST", "/api/auth/refresh", NO_SESSION).on("GET", "/api/events", NO_SESSION);
    await act(() => queryClient.invalidateQueries({ queryKey: ["events"] }));
    expect(await screen.findByText("Your session has ended. Sign in again.")).toBeInTheDocument();

    api.on("POST", "/api/auth/login", SESSION).on("GET", "/api/events", json(200, eventPage([])));
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Email"), ADMIN.email);
    await user.type(screen.getByLabelText("Password"), "a-long-test-password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await vi.waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/events?severity=HIGH"));
  });
});
