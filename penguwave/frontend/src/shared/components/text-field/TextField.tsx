import { useId, type ComponentProps } from "react";
import styles from "./TextField.module.css";
import shared from "@/shared/components/shared.module.css";
import { cx } from "@/shared/utils/cx";

export type FieldSize = "md" | "sm";

const sizeClass: Record<FieldSize, string> = {
  md: styles.md,
  sm: styles.sm,
};

export interface TextFieldProps extends Omit<ComponentProps<"input">, "size"> {
  /** Visible label text, linked to the input. Always required, even when hidden. */
  label: string;
  /** Hides the label on screen; screen readers still read it. */
  hideLabel?: boolean;
  size?: FieldSize;
}

/** A labelled text input. `className` styles the wrapper; other props go to the input. */
export function TextField({
  label,
  hideLabel = false,
  size = "md",
  id,
  className,
  ...rest
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={inputId} className={cx(styles.label, hideLabel && shared.visuallyHidden)}>
        {label}
      </label>
      <input id={inputId} className={cx(styles.input, sizeClass[size])} {...rest} />
    </div>
  );
}
