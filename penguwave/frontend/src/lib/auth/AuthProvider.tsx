import { useSyncExternalStore, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { getMe } from "./authApi";
import { AuthContext, meQueryKey, type AuthState } from "./authContext";
import { getSessionState, subscribeSession } from "./session";


export interface AuthProviderProps {
  children: ReactNode;
}

/**
 * Turns the session (auth/session.ts) and the current user (`/me`, D-104)
 * into one AuthState. The user is a query, so a demotion shows after
 * `['me']` is invalidated (D-52).
 */
export const AuthProvider = ({ children }: AuthProviderProps) => {
  const session = useSyncExternalStore(subscribeSession, getSessionState);
  const me = useQuery({ queryKey: meQueryKey, queryFn: getMe, enabled: session.status === "signedIn" });

  let auth: AuthState;
  if (session.status === "anonymous") {
    auth = session.reason ? { status: "anonymous", reason: session.reason } : { status: "anonymous" };
  } else if (session.status === "loading" || me.isPending) {
    auth = { status: "loading" };
  } else if (me.isError) {
    auth = { status: "anonymous", reason: "unavailable" };
  } else {
    auth = { status: "authenticated", user: me.data };
  }
  return <AuthContext value={auth}>{children}</AuthContext>;
};
