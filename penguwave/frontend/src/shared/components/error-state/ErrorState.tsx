import type { ComponentProps } from "react";
import { Button } from "@/shared/components/button";
import shared from "@/shared/components/shared.module.css";
import styles from "./ErrorState.module.css";
import { cx } from "@/shared/utils/cx";

export interface ErrorStateProps extends Omit<ComponentProps<"div">, "children"> {
  /** The text to show, already mapped for users (api/errors.ts `messageFor`). */
  message: string;
  /** Shows a Retry button when given. */
  onRetry?: () => void;
}

/** Shown when loading fails (F10). Announced at once; the message is text only. */
export const ErrorState = ({ message, onRetry, className, ...rest }: ErrorStateProps) => {
  return (
    <div role="alert" className={cx(shared.inlineRow, className)} {...rest}>
      <p className={styles.message}>{message}</p>
      {onRetry && (
        <Button size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
};
