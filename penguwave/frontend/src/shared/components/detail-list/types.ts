import type { ReactNode } from "react";

/** One label–value pair of a record (D-126). */
export interface DetailField<T> {
  /** Unique within the list; used as the React key. */
  key: string;
  label: string;
  renderValue: (item: T) => ReactNode;
  valueClassName?: string;
}

export interface DetailListProps<T> {
  fields: DetailField<T>[];
  item: T;
  className?: string;
}
