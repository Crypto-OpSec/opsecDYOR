"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount } from "@/lib/account";
import { loadXPixel, onConsentChange, pixelLoaded, privacySignal, readConsent, reportConversions, reopenConsent, writeConsent } from "@/lib/xpixel";

// The ad-measurement question, and the X pixel behind it. Nothing from X loads until the
// visitor answers yes; Global Privacy Control or Do Not Track answers no without asking.
export default function AdConsent() {
  const [ask, setAsk] = useState(false);
  const [granted, setGranted] = useState(false);
  const { user } = useAccount();

  useEffect(() => {
    const c = readConsent();
    if (c === "granted") { loadXPixel(); setGranted(true); }
    setAsk(c === null);
    return onConsentChange((v) => {
      if (v === "ask") { setAsk(true); return; }
      setAsk(false);
      if (v === "granted") { loadXPixel(); setGranted(true); }
      else if (pixelLoaded()) window.location.reload();   // unload X's script
    });
  }, []);

  // Report once the account is known, and again when it changes (sign-in, waitlist join, a plan bought).
  const key = user ? `${user.id}|${user.plan}|${user.waitlist?.created_at ?? ""}` : "";
  useEffect(() => {
    if (granted && key) void reportConversions();
  }, [granted, key]);

  if (!ask) return null;
  const gpc = privacySignal();
  return (
    <div role="dialog" aria-labelledby="ad-consent-title" aria-describedby="ad-consent-text"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-edge bg-panel px-4 py-2.5 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:max-w-md sm:rounded-xl sm:border sm:py-4">
      <h2 id="ad-consent-title" className="sr-only sm:not-sr-only sm:text-sm sm:font-semibold sm:text-white">Ad measurement</h2>
      {gpc ? (
        <>
          <p id="ad-consent-text" className="text-xs text-muted sm:mt-1.5 sm:text-sm">
            Your browser sends Global Privacy Control or Do Not Track, so X&apos;s ad pixel stays off and nothing is sent
            to X. Visits are counted without cookies. <Link href="/privacy" className="text-brand hover:text-brand2">Privacy</Link>
          </p>
          <div className="mt-2 flex sm:mt-3"><button type="button" className="btn-ghost flex-1 py-1 text-xs sm:py-2 sm:text-sm" onClick={() => setAsk(false)}>Close</button></div>
        </>
      ) : (<>
      <div className="flex items-center gap-2 sm:block">
      <p id="ad-consent-text" className="min-w-0 flex-1 text-xs text-muted sm:mt-1.5 sm:text-sm">
        <span className="sm:hidden">Load X&apos;s ad pixel to measure our ads?</span>
        <span className="hidden sm:inline">May we load X&apos;s ad pixel? It tells us whether our ads on X bring people here, including sign-ups and
        purchases. Visits are counted without cookies either way.</span>{" "}
        <Link href="/privacy" className="text-brand hover:text-brand2">Privacy</Link>
      </p>
      <div className="flex shrink-0 gap-2 sm:mt-3">
        <button type="button" className="btn-ghost px-3 py-1 text-xs sm:flex-1 sm:py-2 sm:text-sm" onClick={() => writeConsent("denied")}>No thanks</button>
        <button type="button" className="btn-ghost px-3 py-1 text-xs sm:flex-1 sm:py-2 sm:text-sm" onClick={() => writeConsent("granted")}>Allow</button>
      </div>
      </div>
      </>)}
    </div>
  );
}

/** Footer link that reopens the question. */
export function PrivacyChoices() {
  return (
    <button type="button" className="hover:text-white"
      onClick={reopenConsent}>
      Privacy choices
    </button>
  );
}
