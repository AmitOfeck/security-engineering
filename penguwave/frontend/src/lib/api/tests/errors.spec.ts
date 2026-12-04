import { describe, expect, it } from "vitest";
import { ApiError, GENERIC_MESSAGE, messageFor, parseRetryAfter } from "../errors";

describe("messageFor", () => {
  it("AC-8: a 401 at login has one fixed message, whatever the server says", () => {
    expect(messageFor(new ApiError(401, "anything"), "login")).toBe("Invalid email or password");
  });

  it("AC-15: a 401 elsewhere means the session ended", () => {
    expect(messageFor(new ApiError(401))).toBe("Your session has ended. Sign in again.");
  });

  it("AC-9: a 429 names the wait from Retry-After", () => {
    expect(messageFor(new ApiError(429, "Too many requests", 42))).toBe("Too many requests. Try again in 42 seconds.");
    expect(messageFor(new ApiError(429))).toBe("Too many requests. Try again later.");
  });

  it("AC-24: a 403 says the user has no access", () => {
    expect(messageFor(new ApiError(403, "Forbidden"))).toBe("You do not have access to this page.");
  });

  it.each([400, 404, 409])("AC-40: a %i shows the server's message", (status) => {
    expect(messageFor(new ApiError(status, "Email already exists"))).toBe("Email already exists");
  });

  it("AC-37: a 5xx never shows server text", () => {
    expect(messageFor(new ApiError(500, "stack trace here"))).toBe(GENERIC_MESSAGE);
  });

  it("AC-37: a network failure and an unknown error get fixed messages", () => {
    expect(messageFor(new ApiError(0))).toMatch(/Cannot reach the server/);
    expect(messageFor(new Error("boom"))).toBe(GENERIC_MESSAGE);
  });
});

describe("parseRetryAfter", () => {
  it("AC-9: reads whole seconds and ignores anything else", () => {
    expect(parseRetryAfter("42")).toBe(42);
    expect(parseRetryAfter(null)).toBeUndefined();
    expect(parseRetryAfter("Wed, 21 Oct 2015 07:28:00 GMT")).toBeUndefined();
    expect(parseRetryAfter("-1")).toBeUndefined();
  });
});
