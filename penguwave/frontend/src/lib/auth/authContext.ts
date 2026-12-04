import { createContext } from "react";
import type { Me, Permission } from "@shared/types";

/** One typed state instead of separate flags (D-53). */
export type AuthState =
  | { status: "loading" }
  | { status: "authenticated"; user: Me }
  | { status: "anonymous"; reason?: "expired" | "signedOut" | "unavailable" };

export const AuthContext = createContext<AuthState>({ status: "loading" });

/** The current user query (D-52). Invalidate it to pick up a role change. */
export const meQueryKey = ["me"] as const;

/** Display only: the server checks every request (D-104, security.md). */
export const hasPermission = (auth: AuthState, ...permissions: Permission[]): boolean => {
  return auth.status === "authenticated" && permissions.some((p) => auth.user.permissions.includes(p));
};
