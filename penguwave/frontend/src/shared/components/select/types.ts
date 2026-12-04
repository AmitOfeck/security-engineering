import type { ComponentProps } from "react";
import type { FieldSize } from "@/shared/components/text-field";

/** One entry of a select: the value sent and the text shown (D-124). */
export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

export interface SelectProps<T extends string>
  extends Omit<ComponentProps<"select">, "size" | "value" | "defaultValue" | "onChange" | "children"> {
  /** Visible label text, linked to the select. Always required, even when hidden. */
  label: string;
  /** Hides the label on screen; screen readers still read it. */
  hideLabel?: boolean;
  size?: FieldSize;
  options: SelectOption<T>[];
  value: T;
  /** Called only with a value from `options`. */
  onValueChange: (value: T) => void;
}
