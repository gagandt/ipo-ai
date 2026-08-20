"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  ["/", "Listed"],
  ["/upcoming", "Upcoming"],
];

export function SiteHeader({ children, right }: { children?: React.ReactNode; right?: React.ReactNode }) {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-rule bg-paper/95 backdrop-blur">
      <div className="flex items-center gap-4 px-4 py-3">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <span className="inline-block h-4 w-4 bg-accent" />
          <span className="font-serif text-[16px] tracking-wide">IPO Explorer</span>
        </Link>

        <nav className="flex shrink-0 items-center gap-1">
          {NAV.map(([href, label]) => {
            const on = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`px-2 py-1 text-[11.5px] ${on ? "text-ink underline decoration-accent decoration-2 underline-offset-[6px]" : "text-ink-faint hover:text-ink-soft"}`}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        {children}
        {right}
      </div>
    </header>
  );
}
