"""Step 1b: recover IPOs that NSE's past-issues feed simply does not carry.

The feed is incomplete - NTPC Green, Afcons Infrastructure and Tata Capital all
listed on NSE and none of them appear in it. NSE's equity master does list every
security with its listing date, but it cannot distinguish an IPO from an SME
migration, a demerger or a BSE-to-NSE cross-listing.

So candidates come from the equity master and are only admitted when a
Chittorgarh IPO page exists whose own listing date matches, and which is not an
SME-platform issue.
"""
import json
import re
import sys
from datetime import date
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
from nse import ROOT
from cg_urls import build_lookup, load_index, match, norm
from cg_scrape import fetch, page_identity, kv, find_by_rows, num

START = date(2023, 1, 1)
# Text matching on "SME IPO" is useless here - Chittorgarh's nav menu carries
# that string on every page. SME issues are identified from their own issue-size
# table instead: only an SME book reserves a tranche for the market maker.
def is_sme_issue(size_table):
    return any("market maker" in k.lower() for k in size_table)


def listed_on(tabs):
    d = kv(find_by_rows(tabs, "ipo date"))
    return d.get("Listed on") or d.get("Listing Date")


def main():
    eq = pd.read_csv(ROOT / "data/raw/nse_equity_master.csv")
    eq.columns = [c.strip() for c in eq.columns]
    for c in eq.columns:
        if eq[c].dtype == object or pd.api.types.is_string_dtype(eq[c]):
            eq[c] = eq[c].astype(str).str.strip()
    eq["listing_date"] = pd.to_datetime(eq["DATE OF LISTING"], format="%d-%b-%Y",
                                        errors="coerce")

    feed = pd.read_csv(ROOT / "data/raw/nse_past_issues_all.csv")
    sme_syms = set(feed[feed["securityType"].astype(str).str.upper() == "SME"]["symbol"])
    have = set(pd.read_csv(ROOT / "data/raw/master_mainboard.csv")["symbol"])

    cand = eq[(eq["listing_date"] >= pd.Timestamp(START))
              & (eq["SERIES"].isin(["EQ", "BE"]))
              & (~eq["SYMBOL"].isin(have))
              & (~eq["SYMBOL"].isin(sme_syms))]
    print(f"candidates from equity master: {len(cand)}")

    idx = build_lookup(load_index())
    keys = list(idx)
    found, rejected = [], []
    for i, (_, r) in enumerate(cand.iterrows(), 1):
        urls, _ = match(r["NAME OF COMPANY"], idx, keys)
        if not urls:
            rejected.append((r["SYMBOL"], "no chittorgarh page"))
            continue
        hit = None
        for u in urls:
            h = fetch(u, f"gap_{r['SYMBOL']}")
            if not h:
                continue
            name, _, tabs = page_identity(h)
            if not tabs:
                continue
            lo = listed_on(tabs)
            if not lo:
                continue
            # "Mon, Nov 4, 2024" - the weekday prefix defeats the parser
            d = pd.to_datetime(re.sub(r"^[A-Za-z]{3,9},\s*", "", str(lo)).strip(),
                               errors="coerce")
            if pd.isna(d) or abs((d - r["listing_date"]).days) > 3:
                continue
            size = kv(find_by_rows(tabs, "total issue size"))
            if not size:
                continue
            if is_sme_issue(size):
                rejected.append((r["SYMBOL"], "SME platform issue"))
                break
            # NSE never carried these, so the issue window comes off the page
            ipo_open = ipo_close = None
            span = kv(find_by_rows(tabs, "ipo date")).get("IPO Date")
            if span:
                mm = re.match(r"\s*(\d{1,2})\s*to\s*(\d{1,2})\s+([A-Za-z]{3,9}),?\s*(\d{4})", span)
                if mm:
                    d1, d2, mon, yr = mm.groups()
                    ipo_open = pd.to_datetime(f"{d1} {mon} {yr}", errors="coerce")
                    ipo_close = pd.to_datetime(f"{d2} {mon} {yr}", errors="coerce")
            hit = {"symbol": r["SYMBOL"], "company_name": r["NAME OF COMPANY"],
                   "securityType": r["SERIES"], "listing_date": r["listing_date"].date(),
                   "ipo_start": ipo_open.date() if pd.notna(ipo_open) else None,
                   "ipo_end": ipo_close.date() if pd.notna(ipo_close) else None,
                   "issuePrice": num(kv(find_by_rows(tabs, "ipo date")).get("Issue Price")),
                   "priceRange": kv(find_by_rows(tabs, "ipo date")).get("Price Band"),
                   "cg_url": u, "cg_name": name}
            break
        if hit:
            found.append(hit)
        elif not any(s == r["SYMBOL"] for s, _ in rejected):
            rejected.append((r["SYMBOL"], "no page with matching listing date"))
        if i % 50 == 0:
            print(f"{i}/{len(cand)} recovered={len(found)}", flush=True)

    out = pd.DataFrame(found)
    out.to_csv(ROOT / "data/raw/master_gapfill.csv", index=False)
    print(f"\nrecovered {len(out)} IPOs missing from NSE's feed")
    if len(out):
        print(out[["symbol", "company_name", "listing_date"]].to_string(index=False))


if __name__ == "__main__":
    main()
