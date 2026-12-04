import { describe, expect, it } from "vitest";
import { returnTo, returnToFromState } from "../returnTo";

describe("returnTo (D-105)", () => {
  it.each([
    ["//evil.com"],
    ["/\\evil.com"],
    ["https://evil.com/x"],
    ["javascript:alert(1)"],
    ["/events%0a"],
    ["/events\n"],
    ["/events%"],
    [""],
    ["events"],
    [null],
    [42],
    [{ pathname: "/users" }],
  ])("AC-7: %j leads to /events", (target) => {
    expect(returnTo(target)).toBe("/events");
  });

  it.each([["/events?severity=HIGH"], ["/events/evt-001"], ["/users"]])("AC-7: keeps %s", (target) => {
    expect(returnTo(target)).toBe(target);
  });

  it("AC-7: reads `from` out of router state and ignores anything else", () => {
    expect(returnToFromState({ from: "/users" })).toBe("/users");
    expect(returnToFromState({ from: "//evil.com" })).toBe("/events");
    expect(returnToFromState("/users")).toBe("/events");
    expect(returnToFromState(null)).toBe("/events");
  });
});
