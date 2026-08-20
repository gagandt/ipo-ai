import type { Metadata } from "next";
import { EB_Garamond, Figtree, Geist_Mono } from "next/font/google";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });
const garamond = EB_Garamond({ subsets: ["latin"], variable: "--font-garamond" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: "Indian IPO Explorer — mainboard listings since 2023",
  description:
    "Issue structure, subscription, pre-IPO financials and listing performance for every "
    + "mainboard IPO listed on NSE since 2023.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${figtree.variable} ${garamond.variable} ${geistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
