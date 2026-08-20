"use client";

import { useMemo } from "react";
import type { Row } from "@/lib/types";
import { compactCr, median, sum } from "@/lib/format";

const nums = (rows: Row[], k: string) =>
  rows.map((r) => r[k]).filter((v): v is number => typeof v === "number" && Number.isFinite(v));

export function StatRow({ rows }: { rows: Row[] }) {
  const s = useMemo(() => {
    const raised = sum(nums(rows, "total_issue_size_cr"));
    const fresh = sum(nums(rows, "fresh_issue_cr"));
    const gains = nums(rows, "listing_gain_pct");
    const oneY = nums(rows, "ret_1y_vs_issue_pct");
    return {
      n: rows.length,
      raised,
      freshPct: raised ? (fresh / raised) * 100 : null,
      medGain: median(gains),
      hit: gains.length ? (gains.filter((g) => g > 0).length / gains.length) * 100 : null,
      medSub: median(nums(rows, "sub_total_x_allexch")),
      medPe: median(nums(rows, "pe_post")),
      med1y: median(oneY),
    };
  }, [rows]);

  const cells: [string, string, string?][] = [
    ["IPOs", String(s.n)],
    ["Raised", s.raised ? compactCr(s.raised) : "—"],
    ["Into company", s.freshPct !== null ? `${s.freshPct.toFixed(0)}%` : "—", "fresh issue share of the money raised"],
    ["Median subscription", s.medSub !== null ? `${s.medSub.toFixed(1)}×` : "—"],
    ["Median listing gain", s.medGain !== null ? `${s.medGain > 0 ? "+" : ""}${s.medGain.toFixed(1)}%` : "—"],
    ["Listed above issue", s.hit !== null ? `${s.hit.toFixed(0)}%` : "—"],
    ["Median P/E at offer", s.medPe !== null ? `${s.medPe.toFixed(1)}×` : "—"],
    ["Median 1y vs issue", s.med1y !== null ? `${s.med1y > 0 ? "+" : ""}${s.med1y.toFixed(1)}%` : "—"],
  ];

  return (
    <div className="grid grid-cols-2 border-t border-l border-rule sm:grid-cols-4 xl:grid-cols-8">
      {cells.map(([label, value, title]) => (
        <div key={label} className="border-r border-b border-rule bg-paper-lift px-3 py-3" title={title}>
          <div className="eyebrow truncate">{label}</div>
          <div className="tnum mt-1.5 font-serif text-[21px] leading-none">{value}</div>
        </div>
      ))}
    </div>
  );
}
