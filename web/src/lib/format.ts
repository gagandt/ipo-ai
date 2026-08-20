import type { Fmt } from "./schema";

const inr = (n: number, digits = 0) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Indian crore figures span 5 orders of magnitude across this dataset, so the
 *  precision has to scale with the value or small issues round away to nothing. */
export function formatValue(v: unknown, fmt: Fmt): string {
  if (v === null || v === undefined || v === "") return "—";
  switch (fmt) {
    case "bool":
      return v ? "Yes" : "No";
    case "date":
      return String(v);
    case "text":
    case "long":
    case "url":
      return String(v);
    case "year":
      return String(v);
    case "int":
      return inr(Number(v));
    case "num": {
      const n = Number(v);
      return Math.abs(n) >= 1e7 ? `${inr(n / 1e7, 2)} Cr` : inr(n);
    }
    case "pct": {
      const n = Number(v);
      return `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;
    }
    case "rs": {
      const n = Number(v);
      return `₹${inr(n, Math.abs(n) < 100 ? 2 : 0)}`;
    }
    case "cr": {
      const n = Number(v);
      return `₹${inr(n, Math.abs(n) < 100 ? 1 : 0)}`;
    }
    case "x": {
      const n = Number(v);
      return `${inr(n, Math.abs(n) < 10 ? 2 : 1)}×`;
    }
    default:
      return String(v);
  }
}

export const compactCr = (n: number) =>
  Math.abs(n) >= 1e5 ? `₹${(n / 1e5).toFixed(1)}L Cr`
  : Math.abs(n) >= 1000 ? `₹${(n / 1000).toFixed(1)}k Cr`
  : `₹${n.toFixed(0)} Cr`;

/** Percent columns get sign colour; nothing else does. Colouring every number
 *  would turn the table into confetti and hide the signal. */
export const signClass = (v: unknown, fmt: Fmt) => {
  if (fmt !== "pct" || v === null || v === undefined) return "";
  const n = Number(v);
  if (n > 0) return "text-pos";
  if (n < 0) return "text-neg";
  return "";
};

export function median(xs: number[]): number | null {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export const mean = (xs: number[]) => {
  const s = xs.filter((x) => Number.isFinite(x));
  return s.length ? s.reduce((a, b) => a + b, 0) / s.length : null;
};

export const sum = (xs: number[]) =>
  xs.filter((x) => Number.isFinite(x)).reduce((a, b) => a + b, 0);
