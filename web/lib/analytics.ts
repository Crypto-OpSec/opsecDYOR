import { ACCOUNTS_URL } from "./account";

// First-party, cookie-free usage counts for the admin panel: page views and a
// handful of feature actions, sent as a beacon to the CryptoOpsec accounts
// service. No cookie or identifier is set here; the server keeps a daily-rotating
// hash only. Browsers that send Global Privacy Control or Do Not Track send nothing.
const ENDPOINT = `${ACCOUNTS_URL}/p`;

function optedOut(): boolean {
  if (typeof window === "undefined") return true;
  const n = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  return n.globalPrivacyControl === true || n.doNotTrack === "1" || n.msDoNotTrack === "1" || (window as unknown as { doNotTrack?: string }).doNotTrack === "1";
}

// The operator's own browser: visiting any page with ?internal=1 marks it (and ?internal=0
// clears it), so its visits are kept out of the funnel counts. Stored locally, never sent
// anywhere except as this one flag on the beacon.
const INTERNAL_KEY = "dyor:internal";
function internal(): boolean {
  try {
    const flag = new URLSearchParams(window.location.search).get("internal");
    if (flag === "1") localStorage.setItem(INTERNAL_KEY, "1");
    if (flag === "0") localStorage.removeItem(INTERNAL_KEY);
    return localStorage.getItem(INTERNAL_KEY) === "1";
  } catch { return false; }
}

function send(payload: Record<string, unknown>) {
  if (optedOut()) return;
  if (internal()) payload = { ...payload, i: 1 };
  const body = JSON.stringify(payload);
  try {
    // text/plain keeps it a simple request (no preflight); sendBeacon survives page unloads.
    if (navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: "text/plain" }))) return;
  } catch { /* fall through */ }
  fetch(ENDPOINT, { method: "POST", body, keepalive: true, credentials: "include", headers: { "Content-Type": "text/plain" } }).catch(() => undefined);
}

/** A feature action: name is a short slug (analyze_run, share, tool_run...), subject what it was
 *  about, value one number that goes with it (time to a rendered score, in ms). */
export function track(name: string, subject?: string | null, value?: number) {
  send({ k: "event", n: name, s: subject || undefined, p: window.location.pathname, v: value });
}

let firstView = true;
/** A page view; the outside referrer and campaign tags ride on the landing view only. */
export function pageview(path: string, search: URLSearchParams, subject?: string | null) {
  const u = { source: search.get("utm_source"), medium: search.get("utm_medium"), campaign: search.get("utm_campaign") };
  send({ k: "pageview", p: path, s: subject || undefined, r: firstView ? document.referrer || undefined : undefined, u });
  firstView = false;
}
