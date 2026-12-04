import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteUser } from "../../api/users";
import { usersQueryKey } from "./useUsers";

/** Changes to users. Each one refetches the list when it settles, success or not. */
export function useUserMutations() {
  const queryClient = useQueryClient();
  const refetchUsers = () => queryClient.invalidateQueries({ queryKey: usersQueryKey });

  const remove = useMutation({
    mutationFn: (id: string) => deleteUser(id),
    onSettled: refetchUsers,
  });

  return { remove };
}
