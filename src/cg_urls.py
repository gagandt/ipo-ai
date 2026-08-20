"""Step 3a: build symbol -> Chittorgarh IPO page URL.

Chittorgarh publishes its own id/name index (cloud/ipo/ipo-url-lists), which
beats scraping slugs out of the sitemap: slugs use brand names, not registered
ones (Brainbees -> firstcry, Honasa -> mamaearth, Zinka Logistics -> blackbuck),
so slug matching alone loses ~16% of the book. Matches here are candidates only;
cg_scrape.py verifies each fetched page before trusting its numbers.
"""
import difflib
import json
import re
import sys
from pathlib import Path

import pandas as pd
import requests

sys.path.insert(0, str(Path(__file__).parent))
from nse import UA, ROOT

INDEX_API = "https://webnodejs.chittorgarh.com/cloud/ipo/ipo-url-lists"
INDEX = ROOT / "data/raw/cg_url_lists.json"
BASE = "https://www.chittorgarh.com/ipo/{slug}/{id}/"

NOISE = re.compile(
    r"\b(limited|ltd|private|pvt|india|indian|company|co|corporation|corp|"
    r"industries|enterprises|the|and)\b")

# names Chittorgarh files under a brand its own index doesn't cross-reference
OVERRIDES = {
    "GROWW": "groww",
    "ICICIAMC": "icici prudential amc",
}


def norm(name):
    s = str(name).lower()
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    s = NOISE.sub(" ", s)
    return re.sub(r"\s+", " ", s).strip()


def load_index():
    if not INDEX.exists():
        r = requests.get(INDEX_API, headers={"User-Agent": UA,
                                             "Referer": "https://www.chittorgarh.com/"},
                         timeout=60)
        r.raise_for_status()
        INDEX.write_text(r.text)
    return json.loads(INDEX.read_text())["lists"]


def build_lookup(entries):
    """Key on both the registered name and the slug - either can be the one
    that matches what NSE calls the company."""
    idx = {}
    for e in entries:
        url = BASE.format(slug=e["urlrewrite_folder_name"], id=e["id"])
        for key in (norm(re.sub(r"\bIPO\b", "", str(e["company_name"]))),
                    norm(str(e["urlrewrite_folder_name"]).replace("-", " ").removesuffix(" ipo"))):
            # one key legitimately maps to several pages: a company that filed
            # twice (Sai Silks 2013 and 2023) or two unrelated firms trading
            # under the same name. Keep them all; dates pick the right one.
            if key and url not in idx.setdefault(key, []):
                idx[key].append(url)
    return idx


def match(name, idx, keys, limit=6):
    """Return ranked candidate URLs, not one guess.

    A name can map to several Chittorgarh pages and the best-scoring one is
    routinely the wrong issue: Sai Silks has both its withdrawn 2013 attempt and
    its 2023 IPO on file, and two unrelated companies both trade as Fabtech.
    The scraper resolves the ambiguity by checking issue dates on each page, so
    the job here is recall - offer every plausible page and let dates decide."""
    n = norm(name)
    if not n:
        return [], "none"
    scored = {}
    def add(key, score):
        for u in idx.get(key, []):
            scored.setdefault(u, score)
    if n in idx:
        add(n, 1.0)
    for k in keys:
        if n in k or k in n:
            add(k, difflib.SequenceMatcher(None, n, k).ratio())
    for k in difflib.get_close_matches(n, keys, n=limit, cutoff=0.80):
        add(k, difflib.SequenceMatcher(None, n, k).ratio())
    if not scored:
        return [], "none"
    ranked = sorted(scored, key=scored.get, reverse=True)[:limit]
    how = "exact" if scored[ranked[0]] == 1.0 else "candidates"
    return ranked, how


def main():
    idx = build_lookup(load_index())
    keys = list(idx)
    print(f"chittorgarh index entries: {len(idx)} keys")
    m = pd.read_csv(ROOT / "data/raw/master_mainboard.csv")
    rows = []
    for _, r in m.iterrows():
        name = OVERRIDES.get(r["symbol"], r["company_name"])
        urls, how = match(name, idx, keys)
        rows.append({"symbol": r["symbol"], "company_name": r["company_name"],
                     "cg_url": urls[0] if urls else None,
                     "cg_candidates": json.dumps(urls), "n_candidates": len(urls),
                     "match": how})
    out = pd.DataFrame(rows)
    out.to_csv(ROOT / "data/raw/cg_map.csv", index=False)
    print(out["match"].value_counts().to_string())
    un = out[out["match"] == "none"]
    if len(un):
        print("\nunmatched:")
        print(un[["symbol", "company_name"]].to_string(index=False))


if __name__ == "__main__":
    main()
