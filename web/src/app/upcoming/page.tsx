"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Row } from "@/lib/types";
import { SiteHeader } from "@/components/SiteHeader";
import { Comparables } from "@/components/Comparables";
import { formatValue } from "@/lib/format";

type Feed = {
  fetched_at: string;
  ipos: Row[];
  live?: boolean;
  live_reason?: string;
  refreshed_at?: string;
};

const STATUS_ORDER: Record<string, number> = { Current: 0, Closed: 1, Upcoming: 2 };

function Badge({ status }: { status: string }) {
  const tone =
    status === "Current" ? "bg-accent text-paper-lift"
    : status === "Closed" ? "bg-ink text-paper-lift"
    : "border border-rule text-ink-soft";
  return <span className={`px-1.5 py-px text-[9px] tracking-wide uppercase ${tone}`}>{status}</span>;
}

function UpcomingInner() {
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get("ipo");

  const [feed, setFeed] = useState<Feed | null>(null);
  const [hist, setHist] = useState<Row[] | null>(null);

  useEffect(() => {
    // Paint from the committed snapshot straight away, then upgrade in place
    // when the live book arrives. The API route has to bootstrap an NSE cookie
    // and poll each open issue, which takes seconds — too long to stare at a
    // spinner for data that is only stale by minutes.
    let live = false;
    fetch("/data/upcoming.json")
      .then((r) => r.json())
      .then((snap: Feed) => { if (!live) setFeed(snap); })
      .catch(() => setFeed({ fetched_at: "", ipos: [] }));

    fetch("/api/upcoming")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((fresh: Feed) => { live = true; setFeed(fresh); })
      .catch(() => { /* snapshot already on screen */ });

    fetch("/data/ipos.json").then((r) => r.json()).then(setHist).catch(() => setHist([]));
  }, []);

  const ipos = useMemo(
    () =>
      (feed?.ipos ?? []).slice().sort(
        (a, b) =>
          (STATUS_ORDER[String(a.status)] ?? 9) - (STATUS_ORDER[String(b.status)] ?? 9) ||
          String(a.ipo_start).localeCompare(String(b.ipo_start)),
      ),
    [feed],
  );

  const selected = ipos.find((i) => String(i.cg_id) === selectedId) ?? null;
  const select = (id: string | null) =>
    router.replace(id ? `/upcoming?ipo=${id}` : "/upcoming", { scroll: false });

  return (
    <div className="min-h-screen">
      <SiteHeader
        right={
          feed && (
            <span className="ml-auto shrink-0 text-[10.5px] text-ink-faint">
              {feed.live
                ? `book refreshed ${new Date(feed.refreshed_at ?? "").toLocaleTimeString()}`
                : `snapshot ${feed.fetched_at?.slice(0, 16).replace("T", " ")} UTC`}
            </span>
          )
        }
      />

      <main className="px-4 py-6">
        <div className="mb-5">
          <div className="eyebrow">Upcoming</div>
          <h1 className="mt-2 max-w-3xl font-serif text-[28px] leading-[1.1] sm:text-[34px]">
            {selected ? String(selected.company_name) : "IPOs open now or opening shortly"}
          </h1>
          {!selected && (
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-ink-soft">
              Pick one to see how comparable issues from the last three years actually performed.
              You choose what &ldquo;comparable&rdquo; means — size, how hot the book is, valuation,
              the OFS mix, or any combination.
            </p>
          )}
        </div>

        {!feed || !hist ? (
          <div className="py-20 text-center text-[12px] text-ink-faint">Loading…</div>
        ) : selected ? (
          <div className="fade-in space-y-4">
            <button
              onClick={() => select(null)}
              className="border border-rule px-2.5 py-1 text-[11px] hover:border-ink"
            >
              ← All upcoming
            </button>

            <div className="grid grid-cols-2 border-t border-l border-rule sm:grid-cols-3 lg:grid-cols-7">
              {([
                ["Status", String(selected.status)],
                ["Issue window", `${selected.ipo_start ?? "—"} → ${selected.ipo_end ?? "—"}`],
                ["Issue size", formatValue(selected.total_issue_size_cr, "cr")],
                ["Fresh / OFS", selected.total_issue_size_cr
                  ? `${formatValue(selected.fresh_pct_of_issue ?? (Number(selected.fresh_issue_cr) / Number(selected.total_issue_size_cr)) * 100, "pct")} fresh`
                  : "—"],
                ["Subscription", selected.sub_total_x_allexch
                  ? formatValue(selected.sub_total_x_allexch, "x")
                  : "book not open"],
                ["P/E at offer", formatValue(selected.pe_post, "x")],
                ["Industry", String(selected.industry ?? "not classified")],
              ] as [string, string][]).map(([k, v]) => (
                <div key={k} className="border-r border-b border-rule bg-paper-lift px-3 py-2.5">
                  <div className="eyebrow truncate">{k}</div>
                  <div className="tnum mt-1 text-[13px] leading-tight">{v}</div>
                </div>
              ))}
            </div>

            <Comparables target={selected} hist={hist} />
          </div>
        ) : (
          <div className="fade-in grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {ipos.map((i) => (
              <button
                key={String(i.cg_id)}
                onClick={() => select(String(i.cg_id))}
                className="border border-rule bg-paper-lift p-3.5 text-left transition-colors hover:border-ink"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-serif text-[16px] leading-tight">{String(i.company_name)}</span>
                  <Badge status={String(i.status)} />
                </div>
                <div className="mt-1 text-[10.5px] text-ink-faint">
                  {String(i.ipo_start ?? "—")} → {String(i.ipo_end ?? "—")}
                  {i.price_band ? ` · ${String(i.price_band)}` : ""}
                </div>
                {i.industry ? (
                  <div className="mt-1 truncate text-[10.5px] text-ink-soft">{String(i.industry)}</div>
                ) : null}
                <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-rule-soft pt-2.5">
                  {([
                    ["Size", formatValue(i.total_issue_size_cr, "cr")],
                    ["Sub", i.sub_total_x_allexch ? formatValue(i.sub_total_x_allexch, "x") : "—"],
                    ["P/E", formatValue(i.pe_post, "x")],
                  ] as [string, string][]).map(([k, v]) => (
                    <div key={k}>
                      <dt className="eyebrow">{k}</dt>
                      <dd className="tnum mt-0.5 text-[12.5px]">{v}</dd>
                    </div>
                  ))}
                </dl>
              </button>
            ))}
            {ipos.length === 0 && (
              <p className="col-span-full py-16 text-center text-[12px] text-ink-faint">
                No IPOs are open or scheduled right now.
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function UpcomingPage() {
  return (
    <Suspense fallback={<div className="p-8 text-[12px] text-ink-faint">Loading…</div>}>
      <UpcomingInner />
    </Suspense>
  );
}
