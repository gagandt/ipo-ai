import type { FilterState, Row } from "./types";

const matchesSearch = (r: Row, q: string) => {
  if (!q) return true;
  const s = q.toLowerCase();
  return ["symbol", "company_name", "industry", "registrar", "nse_brlm"].some((k) =>
    String(r[k] ?? "").toLowerCase().includes(s),
  );
};

const matchesFacet = (r: Row, key: string, allowed: string[]) => {
  const v = r[key];
  if (v === null || v === undefined || v === "") return false;
  const s = typeof v === "boolean" ? (v ? "Yes" : "No") : String(v);
  return allowed.includes(s);
};

const matchesRange = (r: Row, key: string, min: number | null, max: number | null) => {
  if (min === null && max === null) return true;
  const v = r[key];
  // A row with no value for the column can't satisfy a bound on it. Treating
  // null as passing would quietly pad every filtered set with unknowns.
  if (typeof v !== "number" || !Number.isFinite(v)) return false;
  if (min !== null && v < min) return false;
  if (max !== null && v > max) return false;
  return true;
};

export function applyFilters(rows: Row[], f: FilterState, skipFacet?: string): Row[] {
  return rows.filter((r) => {
    if (!matchesSearch(r, f.search)) return false;
    for (const [key, allowed] of Object.entries(f.facets)) {
      if (key === skipFacet || !allowed.length) continue;
      if (!matchesFacet(r, key, allowed)) return false;
    }
    for (const rg of f.ranges) {
      if (!matchesRange(r, rg.key, rg.min, rg.max)) return false;
    }
    return true;
  });
}
