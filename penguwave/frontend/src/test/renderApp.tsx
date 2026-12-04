/* eslint-disable react-refresh/only-export-components -- test helpers, never hot-reloaded */
import type { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { queryClient } from "../app/queryClient";
import { AuthProvider } from "../auth/AuthProvider";
import { ToastProvider } from "../components/ui/Toast";

/** Renders with the real query client, auth provider, toasts and an in-memory router. */
export function renderWithProviders(ui: ReactNode, entry: { pathname: string; search?: string; state?: unknown }) {
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[entry]}>
          <ToastProvider>{ui}</ToastProvider>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

/** Shows where the router is, so a test can assert a redirect. */
export function CurrentLocation() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}
