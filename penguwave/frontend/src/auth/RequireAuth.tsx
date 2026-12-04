import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./useAuth";

/**
 * Gate for every protected route (K7). While the session is unknown nothing
 * renders, so no protected page sends a request. A signed-out visitor goes
 * to /login, which brings them back here afterwards (D-105).
 * Display only: the server checks every request.
 */
export default function RequireAuth() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === "loading") {
    return null;
  }
  if (auth.status === "anonymous") {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  return <Outlet />;
}
