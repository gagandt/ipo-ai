"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FilterState, Row } from "@/lib/types";

type Hit =
  | { kind: "company"; label: string; sub: string; symbol: string }
  | { kind: "facet"; label: string; sub: string; key: string; value: string };

const FACET_FIELDS: [string, string][] = [
  ["industry", "Industry"],
  ["registrar", "Registrar"],
  ["nse_brlm", "Lead manager"],
];

/** Ranks exact/prefix matches above mid-string ones so typing "tata" surfaces
 *  Tata Technologies before a company that merely mentions Tata downstream. */
function score(hay: string, q: string) {
  const h = hay.toLowerCase();
  if (h === q) return 0;
  if (h.startsWith(q)) return 1;
  const w = h.split(/[\s(,.-]+/);
  if (w.some((t) => t.startsWith(q))) return 2;
  return h.includes(q) ? 3 : Infinity;
}

export function GlobalSearch({
  rows, filters, setFilters,
}: { rows: Row[]; filters: FilterState; setFilters: (f: FilterState) => void }) {
  const [q, setQ] = useState(filters.search);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // keep in step when the rail's Clear button resets everything
  useEffect(() => setQ(filters.search), [filters.search]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, []);

  const hits = useMemo<Hit[]>(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];

    const companies: (Hit & { s: number })[] = [];
    for (const r of rows) {
      const name = String(r.company_name ?? "");
      const sym = String(r.symbol ?? "");
      const s = Math.min(score(name, term), score(sym, term));
      if (s !== Infinity) {
        companies.push({
          kind: "company", label: name, symbol: sym,
          sub: `${sym} · ${r.industry ?? "—"} · listed ${r.listing_date ?? "—"}`,
          s,
        });
      }
    }

    const facets: (Hit & { s: number })[] = [];
    for (const [key, label] of FACET_FIELDS) {
      const seen = new Map<string, number>();
      for (const r of rows) {
        const v = r[key];
        if (typeof v !== "string" || !v) continue;
        if (score(v, term) === Infinity) continue;
        seen.set(v, (seen.get(v) ?? 0) + 1);
      }
      for (const [value, n] of seen) {
        facets.push({
          kind: "facet", key, value, label: value,
          sub: `${label} · ${n} IPO${n === 1 ? "" : "s"}`,
          s: score(value, term) + 0.5,
        });
      }
    }

    return [...companies, ...facets]
      .sort((a, b) => a.s - b.s || a.label.localeCompare(b.label))
      .slice(0, 12)
      .map(({ s: _s, ...h }) => h as Hit);
  }, [q, rows]);

  const commit = (h: Hit) => {
    if (h.kind === "company") {
      setFilters({ ...filters, search: h.label });
    } else {
      const cur = filters.facets[h.key] ?? [];
      setFilters({
        ...filters,
        search: "",
        facets: { ...filters.facets, [h.key]: cur.includes(h.value) ? cur : [...cur, h.value] },
      });
    }
    setQ(h.kind === "company" ? h.label : "");
    setOpen(false);
    input.current?.blur();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setOpen(false);
      if (!q) input.current?.blur();
      setQ("");
      setFilters({ ...filters, search: "" });
      return;
    }
    if (!open || !hits.length) {
      if (e.key === "Enter") setFilters({ ...filters, search: q });
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => (i + 1) % hits.length); }
    if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (i - 1 + hits.length) % hits.length); }
    if (e.key === "Enter") { e.preventDefault(); commit(hits[active] ?? hits[0]); }
  };

  return (
    <div ref={box} className="relative w-full max-w-md">
      <div className="flex items-center gap-2 border border-rule bg-paper-lift px-2.5 py-1.5 focus-within:border-ink">
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden>
          <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M10.5 10.5 14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
        <input
          ref={input}
          value={q}
          onChange={(e) => { setQ(e.target.value); setActive(0); setOpen(true); setFilters({ ...filters, search: e.target.value }); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search company, symbol, industry, banker…"
          aria-label="Search IPOs"
          className="w-full bg-transparent text-[12px] outline-none placeholder:text-ink-faint"
        />
        {q ? (
          <button
            onClick={() => { setQ(""); setFilters({ ...filters, search: "" }); input.current?.focus(); }}
            className="shrink-0 text-[13px] leading-none text-ink-faint hover:text-accent"
            aria-label="Clear search"
          >
            ×
          </button>
        ) : (
          <kbd className="shrink-0 border border-rule px-1 py-px text-[9px] text-ink-faint">⌘K</kbd>
        )}
      </div>

      {open && q.trim().length >= 2 && (
        <div className="fade-in absolute top-full left-0 z-50 mt-1 w-full border border-rule bg-paper-lift shadow-[0_8px_24px_-12px_oklch(0.245_0.018_245_/_0.35)]">
          {hits.length === 0 ? (
            <div className="px-3 py-3 text-[11.5px] text-ink-faint">No match for “{q}”.</div>
          ) : (
            <ul className="scroll-thin max-h-80 overflow-y-auto">
              {hits.map((h, i) => (
                <li key={`${h.kind}-${h.label}-${i}`}>
                  <button
                    onMouseEnter={() => setActive(i)}
                    onClick={() => commit(h)}
                    className={`flex w-full items-baseline justify-between gap-3 px-3 py-1.5 text-left ${i === active ? "bg-paper-sunk" : ""}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[12px]">{h.label}</span>
                      <span className="block truncate text-[10px] text-ink-faint">{h.sub}</span>
                    </span>
                    <span className="eyebrow shrink-0">{h.kind === "company" ? "IPO" : "filter"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
