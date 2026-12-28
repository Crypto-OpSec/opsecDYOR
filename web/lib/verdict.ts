import type { Analysis } from "./api";

// Plain-English reading of a score, for the top of a token report and the home page
// example. It restates what the score already says in everyday words; it adds no
// judgement of its own and never says buy or sell.

const TIER_WORD: Record<string, string> = {
  A: "Strong fundamentals",
  B: "Solid fundamentals",
  C: "Mixed fundamentals",
  D: "Weak fundamentals",
};

/** Each hard disqualifier, as a red flag a non-specialist can read. */
export const RED_FLAG_TEXT: Record<string, string> = {
  honeypot: "the contract may stop holders from selling",
  supply_control: "the creator can still mint or freeze tokens",
  unverified_contract: "the contract's source code is not verified",
  no_audit: "no security audit on record",
  anonymous_team: "the team is anonymous",
  extreme_fdv_mcap: "most of the supply is not circulating yet, so unlocks could dilute holders",
  dead_token: "development looks abandoned",
};

const DOMAIN_WORD: Record<string, string> = {
  fundamental: "revenue and fees",
  tokenomics: "token supply",
  onchain: "on-chain usage",
  social: "community attention",
  dev: "developer activity",
};

/** Advisories about data delivery (a feed that failed this run, values carried forward)
 *  as opposed to advisories about the token itself. */
export const isDataAdvisory = (text: string) => /failed this run|carried from the last stored run|treat the score as provisional/i.test(text);

export function redFlags(a: Analysis): string[] {
  const s = a.score;
  if (!s) return [];
  const gates = s.flags.map((f) => RED_FLAG_TEXT[f] ?? f.replace(/_/g, " "));
  const notes = s.advisories.filter((x) => !isDataAdvisory(x));
  return [...gates, ...notes];
}

/** "C grade: mixed fundamentals. Strongest on community attention, weakest on on-chain usage. 1 red flag: no security audit on record." */
export function verdict(a: Analysis): string | null {
  const s = a.score;
  if (!s || s.final_score == null) return null;
  const letter = s.tier.trim().charAt(0).toUpperCase();
  const parts: string[] = [];
  parts.push(`${letter} grade: ${(TIER_WORD[letter] ?? "fundamentals scored").toLowerCase()} for its type${a.record?.class?.label ? ` (${a.record.class.label})` : ""}.`);

  const doms = Object.entries(s.domain_scores).filter(([, v]) => v != null) as [string, number][];
  if (doms.length >= 2) {
    const sorted = [...doms].sort((x, y) => y[1] - x[1]);
    const [best, worst] = [sorted[0], sorted[sorted.length - 1]];
    if (best[1] - worst[1] >= 10) {
      parts.push(`Strongest on ${DOMAIN_WORD[best[0]] ?? best[0]}, weakest on ${DOMAIN_WORD[worst[0]] ?? worst[0]}.`);
    } else {
      parts.push("Even across the areas it was scored on.");
    }
  }

  if (s.gates_applied === false) {
    parts.push("Red-flag rules are switched off for this view.");
  } else if (s.flags.length) {
    const first = RED_FLAG_TEXT[s.flags[0]] ?? s.flags[0].replace(/_/g, " ");
    parts.push(s.flags.length === 1 ? `Red flag: ${first}.` : `${s.flags.length} red flags, including: ${first}.`);
  } else {
    parts.push("No hard red flags found.");
  }
  return parts.join(" ");
}

/** The data-quality line: how old the data is and whether any source is delayed. */
export function freshness(a: Analysis): { label: string; detail: string[]; warn: boolean } {
  const feeds = a.record?.feeds ?? {};
  const failed = Object.entries(feeds).filter(([, v]) => v === "error").map(([k]) => k);
  const stale = Object.entries(a.record?.stale ?? {});
  const detail = [
    ...failed.map((k) => `${k} did not respond this time; its figures are left out and the other areas carry its weight.`),
    ...stale.map(([k, d]) => `${k} did not respond this time; its last good values (from ${String(d ?? "").slice(0, 10) || "an earlier run"}) were used.`),
  ];
  const when = a.source?.kind === "stored" && a.source.collected_at
    ? `Updated ${a.source.collected_at.slice(0, 10)}`
    : "Live data";
  if (failed.length) return { label: `${when}. ${failed.length} source${failed.length > 1 ? "s" : ""} delayed, score may change`, detail, warn: true };
  if (stale.length) return { label: `${when}. Some figures from an earlier run`, detail, warn: false };
  return { label: `${when}. All sources responded`, detail, warn: false };
}

const WEIGHT_WORD = (w: number) => `${Math.round(w * 100)}%`;

/**
 * The questions people search about a token ("is X legit?", "X red flags"), answered from
 * this token's own grade, so every page carries unique text. Visible on the page and in
 * FAQ structured data. Framed as research, never as a buy or sell call.
 */
export function tokenFaq(a: Analysis): { q: string; a: string }[] {
  const s = a.score;
  const r = a.resolved;
  if (!s || !r || s.final_score == null) return [];
  const name = r.name;
  const letter = s.tier.trim().charAt(0).toUpperCase();
  const v = verdict(a) ?? "";
  const cls = a.record?.class;
  const flags = s.gates_applied === false ? [] : s.flags.map((f) => RED_FLAG_TEXT[f] ?? f.replace(/_/g, " "));
  const notes = s.advisories.filter((x) => !isDataAdvisory(x));
  const out: { q: string; a: string }[] = [];

  out.push({
    q: `Is ${name} (${r.symbol}) legit?`,
    a: `DYOR grades ${name} ${letter}, ${s.final_score} out of 100, on its fundamentals compared with ${a.peer_count ?? "other"} similar tokens. ${v} `
      + `A grade measures fundamentals and red flags from public data; it is not a price prediction or a guarantee, and not financial advice.`,
  });

  out.push({
    q: `What are the red flags for ${name}?`,
    a: flags.length
      ? `DYOR found ${flags.length === 1 ? "one hard red flag" : `${flags.length} hard red flags`}: ${flags.join("; ")}. Each one caps the grade.`
        + (notes.length ? ` It also notes: ${notes.slice(0, 2).join("; ")}.` : "")
      : `No hard red flags were found: DYOR checks for honeypot contracts, mintable or freezable supply, unverified contracts, `
        + `missing audits, an anonymous team, a large share of supply still to unlock, and abandoned development.`
        + (notes.length ? ` It does note: ${notes.slice(0, 2).join("; ")}.` : ""),
  });

  if (cls?.label) {
    const w = Object.entries(cls.weights ?? {}).filter(([, x]) => (x as number) > 0) as [string, number][];
    const DOMAIN: Record<string, string> = { fundamental: "revenue and fees", tokenomics: "token supply", onchain: "on-chain usage", social: "community attention", dev: "developer activity" };
    out.push({
      q: `How is ${name} scored?`,
      a: `${name} is scored as a ${cls.label}, so it is judged on ${w.map(([d, x]) => `${DOMAIN[d] ?? d} (${WEIGHT_WORD(x)})`).join(", ")}. `
        + `Each figure is ranked against the same reference set of ${cls.label} tokens, then hard red flags can cap the result. `
        + `Every number, its source and its weight are shown on this page.`,
    });
  }

  out.push({
    q: `How often is ${name}'s grade updated?`,
    a: `This page is rebuilt from DYOR's weekly board run${a.source?.collected_at ? `, last on ${a.source.collected_at.slice(0, 10)}` : ""}. `
      + `A live check with today's numbers is one click away, and anyone can watch ${name} to get an alert when its grade or red flags change.`,
  });
  return out;
}
