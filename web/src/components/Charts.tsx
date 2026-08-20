"use client";

import { useMemo, useState } from "react";
import * as d3 from "d3";
import type { Row } from "@/lib/types";
import { compactCr, median } from "@/lib/format";
import { AXIS, ChartShell, Tip, useWidth } from "./ChartShell";

const num = (r: Row, k: string) => {
  const v = r[k];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
};

/* ─────────────────────────── listing gain distribution ─────────────────── */

export function GainHistogram({ rows }: { rows: Row[] }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const h = 190, m = { t: 8, r: 12, b: 26, l: 34 };

  const vals = useMemo(
    () => rows.map((r) => num(r, "listing_gain_pct")).filter((v): v is number => v !== null),
    [rows],
  );

  // Clamped so a couple of +200% outliers don't squash every other bar into
  // the first bin; the clamp is stated in the note rather than hidden.
  const clamped = vals.map((v) => Math.max(-50, Math.min(150, v)));
  const x = d3.scaleLinear().domain([-50, 150]).range([m.l, Math.max(m.l + 1, w - m.r)]);
  const bins = d3.bin<number, number>().domain([-50, 150]).thresholds(32)(clamped);
  const y = d3.scaleLinear().domain([0, d3.max(bins, (b) => b.length) ?? 1]).nice()
    .range([h - m.b, m.t]);

  const med = median(vals);

  return (
    <ChartShell
      title="Listing gain distribution"
      note={`${vals.length} IPOs · clamped to ±150% for display · median ${med?.toFixed(1) ?? "—"}%`}
    >
      <div ref={ref}>
        {w > 0 && (
          <svg width={w} height={h} className="overflow-visible">
            {y.ticks(4).map((t) => (
              <g key={t}>
                <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} stroke={AXIS.line} strokeWidth={0.6} />
                <text x={m.l - 6} y={y(t) + 3} textAnchor="end" fontSize={9.5} fill={AXIS.text} className="tnum">{t}</text>
              </g>
            ))}
            {bins.map((b, i) => {
              const bw = Math.max(1, x(b.x1 ?? 0) - x(b.x0 ?? 0) - 1.5);
              const neg = (b.x1 ?? 0) <= 0;
              return (
                <rect
                  key={i} x={x(b.x0 ?? 0)} y={y(b.length)} width={bw} height={y(0) - y(b.length)}
                  fill={neg ? AXIS.neg : AXIS.fill} opacity={hover === i ? 1 : neg ? 0.75 : 0.85}
                  onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
                />
              );
            })}
            <line x1={x(0)} x2={x(0)} y1={m.t} y2={h - m.b} stroke={AXIS.ink} strokeWidth={1} strokeDasharray="3 3" />
            {x.ticks(7).map((t) => (
              <text key={t} x={x(t)} y={h - m.b + 14} textAnchor="middle" fontSize={9.5} fill={AXIS.text} className="tnum">
                {t}%
              </text>
            ))}
            {hover !== null && bins[hover] && (
              <Tip x={x(bins[hover].x0 ?? 0)} y={y(bins[hover].length)}
                   lines={[`${(bins[hover].x0 ?? 0).toFixed(0)}% to ${(bins[hover].x1 ?? 0).toFixed(0)}%`,
                           `${bins[hover].length} IPOs`]} />
            )}
          </svg>
        )}
      </div>
    </ChartShell>
  );
}

/* ──────────────────────── subscription vs listing gain ─────────────────── */

export function SubscriptionScatter({ rows }: { rows: Row[] }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const h = 260, m = { t: 10, r: 14, b: 30, l: 40 };

  const pts = useMemo(
    () =>
      rows
        .map((r) => ({
          x: num(r, "sub_total_x_allexch"),
          y: num(r, "listing_gain_pct"),
          name: String(r.company_name ?? r.symbol ?? ""),
          sym: String(r.symbol ?? ""),
        }))
        .filter((p): p is { x: number; y: number; name: string; sym: string } =>
          p.x !== null && p.y !== null && p.x > 0),
    [rows],
  );

  // Domain follows the filtered data, not a fixed 0.3 floor: filtering to
  // ">100x subscribed" otherwise stacks every point against the right edge.
  const xLo = d3.min(pts, (p) => p.x) ?? 0.3;
  const xHi = d3.max(pts, (p) => p.x) ?? 300;
  const x = d3.scaleLog().domain([xLo / 1.6, xHi * 1.3]).nice()
    .range([m.l, Math.max(m.l + 1, w - m.r)]);
  const yExtent = d3.extent(pts, (p) => p.y) as [number, number];
  const y = d3.scaleLinear()
    .domain([Math.min(-20, yExtent[0] ?? -20), Math.max(50, yExtent[1] ?? 50)]).nice()
    .range([h - m.b, m.t]);

  // Spearman: the relationship is monotonic but very much not linear, so a
  // Pearson r here would understate it.
  const rho = useMemo(() => {
    if (pts.length < 5) return null;
    const rank = (arr: number[]) => {
      const idx = arr.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
      const out = new Array(arr.length);
      idx.forEach(([, i], r) => (out[i] = r + 1));
      return out as number[];
    };
    const rx = rank(pts.map((p) => p.x)), ry = rank(pts.map((p) => p.y));
    const n = pts.length;
    const mx = d3.mean(rx)!, my = d3.mean(ry)!;
    const cov = d3.sum(rx.map((v, i) => (v - mx) * (ry[i] - my)));
    const sx = Math.sqrt(d3.sum(rx.map((v) => (v - mx) ** 2)));
    const sy = Math.sqrt(d3.sum(ry.map((v) => (v - my) ** 2)));
    return n > 1 && sx && sy ? cov / (sx * sy) : null;
  }, [pts]);

  return (
    <ChartShell
      title="Subscription vs listing gain"
      note={`${pts.length} IPOs · log scale · Spearman ρ ${rho !== null ? rho.toFixed(2) : "—"}`}
    >
      <div ref={ref}>
        {w > 0 && (
          <svg width={w} height={h} className="overflow-visible">
            {y.ticks(5).map((t) => (
              <g key={t}>
                <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)}
                      stroke={t === 0 ? AXIS.ink : AXIS.line} strokeWidth={t === 0 ? 1 : 0.6} />
                <text x={m.l - 6} y={y(t) + 3} textAnchor="end" fontSize={9.5} fill={AXIS.text} className="tnum">{t}%</text>
              </g>
            ))}
            {x.ticks(6).concat([1, 3, 10, 30, 100, 300])
              .filter((t, i, a) => a.indexOf(t) === i && t >= x.domain()[0] && t <= x.domain()[1])
              .slice(0, 8)
              .map((t) => (
              <text key={t} x={x(t)} y={h - m.b + 14} textAnchor="middle" fontSize={9.5} fill={AXIS.text} className="tnum">
                {t}×
              </text>
            ))}
            {pts.map((p, i) => (
              <circle
                key={i} cx={x(p.x)} cy={y(p.y)} r={hover === i ? 5 : 3}
                fill={p.y >= 0 ? AXIS.fill : AXIS.neg} opacity={hover === i ? 1 : 0.55}
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
              />
            ))}
            {hover !== null && (
              <Tip x={x(pts[hover].x)} y={y(pts[hover].y)}
                   lines={[pts[hover].name.slice(0, 34),
                           `${pts[hover].x.toFixed(1)}× subscribed`,
                           `${pts[hover].y > 0 ? "+" : ""}${pts[hover].y.toFixed(1)}% on listing`]} />
            )}
          </svg>
        )}
      </div>
    </ChartShell>
  );
}

/* ──────────────────────── fresh vs OFS by listing year ─────────────────── */

export function FreshVsOfs({ rows }: { rows: Row[] }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const h = 190, m = { t: 10, r: 12, b: 26, l: 52 };

  const data = useMemo(() => {
    const by = d3.rollup(
      rows,
      (v) => ({
        fresh: d3.sum(v, (r) => num(r, "fresh_issue_cr") ?? 0),
        ofs: d3.sum(v, (r) => num(r, "ofs_cr") ?? 0),
        n: v.length,
      }),
      (r) => String(r.listing_year ?? ""),
    );
    return Array.from(by, ([year, v]) => ({ year, ...v })).sort((a, b) => a.year.localeCompare(b.year));
  }, [rows]);

  const x = d3.scaleBand<string>().domain(data.map((d) => d.year))
    .range([m.l, Math.max(m.l + 1, w - m.r)]).padding(0.32);
  const y = d3.scaleLinear().domain([0, d3.max(data, (d) => d.fresh + d.ofs) ?? 1]).nice()
    .range([h - m.b, m.t]);

  return (
    <ChartShell
      title="Where the money went"
      note="Fresh issue reaches the company. OFS buys out existing holders."
      right={
        <div className="flex items-center gap-3 text-[10px] text-ink-soft">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2" style={{ background: AXIS.fill }} />Fresh
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2" style={{ background: AXIS.accent }} />OFS
          </span>
        </div>
      }
    >
      <div ref={ref}>
        {w > 0 && (
          <svg width={w} height={h} className="overflow-visible">
            {y.ticks(4).map((t) => (
              <g key={t}>
                <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} stroke={AXIS.line} strokeWidth={0.6} />
                <text x={m.l - 6} y={y(t) + 3} textAnchor="end" fontSize={9} fill={AXIS.text} className="tnum">
                  {t >= 1000 ? `${(t / 1000).toFixed(0)}k` : t}
                </text>
              </g>
            ))}
            {data.map((d) => {
              const bw = x.bandwidth(), bx = x(d.year) ?? 0;
              const on = hover === d.year;
              return (
                <g key={d.year} onMouseEnter={() => setHover(d.year)} onMouseLeave={() => setHover(null)}>
                  <rect x={bx} y={y(d.fresh)} width={bw} height={y(0) - y(d.fresh)}
                        fill={AXIS.fill} opacity={on ? 1 : 0.88} />
                  <rect x={bx} y={y(d.fresh + d.ofs)} width={bw} height={y(0) - y(d.ofs)}
                        fill={AXIS.accent} opacity={on ? 1 : 0.88} />
                  <text x={bx + bw / 2} y={h - m.b + 14} textAnchor="middle" fontSize={9.5}
                        fill={AXIS.text} className="tnum">{d.year}</text>
                </g>
              );
            })}
            {hover && (() => {
              const d = data.find((v) => v.year === hover)!;
              const tot = d.fresh + d.ofs;
              return (
                <Tip x={(x(d.year) ?? 0) + x.bandwidth() / 2} y={y(tot)}
                     lines={[`${d.year} · ${d.n} IPOs`, `Raised ${compactCr(tot)}`,
                             `Fresh ${tot ? ((d.fresh / tot) * 100).toFixed(0) : 0}%`,
                             `OFS ${tot ? ((d.ofs / tot) * 100).toFixed(0) : 0}%`]} />
              );
            })()}
          </svg>
        )}
      </div>
    </ChartShell>
  );
}

/* ─────────────────────────── return by holding period ──────────────────── */

const HORIZONS: [string, string][] = [
  ["listing_gain_pct", "Listing"],
  ["ret_7d_vs_issue_pct", "7d"],
  ["ret_1m_vs_issue_pct", "1m"],
  ["ret_3m_vs_issue_pct", "3m"],
  ["ret_6m_vs_issue_pct", "6m"],
  ["ret_1y_vs_issue_pct", "1y"],
];

export function ReturnLadder({ rows }: { rows: Row[] }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const h = 190, m = { t: 12, r: 14, b: 26, l: 40 };

  const data = useMemo(
    () =>
      HORIZONS.map(([key, label]) => {
        const vals = rows.map((r) => num(r, key)).filter((v): v is number => v !== null);
        return {
          label,
          median: median(vals),
          hit: vals.length ? (vals.filter((v) => v > 0).length / vals.length) * 100 : null,
          n: vals.length,
        };
      }),
    [rows],
  );

  const x = d3.scalePoint<string>().domain(data.map((d) => d.label))
    .range([m.l + 10, Math.max(m.l + 11, w - m.r - 10)]);
  const ys = data.map((d) => d.median ?? 0);
  const y = d3.scaleLinear()
    .domain([Math.min(0, d3.min(ys) ?? 0), Math.max(5, d3.max(ys) ?? 5)]).nice()
    .range([h - m.b, m.t]);

  const line = d3.line<(typeof data)[number]>()
    .x((d) => x(d.label) ?? 0).y((d) => y(d.median ?? 0)).curve(d3.curveMonotoneX);

  return (
    <ChartShell title="Median return by holding period" note="Measured against the issue price, not the listing price.">
      <div ref={ref}>
        {w > 0 && (
          <svg width={w} height={h} className="overflow-visible">
            {y.ticks(4).map((t) => (
              <g key={t}>
                <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)}
                      stroke={t === 0 ? AXIS.ink : AXIS.line} strokeWidth={t === 0 ? 1 : 0.6} />
                <text x={m.l - 6} y={y(t) + 3} textAnchor="end" fontSize={9.5} fill={AXIS.text} className="tnum">{t}%</text>
              </g>
            ))}
            <path d={line(data) ?? ""} fill="none" stroke={AXIS.fill} strokeWidth={1.6} />
            {data.map((d, i) => (
              <g key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <circle cx={x(d.label) ?? 0} cy={y(d.median ?? 0)} r={hover === i ? 5.5 : 3.5} fill={AXIS.accent} />
                <text x={x(d.label) ?? 0} y={h - m.b + 14} textAnchor="middle" fontSize={9.5} fill={AXIS.text}>
                  {d.label}
                </text>
                <rect x={(x(d.label) ?? 0) - 14} y={m.t} width={28} height={h - m.b - m.t} fill="transparent" />
              </g>
            ))}
            {hover !== null && (
              <Tip x={x(data[hover].label) ?? 0} y={y(data[hover].median ?? 0)}
                   lines={[`${data[hover].label} · n=${data[hover].n}`,
                           `Median ${data[hover].median?.toFixed(1) ?? "—"}%`,
                           `Positive ${data[hover].hit?.toFixed(0) ?? "—"}%`]} />
            )}
          </svg>
        )}
      </div>
    </ChartShell>
  );
}
