import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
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
    setupFiles: ["./src/test/setup.ts"],
  },
});
