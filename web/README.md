# IPO Explorer — web app

Next.js + D3 front end over `data/out/ipos.parquet`. Deployed on Vercel.

**Live:** https://ipo-explorer-steel.vercel.app

## What it does

- **Wide table.** All 97 fields, every column sortable. Column visibility is
  toggled per field or per group (Identity, Issue, Subscription, Financials,
  Valuation, Ownership, Listing, Returns, Advisors, Notes, Buckets). Symbol and
  Company stay pinned while the rest scrolls sideways.
- **Group by anything categorical**, up to two levels — listing year, industry,
  registrar, issue type, or any of the derived buckets (OFS share, subscription
  band, issue size, listing gain band). Crore amounts aggregate as sums;
  percentages and ratios aggregate as medians, because a summed P/E is nonsense.
- **Filters.** Full-text search, faceted checkboxes with live counts, and a
  min/max range on any of the 75 numeric fields. Facet counts are computed
  against the rows surviving every *other* filter, so ticking one option never
  zeroes out its siblings.
- **Charts (D3)** that all follow the current filter: listing-gain distribution,
  fresh-vs-OFS by year, subscription vs listing gain on a log axis with a live
  Spearman ρ, and median return by holding period.
- **Export CSV** of exactly the rows and columns currently on screen.

## /upcoming — comparables for issues you can still apply to

Lists every mainboard IPO that is open, about to open, or closed and awaiting
listing. Picking one asks the question that matters: *what happened to past IPOs
that looked like this one?*

You choose what "looked like" means. Twelve dimensions — issue size,
subscription, P/E at offer, OFS share, revenue, PAT margin, revenue growth, ROE,
M-cap/revenue, dilution, promoter stake after — each with its own tolerance, in
two modes:

- **Within a band** — every selected dimension must be inside its tolerance.
  Proportional for magnitudes (issue size ±40%), absolute for percentages
  (OFS share ±20pp), because "±40%" on a percentage does not mean what it reads
  like.
- **Nearest N** — rank by distance across the selected dimensions, each scaled
  by its own interquartile spread so a crore column cannot drown a percentage
  one, and one 300× subscription cannot flatten the scale.

The result is the matched cohort's actual outcome: median listing gain, how many
listed above issue, the middle-half range, and 1-month and 1-year returns —
plus the gain distribution and the matched IPOs themselves, so you can see
whether the cohort is real or a coincidence. Under five matches it refuses to
summarise and tells you to widen.

Each dimension also shows where this issue sits in the historical distribution
("higher than 79% of past IPOs"), which is usually the first thing worth knowing.

### Industry for an unlisted company

NSE only classifies a security once it lists, so `metaInfo.industry` is empty for
every issue on this page. Chittorgarh tags each IPO page with a sector id, and
that sector's report names it in NSE's own taxonomy — but with different
punctuation ("Gems, Jewellery And Watches" vs NSE's "Gems Jewellery And
Watches"), and with genuine disagreements on a handful of companies.

Rather than hand-maintain a crosswalk, `src/cg_sector.py` **learns** the mapping:
for the 224 listed IPOs where both a sector id and an NSE industry are known, it
takes the majority NSE label per sector id. That settles punctuation and real
disagreements from actual examples, and covers 58 sectors. Pages that carry the
peer block without the sector link fall back to the block's heading
("Recently Listed IPOs in Real Estate related services").

That resolves 9 of the 10 current issues.

**Honest gaps**, surfaced in the UI rather than hidden. Dimensions the issue has
no value for are greyed with the reason:

- subscription reads "no data yet" until the book opens
- *same industry* is disabled when the page names no sector, and separately when
  the sector is real but has had **no mainboard IPO since 2023** — there is
  nothing to compare against, which is different from not knowing the sector

## Design

Palette and type are taken from withexpa.ai so this sits inside the same brand
system: warm paper `oklch(0.955 0.008 84)`, ink `oklch(0.245 0.018 245)`,
vermillion accent `oklch(0.556 0.169 30.5)`, EB Garamond / Figtree / Geist Mono.
Sign colour is applied only to percentage columns — colouring every number turns
a 97-column table into confetti.

## Run

```bash
npm install
npm run data      # re-export the listed dataset from the parquet
npm run upcoming  # re-snapshot open/upcoming IPOs
npm run dev       # http://localhost:3000
npm run deploy    # build + vercel --prod
```

### How upcoming data stays fresh

Two layers, because the two halves change at different rates:

- **Issue structure and financials** are scraped from the RHP once, by
  `src/fetch_upcoming.py`, and committed as `public/data/upcoming.json`. They do
  not change after the prospectus is filed.
- **The live book** is refreshed server-side by `app/api/upcoming/route.ts`,
  which bootstraps an NSE cookie and re-reads subscription for each open issue,
  cached 15 minutes via ISR. Verified working from Vercel's egress.

If NSE refuses the request the route returns the committed snapshot with
`live: false` and the page still renders — subscription is simply as of the last
scrape. The page paints from the snapshot immediately and upgrades in place when
the live response lands, so it never blocks on a multi-second fetch.

## How the data gets here

`src/export_web.py` (in the repo root, not this folder) reads
`data/out/ipos.parquet` and writes two files:

- `public/data/ipos.json` — 298 rows, ~890 KB, fetched client-side
- `src/lib/schema.json` — column key, label, group and format

The schema is generated rather than hand-written so the UI cannot drift from the
dataset: add a column to the pipeline, list it in `SCHEMA` in `export_web.py`,
and it appears in the table, the column menu, and the numeric-filter list with no
front-end change.

Everything renders client-side from a static JSON, so there is no server, no
database and no API keys — the whole app is a static Next.js build.
