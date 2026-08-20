"use client";

import { useMemo, useState } from "react";
import {
  DIMENSIONS, type Settings, defaultSettings, findComparables, outcome, percentile, targetVal,
} from "@/lib/similarity";
import type { Row } from "@/lib/types";
import { META } from "@/lib/schema";
import { formatValue } from "@/lib/format";
import { GainHistogram } from "./Charts";

const HORIZONS: [string, string][] = [
  ["listing_gain_pct", "Listing day"],
  ["ret_1m_vs_issue_pct", "1 month"],
  ["ret_1y_vs_issue_pct", "1 year"],
];

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="border-r border-b border-rule px-3 py-2.5 last:border-r-0">
      <div className="eyebrow truncate">{label}</div>
      <div className="tnum mt-1 font-serif text-[19px] leading-none">{value}</div>
      {sub && <div className="tnum mt-1 text-[10px] text-ink-faint">{sub}</div>}
    </div>
  );
}

export function Comparables({ target, hist }: { target: Row; hist: Row[] }) {
  const [s, setS] = useState<Settings>(defaultSettings());

  const { rows, usable, missing } = useMemo(
    () => findComparables(hist, target, s),
    [hist, target, s],
  );

  const pct = (v: number | null) => (v === null ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(1)}%`);
  const listing = outcome(rows, "listing_gain_pct");

  const set = (patch: Partial<Settings>) => setS({ ...s, ...patch });

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      {/* ── controls ── */}
      <div className="border border-rule bg-paper-lift">
        <div className="border-b border-rule px-3 py-2.5">
          <div className="eyebrow">Find IPOs similar on</div>
          <div className="mt-1 text-[11px] text-ink-soft">
            Pick the angles that matter, then read what happened to the matches.
          </div>
        </div>

        <div className="border-b border-rule-soft px-3 py-2.5">
          <div className="flex gap-1">
            {(["band", "nearest"] as const).map((m) => (
              <button
                key={m}
                onClick={() => set({ mode: m })}
                className={`flex-1 border px-2 py-1 text-[11px] ${s.mode === m ? "border-ink bg-ink text-paper-lift" : "border-rule hover:border-ink"}`}
              >
                {m === "band" ? "Within a band" : `Nearest ${s.k}`}
              </button>
            ))}
          </div>
          {s.mode === "nearest" && (
            <label className="mt-2 flex items-center gap-2 text-[10.5px] text-ink-soft">
              <span className="shrink-0">Neighbours</span>
              <input
                type="range" min={5} max={80} step={5} value={s.k}
                onChange={(e) => set({ k: Number(e.target.value) })}
                className="w-full"
              />
              <span className="tnum w-6 shrink-0 text-right">{s.k}</span>
            </label>
          )}
        </div>

        <div className="scroll-thin max-h-[46vh] overflow-y-auto px-3 py-2">
          {DIMENSIONS.map((d) => {
            const tv = targetVal(target, d.key);
            const has = tv !== null;
            const on = !!s.enabled[d.key] && has;
            const p = percentile(hist, d.key, tv);
            return (
              <div key={d.key} className={`border-b border-rule-soft py-2 ${has ? "" : "opacity-45"}`}>
                <label className="flex cursor-pointer items-start gap-2">
                  <input
                    type="checkbox" checked={on} disabled={!has}
                    onChange={() => set({ enabled: { ...s.enabled, [d.key]: !s.enabled[d.key] } })}
                    className="mt-0.5 h-3 w-3 accent-[oklch(0.245_0.018_245)]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-[11.5px]">{d.label}</span>
                      <span className="tnum shrink-0 text-[10.5px] text-ink-soft">
                        {has ? formatValue(tv, META[d.key]?.format ?? "num") : "no data yet"}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[10px] text-ink-faint">
                      {has && p !== null ? `higher than ${p.toFixed(0)}% of past IPOs` : d.hint}
                    </span>
                  </span>
                </label>
                {on && s.mode === "band" && (
                  <div className="mt-1.5 flex items-center gap-2 pl-5">
                    <input
                      type="range" min={5} max={d.mode === "ratio" ? 100 : 40} step={5}
                      value={s.tol[d.key]}
                      onChange={(e) => set({ tol: { ...s.tol, [d.key]: Number(e.target.value) } })}
                      className="w-full"
                    />
                    <span className="tnum w-11 shrink-0 text-right text-[10px] text-ink-faint">
                      ±{s.tol[d.key]}{d.unit}
                    </span>
                  </div>
                )}
              </div>
            );
          })}

          <div className="py-2">
            <div className="eyebrow mb-1.5">Also require</div>
            {([
              // Industry comes off the Chittorgarh sector tag, mapped onto the
              // label history uses. Two ways it can still be unusable: the page
              // names no sector at all, or the sector has had no mainboard IPO
              // since 2023 so there is nothing to compare against. Say which.
              ["industry",
               target.industry ? `Same industry (${target.industry})` : "Same industry",
               !!target.industry && target.industry_in_history !== false,
               !target.industry ? "no sector on file for this issue"
                 : "no mainboard IPO in this sector since 2023"],
              ["is_lossmaking", `Same profit status (${target.is_lossmaking ? "loss-making" : "profitable"})`,
               target.is_lossmaking !== null && target.is_lossmaking !== undefined, "no financials on file"],
            ] as const).map(([k, label, has, why]) => (
              <label
                key={k}
                className={`flex items-center gap-2 py-0.5 text-[11px] ${has ? "cursor-pointer text-ink-soft" : "text-ink-faint opacity-60"}`}
                title={has ? undefined : why}
              >
                <input
                  type="checkbox" checked={has && s.cats[k]} disabled={!has}
                  onChange={() => set({ cats: { ...s.cats, [k]: !s.cats[k] } })}
                  className="h-3 w-3 accent-[oklch(0.245_0.018_245)]"
                />
                <span className="truncate">{label}</span>
                {!has && <span className="ml-auto shrink-0 text-[9.5px]">n/a</span>}
              </label>
            ))}
          </div>
        </div>

        <div className="border-t border-rule px-3 py-2">
          <button
            onClick={() => setS(defaultSettings())}
            className="w-full border border-rule px-2 py-1 text-[11px] hover:border-ink"
          >
            Reset
          </button>
        </div>
      </div>

      {/* ── results ── */}
      <div className="min-w-0 space-y-4">
        {missing.length > 0 && (
          <p className="border border-rule bg-paper-sunk px-3 py-2 text-[11px] text-ink-soft">
            Ignored {missing.map((d) => d.label).join(", ")} — this issue has no value for
            {missing.length === 1 ? " it" : " them"} yet
            {missing.some((d) => d.key === "sub_total_x_allexch") && ", the book has not opened"}.
          </p>
        )}

        {rows.length < 5 ? (
          <p className="border border-accent/40 bg-paper-lift px-3 py-3 text-[12px]">
            Only <b>{rows.length}</b> historical {rows.length === 1 ? "IPO matches" : "IPOs match"} this
            profile — too few to read anything into. Widen a tolerance, drop a dimension, or switch
            to nearest-neighbour mode.
          </p>
        ) : (
          <div className="grid grid-cols-2 border-t border-l border-rule sm:grid-cols-4">
            <Stat label="Comparable IPOs" value={String(rows.length)}
                  sub={`of ${hist.length} listed`} />
            <Stat label="Median listing gain" value={pct(listing.median)}
                  sub={`middle half ${pct(listing.p25)} to ${pct(listing.p75)}`} />
            <Stat label="Listed above issue" value={listing.hit === null ? "—" : `${listing.hit.toFixed(0)}%`}
                  sub={`${rows.filter((r) => Number(r.listing_gain_pct) > 0).length} of ${listing.n}`} />
            <Stat label="Median 1y vs issue"
                  value={pct(outcome(rows, "ret_1y_vs_issue_pct").median)}
                  sub={`n=${outcome(rows, "ret_1y_vs_issue_pct").n}`} />
          </div>
        )}

        {rows.length >= 5 && (
          <>
            <div className="border border-rule bg-paper-lift">
              <div className="border-b border-rule-soft px-4 py-2.5">
                <div className="eyebrow">What happened to them</div>
              </div>
              <table className="w-full text-[11.5px]">
                <thead>
                  <tr className="border-b border-rule-soft text-ink-faint">
                    <th className="px-4 py-1.5 text-left font-normal">Horizon</th>
                    <th className="px-3 py-1.5 text-right font-normal">Median</th>
                    <th className="px-3 py-1.5 text-right font-normal">Positive</th>
                    <th className="px-3 py-1.5 text-right font-normal">25th pct</th>
                    <th className="px-4 py-1.5 text-right font-normal">75th pct</th>
                  </tr>
                </thead>
                <tbody>
                  {HORIZONS.map(([key, label]) => {
                    const o = outcome(rows, key);
                    return (
                      <tr key={key} className="border-b border-rule-soft last:border-0">
                        <td className="px-4 py-1.5">{label} <span className="text-ink-faint">(n={o.n})</span></td>
                        <td className={`tnum px-3 py-1.5 text-right ${(o.median ?? 0) > 0 ? "text-pos" : (o.median ?? 0) < 0 ? "text-neg" : ""}`}>{pct(o.median)}</td>
                        <td className="tnum px-3 py-1.5 text-right">{o.hit === null ? "—" : `${o.hit.toFixed(0)}%`}</td>
                        <td className="tnum px-3 py-1.5 text-right text-ink-soft">{pct(o.p25)}</td>
                        <td className="tnum px-4 py-1.5 text-right text-ink-soft">{pct(o.p75)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <GainHistogram rows={rows} />
          </>
        )}

        <div className="border border-rule bg-paper-lift">
          <div className="flex items-baseline justify-between border-b border-rule-soft px-4 py-2.5">
            <div className="eyebrow">The matches</div>
            <span className="tnum text-[10.5px] text-ink-faint">{rows.length} IPOs</span>
          </div>
          <div className="scroll-thin max-h-[420px] overflow-auto">
            <table className="w-full text-[11.5px]">
              <thead className="sticky top-0 bg-paper-sunk">
                <tr className="text-ink-faint">
                  {["Company", "Listed", "Size (Cr)", "Sub", "P/E", "Listing", "1y"].map((h, i) => (
                    <th key={h} className={`px-3 py-1.5 font-normal ${i > 1 ? "text-right" : "text-left"}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows
                  .slice()
                  .sort((a, b) => Number(b.listing_gain_pct) - Number(a.listing_gain_pct))
                  .map((r) => (
                    <tr key={String(r.symbol)} className="border-b border-rule-soft last:border-0 hover:bg-paper-sunk/50">
                      <td className="max-w-[220px] truncate px-3 py-1.5" title={String(r.company_name)}>
                        {String(r.company_name)}
                      </td>
                      <td className="tnum px-3 py-1.5">{String(r.listing_date ?? "—")}</td>
                      <td className="tnum px-3 py-1.5 text-right">{formatValue(r.total_issue_size_cr, "cr")}</td>
                      <td className="tnum px-3 py-1.5 text-right">{formatValue(r.sub_total_x_allexch, "x")}</td>
                      <td className="tnum px-3 py-1.5 text-right">{formatValue(r.pe_post, "x")}</td>
                      <td className={`tnum px-3 py-1.5 text-right ${Number(r.listing_gain_pct) > 0 ? "text-pos" : "text-neg"}`}>
                        {formatValue(r.listing_gain_pct, "pct")}
                      </td>
                      <td className={`tnum px-3 py-1.5 text-right ${Number(r.ret_1y_vs_issue_pct) > 0 ? "text-pos" : Number(r.ret_1y_vs_issue_pct) < 0 ? "text-neg" : ""}`}>
                        {formatValue(r.ret_1y_vs_issue_pct, "pct")}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
