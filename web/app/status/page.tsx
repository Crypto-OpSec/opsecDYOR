import type { Metadata } from "next";
import Link from "next/link";
import { serverApi, type FeedCounts } from "@/lib/api";
import { pageMeta } from "@/lib/seo";

export const revalidate = 300;

export const metadata: Metadata = pageMeta({
  title: "Data status: how fresh the scores are",
  description: "When DYOR's scores were last updated, when the next refresh runs, and how each data source did for the tokens on the board.",
  path: "/status",
});

const FEEDS: Record<string, string> = {
  coingecko: "Price, market cap, supply, volume, watchlists",
  defillama: "Fees, revenue, TVL, audits, unlocks, DEX pools",
  santiment: "Active addresses and developer activity (fallback when the sources below have none)",
  github: "Most recent code push",
  github_commits: "Developer activity: commits over 90 days",
  ethplorer: "Top holders (Ethereum tokens)",
  sourcify: "Contract verification",
  cryptorank: "Vesting schedules (needs a paid plan; not queried)",
  unlocks: "Upcoming token unlocks",
  goplus: "Token security checks and holders",
  coinmetrics: "On-chain activity and supply (L1s, monetary coins, major ERC-20s)",
  growthepie: "Layer 2 activity",
  dexscreener: "DEX liquidity",
};

const when = (iso: string | null) =>
  iso ? new Date(iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`).toUTCString().replace(/:\d\d GMT$/, " UTC") : "unknown";

function share(f: FeedCounts) {
  const used = f.ok + f.stale + f.error;
  return used ? Math.round((f.ok / used) * 100) : null;
}

export default async function StatusPage() {
  const s = await serverApi.status();
  return (
    <article className="mx-auto max-w-3xl space-y-8 text-sm leading-relaxed text-slate-300">
      <header>
        <h1 className="text-2xl font-semibold text-white sm:text-3xl">Data status</h1>
        <p className="mt-2 text-muted">
          How fresh the scores are, and how each data source did on the last run. Nothing here is hidden from the
          token reports: every report also lists its own sources and any that failed.
        </p>
      </header>

      {!s ? (
        <p className="card text-muted">The status figures are not available right now. Scores and reports still work.</p>
      ) : (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            <div className="card"><div className="text-xs text-muted">Board last updated</div><div className="mt-1 font-semibold text-white">{when(s.last_update)}</div></div>
            <div className="card"><div className="text-xs text-muted">Next full refresh</div><div className="mt-1 font-semibold text-white">{when(s.next_refresh)}</div></div>
            <div className="card"><div className="text-xs text-muted">Tokens on the board</div><div className="mt-1 font-semibold text-white">{s.tokens.toLocaleString()}</div></div>
          </section>
          <p className="text-muted">
            The whole board is re-collected {s.cadence}. The last full run started {when(s.run_started)}.
            {s.runs > 1 ? ` ${s.runs} runs are stored.` : ""}
          </p>

          <section>
            <h2 className="section-title">Sources on the last run</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-muted">
                  <tr><th className="p-2">Source</th><th className="p-2">Gives</th><th className="p-2 text-right">Fresh</th><th className="p-2 text-right">Carried</th><th className="p-2 text-right">Failed</th><th className="p-2 text-right">No data</th></tr>
                </thead>
                <tbody>
                  {Object.entries(s.feeds).map(([feed, f]) => {
                    const pct = share(f);
                    return (
                      <tr key={feed} className="border-t border-edge">
                        <td className="p-2 font-medium capitalize text-white">{feed}</td>
                        <td className="p-2 text-muted">{FEEDS[feed] ?? ""}</td>
                        <td className="p-2 text-right">{f.ok}{pct != null && <span className="text-muted"> ({pct}%)</span>}</td>
                        <td className="p-2 text-right">{f.stale || "–"}{f.oldest_stale && <div className="text-xs text-muted">from {f.oldest_stale}</div>}</td>
                        <td className="p-2 text-right">{f.error || "–"}</td>
                        <td className="p-2 text-right text-muted">{f.empty + f.off || "–"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted">
              <li><b className="text-slate-300">Fresh:</b> collected on this run.</li>
              <li><b className="text-slate-300">Carried:</b> the source failed, so the last good values (dated) were kept, rather than letting an outage move a score.</li>
              <li><b className="text-slate-300">Failed:</b> the source failed and there was nothing earlier to carry; those tokens were scored without it and say so.</li>
              <li><b className="text-slate-300">No data:</b> the source has nothing on that token, or is not queried for it (for example, holder data exists only for some chains).</li>
            </ul>
          </section>
        </>
      )}

      <p className="text-muted">
        See also the{" "}
        <Link href="/methodology" className="text-brand hover:text-brand2">methodology</Link> and the{" "}
        <Link href="/changelog" className="text-brand hover:text-brand2">changelog</Link>.
      </p>
    </article>
  );
}
