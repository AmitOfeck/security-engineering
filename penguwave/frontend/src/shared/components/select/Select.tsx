import { useId, type ComponentProps } from "react";
import styles from "./Select.module.css";
import shared from "@/shared/components/shared.module.css";
import { cx } from "@/shared/utils/cx";
import type { FieldSize } from "@/shared/components/text-field";

const sizeClass: Record<FieldSize, string> = {
  md: styles.md,
  sm: styles.sm,
};

export interface SelectProps extends Omit<ComponentProps<"select">, "size"> {
  /** Visible label text, linked to the select. Always required, even when hidden. */
  label: string;
  /** Hides the label on screen; screen readers still read it. */
  hideLabel?: boolean;
  size?: FieldSize;
}

/** A labelled native select; pass <option> elements as children. `className` styles the wrapper. */
export function Select({
  label,
  hideLabel = false,
  size = "md",
  id,
  className,
  children,
  ...rest
}: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={selectId} className={cx(styles.label, hideLabel && shared.visuallyHidden)}>
        {label}
      </label>
      <select id={selectId} className={cx(styles.select, sizeClass[size])} {...rest}>
        {children}
      </select>
    </div>
  );
}
