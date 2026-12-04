export const DEFAULT_RETURN_TO = "/events";

/** C0 controls, DEL and C1 controls. */
const hasControl = (value: string): boolean => {
  return [...value].some((c) => {
    const code = c.charCodeAt(0);
    return code < 0x20 || (code >= 0x7f && code <= 0x9f);
  });
};

/**
 * Where to go after login (D-105). The target comes from router state, never
 * from the query string, and must be a path on this site: one leading `/`,
 * not `//` or `/\` (both mean another host), no control characters, raw or
 * percent-encoded, and the same origin once parsed. Anything else is `/events`.
 */
export const returnTo = (target: unknown): string => {
  if (typeof target !== "string" || !target.startsWith("/") || target.startsWith("//") || target.startsWith("/\\")) {
    return DEFAULT_RETURN_TO;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(target);
  } catch {
    return DEFAULT_RETURN_TO;
  }
  if (hasControl(target) || hasControl(decoded)) {
    return DEFAULT_RETURN_TO;
  }
  const url = new URL(target, window.location.origin);
  if (url.origin !== window.location.origin) {
    return DEFAULT_RETURN_TO;
  }
  return `${url.pathname}${url.search}${url.hash}`;
};

/** Reads `from` out of router state, which can hold anything. */
export const returnToFromState = (state: unknown): string => {
  const from = typeof state === "object" && state !== null && "from" in state ? state.from : undefined;
  return returnTo(from);
};
