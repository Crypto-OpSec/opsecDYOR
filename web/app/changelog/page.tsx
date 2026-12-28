import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Changelog: what is new in DYOR",
  description: "Every notable change to DYOR, newest first: new features, data sources, scoring fixes and plan changes.",
  path: "/changelog",
});

// Add an entry at the top: { date: "YYYY-MM-DD", items: ["...", ...] }. Plain words, what changed for the reader.
const ENTRIES: { date: string; items: string[] }[] = [
  { date: "2026-12-28", items: [
    "An embeddable grade card for any token page: a small iframe with the grade, score and verdict, in dark or light.",
    "Grades now blend two lenses: the first-principles fundamentals score and a market evidence score built from what has lined up with later returns in DYOR's own history. Token pages show both. The A tier now starts at 72.",
    "The treasury hurdle now uses the live 10-year yield from Treasury.gov instead of a fixed rate.",
    "Developer activity now counts GitHub commits over 90 days, and address growth comes from Coin Metrics (now covering major ERC-20s such as UNI, AAVE, LDO and LINK), growthepie or stored holder counts. Santiment, whose free quota ran out, is now only a fallback.",
    "New data status page: when the board was last updated, when the next refresh runs, and how each source did.",
    "Free accounts get 50 API and MCP calls a day of their own (up from 25).",
    "Watch and Team can add 1,000 calls for $0.99 when the monthly allowance runs out. Bought calls never expire.",
    "A usage meter on the account page, and a clear next step when you reach a limit.",
    "Sign in with an email link or Telegram. A wallet is now optional.",
    "Plans renamed: Pro is now Watch and Business is now Team, at the same prices.",
    "Telegram bot: inline mode (type @CryptoOpSec_Alerts_bot and a token in any chat) and an add-to-group button.",
    "Token pages answer the common questions (is it legit, what are the red flags) and offer an embeddable grade badge.",
    "Tokens on the weekly board now score instantly. Reports open with a plain-English verdict.",
    "A new homepage and a Learn page of hand-picked research videos.",
  ] },
  { date: "2026-12-27", items: ["Analyzing on a phone shows progress and scrolls to the result."] },
  { date: "2026-12-26", items: [
    "Watchlists with alerts by Telegram or signed webhook when a grade or red flag changes.",
    "Telegram bot commands: /score, /watch, /unwatch, /list.",
    "Team plans can add seats at $5.99 a month, each with an API key.",
    "When a name or ticker matches several coins, you pick the one you mean.",
    "Identity checks across sources, so a report never mixes data from two different tokens.",
    "A privacy page, and the ad pixel loads only if you allow it.",
  ] },
  { date: "2026-12-25", items: [
    "Paid plans, by card or USDC and USDT, with API keys and plan limits for the API and MCP server.",
    "A switch to score with or without the hard disqualifiers, to see what they change.",
    "More free data sources: GoPlus, DefiLlama unlocks, Coin Metrics, growthepie and DexScreener.",
  ] },
  { date: "2026-10-04", items: [
    "CryptoOpsec accounts: one sign-in across the CryptoOpsec sites.",
    "Every scored token has its own page, readable by search engines and with a share card.",
    "Works on phones. A share bar, a ranked screener and a line-by-line compare view.",
  ] },
  { date: "2026-09-30", items: [
    "Scores no longer move when a data source has an outage: the last good values are carried forward and dated.",
    "Every report shows the working behind its score and links each figure to its source.",
    "Steadier scores: interpolated percentiles and wider comparison groups, so small data changes do not flip a grade.",
  ] },
];

const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default function ChangelogPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-8 text-sm leading-relaxed text-slate-300">
      <header>
        <h1 className="text-2xl font-semibold text-white sm:text-3xl">Changelog</h1>
        <p className="mt-2 text-muted">
          What has changed in DYOR, newest first. Updates also go out through the{" "}
          <a href="https://t.me/CryptoOpSec_Alerts_bot" className="text-brand hover:text-brand2">Telegram bot</a>.
        </p>
      </header>
      {ENTRIES.map((e) => (
        <section key={e.date}>
          <h2 className="section-title"><time dateTime={e.date}>{fmt(e.date)}</time></h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">{e.items.map((i) => <li key={i}>{i}</li>)}</ul>
        </section>
      ))}
      <p className="text-muted">
        See also the <Link href="/status" className="text-brand hover:text-brand2">data status</Link> and{" "}
        <Link href="/about" className="text-brand hover:text-brand2">about DYOR</Link>.
      </p>
    </article>
  );
}
