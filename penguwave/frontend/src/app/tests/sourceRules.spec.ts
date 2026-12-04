import { describe, expect, it } from "vitest";

// Every source file except tests, which name these on purpose.
const sources = Object.entries(
  import.meta.glob("/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }),
).filter(([path]) => !/\.spec\.tsx?$/.test(path) && !path.startsWith("/src/test/") && path !== "/src/test-setup.ts");

describe("source rules (frontend.md)", () => {
  it.each([
    ["innerHTML", "renders HTML from data (K4)"],
    ["dangerouslySetInnerHTML", "renders HTML from data (K4)"],
    ["console.", "can leak tokens or passwords (K8)"],
    ["localStorage", "is readable by any script (K9)"],
    ["sessionStorage", "is readable by any script (K9)"],
    ["style={{", "bypasses the design tokens (K24)"],
  ])("AC-53: no source file contains %s, which %s", (needle) => {
    const offenders = sources.filter(([, text]) => String(text).includes(needle)).map(([path]) => path);
    expect(offenders).toEqual([]);
  });

  it("AC-53: the check sees the source files", () => {
    expect(sources.length).toBeGreaterThan(40);
  });
});
