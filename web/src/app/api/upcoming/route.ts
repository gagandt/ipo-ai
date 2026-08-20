import { NextResponse } from "next/server";
import snapshot from "../../../../public/data/upcoming.json";

/** Re-fetch the live book at most every 15 minutes. Subscription only moves
 *  while an issue is open, and NSE publishes in ~1 minute steps, so anything
 *  tighter is load without information. */
export const revalidate = 900;

/** Bootstrapping an NSE cookie and then polling every open book runs to
 *  ~16s worst case, past the 10s a Vercel function gets by default. */
export const maxDuration = 30;

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const IPO_PAGE = "https://www.nseindia.com/market-data/all-upcoming-issues-ipo";

type Ipo = Record<string, unknown>;

const SR_MAP: Record<string, string> = {
  "1": "qib", "1(a)": "qib_fii", "1(b)": "qib_dfi", "1(c)": "qib_mf",
  "2": "nii", "2.1": "nii_big", "2.2": "nii_small", "3": "retail",
};

const numOf = (v: unknown) => {
  const n = Number(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
};

/** NSE gates its JSON on a cookie you only get by loading an HTML page first. */
async function nseSession(): Promise<string | null> {
  try {
    const r = await fetch(IPO_PAGE, {
      headers: { "User-Agent": UA, Accept: "text/html", "Accept-Language": "en-US,en;q=0.9" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    const jar = r.headers.getSetCookie?.() ?? [];
    return jar.length ? jar.map((c) => c.split(";")[0]).join("; ") : null;
  } catch {
    return null;
  }
}

async function liveBook(symbol: string, cookie: string) {
  const r = await fetch(
    `https://www.nseindia.com/api/ipo-detail?symbol=${encodeURIComponent(symbol)}&series=EQ`,
    {
      headers: { "User-Agent": UA, Accept: "*/*", Referer: IPO_PAGE, Cookie: cookie },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    },
  );
  if (!r.ok) return null;
  const d = (await r.json()) as {
    bidDetails?: { srNo?: string; category?: string; noOfTime?: string; noOfSharesOffered?: string; noOfsharesBid?: string }[];
    demandGraphALL?: { TOTAL_BIDS?: string; timestamp?: string };
  };
  if (!d.bidDetails?.length) return null;

  const out: Record<string, number | string | null> = {};
  for (const b of d.bidDetails) {
    const cat = (b.category ?? "").trim().toLowerCase();
    const stem = SR_MAP[b.srNo ?? ""] ?? (cat === "total" ? "total" : null);
    if (!stem) continue;
    out[`sub_${stem}_x`] = numOf(b.noOfTime);
    out[`sub_${stem}_offered`] = numOf(b.noOfSharesOffered);
    out[`sub_${stem}_bid`] = numOf(b.noOfsharesBid);
  }
  const offered = out.sub_total_offered as number | null;
  const allBids = numOf(d.demandGraphALL?.TOTAL_BIDS);
  // The headline figure counts the anchor tranche on both sides; see the
  // pipeline notes. Keep the same convention the historical data uses, or the
  // comparables would be matching on two different definitions.
  out.sub_total_bids_allexch = allBids;
  out.sub_total_x_allexch = offered && allBids ? allBids / offered : null;
  out.sub_asof = d.demandGraphALL?.timestamp ?? null;
  return out;
}

export async function GET() {
  const base = snapshot as { fetched_at: string; count: number; ipos: Ipo[] };
  const open = base.ipos.filter(
    (i) => typeof i.symbol === "string" && String(i.status).toLowerCase() === "current",
  );

  if (!open.length) {
    return NextResponse.json({ ...base, live: false, live_reason: "no open issues" });
  }

  const cookie = await nseSession();
  if (!cookie) {
    // NSE refused this egress IP. The snapshot is still the truth for issue
    // structure and financials, so serve it rather than failing the page.
    return NextResponse.json({ ...base, live: false, live_reason: "nse session unavailable" });
  }

  let refreshed = 0;
  const ipos = await Promise.all(
    base.ipos.map(async (i) => {
      if (!open.includes(i)) return i;
      try {
        const book = await liveBook(String(i.symbol), cookie);
        if (!book) return i;
        refreshed++;
        return { ...i, ...book, subscription_source: "nse-live" };
      } catch {
        return i;
      }
    }),
  );

  return NextResponse.json({
    ...base,
    ipos,
    live: refreshed > 0,
    refreshed,
    refreshed_at: new Date().toISOString(),
  });
}
