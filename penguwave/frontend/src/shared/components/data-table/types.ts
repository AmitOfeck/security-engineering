import type { ReactNode } from "react";
import type { TableDensity } from "@/shared/components/table";

/** One column: its header, and how a row's cell looks (D-123). */
export interface Column<T> {
  /** Unique within the table; used as the React key. */
  key: string;
  header: string;
  renderCell: (row: T) => ReactNode;
  cellClassName?: string;
}

export interface DataTableProps<T> {
  /** Names the table for screen readers. Always required, even when hidden. */
  caption: string;
  hideCaption?: boolean;
  columns: Column<T>[];
  data: T[];
  getRowId: (row: T) => string;
  density?: TableDensity;
  /** Shows a loading row instead of the data. */
  isLoading?: boolean;
  /** Shown in one full-width row when `data` is empty and not loading. */
  emptyContent?: ReactNode;
}
