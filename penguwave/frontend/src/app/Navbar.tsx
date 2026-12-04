import { Link, NavLink } from "react-router-dom";

/** NavLink marks the current page with aria-current="page" (K31). */
export default function Navbar() {
  return (
    <nav className="navbar">
      <div className="navbar-brand">
        <Link to="/events" style={{ textDecoration: "none", color: "inherit" }}>
          PenguWave 🐧
        </Link>
      </div>
      <div className="navbar-links">
        <NavLink to="/events">Events</NavLink>
        <NavLink to="/users">Users</NavLink>
      </div>
    </nav>
  );
}
