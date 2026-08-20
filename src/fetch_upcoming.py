"""Pull IPOs that are open or about to open, with everything needed to compare
them against the historical book.

Three sources, each for what it is best at:
  Chittorgarh mainline index  - which mainboard IPOs are live/upcoming, + page id
  Chittorgarh detail page     - RHP issue structure, financials, valuation
  NSE api/ipo-detail          - live category-wise subscription while bidding

The output feeds the /upcoming page. Static issue facts are snapshotted here;
the live subscription is refreshed per request by the app's API route, with this
snapshot as the fallback.
"""
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
import requests

sys.path.insert(0, str(Path(__file__).parent))
from nse import NSE, ROOT, UA
from cg_urls import norm
from cg_scrape import fetch, page_identity, parse, fin_scale, kv, find_by_rows, num
from parse_nse import subs as parse_subs
from build_dataset import at, first_full_year
from cg_sector import industry_for, sector_id, sector_names

INDEX = "https://webnodejs.chittorgarh.com/cloud/index/ipo-read/mainline"
CG_PAGE = "https://www.chittorgarh.com/ipo/{slug}/{id}/"
OUT = ROOT / "web/public/data/upcoming.json"

LIVE_STATUS = {"upcoming", "current", "open", "closed"}


def cg_index():
    r = requests.get(INDEX, headers={"User-Agent": UA, "Referer": "https://www.chittorgarh.com/"},
                     timeout=30)
    r.raise_for_status()
    return r.json().get("ipoList", [])


def parse_span(span, fallback_year):
    """'24 Aug-27 Aug' or '24 Aug' -> ISO dates. The index omits the year."""
    if not span:
        return None, None
    parts = [p.strip() for p in str(span).split("-")]
    out = []
    for p in parts:
        m = re.match(r"(\d{1,2})\s+([A-Za-z]{3,9})", p)
        if not m:
            out.append(None)
            continue
        d = pd.to_datetime(f"{m.group(1)} {m.group(2)} {fallback_year}", errors="coerce")
        out.append(None if pd.isna(d) else d.date().isoformat())
    return (out + [None, None])[:2]


def derive(rec):
    """Recreate the derived columns build_dataset.py computes for listed IPOs.

    The comparables engine matches an upcoming issue against history on these
    fields, so they have to be produced identically on both sides - a dimension
    that only exists for one of them silently drops out of every comparison.
    """
    tot, fresh, ofs = rec.get("total_issue_size_cr"), rec.get("fresh_issue_cr"), rec.get("ofs_cr")
    if tot:
        if fresh is not None:
            rec["fresh_pct_of_issue"] = fresh / tot * 100
        if ofs is not None:
            rec["ofs_pct_of_issue"] = ofs / tot * 100
    pre, post = rec.get("shares_pre_issue"), rec.get("shares_post_issue")
    if pre and post:
        rec["equity_dilution_pct"] = (post / pre - 1) * 100
    if rec.get("promoter_pre_pct") is not None and rec.get("promoter_post_pct") is not None:
        rec["promoter_stake_drop_pp"] = rec["promoter_pre_pct"] - rec["promoter_post_pct"]

    i_latest, i_prior = first_full_year(rec.get("fin_periods"))
    for src, dest in [("fin_total_income", "revenue"), ("fin_pat", "pat"),
                      ("fin_assets", "assets"), ("fin_networth", "networth"),
                      ("fin_borrowing", "borrowing"), ("fin_reserves", "reserves")]:
        rec[f"{dest}_fy_latest_cr"] = at(rec.get(src), i_latest)
        rec[f"{dest}_fy_prior_cr"] = at(rec.get(src), i_prior)

    rev, rev0 = rec.get("revenue_fy_latest_cr"), rec.get("revenue_fy_prior_cr")
    pat, pat0 = rec.get("pat_fy_latest_cr"), rec.get("pat_fy_prior_cr")
    if rev and rev0:
        rec["revenue_growth_pct"] = (rev / rev0 - 1) * 100
    if pat is not None and pat0:
        rec["pat_growth_pct"] = (pat / pat0 - 1) * 100
    if rev and pat is not None:
        rec["pat_margin_pct"] = pat / rev * 100
    if pat is not None:
        rec["is_lossmaking"] = pat < 0
    mcap = rec.get("mcap_at_offer_post")
    if mcap and rev:
        rec["mcap_to_revenue"] = mcap / rev
    if tot and rev:
        rec["issue_size_to_revenue"] = tot / rev


def main():
    today = datetime.now(timezone.utc).date()
    entries = [e for e in cg_index()
               if str(e.get("ipo_status", "")).lower() in LIVE_STATUS
               and str(e.get("issue_type", "")).upper() == "IPO"]
    print(f"live/upcoming mainboard IPOs on Chittorgarh: {len(entries)}")

    # NSE's upcoming feed carries the trading symbol, which ipo-detail needs
    n = NSE()
    nse_up = n.get_json("https://www.nseindia.com/api/all-upcoming-issues?category=ipo") or []
    by_name = {norm(r.get("companyName", "")): r for r in nse_up}

    rows = []
    for e in entries:
        slug, cid = e.get("urlrewrite_folder_name"), e.get("id")
        url = CG_PAGE.format(slug=slug, id=cid)
        name = str(e.get("company_name", "")).replace(" Ltd.", " Limited").strip()
        html = fetch(url, f"upcoming_{cid}")
        rec = {
            "cg_id": cid,
            "company_name": name,
            "cg_url": url,
            "status": e.get("ipo_status"),
            "listing_at": e.get("ipo_listing_at"),
        }
        if html:
            pname, _, tabs = page_identity(html)
            rec["cg_sector_id"] = sector_id(html)
            if tabs:
                rec["cg_name"] = pname
                rec.update(parse(tabs, fin_scale(html)))
                basic = kv(find_by_rows(tabs, "ipo date"))
                rec["ipo_date_text"] = basic.get("IPO Date")
                rec["listing_date_text"] = basic.get("Listed on") or basic.get("Listing Date")

        rec["ipo_start"], _ = parse_span(e.get("issue_open_date"), today.year)
        _, rec["ipo_end"] = parse_span(f"x-{e.get('issue_close_date')}", today.year)

        # symbol + live book from NSE, when the issue is actually open
        hit = by_name.get(norm(name))
        if not hit:
            key = norm(name)
            hit = next((v for k, v in by_name.items() if k and (k in key or key in k)), None)
        if hit:
            rec["symbol"] = hit.get("symbol")
            rec["nse_price_range"] = hit.get("issuePrice")
            rec["nse_issue_shares"] = num(hit.get("issueSize"))
            d = n.ipo_detail(hit["symbol"], hit.get("series", "EQ"))
            if d:
                meta = d.get("metaInfo") or {}
                # metaInfo is empty until the security actually lists, so this
                # is only ever a bonus; the sector map below is the real source
                rec["industry"] = meta.get("industry") or rec.get("industry")
                rec["isin"] = meta.get("isin")
                if d.get("bidDetails"):
                    rec.update(parse_subs(d))
                    rec["subscription_source"] = "nse-live"
        derive(rec)
        rows.append(rec)
        print(f"  {rec.get('status'):9} {name[:38]:40} "
              f"size={rec.get('total_issue_size_cr')} sub={rec.get('sub_total_x_allexch')}")

    # Resolve sectors in one pass so each distinct sector page is fetched once
    names = sector_names([r.get("cg_sector_id") for r in rows])
    known = set(pd.read_parquet(ROOT / "data/out/ipos.parquet")["industry"].dropna())
    for r in rows:
        if not r.get("industry"):
            html_path = ROOT / f"data/raw/cg_pages/upcoming_{r['cg_id']}.html"
            if html_path.exists():
                r["industry"] = industry_for(
                    html_path.read_text(encoding="utf-8", errors="ignore"), names, known)
        r["industry_in_history"] = r.get("industry") in known

    # An issue that has already listed belongs in the historical dataset, not
    # here; Chittorgarh keeps it under "Closed" for a few days after listing.
    # Match on the normalised company name, not the symbol: NSE removes an
    # issue from its upcoming feed the moment it lists, so the symbol we would
    # need is exactly the one that has gone missing.
    hist = pd.read_csv(ROOT / "data/raw/master_mainboard.csv")
    listed_syms = set(hist["symbol"])
    listed_names = {norm(x) for x in hist["company_name"].dropna()}
    before = len(rows)
    rows = [r for r in rows
            if r.get("symbol") not in listed_syms
            and norm(r.get("company_name", "")) not in listed_names]
    if before != len(rows):
        print(f"dropped {before - len(rows)} already-listed issue(s)")

    payload = {
        "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "count": len(rows),
        "ipos": rows,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, separators=(",", ":"), default=str))
    print(f"\nwrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size/1024:.0f} KB)")


if __name__ == "__main__":
    main()
