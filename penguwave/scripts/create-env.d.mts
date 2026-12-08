// Types for create-env.mjs, so the backend's TypeScript test can import it.
export const DEMO_USERS: readonly (readonly [
  email: string,
  variable: string,
])[];
export function demoPassword(): string;
export function fillTemplate(
  template: string,
  values: Record<string, string>,
): string;
export function createEnv(
  example: string,
  target: string,
): Record<string, string> | null;
