import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";

/**
 * Content Security Policy for the built app (K33, D-145). The browser runs
 * only scripts and styles served by this origin: no inline code, no other
 * sites, no framing. `npm run preview` sends it, so the build is tested
 * against it; in production the reverse proxy sends the same header (README).
 * The dev server is not covered: hot reload injects inline code.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join("; ");

/**
 * The backend's port for the dev proxy: PORT from the environment, else PORT
 * from backend/.env (the file the backend reads), else 3001. One setting moves
 * both, so a busy 3001 is fixed without editing code.
 */
const apiPort = (mode: string): string => {
  const backendDir = fileURLToPath(new URL("../backend", import.meta.url));
  return loadEnv(mode, backendDir, "PORT").PORT || "3001";
};

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // Imports use @/ for src (D-119) and @shared for the types shared with the backend (D-121).
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@shared": fileURLToPath(new URL("../shared", import.meta.url)),
    },
  },
  server: {
    // ../shared sits outside this folder; the dev server may serve it.
    fs: { allow: [".", "../shared"] },
    // Single origin in development: the browser calls /api on this server (D-10).
    // xfwd adds X-Forwarded-For, so the backend, started with
    // TRUST_PROXY=loopback, sees the browser's address for rate limits and
    // security logs instead of the proxy's (D-69).
    proxy: {
      "/api": { target: `http://localhost:${apiPort(mode)}`, xfwd: true },
    },
  },
  preview: {
    headers: { "Content-Security-Policy": CONTENT_SECURITY_POLICY },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
}));
