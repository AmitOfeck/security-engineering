import { StrictMode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getUsers } from "@/pages/Users/api/usersApi";
import { queryClient } from "@/app/queryClient";
import { FakeBroadcastChannel, FakeLockManager } from "@/test/browserFakes";
import { installFetchMock, json, type FetchMock } from "@/test/fetchMock";
import { AuthProvider } from "../AuthProvider";
import { useAuth } from "../useAuth";
import { getSessionState, resetSessionForTests, signOut, startSession } from "../session";
import { getAccessToken, setAccessToken } from "../token";

const ME = {
  id: "usr-002",
  email: "analyst@penguwave.io",
  role: "analyst",
  status: "active",
  permissions: ["events:read:own"],
};

let locks: FakeLockManager;

const session = (token: string) => {
  return json(200, { token, user: { id: ME.id, email: ME.email, role: ME.role } });
};

/** /api/users answers 401 unless the request carries `token`. */
const usersOnlyFor = (api: FetchMock, token: string) => {
  return api.on("GET", "/api/users", (r) =>
    r.headers.authorization === `Bearer ${token}` ? json(200, []) : json(401, { error: "Authentication required" }),
  );
};

const Probe = () => {
  const auth = useAuth();
  return <p>{auth.status === "authenticated" ? `signed in as ${auth.user.email}` : auth.status}</p>;
};

beforeEach(() => {
  locks = new FakeLockManager();
  Object.defineProperty(navigator, "locks", { value: locks, configurable: true });
  vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
});

afterEach(() => {
  resetSessionForTests();
  Reflect.deleteProperty(navigator, "locks");
  FakeBroadcastChannel.open.clear();
});

describe("session (D-106, D-107)", () => {
  it("AC-12: three requests that get 401 together cause exactly one refresh, then each is retried once", async () => {
    const api = installFetchMock().on("POST", "/api/auth/refresh", session("new-token"));
    usersOnlyFor(api, "new-token");
    setAccessToken("expired-token");

    await Promise.all([getUsers(), getUsers(), getUsers()]);

    expect(api.calls("POST", "/api/auth/refresh")).toHaveLength(1);
    const users = api.calls("GET", "/api/users");
    expect(users).toHaveLength(6);
    expect(users.slice(3).every((r) => r.headers.authorization === "Bearer new-token")).toBe(true);
  });

  it("AC-13: the app in StrictMode sends exactly one refresh on load", async () => {
    const api = installFetchMock()
      .on("POST", "/api/auth/refresh", session("t"))
      .on("GET", "/api/auth/me", json(200, ME));
    void startSession();
    void startSession();
    render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <Probe />
          </AuthProvider>
        </QueryClientProvider>
      </StrictMode>,
    );

    expect(await screen.findByText("signed in as analyst@penguwave.io")).toBeInTheDocument();
    expect(api.calls("POST", "/api/auth/refresh")).toHaveLength(1);
    expect(api.calls("GET", "/api/auth/me")).toHaveLength(1);
  });

  it("AC-14: the refresh runs while holding the cross-tab lock", async () => {
    let heldDuringRefresh = false;
    installFetchMock().on("POST", "/api/auth/refresh", () => {
      heldDuringRefresh = locks.held.has("penguwave-refresh");
      return session("t");
    });
    await startSession();

    expect(locks.granted).toEqual(["penguwave-refresh"]);
    expect(heldDuringRefresh).toBe(true);
  });

  it("AC-5: a 401 from the refresh on load leaves the user signed out", async () => {
    installFetchMock().on("POST", "/api/auth/refresh", json(401, { error: "Authentication required" }));
    await startSession();

    expect(getSessionState()).toEqual({ status: "anonymous" });
    expect(getAccessToken()).toBeNull();
  });

  it("AC-15: a failed refresh during use clears the token and the cache and marks the session expired", async () => {
    const api = installFetchMock().on("POST", "/api/auth/refresh", json(401, { error: "Authentication required" }));
    usersOnlyFor(api, "never");
    setAccessToken("old-token");
    queryClient.setQueryData(["users"], [{ id: "usr-001" }]);

    await expect(getUsers()).rejects.toMatchObject({ status: 401 });

    expect(getAccessToken()).toBeNull();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(getSessionState()).toEqual({ status: "anonymous", reason: "expired" });
  });

  it("AC-18: a logout message from another tab clears this tab's token and cache", async () => {
    installFetchMock().on("POST", "/api/auth/refresh", session("t"));
    await startSession();
    queryClient.setQueryData(["users"], [{ id: "usr-001" }]);
    const otherTab = new FakeBroadcastChannel("penguwave-auth");

    otherTab.postMessage({ type: "logout" });
    await vi.waitFor(() => expect(getSessionState()).toEqual({ status: "anonymous", reason: "signedOut" }));

    expect(getAccessToken()).toBeNull();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it("AC-18: a login message from another tab clears the cache and refreshes", async () => {
    const api = installFetchMock().on("POST", "/api/auth/refresh", session("first"));
    await startSession();
    queryClient.setQueryData(["events"], ["previous user's data"]);
    api.on("POST", "/api/auth/refresh", session("second"));

    new FakeBroadcastChannel("penguwave-auth").postMessage({ type: "login" });
    await vi.waitFor(() => expect(getAccessToken()).toBe("second"));

    expect(api.calls("POST", "/api/auth/refresh")).toHaveLength(2);
    expect(queryClient.getQueryData(["events"])).toBeUndefined();
    expect(getSessionState()).toEqual({ status: "signedIn" });
  });

  it("AC-18: any other message is ignored, and this tab posts only a type", async () => {
    const api = installFetchMock()
      .on("POST", "/api/auth/refresh", session("t"))
      .on("POST", "/api/auth/logout", json(200, { message: "Logged out" }));
    await startSession();
    const otherTab = new FakeBroadcastChannel("penguwave-auth");

    otherTab.postMessage({ type: "steal", token: "x" });
    otherTab.postMessage("logout");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getSessionState()).toEqual({ status: "signedIn" });
    expect(getAccessToken()).toBe("t");

    await signOut();
    const own = [...FakeBroadcastChannel.open].find((c) => c !== otherTab);
    expect(own?.sent).toEqual([{ type: "logout" }]);
    expect(api.calls("POST", "/api/auth/logout")).toHaveLength(1);
  });
});
