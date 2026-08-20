"""Thin NSE client. NSE gates its JSON APIs on a cookie you only get by
loading an HTML page first, so every session bootstraps before it fetches."""
import json
import time
from pathlib import Path

import requests

UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36")
IPO_PAGE = "https://www.nseindia.com/market-data/all-upcoming-issues-ipo"
ROOT = Path(__file__).resolve().parent.parent


class NSE:
    def __init__(self, pause=0.6):
        self.pause = pause
        self.s = requests.Session()
        self.s.headers.update({
            "User-Agent": UA,
            "Accept": "*/*",
            "Accept-Language": "en-US,en;q=0.9",
            "Referer": IPO_PAGE,
        })
        self._boot()

    def _boot(self):
        self.s.get(IPO_PAGE, timeout=30)

    def get_json(self, url, tries=3):
        """Retries only transient failures. A 404 (symbol NSE never had an IPO
        record for) is permanent, so burning the backoff on it just wastes an
        hour across a few hundred symbols."""
        for i in range(tries):
            try:
                r = self.s.get(url, timeout=20)
                if r.status_code == 200:
                    time.sleep(self.pause)
                    try:
                        return r.json()
                    except json.JSONDecodeError:
                        return None          # HTML error page, not transient
                if r.status_code == 404:
                    time.sleep(self.pause)
                    return None
                if r.status_code in (401, 403):
                    self._boot()             # cookie went stale mid-run
            except requests.RequestException:
                pass
            time.sleep(1.5 * (i + 1))
        return None

    def past_issues(self):
        return self.get_json("https://www.nseindia.com/api/public-past-issues")

    def ipo_detail(self, symbol, series="EQ"):
        return self.get_json(
            f"https://www.nseindia.com/api/ipo-detail?symbol={symbol}&series={series}")


def bhavcopy(date, cache=ROOT / "data/raw/bhavcopy"):
    """Full security bhavcopy for one trading day. date: datetime.date."""
    import pandas as pd
    cache.mkdir(parents=True, exist_ok=True)
    stamp = date.strftime("%d%m%Y")
    f = cache / f"{stamp}.csv"
    if not f.exists():
        url = f"https://nsearchives.nseindia.com/products/content/sec_bhavdata_full_{stamp}.csv"
        r = requests.get(url, headers={"User-Agent": UA}, timeout=45)
        if r.status_code != 200 or b"SYMBOL" not in r.content[:200]:
            return None          # holiday / weekend / not published yet
        f.write_bytes(r.content)
        time.sleep(0.4)
    df = pd.read_csv(f)
    df.columns = [c.strip() for c in df.columns]
    # bhavcopy pads every text field with a leading space. pandas >=3 types text
    # as StringDtype rather than object, so test for the accessor, not the dtype.
    for c in df.columns:
        if hasattr(df[c], "str") and pd.api.types.is_string_dtype(df[c]):
            df[c] = df[c].str.strip()
    return df
