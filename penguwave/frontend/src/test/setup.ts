import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { takeFetchMock } from "./fetchMock";

afterEach(() => {
  cleanup();
  const mock = takeFetchMock();
  vi.unstubAllGlobals();
  // Every request a test does not expect fails it (testing.md, D-108).
  if (mock && mock.unmatched.length > 0) {
    throw new Error(`Unexpected requests: ${mock.unmatched.join(", ")}`);
  }
});
