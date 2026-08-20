"use client";

import { useMemo, useState } from "react";
import {
  type ColumnDef, type GroupingState, type SortingState, type VisibilityState,
  flexRender, getCoreRowModel, getExpandedRowModel, getGroupedRowModel,
  getSortedRowModel, useReactTable,
} from "@tanstack/react-table";
import { COLUMNS, DEFAULT_VISIBLE, GROUPABLE, GROUPS, META, isNumeric } from "@/lib/schema";
import { formatValue, signClass } from "@/lib/format";
import type { Row } from "@/lib/types";

/** Crore amounts add up meaningfully across a group; ratios and percentages do
 *  not, so those aggregate to a median instead of a misleading total. */
const aggFor = (fmt: string) =>
  fmt === "cr" || fmt === "num" || fmt === "int" ? "sum"
  : fmt === "pct" || fmt === "x" || fmt === "rs" ? "median"
  : "count";

type LeafRow = { getValue: (id: string) => unknown };

/** TanStack's built-in numeric aggregations return undefined as soon as one leaf
 *  in the group is null, which blanks the median for any cohort containing an
 *  IPO that is missing that field. These skip nulls and aggregate what exists. */
const finite = (columnId: string, leafRows: LeafRow[]) =>
  leafRows
    .map((r) => r.getValue(columnId))
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));

const AGGS = {
  sum: (columnId: string, leafRows: LeafRow[]) => {
    const v = finite(columnId, leafRows);
    return v.length ? v.reduce((a, b) => a + b, 0) : null;
  },
  median: (columnId: string, leafRows: LeafRow[]) => {
    const v = finite(columnId, leafRows).sort((a, b) => a - b);
    if (!v.length) return null;
    const m = Math.floor(v.length / 2);
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  },
  count: () => null,
} as const;

const PINNED = ["symbol", "company_name"];

export function DataTable({ rows }: { rows: Row[] }) {
  const [sorting, setSorting] = useState<SortingState>([{ id: "listing_date", desc: true }]);
  const [grouping, setGrouping] = useState<GroupingState>([]);
  const [visibility, setVisibility] = useState<VisibilityState>(() =>
    Object.fromEntries(COLUMNS.map((c) => [c.key, DEFAULT_VISIBLE.has(c.key)])),
  );
  const [showCols, setShowCols] = useState(false);

  const columns = useMemo<ColumnDef<Row>[]>(
    () =>
      COLUMNS.map((c) => ({
        id: c.key,
        accessorKey: c.key,
        header: c.label,
        enableGrouping: GROUPABLE.some((g) => g.key === c.key),
        aggregationFn: AGGS[aggFor(c.format)] as never,
        sortUndefined: "last",
        sortingFn: isNumeric(c) ? "basic" : "alphanumeric",
        cell: (ctx) => {
          const v = ctx.getValue();
          if (c.format === "url" && typeof v === "string" && v) {
            return (
              <a href={v} target="_blank" rel="noreferrer"
                 className="text-accent underline underline-offset-2 hover:opacity-70">link</a>
            );
          }
          return formatValue(v, c.format);
        },
      })),
    [],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, grouping, columnVisibility: visibility },
    onSortingChange: setSorting,
    onGroupingChange: setGrouping,
    onColumnVisibilityChange: setVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getGroupedRowModel: getGroupedRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    autoResetExpanded: false,
  });

  const visibleCols = table.getVisibleLeafColumns();

  const exportCsv = () => {
    const cols = visibleCols.map((c) => c.id);
    const head = cols.map((id) => META[id]?.label ?? id);
    const body = table.getRowModel().rows
      .filter((r) => !r.getIsGrouped())
      .map((r) => cols.map((id) => {
        const v = r.getValue(id);
        const s = v === null || v === undefined ? "" : String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      }));
    const csv = [head, ...body].map((r) => r.join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `ipos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const groupCount = GROUPS.filter((g) =>
    COLUMNS.some((c) => c.group === g && visibility[c.key])).length;

  return (
    <section className="border border-rule bg-paper-lift">
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-rule px-3 py-2.5">
        <span className="eyebrow mr-1">Table</span>

        <div className="flex items-center gap-1.5">
          <span className="text-[10.5px] text-ink-faint">Group by</span>
          <select
            value={grouping[0] ?? ""}
            onChange={(e) => {
              const key = e.target.value;
              setGrouping(key ? [key, ...grouping.slice(1)] : []);
              // sort by the grouping key so groups read in a sensible order
              if (key) setSorting([{ id: key, desc: key === "listing_year" }]);
            }}
            className="border border-rule bg-paper px-1.5 py-1 text-[11px] outline-none focus:border-ink"
          >
            <option value="">none</option>
            {GROUPABLE.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
          {grouping.length > 0 && (
            <select
              value={grouping[1] ?? ""}
              onChange={(e) => setGrouping(e.target.value ? [grouping[0], e.target.value] : [grouping[0]])}
              className="border border-rule bg-paper px-1.5 py-1 text-[11px] outline-none focus:border-ink"
            >
              <option value="">then…</option>
              {GROUPABLE.filter((c) => c.key !== grouping[0]).map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </select>
          )}
        </div>

        {grouping.length > 0 && (
          <button onClick={() => table.toggleAllRowsExpanded(!table.getIsAllRowsExpanded())}
                  className="border border-rule px-2 py-1 text-[11px] hover:border-ink">
            {table.getIsAllRowsExpanded() ? "Collapse all" : "Expand all"}
          </button>
        )}

        <div className="ml-auto flex items-center gap-2">
          <span className="tnum text-[10.5px] text-ink-faint">
            {visibleCols.length} of {COLUMNS.length} columns · {groupCount} groups
          </span>
          <button onClick={() => setShowCols((s) => !s)}
                  className="border border-rule px-2 py-1 text-[11px] hover:border-ink">
            Columns
          </button>
          <button onClick={exportCsv}
                  className="bg-ink px-2.5 py-1 text-[11px] text-paper-lift hover:opacity-85">
            Export CSV
          </button>
        </div>
      </div>

      {showCols && (
        <div className="fade-in grid gap-4 border-b border-rule bg-paper px-3 py-3 sm:grid-cols-2 lg:grid-cols-4">
          {GROUPS.map((g) => {
            const cols = COLUMNS.filter((c) => c.group === g);
            const allOn = cols.every((c) => visibility[c.key]);
            return (
              <div key={g}>
                <button
                  onClick={() =>
                    setVisibility((v) => ({ ...v, ...Object.fromEntries(cols.map((c) => [c.key, !allOn])) }))
                  }
                  className="eyebrow mb-1.5 block hover:text-ink"
                >
                  {g} {allOn ? "− all" : "+ all"}
                </button>
                <div className="space-y-0.5">
                  {cols.map((c) => (
                    <label key={c.key} className="flex cursor-pointer items-center gap-1.5 text-[11px] text-ink-soft hover:text-ink">
                      <input
                        type="checkbox" checked={!!visibility[c.key]}
                        onChange={() => setVisibility((v) => ({ ...v, [c.key]: !v[c.key] }))}
                        className="h-3 w-3 accent-[oklch(0.245_0.018_245)]"
                      />
                      <span className="truncate">{c.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* the wide table */}
      <div className="scroll-thin max-h-[70vh] overflow-auto">
        <table className="w-max border-collapse text-[11.5px]">
          <thead className="sticky top-0 z-20">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header, i) => {
                  const meta = META[header.column.id];
                  const pinned = PINNED.includes(header.column.id);
                  const sorted = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      onClick={header.column.getToggleSortingHandler()}
                      className={`cursor-pointer select-none border-b border-rule bg-paper-sunk px-2.5 py-2 text-left align-bottom font-medium whitespace-nowrap hover:bg-rule/60
                        ${pinned ? "sticky z-30" : ""} ${isNumeric(meta ?? { format: "text" } as never) ? "text-right" : ""}`}
                      style={pinned ? { left: i === 0 ? 0 : 92 } : undefined}
                      title={`${meta?.group} · click to sort`}
                    >
                      <span className="block text-[8.5px] tracking-[0.1em] text-ink-faint uppercase">
                        {meta?.group}
                      </span>
                      <span className="flex items-center gap-1">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        <span className="text-accent">{sorted === "asc" ? "↑" : sorted === "desc" ? "↓" : ""}</span>
                      </span>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className={`border-b border-rule-soft ${row.getIsGrouped() ? "bg-paper-sunk font-medium" : "hover:bg-paper-sunk/50"}`}>
                {row.getVisibleCells().map((cell, i) => {
                  const meta = META[cell.column.id];
                  const pinned = PINNED.includes(cell.column.id);
                  const numericCol = meta ? isNumeric(meta) : false;
                  const base = `px-2.5 py-1.5 whitespace-nowrap ${numericCol ? "tnum text-right" : ""}`;
                  const stick = pinned
                    ? `sticky z-10 ${row.getIsGrouped() ? "bg-paper-sunk" : "bg-paper-lift"}`
                    : "";
                  const style = pinned ? { left: i === 0 ? 0 : 92 } : undefined;

                  if (cell.getIsGrouped()) {
                    return (
                      <td key={cell.id} className={`${base} ${stick}`} style={style}>
                        <button onClick={row.getToggleExpandedHandler()} className="flex items-center gap-1.5">
                          <span className="text-ink-faint">{row.getIsExpanded() ? "▾" : "▸"}</span>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          <span className="tnum text-[10px] text-ink-faint">({row.subRows.length})</span>
                        </button>
                      </td>
                    );
                  }
                  if (cell.getIsAggregated()) {
                    return (
                      <td key={cell.id} className={`${base} ${stick} text-ink-soft`} style={style}>
                        {meta && aggFor(meta.format) !== "count"
                          ? formatValue(cell.getValue(), meta.format)
                          : null}
                      </td>
                    );
                  }
                  if (cell.getIsPlaceholder()) return <td key={cell.id} className={`${base} ${stick}`} style={style} />;

                  return (
                    <td key={cell.id} className={`${base} ${stick} ${signClass(cell.getValue(), meta?.format ?? "text")}`} style={style}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <div className="px-4 py-16 text-center text-[12px] text-ink-faint">
            No IPOs match these filters.
          </div>
        )}
      </div>
    </section>
  );
}
