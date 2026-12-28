import { serverApi } from "@/lib/api";
import { tierLetter } from "@/lib/seo";
import { badgeSvg } from "@/lib/badge";

// An embeddable grade badge: /badge/<coingecko-id>.svg. Sites, READMEs and newsletters
// put it in an <img> linked to the token page, so it carries no script and no tracking.
// Cached for an hour (the board changes weekly; the token page is the source of truth).

const TIER_COLOR: Record<string, string> = { A: "#059669", B: "#0284c7", C: "#b45309", D: "#be123c" };
const ID_OK = /^[a-z0-9][a-z0-9-]{0,99}$/;
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const id = file.replace(/\.svg$/i, "").toLowerCase();
  let svg: string;
  let status = 200;
  if (!ID_OK.test(id)) {
    svg = badgeSvg("DYOR grade", "unknown token", "#64748b");
    status = 404;
  } else {
    const a = await serverApi.token(id).catch(() => null);
    const s = a?.score;
    if (!s || s.final_score == null) {
      svg = badgeSvg("DYOR grade", "not graded yet", "#64748b");
    } else {
      const letter = tierLetter(s.tier);
      const flags = s.gates_applied === false ? 0 : s.flags.length;
      svg = badgeSvg("DYOR grade", `${letter} ${Math.round(s.final_score)}/100${flags ? ` · ${flags} red flag${flags > 1 ? "s" : ""}` : ""}`, TIER_COLOR[letter] ?? "#64748b");
    }
  }
  return new Response(svg, {
    status,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      // An image, embedded anywhere: no scripts can run from it.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
