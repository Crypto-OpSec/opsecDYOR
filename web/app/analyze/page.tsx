"use client";
import { track } from "@/lib/analytics";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ApiError, api, type Analysis, type Candidate, type LimitInfo, type SearchResult } from "@/lib/api";
import LimitNotice from "@/components/LimitNotice";
import CoinPicker from "@/components/CoinPicker";
import { Spinner, fmtUsd } from "@/components/ui";
import GatedTokenReport from "@/components/GatedTokenReport";
import Markdown from "@/components/Markdown";
import { useAppStateHydrated, useStickyState } from "@/components/AppState";

export default function AnalyzePage() {
  return (
    <div className="space-y-6">
      {/* server-rendered: the page's heading and purpose are in the HTML a crawler reads */}
      <div>
        <h1 className="text-2xl font-semibold text-white sm:text-3xl">Check a token</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Type a name (Aave), a ticker (UNI) or paste a contract address. You get an A to D grade on real
          fundamentals, compared with similar tokens, with red flags called out and every number shown.
        </p>
      </div>
      <Suspense fallback={<div className="card"><Spinner /></div>}>
        <AnalyzeInner />
      </Suspense>
    </div>
  );
}

// One-tap examples: their token pages are pre-scored, so a score shows at once.
const EXAMPLES: [string, string][] = [
  ["bitcoin", "BTC"],
  ["ethereum", "ETH"],
  ["solana", "SOL"],
  ["aave", "AAVE"],
  ["pepe", "PEPE"],
];

const PEER_MODES: [string, string][] = [
  ["class", "Same asset class (fairest)"],
  ["stored", "Last saved run"],
  ["sample", "Sample set"],
  ["category", "Its category (slower)"],
];

// What a live analysis is doing, by elapsed seconds (the steps run in this order
// server-side; the timings are typical, not reported).
const STAGES: [number, string][] = [
  [0, "Finding the token and its contracts"],
  [3, "Pulling market and supply data"],
  [7, "Checking on-chain activity and the contract"],
  [11, "Comparing it with similar tokens"],
  [15, "Working out the grade"],
];

const GECKO_ID = /^[a-z0-9][a-z0-9-]{0,99}$/;

function AnalyzeInner() {
  const [q, setQ] = useStickyState("analyze:q", "");
  const [peerMode, setPeerMode] = useStickyState("analyze:peerMode", "class");
  const [penalize, setPenalize] = useStickyState("analyze:penalize", true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useStickyState<string | null>("analyze:error", null);
  const [limitHit, setLimitHit] = useStickyState<LimitInfo | null>("analyze:limit", null);
  const [result, setResult] = useStickyState<Analysis | null>("analyze:result", null);
  const [memo, setMemo] = useStickyState<string | null>("analyze:memo", null);
  const [lastQ, setLastQ] = useStickyState<string | null>("analyze:lastQ", null);
  const [memoLoading, setMemoLoading] = useState(false);
  const [choices, setChoices] = useState<SearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const hydrated = useAppStateHydrated();
  const [busyQ, setBusyQ] = useState("");
  const [busyCand, setBusyCand] = useState<Candidate | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const statusRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const busy = loading || searching;

  // While a live analysis runs, count the seconds and keep the progress card in view, so a
  // phone visitor sees the work happening instead of a button that only changes its text.
  useEffect(() => {
    if (!busy) return;
    setElapsed(0);
    const started = Date.now();
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    requestAnimationFrame(() => statusRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    return () => clearInterval(t);
  }, [busy]);

  const showResult = useCallback((a: Analysis, query: string, started: number) => {
    setResult(a);
    setLastQ(query);
    track("result_rendered", query, Math.round(performance.now() - started));
    // bring the score into view (below the fold on a phone)
    requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [setResult, setLastQ]);

  const runQuery = useCallback(async (query: string, opts: { live?: boolean; cand?: Candidate | null; started?: number } = {}) => {
    const qq = query.trim();
    if (!qq) return;
    const started = opts.started ?? performance.now();
    setBusyQ(qq);
    setBusyCand(opts.cand ?? null);
    setError(null);
    setLimitHit(null);
    setResult(null);
    setMemo(null);

    // Instant path: a token on the weekly board already has a score, so show it at once
    // (default comparison only; other settings need a fresh run). "Get today's numbers"
    // on the report asks for a live run instead.
    const defaults = peerMode === "class" && penalize === true;
    if (!opts.live && defaults && GECKO_ID.test(qq)) {
      try {
        const stored = await api.stored(qq);
        if (stored?.score) { showResult(stored, qq, started); return; }
      } catch { /* not on the board: score it live */ }
    }

    setLoading(true);
    try {
      showResult(await api.analyze(qq, peerMode, penalize), qq, started);
    } catch (err: any) {
      if (err instanceof ApiError && err.limit) {
        setLimitHit(err.limit);
        track("limit_hit", err.limit.bucket);
      } else {
        setError(err.message ?? "Analysis failed");
        track("result_failed", qq);
      }
    } finally {
      setLoading(false);
    }
  }, [peerMode, penalize, showResult, setError, setLimitHit, setResult, setMemo]);

  // A name or ticker that several coins share opens the picker; one match (or an
  // address, or a failed search) analyzes straight away.
  async function run(e?: React.FormEvent) {
    e?.preventDefault();
    resolveAndRun(q);
  }

  async function resolveAndRun(raw: string, opts: { live?: boolean; fromUrl?: boolean } = {}) {
    const query = raw.trim();
    if (!query) return;
    const started = performance.now();
    track("search_start", query);
    setChoices(null);
    setBusyQ(query);
    setBusyCand(null);
    setSearching(true);
    let found: SearchResult | null = null;
    try { found = await api.search(query); } catch { found = null; }
    setSearching(false);
    // A link that names an exact CoinGecko id (the screener, a token page, a peer) means
    // that coin: no picker. Typed names still get the picker when several coins share them.
    const exact = opts.fromUrl && GECKO_ID.test(query) ? found?.candidates.find((c) => c.id === query) : undefined;
    if (exact) { runQuery(exact.id, { cand: exact, started, live: opts.live }); return; }
    if (found?.ambiguous && found.candidates.length > 1) {
      track("analyze_pick_shown", query);
      setChoices(found);
      return;
    }
    const top = found?.candidates[0] ?? null;
    runQuery(top?.id ?? query, { cand: top, started, live: opts.live });
  }

  function pick(c: Candidate) {
    track("analyze_pick", c.id);
    setChoices(null);
    runQuery(c.id, { cand: c });
  }

  // Auto-run when arriving with ?q=<token> (from the home page, the screener or a peer
  // link), re-running whenever the param changes even if the page is already open.
  // Waits for the tab's stored state, and skips the run when the result on screen
  // already answers that query (coming back to the tab, or a reload). ?live=1 asks for
  // fresh numbers rather than the stored board score.
  const params = useSearchParams();
  const urlQ = params.get("q");
  const urlLive = params.get("live") === "1";
  useEffect(() => {
    if (!hydrated) return;
    const wanted = (urlQ ?? "").trim();
    if (!wanted) return;
    setQ(wanted);
    const answered = result && lastQ && lastQ.toLowerCase() === wanted.toLowerCase()
      && (!urlLive || result.source?.kind !== "stored");
    if (!answered) resolveAndRun(wanted, { live: urlLive, fromUrl: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQ, urlLive, hydrated]);

  async function loadMemo() {
    if (!result?.resolved) return;
    track("analyze_memo", result.resolved.gecko_id);
    setMemoLoading(true);
    try {
      const d = await api.memo(result.resolved.gecko_id, peerMode);
      setMemo(d.memo);
    } catch (err: any) {
      if (err instanceof ApiError && err.limit) setLimitHit(err.limit);
      else setMemo("Could not generate memo: " + err.message);
    } finally {
      setMemoLoading(false);
    }
  }

  const stage = [...STAGES].reverse().find(([t]) => elapsed >= t)?.[1] ?? STAGES[0][1];

  return (
    <div className="space-y-6">
      <form onSubmit={run} className="card space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <input
              className="input"
              value={q}
              onChange={(e) => { setQ(e.target.value); setChoices(null); }}
              placeholder="Token name, ticker or contract address"
              aria-label="Token name, ticker or contract address"
              aria-expanded={!!choices}
              aria-haspopup="listbox"
              autoComplete="off"
              spellCheck={false}
            />
            {choices && (
              <CoinPicker query={choices.query} why={choices.why} candidates={choices.candidates}
                onPick={pick} onClose={() => setChoices(null)} />
            )}
          </div>
          <button type="submit" className="btn w-full sm:w-auto" disabled={busy || !q.trim()}>
            {loading ? "Checking..." : searching ? "Searching..." : "Get the grade"}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">Popular:</span>
          {EXAMPLES.map(([id, sym]) => (
            <Link key={id} href={`/token/${id}`} onClick={() => track("analyze_example", id)}
              className="pill border border-edge text-white hover:border-brand hover:text-brand">
              {sym}
            </Link>
          ))}
        </div>
        <details className="border-t border-edge pt-3 text-xs text-muted">
          <summary className="cursor-pointer hover:text-white">Scoring options</summary>
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span>Compare against:</span>
              {PEER_MODES.map(([val, label]) => (
                <button
                  type="button"
                  key={val}
                  onClick={() => setPeerMode(val)}
                  className={`pill border ${peerMode === val ? "border-brand bg-brand/15 text-white" : "border-edge text-muted hover:text-white"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="flex cursor-pointer items-start gap-2">
              <input type="checkbox" className="mt-0.5 shrink-0" checked={penalize} onChange={(e) => setPenalize(e.target.checked)} />
              <span>Count missing core data against the token{" "}
              <span className="text-muted/70">(a DeFi app with no fees or revenue is marked down, not let off)</span></span>
            </label>
          </div>
        </details>
      </form>

      {busy && (
        <div ref={statusRef} role="status" aria-live="polite" className="card scroll-mt-20 border-brand/40">
          {busyCand && (
            <div className="mb-3 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {busyCand.thumb && <img src={busyCand.thumb} alt="" width={28} height={28} className="h-7 w-7 rounded-full" />}
              <div>
                <div className="font-semibold text-white">{busyCand.name} <span className="font-normal text-muted">{busyCand.symbol}</span></div>
                <div className="text-xs text-muted">
                  {busyCand.market_cap ? `${fmtUsd(busyCand.market_cap)} market cap` : "market cap n/a"}
                  {busyCand.market_cap_rank ? `, rank #${busyCand.market_cap_rank}` : ""}
                </div>
              </div>
            </div>
          )}
          <Spinner label={searching ? `Finding ${busyQ}...` : `${stage}...`} />
          {loading && (
            <>
              <ol className="mt-3 grid grid-cols-5 gap-1" aria-hidden>
                {STAGES.map(([t], i) => (
                  <li key={t} className={`h-1.5 rounded-full transition-colors duration-500 ${elapsed >= t ? "bg-brand" : "bg-edge"} ${i === STAGES.length - 1 && elapsed >= t ? "animate-pulse" : ""}`} />
                ))}
              </ol>
              <p className="mt-2 text-xs text-muted">
                {elapsed}s. This token is not in this week&apos;s scored set, so it is being scored live from fresh data: usually
                15 to 20 seconds. Once scored, it loads instantly for the next few hours.
              </p>
            </>
          )}
        </div>
      )}
      {limitHit && <LimitNotice info={limitHit} />}
      {error && (
        <div className="card border-rose-500/30 bg-rose-500/10 text-rose-200">
          Could not check <b>{busyQ || q}</b>: {error}
        </div>
      )}
      {result && result.resolved && (
        <div ref={resultRef} className="scroll-mt-20 space-y-6">
          {!!result.resolved.alternatives?.length && (
            <div className="card text-sm text-muted">
              Showing <b className="text-white">{result.resolved.name}</b> ({result.resolved.symbol}, <code>{result.resolved.gecko_id}</code>)
              {result.resolved.why ? <>, the {result.resolved.why}</> : null}. Not the one you meant?{" "}
              {result.resolved.alternatives.map((c, i) => (
                <span key={c.id}>
                  {i > 0 ? ", " : ""}
                  <button type="button" onClick={() => pick(c)} className="text-brand hover:text-brand2">
                    {c.name} ({c.symbol}{c.market_cap ? `, ${fmtUsd(c.market_cap)} cap` : ""})
                  </button>
                </span>
              ))}
            </div>
          )}
          <GatedTokenReport a={result} />
          <div className="card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-semibold text-white">Analyst memo</h3>
              {!memo && (
                <button onClick={loadMemo} disabled={memoLoading} className="btn">
                  {memoLoading ? "Writing..." : "Generate memo"}
                </button>
              )}
            </div>
            {memoLoading && <div className="mt-3"><Spinner label="Composing the write-up..." /></div>}
            {memo && <div className="mt-4"><Markdown text={memo} /></div>}
          </div>
        </div>
      )}
    </div>
  );
}
