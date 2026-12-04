import { Outlet } from "react-router-dom";
import { NO_ACCESS_MESSAGE } from "../../api/errors";
import type { Permission } from "../../api/types";
import { hasPermission } from "../authContext";
import { useAuth } from "../hooks/useAuth";

/**
 * Renders the routes inside only for holders of `permission` (K3), so the
 * page never mounts and sends no request. Display only: the server checks
 * the permission on every request (D-104).
 */
export default function RequirePermission({ permission }: { permission: Permission }) {
  const auth = useAuth();
  if (!hasPermission(auth, permission)) {
    return <p role="alert">{NO_ACCESS_MESSAGE}</p>;
  }
  return <Outlet />;
}
