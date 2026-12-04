import { describe, expect, it } from "vitest";
import { installFetchMock, json } from "../test/fetchMock";
import { login } from "../auth/api/authApi";
import { request } from "./client";
import { deleteUser, getUsers } from "../features/users/api/usersApi";
import { ApiError } from "./errors";

describe("api client", () => {
  it("AC-6 (5a): calls the API through the relative /api path", async () => {
    const api = installFetchMock()
      .on("POST", "/api/auth/login", json(200, { token: "t" }))
      .on("GET", "/api/users", json(200, []));
    await login("a@b.io", "secret-password");
    await getUsers();

    expect(api.requests.map((r) => r.url)).toEqual(["/api/auth/login", "/api/users"]);
  });

  it("AC-7 (5a): encodes the user id placed in the request path", async () => {
    const api = installFetchMock().on("DELETE", "/api/users/a%2Fb%3Fc", json(200, { message: "User deleted" }));
    await deleteUser("a/b?c");

    expect(api.requests[0].url).toBe("/api/users/a%2Fb%3Fc");
  });

  it("AC-54: returns the parsed body of a 2xx response", async () => {
    installFetchMock().on("GET", "/api/users", json(200, [{ id: "1" }]));
    await expect(request("/users")).resolves.toEqual([{ id: "1" }]);
  });

  it("AC-54: a 4xx becomes an ApiError carrying the server's message", async () => {
    installFetchMock().on("POST", "/api/users", json(409, { error: "Email already exists" }));
    const error = await request("/users", { method: "POST", body: {} }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, serverMessage: "Email already exists" });
  });

  it("AC-9: a 429 carries Retry-After in seconds", async () => {
    installFetchMock().on("GET", "/api/users", json(429, { error: "Too many requests" }, { "Retry-After": "42" }));
    await expect(request("/users")).rejects.toMatchObject({ status: 429, retryAfter: 42 });
  });

  it("AC-54: a non-JSON 500 becomes an ApiError without a message", async () => {
    installFetchMock().on("GET", "/api/users", new Response("<html>bad gateway</html>", { status: 502 }));
    await expect(request("/users")).rejects.toMatchObject({ status: 502, serverMessage: undefined });
  });

  it("AC-54: a network failure becomes an ApiError with status 0", async () => {
    installFetchMock().on("GET", "/api/users", () => Promise.reject(new TypeError("Failed to fetch")));
    await expect(request("/users")).rejects.toMatchObject({ status: 0 });
  });

  it("AC-54: sends a JSON body with its content type", async () => {
    const api = installFetchMock().on("POST", "/api/users", json(201, {}));
    await request("/users", { method: "POST", body: { email: "x@y.io" } });

    expect(api.requests[0].headers["content-type"]).toBe("application/json");
    expect(api.requests[0].body).toEqual({ email: "x@y.io" });
  });
});
