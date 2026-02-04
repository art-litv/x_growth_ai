"use client";

import * as React from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
  GripVertical,
} from "lucide-react";

export interface Column<T> {
  key: string;
  header: string;
  width?: number;
  minWidth?: number;
  render?: (value: unknown, row: T) => React.ReactNode;
}

interface DataGridProps<T> {
  data: T[];
  columns: Column<T>[];
  isLoading?: boolean;
  pageSize?: number;
  searchable?: boolean;
  searchPlaceholder?: string;
}

export function DataGrid<T extends object>({
  data,
  columns,
  isLoading = false,
  pageSize = 20,
  searchable = true,
  searchPlaceholder = "Search...",
}: DataGridProps<T>) {
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(0);
  const [columnWidths, setColumnWidths] = React.useState<
    Record<string, number>
  >(() => {
    const widths: Record<string, number> = {};
    columns.forEach((col) => {
      widths[col.key] = col.width || 150;
    });
    return widths;
  });
  const [resizing, setResizing] = React.useState<string | null>(null);
  const startXRef = React.useRef(0);
  const startWidthRef = React.useRef(0);

  const getRowValue = React.useCallback((row: T, key: string): unknown => {
    return (row as Record<string, unknown>)[key];
  }, []);

  const filteredData = React.useMemo(() => {
    if (!search) return data;
    const searchLower = search.toLowerCase();
    return data.filter((row) =>
      columns.some((col) => {
        const value = getRowValue(row, col.key);
        if (value == null) return false;
        return String(value).toLowerCase().includes(searchLower);
      }),
    );
  }, [data, search, columns, getRowValue]);

  const totalPages = Math.ceil(filteredData.length / pageSize);
  const paginatedData = filteredData.slice(
    page * pageSize,
    (page + 1) * pageSize,
  );

  const handleMouseDown = (e: React.MouseEvent, key: string) => {
    e.preventDefault();
    setResizing(key);
    startXRef.current = e.clientX;
    startWidthRef.current = columnWidths[key];
  };

  React.useEffect(() => {
    if (!resizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      const diff = e.clientX - startXRef.current;
      const col = columns.find((c) => c.key === resizing);
      const minWidth = col?.minWidth || 80;
      const newWidth = Math.max(minWidth, startWidthRef.current + diff);
      setColumnWidths((prev) => ({ ...prev, [resizing]: newWidth }));
    };

    const handleMouseUp = () => {
      setResizing(null);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [resizing, columns]);

  return (
    <div className="space-y-4">
      {searchable && (
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            className="pl-9"
          />
        </div>
      )}

      <div className="rounded-md border overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                {columns.map((column) => (
                  <TableHead
                    key={column.key}
                    style={{
                      width: columnWidths[column.key],
                      minWidth: column.minWidth || 80,
                    }}
                    className="relative select-none"
                  >
                    <div className="flex items-center justify-between pr-2">
                      <span className="truncate">{column.header}</span>
                      <div
                        className={cn(
                          "absolute right-0 top-0 h-full w-4 cursor-col-resize flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity",
                          resizing === column.key && "opacity-100",
                        )}
                        onMouseDown={(e) => handleMouseDown(e, column.key)}
                      >
                        <GripVertical className="h-3 w-3 text-muted-foreground" />
                      </div>
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="h-24 text-center"
                  >
                    Loading...
                  </TableCell>
                </TableRow>
              ) : paginatedData.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="h-24 text-center"
                  >
                    No results found.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedData.map((row, idx) => (
                  <TableRow key={idx}>
                    {columns.map((column) => (
                      <TableCell
                        key={column.key}
                        style={{
                          width: columnWidths[column.key],
                          maxWidth: columnWidths[column.key],
                        }}
                        className="truncate"
                      >
                        {column.render
                          ? column.render(getRowValue(row, column.key), row)
                          : getRowValue(row, column.key) == null
                            ? "-"
                            : String(getRowValue(row, column.key))}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Showing {page * pageSize + 1} to{" "}
            {Math.min((page + 1) * pageSize, filteredData.length)} of{" "}
            {filteredData.length} results
          </p>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setPage(0)}
              disabled={page === 0}
            >
              <ChevronsLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-3 text-sm">
              Page {page + 1} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setPage(totalPages - 1)}
              disabled={page >= totalPages - 1}
            >
              <ChevronsRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
