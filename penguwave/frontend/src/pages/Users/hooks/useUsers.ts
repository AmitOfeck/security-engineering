import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isApiError } from "@/lib/api/errors";
import { getUsers } from "@/pages/Users/api/usersApi";
import { meQueryKey } from "@/lib/auth";

export const usersQueryKey = ["users"] as const;

/**
 * Every user, from the server (K1). A 403 means this admin lost
 * users:manage since /me was read, so /me is fetched again and the page
 * and the Users link follow the new permissions (D-52, D-104).
 */
export const useUsers = () => {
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
};
