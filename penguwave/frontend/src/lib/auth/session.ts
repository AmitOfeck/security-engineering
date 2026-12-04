import { login as loginRequest, logout as logoutRequest, refresh as refreshRequest } from "./authApi";
import { setUnauthorizedHandler } from "@/lib/api/client";
import { queryClient } from "@/app/queryClient";
import { clearAccessToken, setAccessToken } from "./token";

/**
 * The session outside React (D-106). A reload drops the in-memory token, so
 * the session is restored from the refresh cookie. The server revokes the
 * whole session when a rotated refresh token is sent again (D-3, D-64), so a
 * second, parallel refresh would log the user out: every refresh therefore
 * goes through one promise per tab and one Web Lock across tabs.
 */
export type SessionState =
  | { status: "loading" }
  | { status: "signedIn" }
  | { status: "anonymous"; reason?: "expired" | "signedOut" };

const LOCK_NAME = "penguwave-refresh";
const CHANNEL_NAME = "penguwave-auth";

type AuthMessage = { type: "login" } | { type: "logout" };

let state: SessionState = { status: "loading" };
const listeners = new Set<() => void>();
let inflight: Promise<boolean> | null = null;
let started = false;
let channel: BroadcastChannel | null = null;

export const getSessionState = (): SessionState => {
  return state;
};

export const subscribeSession = (listener: () => void): () => void => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const setState = (next: SessionState): void => {
  state = next;
  listeners.forEach((listener) => listener());
};

/** Runs `task` while holding the cross-tab lock, where the browser has one (D-62). */
const withRefreshLock = <T>(task: () => Promise<T>): Promise<T> => {
  if (typeof navigator !== "undefined" && "locks" in navigator && navigator.locks) {
    // The lock's type wraps the task's promise once more; `then` unwraps it.
    return navigator.locks.request(LOCK_NAME, task).then((result) => result);
  }
  return task();
};

/**
 * Gets a new access token from the refresh cookie. Every caller in this tab
 * shares the one refresh in flight; tabs take turns through the lock, and a
 * waiting tab sends the cookie the previous one already rotated.
 */
export const refreshSession = (): Promise<boolean> => {
  inflight ??= withRefreshLock(async () => {
    try {
      const { token } = await refreshRequest();
      setAccessToken(token);
      return true;
    } catch {
      clearAccessToken();
      return false;
    }
  }).finally(() => {
    inflight = null;
  });
  return inflight;
};

/**
 * Restores the session once per page load. Called from main.tsx before the
 * first render, never from an effect: StrictMode runs effects twice in
 * development, which would send two refreshes (D-106).
 */
export const startSession = (): Promise<void> => {
  if (started) {
    return Promise.resolve();
  }
  started = true;
  listenToOtherTabs();
  setState({ status: "loading" });
  return refreshSession().then((ok) => setState(ok ? { status: "signedIn" } : { status: "anonymous" }));
};

/**
 * Ends the session in this tab: the token and every cached response go first,
 * without waiting for the server (ASVS 14.3.1, D-52). The reason tells the
 * login page what to say and whether to send the next user back to this
 * page: after an expiry yes, after a logout no (D-105).
 */
const endSession = (reason: "expired" | "signedOut", tell = true): void => {
  clearAccessToken();
  queryClient.clear();
  setState({ status: "anonymous", reason });
  if (tell) {
    post({ type: "logout" });
  }
};

/** Signs in. The cache is cleared so nothing from a previous user remains (D-52). */
export const signIn = async (email: string, password: string): Promise<void> => {
  await loginRequest(email, password);
  queryClient.clear();
  setState({ status: "signedIn" });
  post({ type: "login" });
};

/** Signs out locally first, then tells the server; a failed request changes nothing here. */
export const signOut = async (): Promise<void> => {
  endSession("signedOut");
  try {
    await logoutRequest();
  } catch {
    // The local session is already gone; the server ends it on expiry (D-61).
  }
};

// A request that got 401 waits for the shared refresh and is retried once.
// When the refresh fails, the session has ended (D-3).
setUnauthorizedHandler(async () => {
  if (await refreshSession()) {
    return true;
  }
  endSession("expired");
  return false;
});

const post = (message: AuthMessage): void => {
  channel?.postMessage(message);
};

/**
 * Other tabs share the cookie but keep their own token and cache (D-107).
 * Only `login` and `logout` are accepted; nothing else is read from a message.
 */
const listenToOtherTabs = (): void => {
  if (channel || typeof BroadcastChannel === "undefined") {
    return;
  }
  channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = (event: MessageEvent<unknown>) => {
    const type = typeof event.data === "object" && event.data !== null && "type" in event.data ? event.data.type : null;
    if (type === "logout") {
      endSession("signedOut", false);
    } else if (type === "login") {
      clearAccessToken();
      queryClient.clear();
      setState({ status: "loading" });
      void refreshSession().then((ok) => setState(ok ? { status: "signedIn" } : { status: "anonymous" }));
    }
  };
};

/** Test only: returns the module to its state before the first page load. */
export const resetSessionForTests = (): void => {
  state = { status: "loading" };
  listeners.clear();
  inflight = null;
  started = false;
  channel?.close();
  channel = null;
  clearAccessToken();
  queryClient.clear();
};
