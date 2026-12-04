// The app is typed for the browser, without Node's types. sourceRules.spec.ts
// reads the CSS Modules from disk, because under Vitest a CSS import gives no
// text; this declares the one Node function it uses.
declare module "node:fs" {
  export function readFileSync(path: string, encoding: "utf8"): string;
}
