import { useCallback, useRef, useState, type ReactNode } from "react";
import styles from "./Toast.module.css";
import { cx } from "@/shared/utils/cx";
import { ToastContext, type ToastMessage } from "./toastContext";

/** How long a toast stays on screen. */
export const TOAST_MS = 5000;

interface ShownToast extends ToastMessage {
  id: number;
}

export interface ToastProviderProps {
  children: ReactNode;
}

/**
 * Shows short messages after an action. Success uses role="status" and
 * errors role="alert", so screen readers announce them. Each toast closes
 * after five seconds or with its close button.
 */
export const ToastProvider = ({ children }: ToastProviderProps) => {
  const [toasts, setToasts] = useState<ShownToast[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((shown) => shown.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: ToastMessage) => {
      const id = ++nextId.current;
      setToasts((shown) => [...shown, { ...toast, id }]);
      setTimeout(() => dismiss(id), TOAST_MS);
    },
    [dismiss],
  );

  return (
    <ToastContext value={showToast}>
      {children}
      <div className={styles.region}>
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.tone === "error" ? "alert" : "status"}
            className={cx(styles.toast, toast.tone === "error" ? styles.error : styles.success)}
          >
            <span>{toast.text}</span>
            <button type="button" className={styles.close} aria-label="Dismiss" onClick={() => dismiss(toast.id)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  );
};
