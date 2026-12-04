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

// Every file under src, tests included (paths only).
const allPaths = Object.keys(import.meta.glob("/src/**/*.{ts,tsx}"));

// The shared wire types, read as text to learn the names they declare.
const sharedTypes = Object.values(
  import.meta.glob("@shared/types/*.ts", { query: "?raw", import: "default", eager: true }),
).map(String);
const sharedNames = sharedTypes.flatMap((text) =>
  [...text.matchAll(/^export (?:const|interface|type|function) (\w+)/gm)].map((match) => match[1]),
);

describe("layout rules (D-118, D-121)", () => {
  it("tests end in .spec and sit in a tests/ folder (D-118)", () => {
    const misplaced = allPaths.filter(
      (path) => /\.test\.tsx?$/.test(path) || (/\.spec\.tsx?$/.test(path) && !path.includes("/tests/")),
    );
    expect(misplaced).toEqual([]);
  });

  it("the check sees the shared types", () => {
    expect(sharedNames).toEqual(expect.arrayContaining(["SecurityEvent", "User", "ROLES", "isRole"]));
  });

  it("no source file declares again a type, list or guard from @shared/types (D-121)", () => {
    const declaration = new RegExp(`^\\s*(?:export\\s+)?(?:interface|type|const|function) (?:${sharedNames.join("|")})\\b`, "m");
    const offenders = sources.filter(([, text]) => declaration.test(String(text))).map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});

describe("placement rules (D-129)", () => {
  // A page component that uses nothing of its page (its hooks, constants or
  // the wire types) is generic and belongs in src/shared/components.
  it("every page component uses its page or the wire types", () => {
    const generic = sources
      .filter(([path]) => /^\/src\/pages\/(\w+)\/components\//.test(path))
      .filter(([path, text]) => {
        const page = path.split("/")[3];
        return !String(text).includes(`@/pages/${page}/`) && !String(text).includes("@shared/types");
      })
      .map(([path]) => path);
    expect(generic).toEqual([]);
  });
});
