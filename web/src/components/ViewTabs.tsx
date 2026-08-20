"use client";

export type View = "all" | "graphs" | "table";

const TABS: [View, string][] = [
  ["all", "All"],
  ["graphs", "Graphs"],
  ["table", "Table"],
];

export function ViewTabs({
  view, setView, counts,
}: {
  view: View;
  setView: (v: View) => void;
  counts: { rows: number; total: number };
}) {
  return (
    <div className="sticky top-[49px] z-30 flex items-end justify-between gap-4 border-b border-rule bg-paper/95 px-4 backdrop-blur">
      <nav className="flex" role="tablist" aria-label="View">
        {TABS.map(([key, label]) => {
          const on = view === key;
          return (
            <button
              key={key}
              role="tab"
              aria-selected={on}
              onClick={() => setView(key)}
              className={`-mb-px border-b-2 px-3.5 py-2.5 text-[12px] transition-colors ${
                on
                  ? "border-accent text-ink"
                  : "border-transparent text-ink-faint hover:text-ink-soft"
              }`}
            >
              {label}
            </button>
          );
        })}
      </nav>
      <span className="tnum hidden py-2.5 text-[10.5px] text-ink-faint sm:block">
        {counts.rows === counts.total
          ? `${counts.total} IPOs`
          : `${counts.rows} of ${counts.total} IPOs`}
      </span>
    </div>
  );
}
