import { useState } from "react";
import type { User } from "../../../api/types";
import type { ConfirmDialogProps } from "../../../components/ui/ConfirmDialog";

type RiskyAction = "disable" | "delete";

const TEXT: Record<RiskyAction, { title: string; confirmLabel: string; message: (email: string) => string }> = {
  disable: {
    title: "Disable user",
    confirmLabel: "Disable",
    message: (email) => `Disable ${email}? They are signed out everywhere at once.`,
  },
  delete: {
    title: "Delete user",
    confirmLabel: "Delete",
    message: (email) => `Delete ${email}? This cannot be undone. Their events are kept.`,
  },
};

/**
 * Disable and delete wait for a confirmation that names the user and the
 * effect (K14). `ask` opens the dialog; `dialog` is its props.
 */
export function useConfirmUserAction(actions: Record<RiskyAction, (user: User) => void>) {
  const [pending, setPending] = useState<{ action: RiskyAction; user: User } | null>(null);
  const text = TEXT[pending?.action ?? "delete"];

  const dialog: ConfirmDialogProps = {
    open: pending !== null,
    title: text.title,
    confirmLabel: text.confirmLabel,
    message: pending ? text.message(pending.user.email) : "",
    onCancel: () => setPending(null),
    onConfirm: () => {
      if (pending) actions[pending.action](pending.user);
      setPending(null);
    },
  };

  return { ask: (action: RiskyAction, user: User) => setPending({ action, user }), dialog };
}
