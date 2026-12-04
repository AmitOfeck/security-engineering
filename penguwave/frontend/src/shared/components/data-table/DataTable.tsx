import type { ReactNode } from "react";
import { EmptyState } from "@/shared/components/empty-state";
import { LoadingState } from "@/shared/components/loading-state";
import { Table } from "@/shared/components/table";
import type { DataTableProps } from "./types";

interface StateRowProps {
  columnCount: number;
  children: ReactNode;
}

/** One cell spanning every column, for the loading and empty states. */
const StateRow = ({ columnCount, children }: StateRowProps) => (
  <tr>
    <td colSpan={columnCount}>{children}</td>
  </tr>
);

/**
 * A table driven by column definitions (D-123). The page passes its columns
 * and rows; the header, the rows and the loading and empty states come from here.
 */
export const DataTable = <T,>({
  caption,
  hideCaption,
  columns,
  data,
  getRowId,
  density,
  isLoading = false,
  emptyContent,
}: DataTableProps<T>) => {
  const renderBody = () => {
    if (isLoading) {
      return (
        <StateRow columnCount={columns.length}>
          <LoadingState />
        </StateRow>
      );
    }
    if (data.length === 0) {
      return emptyContent ? (
        <StateRow columnCount={columns.length}>
          <EmptyState>{emptyContent}</EmptyState>
        </StateRow>
      ) : null;
    }
    return data.map((row) => (
      <tr key={getRowId(row)}>
        {columns.map((column) => (
          <td key={column.key} className={column.cellClassName}>
            {column.renderCell(row)}
          </td>
        ))}
      </tr>
    ));
  };

  return (
    <Table caption={caption} hideCaption={hideCaption} density={density}>
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column.key} scope="col">
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{renderBody()}</tbody>
    </Table>
  );
};
