import type { ComponentProps } from "react";
import shared from "@/shared/components/shared.module.css";
import { cx } from "@/shared/utils/cx";

export type EmptyStateProps = ComponentProps<"p">;

/** The message shown when a list has nothing to display (F10). Announced politely to screen readers. */
export const EmptyState = ({ className, ...rest }: EmptyStateProps) => (
  <p role="status" className={cx(shared.statusText, className)} {...rest} />
);
