import type { ComponentProps } from "react";
import styles from "./Badge.module.css";
import { cx } from "@/shared/utils/cx";

export type BadgeTone = "high" | "medium" | "low" | "success" | "neutral";

const toneClass: Record<BadgeTone, string> = {
  high: styles.high,
  medium: styles.medium,
  low: styles.low,
  success: styles.success,
  neutral: styles.neutral,
};

export interface BadgeProps extends ComponentProps<"span"> {
  tone?: BadgeTone;
}

/** A short status label, such as an event severity or a user status. */
export const Badge = ({ tone = "neutral", className, ...rest }: BadgeProps) => {
  return <span className={cx(styles.badge, toneClass[tone], className)} {...rest} />;
};
