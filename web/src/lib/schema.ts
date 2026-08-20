import raw from "./schema.json";

export type Fmt = "text" | "long" | "url" | "date" | "int" | "year" | "num" | "pct" | "rs" | "cr" | "x" | "bool";

export type ColumnMeta = { key: string; label: string; group: string; format: Fmt };

export const COLUMNS = raw as ColumnMeta[];

export const GROUPS = Array.from(new Set(COLUMNS.map((c) => c.group)));

export const META: Record<string, ColumnMeta> = Object.fromEntries(
  COLUMNS.map((c) => [c.key, c]),
);

// "year" counts as numeric so it sorts and range-filters like a number,
// even though it renders as a bare 2024 rather than 2,024.
export const NUMERIC: Fmt[] = ["int", "year", "num", "pct", "rs", "cr", "x"];
export const isNumeric = (c: ColumnMeta) => NUMERIC.includes(c.format);

/** Columns worth offering as a grouping key: low-cardinality or bucketed. */
export const GROUPABLE = COLUMNS.filter(
  (c) =>
    c.group === "Buckets" ||
    ["listing_year", "industry", "is_lossmaking", "registrar", "sub_is_final",
     "nse_issue_type", "fy_latest_label", "sub_suspect"].includes(c.key),
);

/** Shown by default. Everything else is one toggle away in the column menu. */
export const DEFAULT_VISIBLE = new Set([
  "symbol", "company_name", "industry", "listing_date", "listing_year",
  "issue_price", "total_issue_size_cr", "fresh_issue_cr", "ofs_cr", "ofs_pct_of_issue",
  "sub_total_x_allexch", "sub_qib_x", "sub_nii_x", "sub_retail_x",
  "revenue_fy_latest_cr", "pat_fy_latest_cr", "assets_fy_latest_cr", "pat_margin_pct",
  "pe_post", "mcap_at_offer_post",
  "listing_gain_pct", "listing_day_close_gain_pct", "registrar",
  "ret_1m_vs_issue_pct", "ret_1y_vs_issue_pct",
]);
