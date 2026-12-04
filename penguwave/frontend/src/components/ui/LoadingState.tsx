import type { ComponentProps } from "react";
import styles from "./LoadingState.module.css";
import { cx } from "./cx";

export type LoadingStateProps = ComponentProps<"p">;

/** Shown while data loads (F10). Announced politely; the text defaults to "Loading…". */
export function LoadingState({ className, children = "Loading…", ...rest }: LoadingStateProps) {
  return (
    <p role="status" className={cx(styles.loading, className)} {...rest}>
      {children}
    </p>
  );
}
