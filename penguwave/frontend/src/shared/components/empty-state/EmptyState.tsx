import type { ComponentProps } from "react";
import styles from "./EmptyState.module.css";
import { cx } from "@/shared/utils/cx";

export type EmptyStateProps = ComponentProps<"p">;

/** The message shown when a list has nothing to display (F10). Announced politely to screen readers. */
export function EmptyState({ className, ...rest }: EmptyStateProps) {
  return <p role="status" className={cx(styles.empty, className)} {...rest} />;
}
