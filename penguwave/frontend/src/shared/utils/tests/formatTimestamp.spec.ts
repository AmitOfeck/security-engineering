import { describe, expect, it } from "vitest";
import { formatTimestamp } from "../formatTimestamp";

describe("formatTimestamp", () => {
  it("AC-35: shows the time in UTC", () => {
    expect(formatTimestamp("2025-02-18T14:32:01.000Z")).toBe("2025-02-18 14:32:01 UTC");
  });

  it("AC-35: converts an offset to UTC", () => {
    expect(formatTimestamp("2025-02-18T23:30:00+02:00")).toBe("2025-02-18 21:30:00 UTC");
  });

  it("AC-35: shows a value that is not a date as it is", () => {
    expect(formatTimestamp("not a date")).toBe("not a date");
  });

  it("AC-35: no source file calls toLocaleString", () => {
    const sources = import.meta.glob("/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true });
    const callers = Object.entries(sources)
      .filter(([path, text]) => !/\.spec\.tsx?$/.test(path) && String(text).includes("toLocaleString"))
      .map(([path]) => path);
    expect(callers).toEqual([]);
  });
});
