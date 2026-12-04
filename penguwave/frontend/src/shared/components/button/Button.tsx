import type { ComponentProps } from "react";
import styles from "./Button.module.css";
import { cx } from "@/shared/utils/cx";

export type ButtonVariant = "primary" | "secondary" | "danger";
export type ButtonSize = "md" | "sm";

const variantClass: Record<ButtonVariant, string> = {
  primary: styles.primary,
  secondary: styles.secondary,
  danger: styles.danger,
};

const sizeClass: Record<ButtonSize, string> = {
  md: styles.md,
  sm: styles.sm,
};

export interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

/** A native button. Defaults to type="button" so it never submits a form by accident. */
export const Button = ({
  variant = "secondary",
  size = "md",
  type = "button",
  className,
  ...rest
}: ButtonProps) => {
  return (
    <button
      type={type}
      className={cx(styles.button, variantClass[variant], sizeClass[size], className)}
      {...rest}
    />
  );
};
