"use client";

import { useEffect, useRef, useState } from "react";

/** Charts measure their own width so they reflow when the filter rail collapses
 *  or the window resizes, without every chart hard-coding a breakpoint. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export function ChartShell({
  title, note, children, right,
}: {
  title: string;
  note?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="border border-rule bg-paper-lift">
      <header className="flex items-baseline justify-between gap-3 border-b border-rule-soft px-4 py-3">
        <div>
          <h3 className="font-serif text-[17px] leading-tight">{title}</h3>
          {note && <p className="mt-0.5 text-[11px] text-ink-faint">{note}</p>}
        </div>
        {right}
      </header>
      <div className="px-2 py-3">{children}</div>
    </section>
  );
}

export const AXIS = {
  line: "oklch(0.878 0.014 82)",
  text: "oklch(0.620 0.012 245)",
  ink: "oklch(0.245 0.018 245)",
  accent: "oklch(0.556 0.169 30.5)",
  pos: "oklch(0.520 0.115 155)",
  neg: "oklch(0.556 0.169 30.5)",
  fill: "oklch(0.245 0.018 245)",
};

export function Tip({ x, y, lines }: { x: number; y: number; lines: string[] }) {
  return (
    <g transform={`translate(${x},${y})`} pointerEvents="none">
      <rect x={8} y={-14 - lines.length * 13} width={Math.max(...lines.map((l) => l.length)) * 6.2 + 16}
            height={lines.length * 13 + 10} fill={AXIS.ink} rx={2} />
      {lines.map((l, i) => (
        <text key={i} x={16} y={-lines.length * 13 + i * 13 - 1}
              fill="oklch(0.97 0.006 84)" fontSize={10.5} className="tnum">{l}</text>
      ))}
    </g>
  );
}
