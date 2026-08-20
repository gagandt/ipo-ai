"""Export the dataset plus a column schema for the web app.

The schema is generated here rather than hand-written in TypeScript so the UI
can never drift from the actual columns: a renamed or added field shows up in
the table automatically.
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
from nse import ROOT

WEB = ROOT / "web"

# (column, label, group, format) - order here is the default column order
SCHEMA = [
    ("symbol",                  "Symbol",            "Identity",     "text"),
    ("company_name",            "Company",           "Identity",     "text"),
    ("industry",                "Industry",          "Identity",     "text"),
    ("listing_date",            "Listed",            "Identity",     "date"),
    ("listing_year",            "Year",              "Identity",     "year"),
    ("ipo_start",               "Issue open",        "Identity",     "date"),
    ("ipo_end",                 "Issue close",       "Identity",     "date"),
    ("isin",                    "ISIN",              "Identity",     "text"),

    ("listing_gain_pct",        "Listing gain %",    "Listing",      "pct"),
    ("listing_day_close_gain_pct", "Day-1 close %",  "Listing",      "pct"),
    ("listing_day_swing_pct",   "Day-1 swing %",     "Listing",      "pct"),
    ("list_open",               "Listing open",      "Listing",      "rs"),
    ("list_high",               "Day-1 high",        "Listing",      "rs"),
    ("list_low",                "Day-1 low",         "Listing",      "rs"),
    ("list_close",              "Day-1 close",       "Listing",      "rs"),
    ("list_volume",             "Day-1 volume",      "Listing",      "num"),
    ("list_deliv_pct",          "Day-1 delivery %",  "Listing",      "pct"),

    ("issue_price",             "Issue price",       "Issue",        "rs"),
    ("price_band",              "Price band",        "Issue",        "text"),
    ("face_value",              "Face value",        "Issue",        "rs"),
    ("lot_size",                "Lot size",          "Issue",        "num"),
    ("total_issue_size_cr",     "Issue size (Cr)",   "Issue",        "cr"),
    ("fresh_issue_cr",          "Fresh issue (Cr)",  "Issue",        "cr"),
    ("ofs_cr",                  "OFS (Cr)",          "Issue",        "cr"),
    ("fresh_pct_of_issue",      "Fresh %",           "Issue",        "pct"),
    ("ofs_pct_of_issue",        "OFS %",             "Issue",        "pct"),
    ("anchor_amount_cr",        "Anchor (Cr)",       "Issue",        "cr"),
    ("issue_expenses_cr",       "Issue expenses (Cr)", "Issue",      "cr"),
    ("nse_issue_type",          "Issue type",        "Issue",        "text"),

    ("sub_total_x_allexch",     "Subscription x",    "Subscription", "x"),
    ("sub_total_x_ex_anchor",   "Subscription x (ex-anchor)", "Subscription", "x"),
    ("sub_qib_x",               "QIB x",             "Subscription", "x"),
    ("sub_qib_fii_x",           "FII x",             "Subscription", "x"),
    ("sub_qib_mf_x",            "Mutual fund x",     "Subscription", "x"),
    ("sub_qib_dfi_x",           "DFI x",             "Subscription", "x"),
    ("sub_nii_x",               "NII x",             "Subscription", "x"),
    ("sub_nii_big_x",           "NII >10L x",        "Subscription", "x"),
    ("sub_nii_small_x",         "NII 2-10L x",       "Subscription", "x"),
    ("sub_retail_x",            "Retail x",          "Subscription", "x"),
    ("sub_employee_x",          "Employee x",        "Subscription", "x"),
    ("sub_is_final",            "Book final",        "Subscription", "bool"),

    ("revenue_fy_latest_cr",    "Revenue (Cr)",      "Financials",   "cr"),
    ("revenue_fy_prior_cr",     "Revenue prior (Cr)", "Financials",  "cr"),
    ("revenue_growth_pct",      "Revenue growth %",  "Financials",   "pct"),
    ("pat_fy_latest_cr",        "PAT (Cr)",          "Financials",   "cr"),
    ("pat_fy_prior_cr",         "PAT prior (Cr)",    "Financials",   "cr"),
    ("pat_growth_pct",          "PAT growth %",      "Financials",   "pct"),
    ("pat_margin_pct",          "PAT margin %",      "Financials",   "pct"),
    ("is_lossmaking",           "Loss-making",       "Financials",   "bool"),
    ("assets_fy_latest_cr",     "Assets (Cr)",       "Financials",   "cr"),
    ("assets_fy_prior_cr",      "Assets prior (Cr)", "Financials",   "cr"),
    ("networth_fy_latest_cr",   "Net worth (Cr)",    "Financials",   "cr"),
    ("networth_fy_prior_cr",    "Net worth prior (Cr)", "Financials", "cr"),
    ("borrowing_fy_latest_cr",  "Borrowings (Cr)",   "Financials",   "cr"),
    ("borrowing_fy_prior_cr",   "Borrowings prior (Cr)", "Financials", "cr"),
    ("reserves_fy_latest_cr",   "Reserves (Cr)",     "Financials",   "cr"),
    ("fy_latest_label",         "FY end",            "Financials",   "text"),

    ("pe_post",                 "P/E post",          "Valuation",    "x"),
    ("pe_pre",                  "P/E pre",           "Valuation",    "x"),
    ("eps_post",                "EPS post",          "Valuation",    "rs"),
    ("eps_pre",                 "EPS pre",           "Valuation",    "rs"),
    ("mcap_at_offer_post",      "M-cap at offer (Cr)", "Valuation",  "cr"),
    ("mcap_to_revenue",         "M-cap / revenue",   "Valuation",    "x"),
    ("issue_size_to_revenue",   "Issue / revenue",   "Valuation",    "x"),
    ("kpi_roe",                 "ROE %",             "Valuation",    "pct"),
    ("kpi_roce",                "ROCE %",            "Valuation",    "pct"),
    ("kpi_ronw",                "RoNW %",            "Valuation",    "pct"),
    ("kpi_debt_equity",         "Debt / equity",     "Valuation",    "x"),
    ("kpi_pb",                  "P / B",             "Valuation",    "x"),
    ("kpi_ebitda_margin",       "EBITDA margin %",   "Valuation",    "pct"),
    ("kpi_nav",                 "NAV",               "Valuation",    "rs"),

    ("shares_pre_issue",        "Shares pre-issue",  "Ownership",    "num"),
    ("shares_post_issue",       "Shares post-issue", "Ownership",    "num"),
    ("equity_dilution_pct",     "Dilution %",        "Ownership",    "pct"),
    ("promoter_pre_pct",        "Promoter pre %",    "Ownership",    "pct"),
    ("promoter_post_pct",       "Promoter post %",   "Ownership",    "pct"),
    ("promoter_stake_drop_pp",  "Promoter drop pp",  "Ownership",    "pct"),

    ("ret_7d_vs_issue_pct",     "7d vs issue %",     "Returns",      "pct"),
    ("ret_1m_vs_issue_pct",     "1m vs issue %",     "Returns",      "pct"),
    ("ret_3m_vs_issue_pct",     "3m vs issue %",     "Returns",      "pct"),
    ("ret_6m_vs_issue_pct",     "6m vs issue %",     "Returns",      "pct"),
    ("ret_1y_vs_issue_pct",     "1y vs issue %",     "Returns",      "pct"),
    ("ret_7d_vs_listclose_pct", "7d vs list close %", "Returns",     "pct"),
    ("ret_1m_vs_listclose_pct", "1m vs list close %", "Returns",     "pct"),
    ("ret_3m_vs_listclose_pct", "3m vs list close %", "Returns",     "pct"),
    ("ret_6m_vs_listclose_pct", "6m vs list close %", "Returns",     "pct"),
    ("ret_1y_vs_listclose_pct", "1y vs list close %", "Returns",     "pct"),

    ("registrar",               "Registrar",         "Advisors",     "text"),
    ("nse_registrar",           "Registrar (raw)",   "Advisors",     "text"),
    ("nse_brlm",                "Lead managers",     "Advisors",     "text"),

    ("objects_text",            "Use of proceeds",   "Notes",        "long"),
    ("sub_suspect",             "Subscription suspect", "Notes",     "bool"),
    ("cg_url",                  "Chittorgarh",       "Notes",        "url"),
    ("nse_rhp_url",             "RHP",               "Notes",        "url"),
]

# derived buckets that only make sense as grouping keys
BUCKETS = {
    "ofs_bucket": ("ofs_pct_of_issue", [(-0.01, 0.01, "Pure fresh"), (0.01, 25, "<25% OFS"),
                                        (25, 50, "25-50% OFS"), (50, 75, "50-75% OFS"),
                                        (75, 100.01, ">75% OFS")]),
    "sub_bucket": ("sub_total_x_allexch", [(-1, 1, "<1x"), (1, 3, "1-3x"), (3, 10, "3-10x"),
                                           (10, 50, "10-50x"), (50, 100, "50-100x"),
                                           (100, 1e9, ">100x")]),
    "size_bucket": ("total_issue_size_cr", [(-1, 250, "<250 Cr"), (250, 500, "250-500 Cr"),
                                            (500, 1000, "500-1000 Cr"), (1000, 3000, "1000-3000 Cr"),
                                            (3000, 1e9, ">3000 Cr")]),
    "gain_bucket": ("listing_gain_pct", [(-1e9, -10, "< -10%"), (-10, 0, "-10 to 0%"),
                                         (0, 10, "0-10%"), (10, 25, "10-25%"),
                                         (25, 50, "25-50%"), (50, 1e9, ">50%")]),
}


def bucketise(s, edges):
    out = pd.Series([None] * len(s), index=s.index, dtype=object)
    for lo, hi, label in edges:
        out[(s > lo) & (s <= hi)] = label
    return out


def main():
    df = pd.read_parquet(ROOT / "data/out/ipos.parquet")
    for name, (src, edges) in BUCKETS.items():
        df[name] = bucketise(df[src], edges)

    cols = [c for c, *_ in SCHEMA] + list(BUCKETS)
    missing = [c for c in cols if c not in df.columns]
    if missing:
        sys.exit(f"schema references missing columns: {missing}")

    out = df[cols].copy()
    for c in out.columns:
        if pd.api.types.is_datetime64_any_dtype(out[c]):
            out[c] = out[c].dt.strftime("%Y-%m-%d")
    out = out.replace({np.nan: None, pd.NaT: None})
    # json can't carry NaN/Inf; force every non-finite float to null
    records = json.loads(out.to_json(orient="records", date_format="iso"))
    records = [{k: (None if isinstance(v, float) and not np.isfinite(v) else v)
                for k, v in r.items()} for r in records]

    (WEB / "public/data").mkdir(parents=True, exist_ok=True)
    (WEB / "public/data/ipos.json").write_text(json.dumps(records, separators=(",", ":")))

    schema = [{"key": k, "label": l, "group": g, "format": f} for k, l, g, f in SCHEMA]
    schema += [{"key": k, "label": l, "group": "Buckets", "format": "text"} for k, l in
               [("ofs_bucket", "OFS bucket"), ("sub_bucket", "Subscription bucket"),
                ("size_bucket", "Issue size bucket"), ("gain_bucket", "Listing gain bucket")]]
    (WEB / "src/lib").mkdir(parents=True, exist_ok=True)
    (WEB / "src/lib/schema.json").write_text(json.dumps(schema, indent=1))

    size = (WEB / "public/data/ipos.json").stat().st_size
    print(f"exported {len(records)} rows x {len(cols)} cols -> {size/1024:.0f} KB")
    print(f"schema: {len(schema)} columns across "
          f"{len(set(s['group'] for s in schema))} groups")


if __name__ == "__main__":
    main()
