import { describe, expect, it } from "vitest";
import { installFetchMock, json } from "../test/fetchMock";
import { getMe, logout, refresh } from "../auth/api/authApi";
import { exportEvents, getEvent, listEvents } from "../features/events/api/eventsApi";
import { createUser, updateUser } from "../features/users/api/usersApi";

describe("API calls (K12)", () => {
  it("AC-4: refresh and logout are POSTs without a body; me is a GET", async () => {
    const api = installFetchMock()
      .on("POST", "/api/auth/refresh", json(200, { token: "t", user: { id: "1", email: "a@b.io", role: "admin" } }))
      .on("POST", "/api/auth/logout", json(200, { message: "Logged out" }))
      .on("GET", "/api/auth/me", json(200, { id: "1" }));
    await refresh();
    await logout();
    await getMe();

    expect(api.requests.map((r) => `${r.method} ${r.url} ${String(r.body)}`)).toEqual([
      "POST /api/auth/refresh undefined",
      "POST /api/auth/logout undefined",
      "GET /api/auth/me undefined",
    ]);
  });

  it("AC-26: listEvents sends only the filters that are set, plus the page", async () => {
    const api = installFetchMock().on("GET", "/api/events", json(200, { items: [], total: 0, page: 2, pageSize: 20 }));
    await listEvents({ severity: "HIGH", search: "", tag: "phishing" }, 2);

    expect(api.requests[0].url).toBe("/api/events?severity=HIGH&tag=phishing&page=2&pageSize=20");
  });

  it("AC-26: search text is encoded as a query value", async () => {
    const api = installFetchMock().on("GET", "/api/events", json(200, { items: [], total: 0, page: 1, pageSize: 20 }));
    await listEvents({ search: "a&b=c%" }, 1);

    expect(api.requests[0].query.get("search")).toBe("a&b=c%");
    expect(api.requests[0].query.get("page")).toBe("1");
  });

  it("AC-36: exportEvents sends the filters without page or pageSize", async () => {
    const api = installFetchMock().on("GET", "/api/events", json(200, []));
    await exportEvents({ severity: "LOW" });
    await exportEvents({});

    expect(api.requests.map((r) => r.url)).toEqual(["/api/events?severity=LOW", "/api/events"]);
  });

  it("AC-32: the event id is encoded into the path", async () => {
    const api = installFetchMock().on("GET", "/api/events/a%2Fb", json(200, {}));
    await getEvent("a/b");

    expect(api.requests[0].url).toBe("/api/events/a%2Fb");
  });

  it("AC-46: updateUser sends a PATCH with only the changes, to an encoded path", async () => {
    const api = installFetchMock().on("PATCH", "/api/users/a%2Fb%3Fc", json(200, {}));
    await updateUser("a/b?c", { status: "disabled" });

    expect(api.requests[0]).toMatchObject({ method: "PATCH", url: "/api/users/a%2Fb%3Fc", body: { status: "disabled" } });
  });

  it("AC-39: createUser sends email, password and role in the body", async () => {
    const api = installFetchMock().on("POST", "/api/users", json(201, {}));
    await createUser({ email: "new@penguwave.io", password: "a-long-test-password", role: "analyst" });

    expect(api.requests[0].body).toEqual({ email: "new@penguwave.io", password: "a-long-test-password", role: "analyst" });
    expect(api.requests[0].url).not.toContain("password");
  });
});
