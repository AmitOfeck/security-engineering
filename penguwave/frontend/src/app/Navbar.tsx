import { Link, NavLink } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { hasPermission } from "../auth/authContext";
import { useAuth } from "../auth/useAuth";
import { useLogout } from "../auth/useLogout";

/**
 * Links follow the user's permissions from /me (K14). Display only: the
 * server checks every request. NavLink marks the current page with
 * aria-current="page" (K31).
 */
export default function Navbar() {
  const auth = useAuth();
  const logout = useLogout();

  return (
    <nav className="navbar">
      <div className="navbar-brand">
        <Link to="/events" style={{ textDecoration: "none", color: "inherit" }}>
          PenguWave 🐧
        </Link>
      </div>
      <div className="navbar-links">
        {hasPermission(auth, "events:read:all", "events:read:own") && <NavLink to="/events">Events</NavLink>}
        {hasPermission(auth, "users:manage") && <NavLink to="/users">Users</NavLink>}
        {auth.status === "authenticated" && (
          <>
            <span className="navbar-user">{auth.user.email}</span>
            <Button size="sm" onClick={logout}>
              Logout
            </Button>
          </>
        )}
      </div>
    </nav>
  );
}
