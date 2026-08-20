"""Step 2: per-IPO detail from NSE (issue structure + category-wise subscription).

Raw JSON is cached per symbol so re-runs are free and the parse step can be
re-worked without re-hitting NSE.
"""
import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
from nse import NSE, ROOT

CACHE = ROOT / "data/raw/nse_detail"


def main():
    m = pd.read_csv(ROOT / "data/raw/master_mainboard.csv")
    CACHE.mkdir(parents=True, exist_ok=True)
    n = NSE()
    got = miss = skip = 0
    for i, sym in enumerate(m["symbol"], 1):
        f = CACHE / f"{sym}.json"
        if f.exists() and f.stat().st_size > 200:
            skip += 1
            continue
        d = n.ipo_detail(sym)
        if d and d.get("issueInfo"):
            f.write_text(json.dumps(d))
            got += 1
        else:
            (CACHE / f"{sym}.MISSING").write_text("")
            miss += 1
        if i % 25 == 0:
            print(f"{i}/{len(m)}  new={got} cached={skip} missing={miss}", flush=True)
    print(f"DONE new={got} cached={skip} missing={miss}")


if __name__ == "__main__":
    main()
