import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { NewUser } from "../../api/types";
import { createUser, deleteUser } from "../../api/users";
import { usersQueryKey } from "./useUsers";

/** Changes to users. Each one refetches the list when it settles, success or not. */
export function useUserMutations() {
  const queryClient = useQueryClient();
  const refetchUsers = () => queryClient.invalidateQueries({ queryKey: usersQueryKey });

  // The server assigns the id and sets the status to active (K15). The
  // variables hold the password, so the form resets this mutation when it
  // settles, and gcTime 0 drops it from the cache as soon as the form is gone.
  const create = useMutation({
    mutationFn: (user: NewUser) => createUser(user),
    onSettled: refetchUsers,
    gcTime: 0,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteUser(id),
    onSettled: refetchUsers,
  });

  return { create, remove };
}
