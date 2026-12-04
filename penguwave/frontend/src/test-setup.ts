import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { takeFetchMock } from "@/test/fetchMock";
import { installDialogStubs } from "@/test/browserFakes";
import { queryClient } from "@/app/queryClient";

installDialogStubs();

// Tests keep the retry rules (D-112) but not the wait between tries.
queryClient.setDefaultOptions({
  ...queryClient.getDefaultOptions(),
  queries: { ...queryClient.getDefaultOptions().queries, retryDelay: 0 },
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  const mock = takeFetchMock();
  vi.unstubAllGlobals();
  // Every request a test does not expect fails it (testing.md, D-108).
  if (mock && mock.unmatched.length > 0) {
    throw new Error(`Unexpected requests: ${mock.unmatched.join(", ")}`);
  }
});
