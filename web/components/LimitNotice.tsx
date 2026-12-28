"use client";
import { Gauge } from "lucide-react";
import { track } from "@/lib/analytics";
import type { LimitInfo } from "@/lib/api";

const WHAT: Record<string, string> = {
  live: "live analyses today",
  calls_d: "API and MCP calls today",
  calls_m: "API and MCP calls this month",
};

/** A plan limit was hit: say which, and offer the one next step (free account, Watch, or a call pack). */
export default function LimitNotice({ info }: { info: LimitInfo }) {
  return (
    <div className="card flex flex-col gap-3 border-brand/40 sm:flex-row sm:items-center">
      <Gauge className="h-6 w-6 shrink-0 text-brand" aria-hidden />
      <div className="flex-1 text-sm">
        <p className="font-semibold text-white">You have used all {info.limit.toLocaleString()} {WHAT[info.bucket] ?? "calls"}.</p>
        <p className="mt-1 text-muted">{info.pitch}</p>
      </div>
      <a className="btn shrink-0 whitespace-nowrap" href={info.action_url}
         onClick={() => track("limit_upsell_click", info.action)}>{info.action}</a>
    </div>
  );
}
