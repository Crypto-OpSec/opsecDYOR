import type { Metadata } from "next";
import Link from "next/link";
import { SITE, appJsonLd, jsonLd } from "@/lib/seo";
import { serverApi } from "@/lib/api";
import { redFlags, verdict } from "@/lib/verdict";
import HeroSearch from "@/components/HeroSearch";
import { DomainBars, TierBadge, fmt } from "@/components/ui";
import { Bot, Eye, ListChecks, Scale, ShieldAlert } from "lucide-react";

export const metadata: Metadata = {
  title: { absolute: SITE.title },
  description: SITE.description,
  alternates: { canonical: "/" },
};

// Re-render with the board (the example card shows a stored score).
export const revalidate = 3600;

const POPULAR: [string, string][] = [
  ["bitcoin", "BTC"],
  ["ethereum", "ETH"],
  ["solana", "SOL"],
  ["aave", "AAVE"],
  ["pepe", "PEPE"],
];

// The token shown as a worked example under the hero.
const EXAMPLE_ID = "aave";

const POST = "https://x.com/ethplorer/status/2080368802261254331";

const POINTS = [
  { icon: ShieldAlert, title: "Red flags first",
    body: "Honeypot contracts, mintable supply, no audit, big unlocks still to come, abandoned code. Any one of them caps the grade." },
  { icon: Scale, title: "Compared fairly",
    body: "Each token is graded against similar tokens, so Bitcoin is not marked down for having no revenue and a DeFi app is." },
  { icon: ListChecks, title: "Every number shown",
    body: "Revenue, supply, usage and where each figure came from. The method and weights are published." },
];

async function ExampleScore() {
  const a = await serverApi.token(EXAMPLE_ID).catch(() => null);
  if (!a?.resolved || !a.score) return null;
  const s = a.score;
  const flags = redFlags(a);
  return (
    <Link href={`/token/${EXAMPLE_ID}`} className="card group block max-w-2xl transition hover:border-brand/50"
      data-track="cta" data-track-subject="home-example">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-wide text-muted">Example</div>
          <div className="mt-1 text-lg font-semibold text-white group-hover:text-brand">
            {a.resolved.name} <span className="font-normal text-muted">{a.resolved.symbol}</span>
          </div>
        </div>
        <div className="text-right">
          <div className="text-3xl font-bold text-white">{fmt(s.final_score)}<span className="text-base font-normal text-muted">/100</span></div>
          <TierBadge tier={s.tier} />
        </div>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-white">{verdict(a)}</p>
      {flags.length > 0 && (
        <p className="mt-2 text-sm text-amber-200">Note: {flags[0]}.</p>
      )}
      <div className="mt-4"><DomainBars score={s} /></div>
      <div className="mt-4 text-sm font-medium text-brand">See the full report</div>
    </Link>
  );
}

export default function Home() {
  return (
    <div className="space-y-14 sm:space-y-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(appJsonLd()) }} />

      <section className="!mt-0 sm:pt-6">
        <h1 className="max-w-3xl text-[2.1rem] font-semibold leading-[1.1] text-white sm:text-[3.25rem]">
          Check any crypto token before you trust it.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
          A free A to D grade on real fundamentals (revenue, supply, usage), compared with similar tokens. Red flags
          called out, every number shown. No sign-up.
        </p>
        <div className="mt-7"><HeroSearch popular={POPULAR} /></div>
        <p className="mt-3 text-xs text-muted">A research tool, not financial advice.</p>
      </section>

      <section className="space-y-6">
        <ExampleScore />
        {/* unsolicited public feedback on X from a source in the data stack */}
        <figure className="max-w-2xl border-l-2 border-brand pl-4">
          <blockquote className="text-sm leading-relaxed text-white sm:text-base">
            &ldquo;We tested four projects in DYOR and found its risk signals broadly aligned with our own framework.&rdquo;
          </blockquote>
          <figcaption className="mt-1.5 text-xs text-muted">
            <a href={POST} target="_blank" rel="noopener noreferrer" className="font-medium text-white hover:text-brand">Ethplorer</a>,
            the Ethereum token explorer, on X
          </figcaption>
        </figure>
      </section>

      <section>
        <h2 className="section-title">What you get</h2>
        <div className="mt-5 grid gap-x-10 md:grid-cols-3">
          {POINTS.map((p) => (
            <div key={p.title} className="flex gap-3 border-t border-edge py-4">
              <p.icon className="mt-0.5 h-5 w-5 shrink-0 text-brand" strokeWidth={1.75} aria-hidden />
              <div>
                <h3 className="font-semibold text-white">{p.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{p.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="section-title">Free to check. Pay for alerts and access.</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="card">
            <div className="font-semibold text-white">Free</div>
            <p className="mt-1 text-sm text-muted">Every grade, red flag and token page. No account.</p>
          </div>
          <div className="card border-brand/40">
            <div className="flex items-center gap-2 font-semibold text-white"><Eye className="h-4 w-4 text-brand" aria-hidden />Watch, $7.99 a month</div>
            <p className="mt-1 text-sm text-muted">Telegram alerts when a token you watch changes grade, trips a red flag or has a big unlock coming.</p>
          </div>
          <div className="card">
            <div className="flex items-center gap-2 font-semibold text-white"><Bot className="h-4 w-4 text-brand" aria-hidden />API and AI assistants</div>
            <p className="mt-1 text-sm text-muted">
              Grades in your own tools, or in Claude and Cursor through the{" "}
              <Link href="/api-mcp" className="text-brand hover:text-brand2">MCP server</Link>.
            </p>
          </div>
        </div>
        <Link href="/pricing" className="mt-4 inline-block text-sm font-medium text-brand hover:text-brand2"
          data-track="cta" data-track-subject="home-plans">Compare plans</Link>
      </section>

      <section className="border-t border-edge pt-6 text-sm text-muted">
        More tools: <Link href="/screener" className="text-brand hover:text-brand2">rank and filter every scored token</Link>,{" "}
        <Link href="/compare" className="text-brand hover:text-brand2">compare tokens side by side</Link>,{" "}
        <Link href="/narratives" className="text-brand hover:text-brand2">see which sectors are moving</Link>, or read{" "}
        <Link href="/methodology" className="text-brand hover:text-brand2">how the grade works</Link>.
        New to token research? <Link href="/learn" className="text-brand hover:text-brand2">Start with these videos</Link>.
      </section>
    </div>
  );
}
