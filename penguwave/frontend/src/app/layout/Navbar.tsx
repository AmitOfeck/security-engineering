import { Link, NavLink } from "react-router-dom";
import { Button } from "@/shared/components/button";
import { hasPermission, useAuth, useLogout } from "@/lib/auth";
import shared from "@/shared/components/shared.module.css";
import { APP_TEXT } from "@/app/constants";
import styles from "./Navbar.module.css";

/**
 * Links follow the user's permissions from /me (K14). Display only: the
 * server checks every request. NavLink marks the current page with
 * aria-current="page" (K31).
 */
const Navbar = () => {
  const auth = useAuth();
  const logout = useLogout();

  return (
    <nav className={styles.navbar}>
      <div className={styles.brand}>
        <Link to="/events">
          {APP_TEXT.brand}
        </Link>
      </div>
      <div className={styles.links}>
        {hasPermission(auth, "events:read:all", "events:read:own") && <NavLink to="/events">{APP_TEXT.nav.events}</NavLink>}
        {hasPermission(auth, "users:manage") && <NavLink to="/users">{APP_TEXT.nav.users}</NavLink>}
        {auth.status === "authenticated" && (
          <>
            <span className={shared.mutedText}>{auth.user.email}</span>
            <Button size="sm" onClick={logout}>
              {APP_TEXT.nav.logout}
            </Button>
          </>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
