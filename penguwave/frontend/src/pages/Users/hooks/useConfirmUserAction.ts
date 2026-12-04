import { useState } from "react";
import type { User } from "@shared/types";
import type { ConfirmDialogProps } from "@/shared/components/confirm-dialog";
import { USERS_TEXT } from "@/pages/Users/constants";

type RiskyAction = keyof typeof USERS_TEXT.confirm;

/**
 * Disable and delete wait for a confirmation that names the user and the
 * effect (K14). `ask` opens the dialog; `dialog` is its props.
 */
export const useConfirmUserAction = (actions: Record<RiskyAction, (user: User) => void>) => {
  const [pending, setPending] = useState<{ action: RiskyAction; user: User } | null>(null);
  const text = USERS_TEXT.confirm[pending?.action ?? "delete"];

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
};
