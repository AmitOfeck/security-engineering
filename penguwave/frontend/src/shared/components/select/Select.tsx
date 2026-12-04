import { useId, type ChangeEvent } from "react";
import styles from "@/shared/components/field.module.css";
import shared from "@/shared/components/shared.module.css";
import { cx } from "@/shared/utils/cx";
import type { FieldSize } from "@/shared/components/text-field";
import type { SelectProps } from "./types";

const sizeClass: Record<FieldSize, string> = {
  md: styles.md,
  sm: styles.sm,
};

/**
 * A labelled native select built from typed options (D-124). It reports only
 * values from `options`, so callers need no check of their own.
 * `className` styles the wrapper.
 */
export const Select = <T extends string>({
  label,
  hideLabel = false,
  size = "md",
  id,
  className,
  options,
  value,
  onValueChange,
  ...rest
}: SelectProps<T>) => {
  const generatedId = useId();
  const selectId = id ?? generatedId;

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const chosen = options.find((option) => option.value === event.target.value);
    if (chosen) onValueChange(chosen.value);
  };

  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={selectId} className={cx(styles.label, hideLabel && shared.visuallyHidden)}>
        {label}
      </label>
      <select
        id={selectId}
        className={cx(styles.control, sizeClass[size])}
        value={value}
        onChange={handleChange}
        {...rest}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
};
