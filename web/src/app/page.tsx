"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { applyFilters } from "@/lib/filter";
import { EMPTY_FILTERS, type FilterState, type Row } from "@/lib/types";
import { FilterRail } from "@/components/FilterRail";
import { GlobalSearch } from "@/components/GlobalSearch";
import { ViewTabs, type View } from "@/components/ViewTabs";
import { SiteHeader } from "@/components/SiteHeader";
import { StatRow } from "@/components/StatRow";
import { DataTable } from "@/components/DataTable";
import { FreshVsOfs, GainHistogram, ReturnLadder, SubscriptionScatter } from "@/components/Charts";

const FACET_KEYS = [
  "listing_year", "gain_bucket", "sub_bucket", "size_bucket", "ofs_bucket",
  "industry", "is_lossmaking", "registrar", "nse_issue_type",
];

export default function Page() {
  const [all, setAll] = useState<Row[] | null>(null);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  // The rail is a permanent column on wide screens and an overlay drawer below
  // lg, where a fixed 268px sidebar plus the table forces the whole page to
  // scroll sideways.
  const [view, setView] = useState<View>("all");
  const [railOpen, setRailOpen] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setRailOpen(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    fetch("/data/ipos.json").then((r) => r.json()).then(setAll).catch(() => setAll([]));
  }, []);

  // Searching means you are looking for specific rows, so the charts stop
  // earning their space: snap to the table on the empty -> non-empty edge and
  // restore the previous view when the search clears. Only the transition
  // triggers it, so picking a tab mid-search is respected rather than fought.
  const searching = filters.search.trim().length > 0;
  const wasSearching = useRef(false);
  const beforeSearch = useRef<View>("all");
  useEffect(() => {
    if (searching && !wasSearching.current) {
      beforeSearch.current = view;
      setView("table");
    } else if (!searching && wasSearching.current) {
      setView(beforeSearch.current);
    }
    wasSearching.current = searching;
  }, [searching, view]);

  const rows = all ?? [];
  const filtered = useMemo(() => applyFilters(rows, filters), [rows, filters]);

  // Each facet's counts come from the set filtered by every OTHER facet, so
  // ticking one option doesn't zero out its siblings.
  const partials = useMemo(
    () => Object.fromEntries(FACET_KEYS.map((k) => [k, applyFilters(rows, filters, k)])),
    [rows, filters],
  );

  return (
    <div className="min-h-screen">
      <SiteHeader
        right={
          <button
            onClick={() => setRailOpen((o) => !o)}
            className="shrink-0 border border-rule px-2.5 py-1 text-[11px] hover:border-ink"
          >
            {railOpen ? "Hide filters" : "Show filters"}
          </button>
        }
      >
        <div className="mx-auto flex-1 px-2 sm:px-4">
          <GlobalSearch rows={rows} filters={filters} setFilters={setFilters} />
        </div>
      </SiteHeader>

      <div className="flex">
        {railOpen && (
          <>
            <button
              aria-label="Close filters"
              onClick={() => setRailOpen(false)}
              className="fixed inset-0 z-40 bg-ink/25 lg:hidden"
            />
            <div className="fixed top-[49px] bottom-0 left-0 z-50 w-[268px] overflow-hidden lg:sticky lg:top-[49px] lg:z-30 lg:h-[calc(100vh-49px)] lg:shrink-0 lg:self-start">
              <FilterRail all={rows} filtered={filtered} filters={filters}
                          setFilters={setFilters} partials={partials} />
            </div>
          </>
        )}

        <main className="min-w-0 flex-1">
          <ViewTabs view={view} setView={setView}
                    counts={{ rows: filtered.length, total: rows.length }} />

          <section className="border-b border-rule px-5 py-8 sm:py-10">
            <div className="eyebrow">Dataset</div>
            <h1 className="mt-2 max-w-3xl font-serif text-[26px] leading-[1.1] sm:text-[38px] sm:leading-[1.08]">
              Every mainboard IPO on NSE since 2023 — issue structure, subscription,
              fundamentals and what happened after listing.
            </h1>
            <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-ink-soft">
              298 issues, 97 fields each. Sort on any column, group by any bucket, filter on
              any number, and export what you are looking at. Charts and headline figures
              follow the filters.
            </p>
          </section>

          {all === null ? (
            <div className="px-5 py-24 text-center text-[12px] text-ink-faint">Loading dataset…</div>
          ) : (
            <div className="fade-in">
              <StatRow rows={filtered} />

              {view !== "table" && (
                <div className="grid gap-4 p-4 xl:grid-cols-2">
                  <GainHistogram rows={filtered} />
                  <FreshVsOfs rows={filtered} />
                  <SubscriptionScatter rows={filtered} />
                  <ReturnLadder rows={filtered} />
                </div>
              )}

              {view !== "graphs" && (
                <div className={`px-4 pb-10 ${view === "table" ? "pt-4" : ""}`}>
                  <DataTable rows={filtered} />
                </div>
              )}
            </div>
          )}

          <footer className="border-t border-rule px-5 py-8 text-[11px] leading-relaxed text-ink-faint">
            <p className="max-w-3xl">
              Sources: NSE public-issue APIs and daily bhavcopy for the universe, subscription
              and prices; Chittorgarh for RHP-derived issue structure, financials and valuation.
              Every aggregator page was verified against NSE&apos;s company name and issue dates
              before its numbers were used. Subscription is the all-exchange figure including the
              anchor tranche, which is the number the press prints.
            </p>
            <p className="mt-2">Not investment advice.</p>
          </footer>
        </main>
      </div>
    </div>
  );
}
