import { serverApi } from "@/lib/api";
import { SITE, tierLetter } from "@/lib/seo";
import { verdict } from "@/lib/verdict";

// An embeddable grade card: <iframe src="https://dyor.cryptoopsec.com/embed/<id>">.
// Plain HTML with inline CSS and no script, so it is safe inside any page (the CSP
// below blocks scripts outright). It is the one route other sites may frame; the
// rest of the site keeps X-Frame-Options SAMEORIGIN (next.config.mjs).
// Cached for an hour: the board changes weekly and the token page is the source of truth.

const TIER_COLOR: Record<string, string> = { A: "#059669", B: "#0284c7", C: "#b45309", D: "#be123c" };
const ID_OK = /^[a-z0-9][a-z0-9-]{0,99}$/;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function page(body: string, theme: "dark" | "light"): string {
  const dark = theme === "dark";
  const bg = dark ? "#050f19" : "#ffffff", fg = dark ? "#e2e8f0" : "#0f172a", muted = dark ? "#94a3b8" : "#475569";
  const edge = dark ? "#1e293b" : "#e2e8f0", link = dark ? "#fbbf24" : "#b45309";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>DYOR grade</title><style>
*{box-sizing:border-box;margin:0}html,body{height:100%}
body{font:14px/1.4 "IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif;background:${bg};color:${fg}}
a{color:inherit;text-decoration:none}.card{display:flex;flex-direction:column;gap:8px;height:100%;padding:12px 14px;border:1px solid ${edge};border-radius:12px}
.top{display:flex;align-items:center;gap:12px}.grade{flex:none;width:48px;height:48px;border-radius:10px;display:grid;place-items:center;color:#fff;font-size:26px;font-weight:700}
.name{font-weight:600;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.score{color:${muted};font-size:13px}.score b{color:${fg}}
.verdict{color:${muted};font-size:12.5px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.foot{margin-top:auto;display:flex;justify-content:space-between;align-items:center;font-size:12px;color:${muted}}.foot .go{color:${link};font-weight:600}
</style></head><body>${body}</body></html>`;
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  const id = raw.toLowerCase();
  const theme = new URL(req.url).searchParams.get("theme") === "light" ? "light" : "dark";
  const href = `${SITE.url}/token/${encodeURIComponent(id)}?utm_source=embed&utm_medium=widget`;
  const a = ID_OK.test(id) ? await serverApi.token(id).catch(() => null) : null;
  const s = a?.score;
  let body: string;
  if (!a || !s || s.final_score == null) {
    body = `<a class="card" href="${esc(`${SITE.url}/analyze?q=${encodeURIComponent(id)}`)}" target="_blank" rel="noopener">
<div class="name">${esc(id)}</div><div class="verdict">Not on the DYOR board yet. Analyze it on DYOR.</div>
<div class="foot"><span>DYOR by CryptoOpSec</span><span class="go">Analyze</span></div></a>`;
  } else {
    const letter = tierLetter(s.tier);
    const r = a.resolved ?? { name: id, symbol: "" };
    const v = verdict(a) ?? "";
    body = `<a class="card" href="${esc(href)}" target="_blank" rel="noopener" title="Full DYOR report for ${esc(r.name)}">
<div class="top"><div class="grade" style="background:${TIER_COLOR[letter] ?? "#64748b"}">${esc(letter)}</div>
<div style="min-width:0"><div class="name">${esc(r.name)}${r.symbol ? ` (${esc(r.symbol.toUpperCase())})` : ""}</div>
<div class="score">Score <b>${Math.round(s.final_score)}</b>/100${a.record?.class?.label ? ` · ${esc(a.record.class.label)}` : ""}</div></div></div>
<div class="verdict">${esc(v)}</div>
<div class="foot"><span>DYOR · research, not advice</span><span class="go">Full report</span></div></a>`;
  }
  return new Response(page(body, theme), {
    status: a ? 200 : 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors *; base-uri 'none'; form-action 'none'",
      "X-Robots-Tag": "noindex",
    },
  });
}
