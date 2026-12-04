import { afterEach, describe, expect, it } from "vitest";
import { clearAccessToken, getAccessToken } from "../auth/token";
import { installFetchMock, json } from "../test/fetchMock";
import { login } from "../auth/api/authApi";
import { getUsers } from "../features/users/api/usersApi";

afterEach(() => {
  clearAccessToken();
  localStorage.clear();
  sessionStorage.clear();
});

describe("access token (K9)", () => {
  it("AC-10: a successful login keeps the token in memory, never in browser storage", async () => {
    installFetchMock().on("POST", "/api/auth/login", json(200, { token: "access-token-value" }));
    await login("analyst@penguwave.io", "a-long-test-password");

    expect(getAccessToken()).toBe("access-token-value");
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it("AC-10: a failed login stores nothing", async () => {
    installFetchMock().on("POST", "/api/auth/login", json(401, { error: "Invalid email or password" }));
    await expect(login("x@y.io", "wrong-password-xx")).rejects.toMatchObject({ status: 401 });

    expect(getAccessToken()).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("AC-11: the token goes only as a Bearer header, and never to the cookie routes", async () => {
    const api = installFetchMock()
      .on("POST", "/api/auth/login", json(200, { token: "access-token-value" }))
      .on("GET", "/api/users", json(200, []));
    await login("admin@penguwave.io", "a-long-test-password");
    await getUsers();

    const [loginCall, usersCall] = api.requests;
    expect(loginCall.headers.authorization).toBeUndefined();
    expect(usersCall.headers.authorization).toBe("Bearer access-token-value");
    expect(api.requests.every((r) => !r.url.includes("access-token-value"))).toBe(true);
  });
});
