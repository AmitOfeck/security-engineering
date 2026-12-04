import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteUser, getUsers, login } from "./client";

function mockFetch() {
  const fetchMock = vi.fn().mockImplementation(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api", () => {
  it("AC-6: calls the API through the relative /api path", async () => {
    const fetchMock = mockFetch();
    await login("a@b.io", "secret-password");
    await getUsers();

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/auth/login", "/api/users"]);
  });

  it("AC-7: encodes the user id placed in the request path", async () => {
    const fetchMock = mockFetch();
    await deleteUser("a/b?c");

    expect(fetchMock).toHaveBeenCalledWith("/api/users/a%2Fb%3Fc", expect.anything());
  });
});
