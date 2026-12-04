import { Outlet } from "react-router-dom";
import { NO_ACCESS_MESSAGE } from "@/lib/api/errors";
import type { Permission } from "@shared/types";
import { ErrorState } from "@/shared/components/error-state";
import { hasPermission } from "./authContext";
import { useAuth } from "./useAuth";

export interface RequirePermissionProps {
  permission: Permission;
}

/**
 * Renders the routes inside only for holders of `permission` (K3), so the
 * page never mounts and sends no request. Display only: the server checks
 * the permission on every request (D-104).
 */
const RequirePermission = ({ permission }: RequirePermissionProps) => {
  const auth = useAuth();
  if (!hasPermission(auth, permission)) {
    return <ErrorState message={NO_ACCESS_MESSAGE} />;
  }
  return <Outlet />;
};

export default RequirePermission;
