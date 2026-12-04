import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isApiError } from "../../../api/errors";
import { getUsers } from "../api/usersApi";
import { meQueryKey } from "../../../auth/authContext";

export const usersQueryKey = ["users"] as const;

/**
 * Every user, from the server (K1). A 403 means this admin lost
 * users:manage since /me was read, so /me is fetched again and the page
 * and the Users link follow the new permissions (D-52, D-104).
 */
export function useUsers() {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: usersQueryKey,
    queryFn: async () => {
      try {
        return await getUsers();
      } catch (error) {
        if (isApiError(error, 403)) {
          void queryClient.invalidateQueries({ queryKey: meQueryKey });
        }
        throw error;
      }
    },
  });
}
