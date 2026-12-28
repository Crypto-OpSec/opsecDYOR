import type { Metadata } from "next";
import Link from "next/link";
import VideoEmbed from "@/components/VideoEmbed";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Learn: how to research a crypto token",
  description: "Independent videos on how the crypto market has changed, how to research a token properly and where it may go next. Hand-picked, not affiliated with DYOR.",
  path: "/learn",
});

// Add a video: append { id: "<YouTube id>", title, by, topic }. Newest first within a topic.
// Topics show in the order listed in TOPICS; a topic with no videos is hidden.
type Video = { id: string; title: string; by: string; topic: Topic };
type Topic = "market" | "research" | "outlook";

const TOPICS: { key: Topic; title: string; blurb: string }[] = [
  { key: "research", title: "Researching a token", blurb: "What to check before you buy, and how." },
  { key: "market", title: "How the market has changed", blurb: "Why fundamentals matter more than they used to." },
  { key: "outlook", title: "Where it may go", blurb: "Predictions and views on what comes next." },
];

const VIDEOS: Video[] = [
  { id: "JbnZ4AzZ2ik", title: "How to Research Crypto Like a Pro in 2026", by: "Coin Bureau", topic: "research" },
  { id: "ymC44d3Godo", title: "Crypto Has CHANGED (You Need To Know How)", by: "Coin Bureau", topic: "market" },
  { id: "ftfKShZgCIo", title: "The 6 Biggest Crypto Predictions for 2027", by: "Bankless", topic: "outlook" },
];

export default function Learn() {
  return (
    <div className="space-y-12">
      <header>
        <h1 className="text-3xl font-semibold text-white sm:text-4xl">Learn</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Independent videos on researching crypto tokens, picked because they are worth your time. Not affiliated with
          DYOR. New ones are added as we find them.
        </p>
      </header>

      {TOPICS.map((t) => {
        const vids = VIDEOS.filter((v) => v.topic === t.key);
        if (vids.length === 0) return null;
        return (
          <section key={t.key}>
            <h2 className="section-title">{t.title}</h2>
            <p className="mt-1 text-sm text-muted">{t.blurb}</p>
            <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {vids.map((v) => <VideoEmbed key={v.id} id={v.id} title={v.title} by={v.by} />)}
            </div>
          </section>
        );
      })}

      <section className="card max-w-2xl">
        <h2 className="font-semibold text-white">Put it into practice</h2>
        <p className="mt-1 text-sm text-muted">
          Check any token for free: an A to D grade, red flags and every number behind it.
        </p>
        <Link href="/analyze" className="btn mt-4" data-track="cta" data-track-subject="learn">
          Check a token
        </Link>
      </section>
    </div>
  );
}
