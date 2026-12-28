import type { Metadata } from "next";
import Link from "next/link";
import { serverApi } from "@/lib/api";
import { pageMeta } from "@/lib/seo";

export const revalidate = 3600;

export const metadata: Metadata = pageMeta({
  title: "Track record: do the grades work?",
  description: "Every stored DYOR run, measured: how A, B, C and D graded tokens did afterwards, against the market and against each other. Published as it is, good or bad.",
  path: "/track-record",
  noindex: true,   // held back for now: reachable by its address, not linked anywhere, kept out of search
});

const TIER_NAME: Record<string, string> = { A: "A, strong", B: "B, qualified", C: "C, weak", D: "D, avoid" };
const pct = (x: number | undefined, sign = false) =>
  x == null ? "–" : `${sign && x > 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;

/** One plain sentence from the figures, so the page never claims more than the data shows. */
function verdict(t: Record<string, { avg_vs_board?: number; beat_board?: number; n: number }>) {
  const a = t.A, d = t.D;
  if (!a || !d || a.avg_vs_board == null || d.avg_vs_board == null) return null;
  const gap = (a.avg_vs_board - d.avg_vs_board) * 100;
  if (Math.abs(gap) < 1) return "So far A and D graded tokens have done about the same relative to the board: the grades have not yet separated winners from losers.";
  return gap > 0
    ? `So far A graded tokens have done ${gap.toFixed(1)} points better than D graded ones, relative to the rest of the board at the same time.`
    : `So far D graded tokens have done ${(-gap).toFixed(1)} points better than A graded ones relative to the board. We publish that too.`;
}

export default async function TrackRecordPage() {
  const b = await serverApi.backtest();
  const tiers = b?.by_tier ?? {};
  const letters = ["A", "B", "C", "D"].filter((l) => tiers[l]);
  const line = verdict(tiers);
  return (
    <article className="mx-auto max-w-3xl space-y-8 text-sm leading-relaxed text-slate-300">
      <header>
        <h1 className="text-2xl font-semibold text-white sm:text-3xl">Track record</h1>
        <p className="mt-2 text-muted">
          A grade is only useful if it says something about what happens next. This page takes every stored run of the
          board, the grade each token had then and its price since, and shows how each grade did. It updates by itself
          and is published as it is, good or bad.
        </p>
      </header>

      {!letters.length ? (
        <p className="card text-muted">{b?.note || "The figures are not available right now; try again in a few minutes."}</p>
      ) : (
        <>
          {line && <p className="card border-brand/40 text-base text-white">{line}</p>}
          <section>
            <h2 className="section-title">By grade</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-muted">
                  <tr>
                    <th className="p-2">Grade</th><th className="p-2 text-right">Samples</th>
                    <th className="p-2 text-right">Vs the board</th><th className="p-2 text-right">Beat the board</th>
                    <th className="p-2 text-right">Price change</th><th className="p-2 text-right">Went up</th>
                  </tr>
                </thead>
                <tbody>
                  {letters.map((l) => {
                    const t = tiers[l];
                    return (
                      <tr key={l} className="border-t border-edge">
                        <td className="p-2 font-medium text-white">{TIER_NAME[l]}</td>
                        <td className="p-2 text-right">{t.n.toLocaleString()}</td>
                        <td className="p-2 text-right font-semibold text-white">{pct(t.avg_vs_board, true)}</td>
                        <td className="p-2 text-right">{pct(t.beat_board)}</td>
                        <td className="p-2 text-right">{pct(t.avg_return, true)}</td>
                        <td className="p-2 text-right">{pct(t.win_rate)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-muted">
              {b?.samples?.toLocaleString()} samples from {b?.runs ?? "the stored"} runs{b?.since ? ` since ${b.since}` : ""}, across{" "}
              {b?.tokens} tokens. A sample is one token in one run.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="section-title">How to read it</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li><b className="text-white">Vs the board</b> is the main figure. Each token&apos;s price change is compared with the average token in the same run, so a market that rose or fell for everyone drops out. Positive means that grade did better than the board; across all grades it nets out near zero.</li>
              <li><b className="text-white">Beat the board</b> is how often a token of that grade did better than the median token of its run.</li>
              <li><b className="text-white">Price change</b> and <b className="text-white">went up</b> are the plain figures, from the price on the day of each run to today. They mostly show what the market did.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="section-title">Limits of this test</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>The history is short. Each run is measured to today, so runs overlap and recent runs have had little time.</li>
              <li>The board is about 120 tokens, mostly established ones. It says little about tiny or brand-new tokens.</li>
              <li>Scoring has improved over time; old runs are re-scored with today&apos;s method, so this tests the method, not what the site showed on the day.</li>
              <li>Past results do not predict future ones. DYOR is a research tool, not financial advice.</li>
            </ul>
          </section>
        </>
      )}

      <p className="text-muted">
        How grades are worked out: <Link href="/methodology" className="text-brand hover:text-brand2">methodology</Link>.
        How fresh the data is: <Link href="/status" className="text-brand hover:text-brand2">data status</Link>.
      </p>
    </article>
  );
}
