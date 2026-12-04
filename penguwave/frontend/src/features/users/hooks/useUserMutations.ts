import { useMutation, useQueryClient } from "@tanstack/react-query";
import { messageFor } from "../../../api/errors";
import type { NewUser, Role, User, UserStatus } from "../../../api/types";
import { createUser, deleteUser, updateUser, type UserChanges } from "../api/usersApi";
import { useToast } from "../../../components/ui/toastContext";
import { usersQueryKey } from "./useUsers";

const STATUS_DONE: Record<UserStatus, string> = { active: "User enabled", disabled: "User disabled" };

/**
 * Changes to users. Each one refetches the list when it settles, success or
 * not, so a 404 for a user deleted elsewhere drops the row. Results and
 * errors are shown as toasts; the server's message explains a refusal
 * (last active admin, self-action).
 */
export function useUserMutations() {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const refetchUsers = () => queryClient.invalidateQueries({ queryKey: usersQueryKey });
  const showError = (error: unknown) => showToast({ tone: "error", text: messageFor(error) });

  // The server assigns the id and sets the status to active (K15). The
  // variables hold the password, so the form resets this mutation when it
  // settles, and gcTime 0 drops it from the cache as soon as the form is gone.
  const create = useMutation({
    mutationFn: (user: NewUser) => createUser(user),
    onSettled: refetchUsers,
    gcTime: 0,
  });

  const update = useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: UserChanges }) => updateUser(id, changes),
    onSettled: refetchUsers,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteUser(id),
    onSettled: refetchUsers,
  });

  return {
    create,
    changeRole: (user: User, role: Role) =>
      update.mutate(
        { id: user.id, changes: { role } },
        { onSuccess: () => showToast({ tone: "success", text: "Role changed" }), onError: showError },
      ),
    changeStatus: (user: User, status: UserStatus) =>
      update.mutate(
        { id: user.id, changes: { status } },
        { onSuccess: () => showToast({ tone: "success", text: STATUS_DONE[status] }), onError: showError },
      ),
    remove: (user: User) =>
      remove.mutate(user.id, {
        onSuccess: () => showToast({ tone: "success", text: "User deleted" }),
        onError: showError,
      }),
  };
}
