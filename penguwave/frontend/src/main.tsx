import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./app/queryClient";
import { AuthProvider } from "./auth/AuthProvider";
import { startSession } from "./auth/session";
import App from "./app/App.tsx";
import { ToastProvider } from "./components/ui/Toast";
import "./styles/tokens.css";
import "./styles/global.css";

// Restore the session once per page load, before React renders (D-106).
void startSession();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <ToastProvider>
            <App />
          </ToastProvider>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>
);
