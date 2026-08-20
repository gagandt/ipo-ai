"use client";

import { useMemo, useState } from "react";
import type { FilterState, Row } from "@/lib/types";
import { COLUMNS, META, isNumeric } from "@/lib/schema";
import { formatValue } from "@/lib/format";

const FACET_KEYS = [
  "listing_year", "gain_bucket", "sub_bucket", "size_bucket", "ofs_bucket",
  "industry", "is_lossmaking", "registrar", "nse_issue_type",
];

const RANGEABLE = COLUMNS.filter(isNumeric);

function Section({
  title, count, children, open: initial = true,
}: { title: string; count?: number; children: React.ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(initial);
  return (
    <div className="border-b border-rule-soft">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-paper-sunk/50"
      >
        <span className="eyebrow">{title}</span>
        <span className="flex items-center gap-2">
          {count ? (
            <span className="bg-accent px-1.5 py-px text-[9px] font-medium text-paper-lift">{count}</span>
          ) : null}
          <span className="text-ink-faint text-[10px]">{open ? "−" : "+"}</span>
        </span>
      </button>
      {open && <div className="px-4 pb-3">{children}</div>}
    </div>
  );
}

/** Facet counts are computed against the rows that survive every OTHER filter,
 *  so a value never shows "0" purely because it is the one currently selected. */
function facetCounts(rows: Row[], key: string) {
  const m = new Map<string, number>();
  for (const r of rows) {
    const v = r[key];
    if (v === null || v === undefined || v === "") continue;
    const s = typeof v === "boolean" ? (v ? "Yes" : "No") : String(v);
    m.set(s, (m.get(s) ?? 0) + 1);
  }
  return Array.from(m, ([value, n]) => ({ value, n })).sort(
    (a, b) => (/^\d+$/.test(a.value) && /^\d+$/.test(b.value)
      ? Number(b.value) - Number(a.value)
      : b.n - a.n),
  );
}

export function FilterRail({
  all, filtered, filters, setFilters, partials,
}: {
  all: Row[];
  filtered: Row[];
  filters: FilterState;
  setFilters: (f: FilterState) => void;
  partials: Record<string, Row[]>;
}) {
  const [newRange, setNewRange] = useState("");

  const toggleFacet = (key: string, value: string) => {
    const cur = filters.facets[key] ?? [];
    const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
    const facets = { ...filters.facets };
    if (next.length) facets[key] = next;
    else delete facets[key];
    setFilters({ ...filters, facets });
  };

  const setRange = (key: string, which: "min" | "max", raw: string) => {
    const v = raw === "" ? null : Number(raw);
    setFilters({
      ...filters,
      ranges: filters.ranges.map((r) => (r.key === key ? { ...r, [which]: v } : r)),
    });
  };

  const activeCount =
    Object.values(filters.facets).reduce((a, v) => a + v.length, 0) +
    filters.ranges.filter((r) => r.min !== null || r.max !== null).length +
    (filters.search ? 1 : 0);

  const rangeBounds = useMemo(() => {
    const b: Record<string, [number, number]> = {};
    for (const r of filters.ranges) {
      const vals = all.map((row) => row[r.key]).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      if (vals.length) b[r.key] = [Math.min(...vals), Math.max(...vals)];
    }
    return b;
  }, [filters.ranges, all]);

  return (
    <aside className="flex h-full min-h-0 flex-col overflow-hidden border-r border-rule bg-paper-lift">
      <div className="flex items-center justify-between border-b border-rule px-4 py-3">
        <div>
          <div className="eyebrow">Filters</div>
          <div className="mt-1 font-serif text-[19px] leading-none tnum">
            {filtered.length}
            <span className="text-ink-faint text-[13px]"> / {all.length} IPOs</span>
          </div>
        </div>
        {activeCount > 0 && (
          <button
            onClick={() => setFilters({ search: "", facets: {}, ranges: [] })}
            className="border border-rule px-2 py-1 text-[10px] text-ink-soft hover:border-ink hover:text-ink"
          >
            Clear {activeCount}
          </button>
        )}
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        {filters.search && (
          <div className="border-b border-rule-soft px-4 py-2.5">
            <div className="eyebrow mb-1.5">Search</div>
            <button
              onClick={() => setFilters({ ...filters, search: "" })}
              className="flex w-full items-center justify-between gap-2 border border-rule bg-paper px-2 py-1 text-left text-[11.5px] hover:border-ink"
              title="Clear search"
            >
              <span className="truncate">{filters.search}</span>
              <span className="shrink-0 text-ink-faint">×</span>
            </button>
          </div>
        )}
        {FACET_KEYS.map((key) => {
          const meta = META[key];
          if (!meta) return null;
          const counts = facetCounts(partials[key] ?? filtered, key);
          const sel = filters.facets[key] ?? [];
          const long = counts.length > 8;
          return (
            <Section key={key} title={meta.label} count={sel.length} open={!long}>
              <div className={`space-y-0.5 ${long ? "scroll-thin max-h-56 overflow-y-auto pr-1" : ""}`}>
                {counts.map(({ value, n }) => {
                  const on = sel.includes(value);
                  return (
                    <label
                      key={value}
                      className={`flex cursor-pointer items-center justify-between gap-2 px-1 py-1 text-[11.5px] hover:bg-paper-sunk/60 ${on ? "text-ink" : "text-ink-soft"}`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className={`inline-block h-3 w-3 shrink-0 border ${on ? "border-ink bg-ink" : "border-rule bg-paper"}`}
                        >
                          {on && (
                            <svg viewBox="0 0 12 12" className="h-full w-full">
                              <path d="M3 6.2 5 8.2 9 3.8" fill="none" stroke="oklch(0.97 0.006 84)" strokeWidth={1.6} />
                            </svg>
                          )}
                        </span>
                        <input type="checkbox" checked={on} onChange={() => toggleFacet(key, value)} className="sr-only" />
                        <span className="truncate" title={value}>{value}</span>
                      </span>
                      <span className="tnum shrink-0 text-[10px] text-ink-faint">{n}</span>
                    </label>
                  );
                })}
              </div>
            </Section>
          );
        })}

        <Section title="Numeric ranges" count={filters.ranges.length}>
          <select
            value={newRange}
            onChange={(e) => {
              const key = e.target.value;
              if (key && !filters.ranges.some((r) => r.key === key)) {
                setFilters({ ...filters, ranges: [...filters.ranges, { key, min: null, max: null }] });
              }
              setNewRange("");
            }}
            className="mb-2 w-full border border-rule bg-paper px-2 py-1.5 text-[11.5px] outline-none focus:border-ink"
          >
            <option value="">+ Add a numeric filter…</option>
            {RANGEABLE.filter((c) => !filters.ranges.some((r) => r.key === c.key)).map((c) => (
              <option key={c.key} value={c.key}>{c.group} · {c.label}</option>
            ))}
          </select>

          <div className="space-y-2">
            {filters.ranges.map((r) => {
              const meta = META[r.key];
              const bounds = rangeBounds[r.key];
              return (
                <div key={r.key} className="border border-rule bg-paper p-2">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-medium">{meta?.label ?? r.key}</span>
                    <button
                      onClick={() => setFilters({ ...filters, ranges: filters.ranges.filter((x) => x.key !== r.key) })}
                      className="text-[11px] text-ink-faint hover:text-accent"
                    >
                      ×
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number" value={r.min ?? ""} onChange={(e) => setRange(r.key, "min", e.target.value)}
                      placeholder={bounds ? String(Math.floor(bounds[0])) : "min"}
                      className="tnum w-full border border-rule bg-paper-lift px-1.5 py-1 text-[11px] outline-none focus:border-ink"
                    />
                    <span className="text-[10px] text-ink-faint">to</span>
                    <input
                      type="number" value={r.max ?? ""} onChange={(e) => setRange(r.key, "max", e.target.value)}
                      placeholder={bounds ? String(Math.ceil(bounds[1])) : "max"}
                      className="tnum w-full border border-rule bg-paper-lift px-1.5 py-1 text-[11px] outline-none focus:border-ink"
                    />
                  </div>
                  {bounds && (
                    <div className="tnum mt-1 text-[9.5px] text-ink-faint">
                      data range {formatValue(bounds[0], meta?.format ?? "num")} – {formatValue(bounds[1], meta?.format ?? "num")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Section>
      </div>
    </aside>
  );
}
