import { describe, expect, it } from "vitest";
import { parseEventQuery, toSearchParams } from "@/pages/Events/hooks/eventQuery";

const parse = (query: string) => parseEventQuery(new URLSearchParams(query));

describe("event query in the URL (D-54, D-55)", () => {
  it("AC-26: reads valid values", () => {
    expect(parse("severity=HIGH&search=phish&tag=lateral-movement&page=3")).toEqual({
      filters: { severity: "HIGH", search: "phish", tag: "lateral-movement" },
      page: 3,
    });
  });

  it.each([
    ["severity=foo", { filters: {}, page: 1 }],
    ["severity=high", { filters: {}, page: 1 }],
    ["page=0", { filters: {}, page: 1 }],
    ["page=abc", { filters: {}, page: 1 }],
    ["page=-1", { filters: {}, page: 1 }],
    ["page=1.5", { filters: {}, page: 1 }],
    ["page=10001", { filters: {}, page: 1 }],
    ["page=10000", { filters: {}, page: 10000 }],
    ["tag=Bad!", { filters: {}, page: 1 }],
    [`tag=${"a".repeat(51)}`, { filters: {}, page: 1 }],
    ["search=", { filters: {}, page: 1 }],
  ])("AC-27: %s is dropped", (query, expected) => {
    expect(parse(query)).toEqual(expected);
  });

  it("AC-27: a 300-character search is cut to 200", () => {
    expect(parse(`search=${"x".repeat(300)}`).filters.search).toHaveLength(200);
  });

  it("AC-26: writes only set values, in a fixed order, without page 1", () => {
    expect(toSearchParams({ filters: { tag: "t", severity: "LOW", search: "" }, page: 1 }).toString()).toBe(
      "severity=LOW&tag=t",
    );
    expect(toSearchParams({ filters: { search: "a&b" }, page: 2 }).toString()).toBe("search=a%26b&page=2");
  });
});
