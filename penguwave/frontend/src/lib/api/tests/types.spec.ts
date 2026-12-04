import { describe, expectTypeOf, it } from "vitest";
import type { SecurityEvent, User } from "@shared/types";

// Checked by tsc (npm run build), not at run time.
describe("API types match api-spec.md (K10)", () => {
  it("AC-25: SecurityEvent has no owner id; the API never returns it (D-13)", () => {
    expectTypeOf<SecurityEvent>().not.toHaveProperty("userId");
  });

  it("AC-38: User has no password; the API never returns one", () => {
    expectTypeOf<User>().not.toHaveProperty("password");
    expectTypeOf<keyof User>().toEqualTypeOf<"id" | "email" | "role" | "status">();
  });
});
