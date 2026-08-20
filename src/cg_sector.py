"""Resolve an IPO's sector from its Chittorgarh page.

NSE only classifies a security once it lists, so an issue that has not listed
has no industry from the exchange. Chittorgarh tags every IPO page with a sector
id in a link to its sector report, and the report's own heading names it - in
the same taxonomy NSE uses ("Logistics Solution Provider", "Asset Management
Company"), so the label drops straight into the historical `industry` column
without a crosswalk.
"""
import html as htmllib
import json
import re
import sys
import time
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).parent))
from nse import ROOT, UA

SECTOR_LINK = re.compile(r"sector-wise-ipo-list-in-india/96/all/(\d+)/")
# Some pages carry the peer block without the sector link; the sector still
# appears in that block's heading ("Recently Listed IPOs in Real Estate ...").
SECTOR_HEADING = re.compile(
    r"Recently\s+Listed\s+IPOs?\s+in\s+([^<>|]{3,60}?)\s*(?:<|Company\b|$)", re.I | re.S)
SECTOR_URL = "https://www.chittorgarh.com/report/sector-wise-ipo-list-in-india/96/all/{id}/"
CACHE = ROOT / "data/raw/cg_sectors.json"


def sector_id(page_html):
    m = SECTOR_LINK.search(page_html or "")
    return int(m.group(1)) if m else None


def _load():
    return json.loads(CACHE.read_text()) if CACHE.exists() else {}


def sector_names(ids, pause=0.8):
    """id -> sector name, fetching only ids not already cached."""
    cache = _load()
    todo = [i for i in {str(i) for i in ids if i is not None} if i not in cache]
    for i in todo:
        try:
            r = requests.get(SECTOR_URL.format(id=i), headers={"User-Agent": UA}, timeout=30)
            if r.status_code != 200:
                continue
            m = re.search(r"<h1[^>]*>(.*?)</h1>", r.text, re.S)
            if not m:
                continue
            # "IPOs - Gems, Jewellery And Watches : 2026"
            txt = htmllib.unescape(re.sub(r"<[^>]+>", " ", m.group(1)))
            txt = re.sub(r"\s+", " ", txt).strip()
            name = re.sub(r"^IPOs?\s*-\s*", "", txt)
            name = re.sub(r"\s*:\s*\d{4}\s*$", "", name).strip()
            if name:
                cache[i] = name
        except requests.RequestException:
            pass
        time.sleep(pause)
    if todo:
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        CACHE.write_text(json.dumps(cache, indent=1, sort_keys=True))
    return cache


if __name__ == "__main__":
    import glob
    ids = {}
    for f in glob.glob(str(ROOT / "data/raw/cg_pages/*.html")):
        sid = sector_id(Path(f).read_text(encoding="utf-8", errors="ignore"))
        if sid:
            ids.setdefault(sid, 0)
            ids[sid] += 1
    names = sector_names(ids)
    print(f"{len(ids)} distinct sector ids across cached pages; resolved {len(names)}")
    for sid, n in sorted(ids.items(), key=lambda x: -x[1])[:15]:
        print(f"  {sid:5} {n:4} pages  {names.get(str(sid), '?')}")


# ─────────────────────── sector id -> NSE industry label ────────────────────

MAP = ROOT / "data/raw/cg_sector_to_nse.json"


def build_map():
    """Learn sector id -> NSE industry label from listed IPOs, where both are
    known. NSE and Chittorgarh agree on the taxonomy but not on punctuation
    ("Gems Jewellery And Watches" vs "Gems, Jewellery And Watches"), and they
    genuinely differ on a handful of companies. A majority vote over real
    examples settles both without hand-maintaining a crosswalk."""
    import collections
    import pandas as pd

    df = pd.read_parquet(ROOT / "data/out/ipos.parquet")
    votes = collections.defaultdict(collections.Counter)
    for _, r in df.iterrows():
        f = ROOT / f"data/raw/cg_pages/{r['symbol']}.html"
        if not f.exists() or not isinstance(r["industry"], str):
            continue
        sid = sector_id(f.read_text(encoding="utf-8", errors="ignore"))
        if sid:
            votes[str(sid)][r["industry"]] += 1

    mapping = {sid: c.most_common(1)[0][0] for sid, c in votes.items()}
    MAP.write_text(json.dumps(mapping, indent=1, sort_keys=True))
    return mapping


def load_map():
    return json.loads(MAP.read_text()) if MAP.exists() else {}


def sector_heading(page_html):
    m = SECTOR_HEADING.search(htmllib.unescape(page_html or ""))
    if not m:
        return None
    name = re.sub(r"\s+", " ", m.group(1)).strip(" .:-")
    return name or None


def _canon(s):
    return re.sub(r"[^a-z0-9]", "", str(s).lower())


def _to_nse_label(name, known):
    """Snap a Chittorgarh sector name onto the NSE label history uses, so the
    'same industry' filter compares like with like."""
    if not name:
        return None
    c = _canon(name)
    for k in known:
        if _canon(k) == c:
            return k
    return re.sub(r",", "", name).strip()


def industry_for(page_html, names=None, known=()):
    """NSE-style industry label for an IPO page, or None."""
    sid = sector_id(page_html)
    if sid is not None:
        learned = load_map().get(str(sid))
        if learned:
            return learned
        raw = (names or _load()).get(str(sid))
        if raw:
            return _to_nse_label(raw, known)
    return _to_nse_label(sector_heading(page_html), known)
