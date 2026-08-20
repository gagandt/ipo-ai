"""Step 4: build a daily price panel for the IPO cohort from NSE bhavcopies.

Downloading every trading day once beats fetching per-IPO-per-horizon: the
horizon dates overlap heavily, and a full panel lets any holding period be
computed later without re-fetching.
"""
import sys
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
from nse import ROOT, bhavcopy

PANEL = ROOT / "data/raw/price_panel.parquet"
KEEP = ["SYMBOL", "SERIES", "DATE1", "OPEN_PRICE", "HIGH_PRICE", "LOW_PRICE",
        "CLOSE_PRICE", "PREV_CLOSE", "TTL_TRD_QNTY", "TURNOVER_LACS", "DELIV_PER"]


def main():
    m = pd.read_csv(ROOT / "data/raw/master_mainboard.csv", parse_dates=["listing_date"])
    syms = set(m["symbol"])
    start = m["listing_date"].min().date()
    end = min(date.today(), start + timedelta(days=365 * 6))

    # Rebuild the panel from every cached day rather than appending only new
    # dates. The symbol set grows as the universe is corrected, and a
    # date-skipping append would leave newly-added symbols with no history at
    # all for days already on disk. Re-reading the cache costs seconds; only
    # genuinely missing days hit the network.
    frames, d, n, miss = [], start, 0, 0
    while d <= end:
        if d.weekday() < 5:                       # skip weekends outright
            df = bhavcopy(d)
            if df is None:
                miss += 1                         # exchange holiday
            else:
                df = df[df["SYMBOL"].isin(syms) & df["SERIES"].isin(["EQ", "BE"])]
                if len(df):
                    frames.append(df[[c for c in KEEP if c in df.columns]])
                n += 1
                if n % 100 == 0:
                    print(f"{d} days={n} holidays={miss} rows={sum(len(f) for f in frames)}",
                          flush=True)
        d += timedelta(days=1)

    panel = pd.concat(frames, ignore_index=True) if frames else pd.DataFrame()
    panel = panel.drop_duplicates(["SYMBOL", "DATE1"])
    panel["date"] = pd.to_datetime(panel["DATE1"], format="%d-%b-%Y")
    panel.to_parquet(PANEL, index=False)
    print(f"panel rows={len(panel)} symbols={panel['SYMBOL'].nunique()} "
          f"days={panel['date'].nunique()}")


if __name__ == "__main__":
    main()
