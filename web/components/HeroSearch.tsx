"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search } from "lucide-react";
import { track } from "@/lib/analytics";

// The home page's one action: type a token, get its grade on the analyze page
// (which resolves the name, offers a picker when several coins share it, and shows a
// stored score at once when the token is on the weekly board).
export default function HeroSearch({ popular }: { popular: [string, string][] }) {
  const router = useRouter();
  const [q, setQ] = useState("");

  function go(e: React.FormEvent) {
    e.preventDefault();
    const query = q.trim();
    if (!query) return;
    track("cta", "hero-search");
    router.push(`/analyze?q=${encodeURIComponent(query)}`);
  }

  return (
    <div className="max-w-2xl">
      <form onSubmit={go} className="flex flex-col gap-2 sm:flex-row" role="search">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            className="input !pl-9 !py-3 text-base"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Token name, ticker or contract address"
            aria-label="Token name, ticker or contract address"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
          />
        </div>
        <button type="submit" className="btn !py-3 text-base sm:px-6" disabled={!q.trim()}>Get the grade</button>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted">Popular:</span>
        {popular.map(([id, sym]) => (
          <Link key={id} href={`/token/${id}`} onClick={() => track("cta", `hero-chip-${id}`)}
            className="pill border border-edge text-white hover:border-brand hover:text-brand">
            {sym}
          </Link>
        ))}
      </div>
    </div>
  );
}
