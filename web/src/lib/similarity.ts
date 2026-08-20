import type { Row } from "./types";

/** A dimension you can require a historical IPO to resemble the target on.
 *  `ratio` tolerances are proportional (issue size within ±40%), `absolute`
 *  ones are in the column's own units (OFS share within ±20 percentage points).
 *  Using a proportional band on a percentage would make "±40%" mean 40% of the
 *  value rather than 40 points, which is not what anyone reads it as. */
export type Dimension = {
  key: string;
  label: string;
  hint: string;
  mode: "ratio" | "absolute";
  defaultTol: number;
  unit: string;
  on: boolean;
};

export const DIMENSIONS: Dimension[] = [
  { key: "total_issue_size_cr", label: "Issue size", hint: "How much is being raised",
    mode: "ratio", defaultTol: 40, unit: "%", on: true },
  { key: "sub_total_x_allexch", label: "Subscription", hint: "How hot the book is",
    mode: "ratio", defaultTol: 50, unit: "%", on: true },
  { key: "pe_post", label: "P/E at offer", hint: "How richly it is priced",
    mode: "ratio", defaultTol: 35, unit: "%", on: false },
  { key: "ofs_pct_of_issue", label: "OFS share", hint: "How much is promoter cash-out",
    mode: "absolute", defaultTol: 20, unit: "pp", on: false },
  { key: "revenue_fy_latest_cr", label: "Revenue", hint: "Company scale",
    mode: "ratio", defaultTol: 60, unit: "%", on: false },
  { key: "pat_margin_pct", label: "PAT margin", hint: "Profitability",
    mode: "absolute", defaultTol: 6, unit: "pp", on: false },
  { key: "revenue_growth_pct", label: "Revenue growth", hint: "Momentum going in",
    mode: "absolute", defaultTol: 25, unit: "pp", on: false },
  { key: "kpi_roe", label: "ROE", hint: "Return on equity",
    mode: "absolute", defaultTol: 10, unit: "pp", on: false },
  { key: "mcap_to_revenue", label: "M-cap / revenue", hint: "Valuation vs sales",
    mode: "ratio", defaultTol: 60, unit: "%", on: false },
  { key: "equity_dilution_pct", label: "Dilution", hint: "New shares created",
    mode: "absolute", defaultTol: 10, unit: "pp", on: false },
  { key: "promoter_post_pct", label: "Promoter stake after", hint: "Skin left in the game",
    mode: "absolute", defaultTol: 15, unit: "pp", on: false },
];

export type CatKey = "industry" | "is_lossmaking";

export type Settings = {
  tol: Record<string, number>;
  enabled: Record<string, boolean>;
  cats: Record<CatKey, boolean>;
  mode: "band" | "nearest";
  k: number;
};

export const defaultSettings = (): Settings => ({
  tol: Object.fromEntries(DIMENSIONS.map((d) => [d.key, d.defaultTol])),
  enabled: Object.fromEntries(DIMENSIONS.map((d) => [d.key, d.on])),
  cats: { industry: false, is_lossmaking: false },
  mode: "band",
  k: 25,
});

const val = (r: Row, k: string) => {
  const v = r[k];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
};

export const withinBand = (target: number, cand: number, d: Dimension, tol: number) =>
  d.mode === "ratio"
    // A proportional band around zero or a negative base is meaningless, so
    // those fall back to an absolute window of the same magnitude.
    ? Math.abs(target) < 1e-9
      ? Math.abs(cand) <= tol / 100
      : Math.abs(cand - target) <= Math.abs(target) * (tol / 100)
    : Math.abs(cand - target) <= tol;

/** Robust spread (IQR/1.35 ≈ σ for a normal) so one 300x subscription does not
 *  flatten the scale the way a standard deviation would. */
function spread(xs: number[]) {
  const s = xs.slice().sort((a, b) => a - b);
  if (s.length < 4) return Math.max(1e-9, (s.at(-1) ?? 1) - (s[0] ?? 0));
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return Math.max(1e-9, (q(0.75) - q(0.25)) / 1.35);
}

export type MatchResult = {
  rows: Row[];
  usable: Dimension[];      // dimensions the target actually has a value for
  missing: Dimension[];     // selected but unusable
  distances?: Map<Row, number>;
};

export function findComparables(hist: Row[], target: Row, s: Settings): MatchResult {
  const selected = DIMENSIONS.filter((d) => s.enabled[d.key]);
  const usable = selected.filter((d) => val(target, d.key) !== null);
  const missing = selected.filter((d) => val(target, d.key) === null);

  let pool = hist.filter((r) => val(r, "listing_gain_pct") !== null);

  if (s.cats.industry && target.industry) {
    pool = pool.filter((r) => r.industry === target.industry);
  }
  if (s.cats.is_lossmaking && target.is_lossmaking !== null && target.is_lossmaking !== undefined) {
    pool = pool.filter((r) => !!r.is_lossmaking === !!target.is_lossmaking);
  }

  if (!usable.length) return { rows: pool, usable, missing };

  if (s.mode === "band") {
    const rows = pool.filter((r) =>
      usable.every((d) => {
        const c = val(r, d.key);
        const t = val(target, d.key)!;
        return c !== null && withinBand(t, c, d, s.tol[d.key]);
      }),
    );
    return { rows, usable, missing };
  }

  // nearest-neighbour: scale each dimension by its own robust spread so a
  // crore-denominated column cannot dominate a percentage one
  const scales = new Map(
    usable.map((d) => [d.key, spread(pool.map((r) => val(r, d.key)).filter((v): v is number => v !== null))]),
  );
  const distances = new Map<Row, number>();
  const scored = pool
    .map((r) => {
      let sum = 0, used = 0;
      for (const d of usable) {
        const c = val(r, d.key);
        if (c === null) continue;
        const t = val(target, d.key)!;
        sum += ((c - t) / scales.get(d.key)!) ** 2;
        used++;
      }
      // require at least half the chosen dimensions, else a row with one
      // populated field looks artificially close
      if (!used || used < Math.ceil(usable.length / 2)) return null;
      const dist = Math.sqrt(sum / used);
      distances.set(r, dist);
      return { r, dist };
    })
    .filter((x): x is { r: Row; dist: number } => x !== null)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, s.k);

  return { rows: scored.map((x) => x.r), usable, missing, distances };
}

/* ───────────────────────────── outcome summary ─────────────────────────── */

const med = (xs: number[]) => {
  const s = xs.slice().sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const pick = (rows: Row[], k: string) =>
  rows.map((r) => val(r, k)).filter((v): v is number => v !== null);

export type Outcome = {
  n: number;
  median: number | null;
  hit: number | null;
  p25: number | null;
  p75: number | null;
};

export function outcome(rows: Row[], key: string): Outcome {
  const v = pick(rows, key).sort((a, b) => a - b);
  const q = (p: number) => (v.length ? v[Math.min(v.length - 1, Math.floor(p * v.length))] : null);
  return {
    n: v.length,
    median: med(v),
    hit: v.length ? (v.filter((x) => x > 0).length / v.length) * 100 : null,
    p25: q(0.25),
    p75: q(0.75),
  };
}

/** Where the target sits in the full historical distribution for a column.
 *  Context for "is this issue unusually big / unusually hot". */
export function percentile(hist: Row[], key: string, v: number | null): number | null {
  if (v === null) return null;
  const xs = pick(hist, key);
  if (!xs.length) return null;
  return (xs.filter((x) => x <= v).length / xs.length) * 100;
}

export const targetVal = val;
