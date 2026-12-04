import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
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
      "/api": { target: "http://localhost:3001", xfwd: true },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
});
