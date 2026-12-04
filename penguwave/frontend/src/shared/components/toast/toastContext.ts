import { createContext, useContext } from "react";

export type ToastTone = "success" | "error";

export interface ToastMessage {
  tone: ToastTone;
  /** Shown as text, never as HTML. */
  text: string;
}

export const ToastContext = createContext<(toast: ToastMessage) => void>(() => {});

/** Returns `showToast`; needs a ToastProvider above. */
export const useToast = (): (toast: ToastMessage) => void => {
  return useContext(ToastContext);
};
