import { useEffect, useId, useRef } from "react";
import { Button } from "@/shared/components/button";
import styles from "./ConfirmDialog.module.css";

export interface ConfirmDialogProps {
  open: boolean;
  /** Names the dialog. */
  title: string;
  /** Describes the dialog: what happens on confirm. Text only. */
  message: string;
  confirmLabel: string;
  /** Disables the confirm button while the action runs. */
  pending?: boolean;
  onConfirm: () => void;
  /** Called by Cancel and by Escape. */
  onCancel: () => void;
}

/**
 * Asks before a destructive action (K14). A native <dialog> opened with
 * showModal(), so the page behind it is inert. Focus starts on Cancel, the
 * safe choice, and returns to the element that had it when the dialog closes.
 */
export const ConfirmDialog = ({ open, title, message, confirmLabel, pending = false, onConfirm, onCancel }: ConfirmDialogProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const messageId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    cancelRef.current?.focus();
    return () => {
      dialog.close();
      opener?.focus();
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      className={styles.dialog}
      onCancel={(event) => {
        // Escape: let React's state close the dialog, not the browser.
        event.preventDefault();
        onCancel();
      }}
    >
      {open && (
        <>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          <p id={messageId} className={styles.message}>
            {message}
          </p>
          <div className={styles.actions}>
            <Button ref={cancelRef} onClick={onCancel}>
              Cancel
            </Button>
            <Button variant="danger" disabled={pending} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        </>
      )}
    </dialog>
  );
};
