import { vi } from "vitest";

/** A request the code under test sent through `fetch`. */
export interface RecordedRequest {
  method: string;
  /** Path and query, for example `/api/events?page=1&pageSize=20`. */
  url: string;
  path: string;
  query: URLSearchParams;
  headers: Record<string, string>;
  body: unknown;
}

type Reply = Response | Promise<Response>;
type Handler = (request: RecordedRequest) => Reply;

/**
 * A fake `fetch` (D-108): routes are matched by method and path, every request
 * is recorded, and an unmatched request fails the test (checked in
 * `src/test/setup.ts`). Later routes for the same key replace earlier ones.
 */
export class FetchMock {
  readonly requests: RecordedRequest[] = [];
  readonly unmatched: string[] = [];
  private readonly routes = new Map<string, Handler>();

  on(method: string, path: string, handler: Handler | Response): this {
    this.routes.set(`${method} ${path}`, typeof handler === "function" ? handler : () => handler.clone());
    return this;
  }

  /** Requests to one route, in order. */
  calls(method: string, path: string): RecordedRequest[] {
    return this.requests.filter((r) => r.method === method && r.path === path);
  }

  readonly fetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input), "http://localhost");
    const method = (init.method ?? "GET").toUpperCase();
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    const body = typeof init.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
    const recorded: RecordedRequest = {
      method,
      url: url.pathname + url.search,
      path: url.pathname,
      query: url.searchParams,
      headers,
      body,
    };
    this.requests.push(recorded);
    const handler = this.routes.get(`${method} ${url.pathname}`);
    if (!handler) {
      this.unmatched.push(`${method} ${recorded.url}`);
      throw new TypeError(`Unmatched request: ${method} ${recorded.url}`);
    }
    return handler(recorded);
  };
}

let current: FetchMock | null = null;

/** Replaces the global `fetch` for this test. */
export const installFetchMock = (): FetchMock => {
  current = new FetchMock();
  vi.stubGlobal("fetch", current.fetch);
  return current;
};

/** Called after each test by the setup file. */
export const takeFetchMock = (): FetchMock | null => {
  const mock = current;
  current = null;
  return mock;
};

/** A JSON response. */
export const json = (status: number, body: unknown, headers: Record<string, string> = {}): Response => {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
};
