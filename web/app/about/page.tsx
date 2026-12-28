import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta, SITE } from "@/lib/seo";
import { TELEGRAM_BOT_URL } from "@/lib/tiers";

export const metadata: Metadata = pageMeta({
  title: "About DYOR",
  description: "Who builds DYOR, why, how it is paid for, and how the grades are kept honest.",
  path: "/about",
});

export default function AboutPage() {
  const x = SITE.twitter.replace(/^@/, "");
  return (
    <article className="mx-auto max-w-2xl space-y-8 text-sm leading-relaxed text-slate-300">
      <header>
        <h1 className="text-2xl font-semibold text-white sm:text-3xl">About DYOR</h1>
        <p className="mt-2 text-muted">A research tool for checking a crypto token before you buy it.</p>
      </header>

      <section className="space-y-2">
        <h2 className="section-title">Who builds it</h2>
        <p>
          DYOR is built and run by an independent developer under the{" "}
          <a href={SITE.orgUrl} className="text-brand hover:text-brand2">CryptoOpsec</a> name, alongside its guides on
          keeping crypto safe. It is a small operation on purpose: no sales team, no listings desk.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="section-title">Why</h2>
        <p>
          &ldquo;Do your own research&rdquo; is the advice everyone gives, and almost nobody has the time or the data to
          follow. Most of what is easy to find about a token is written to sell it. DYOR puts the numbers that matter
          for each kind of token (revenue for a DeFi protocol, holder spread for a memecoin, unlocks for a new launch) in
          one place, grades them against similar tokens, and shows every figure behind the grade so you can check it.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="section-title">How it is paid for</h2>
        <p>
          By the people who use it: the Watch and Team <Link href="/pricing" className="text-brand hover:text-brand2">plans</Link>{" "}
          and API call packs. Checking a token, the screener, compare and every token page are free and stay free.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="section-title">Keeping it honest</h2>
        <p className="font-semibold text-white">No project pays to be rated. Grades cannot be bought, and no project pays for a listing or a better score.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>The whole method is public: <Link href="/methodology" className="text-brand hover:text-brand2">methodology</Link>.</li>
          <li>Every report shows its sources, links to them, and says when one failed.</li>
          <li>How fresh the data is: <Link href="/status" className="text-brand hover:text-brand2">data status</Link>. What changed and when: <Link href="/changelog" className="text-brand hover:text-brand2">changelog</Link>.</li>
        </ul>
        <p className="text-muted">
          A grade is a research aid, not financial advice and not a recommendation to buy or sell anything.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="section-title">Contact</h2>
        <p>
          On X at <a href={`https://x.com/${x}`} className="text-brand hover:text-brand2">@{x}</a>. Product updates go
          out through the <a href={TELEGRAM_BOT_URL} className="text-brand hover:text-brand2">Telegram bot</a>.
        </p>
      </section>
    </article>
  );
}
