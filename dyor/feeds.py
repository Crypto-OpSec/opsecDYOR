"""Which record fields each feed produces, and carrying them forward when a feed
fails on a live analysis.

An outage is a fact about data delivery, not about the token. Before this, a
feed that errored on a live collect left its features None; the pipeline then
dropped those domains and redistributed their weight, so during the Santiment
budget outage Ethereum read 76 (B) live while the board — collected when the
feed worked — said 52 (C). A reader quoting the live number was quoting the
outage (2026-09-30). Now the last stored values are carried forward, the feed
is marked `stale` (a fifth feed state) and an advisory says so.
"""

from __future__ import annotations

from typing import Any

from dyor.classes import FEATURE_DIRECTION

# feed → the record fields it produces (scored features AND gate inputs).
FEED_FIELDS: dict[str, list[str]] = {
    "defillama": ["price_to_fees", "price_to_sales", "mc_tvl", "real_yield", "value_accrual", "audited"],
    "santiment": ["address_growth", "dev_commit_trend", "dev_activity", "dev_activity_events", "social_trend"],
    "github": ["days_since_last_commit"],
    "ethplorer": ["top10_concentration"],
    "sourcify": ["contract_verified"],
    # DefiLlama's unlock datasets (free) lead; CryptoRank's v0 went behind
    # Cloudflare and stays off unless a key is set.
    "unlocks": ["unlock_overhang", "unlock_pct_of_volume"],
    "cryptorank": ["unlock_overhang", "unlock_pct_of_volume", "num_vc_backers", "had_public_sale"],
    "coingecko": ["fdv_mcap_ratio", "float_ratio", "social_sentiment", "watchlist_users",
                  "daily_volume_usd", "drawdown_from_ath_pct", "watchlist_growth"],
    # Secondary feeds: they fill a feature only where the primary one above has
    # nothing for the token (a Solana token's holders, an L1's address growth).
    "goplus": ["top10_concentration", "contract_verified", "honeypot", "supply_control", "holder_count"],
    "coinmetrics": ["inflation_rate", "address_growth"],
    "growthepie": ["address_growth"],
    "dexscreener": ["dex_liquidity"],
    # GitHub commit search (2026-12-28): the scored dev level now that Santiment's
    # free quota runs out mid-month. Santiment stays as the fallback.
    "github_commits": ["dev_activity", "dev_activity_events"],
}

# feed → the `_inputs` entries (the ledger's raw figures) it produces.
FEED_INPUT_KEYS: dict[str, list[str]] = {
    "defillama": ["fees", "revenue", "holders_revenue", "value_accrual_window", "tvl", "audited"],
    "santiment": ["santiment"],
    "github": ["last_push", "github_account"],
    "ethplorer": ["top10_shares_pct"],
    "cryptorank": ["unlock"],
    "goplus": ["security", "top10_shares_pct"],
    "unlocks": ["unlock"],
    "coinmetrics": ["inflation", "activity"],
    "growthepie": ["activity"],
    "dexscreener": ["dex_liquidity"],
    "github_commits": ["dev_commits"],
}

# scored feature → its PRIMARY feed: the first one listed (derived, so the two
# tables cannot drift apart). Which feed actually supplied a value for a given
# token is in `_inputs.feature_sources`.
FEATURE_SOURCE: dict[str, str] = {}
for _feed, _fields in FEED_FIELDS.items():
    for _f in _fields:
        if _f in FEATURE_DIRECTION:
            FEATURE_SOURCE.setdefault(_f, _feed)


def feature_feed(record: dict[str, Any], feature: str) -> str | None:
    """The feed that supplied `feature` for this record: the per-token source when
    the collector recorded one (GoPlus for a Solana token's holders), else the
    feature's primary feed."""
    srcs = (record.get("_inputs") or {}).get("feature_sources") or {}
    return srcs.get(feature) or FEATURE_SOURCE.get(feature)


FEED_STATES = ("ok", "empty", "error", "off", "stale")


def carry_forward(record: dict[str, Any], stored: dict[str, Any] | None,
                  stored_at: str | None) -> list[str]:
    """For every feed that ERRORED in `record` but was `ok` in `stored`, copy that
    feed's fields (only where the fresh record has none) and its ledger inputs,
    and mark the feed `stale`. `record["_stale"]` = {feed: stored_at} so the
    report can say how old the carried values are. Returns the feeds carried.
    A feed that is `empty` or `off` is NOT carried: those are facts about the
    token, not delivery failures."""
    if not stored:
        return []
    feeds = record.get("_feeds") or {}
    stored_feeds = stored.get("_feeds") or {}
    stored_stale = stored.get("_stale") or {}
    carried: list[str] = []
    dates: dict[str, str | None] = {}
    for feed, status in list(feeds.items()):
        # A stored row that is itself `stale` already holds carried values (a
        # carried live record gets persisted in place); carry from it too, and
        # keep the ORIGINAL date — otherwise the second analysis during an
        # outage found no `ok` row, dropped the domains and scored 11 points
        # differently from the first (sweep drift check, 2026-09-30).
        if status != "error" or stored_feeds.get(feed) not in ("ok", "stale"):
            continue
        dates[feed] = stored_stale.get(feed) or stored_at
        for key in FEED_FIELDS.get(feed, []):
            if record.get(key) is None and stored.get(key) is not None:
                record[key] = stored[key]
        stored_inputs = stored.get("_inputs") or {}
        if stored_inputs:
            inputs = record.setdefault("_inputs", {})
            for key in FEED_INPUT_KEYS.get(feed, []):
                if inputs.get(key) in (None, {}) and stored_inputs.get(key) is not None:
                    inputs[key] = stored_inputs[key]
        if feed == "github" and not record.get("_github_account") and stored.get("_github_account"):
            record["_github_account"] = stored["_github_account"]
        feeds[feed] = "stale"
        carried.append(feed)
    if carried:
        record["_feeds"] = feeds
        # merge: a record healed from several older runs keeps every feed's own date
        record["_stale"] = {**(record.get("_stale") or {}), **{f: dates[f] for f in carried}}
    return carried


def heal_from_history(records: list[dict[str, Any]], con: Any, *, max_runs: int = 8,
                      skip_run: str | None = None) -> dict[str, list[str]]:
    """Carry forward, for every feed that ERRORED in `records`, the newest good values
    from the last `max_runs` stored runs (newest first). The previous run alone is not
    enough: when a quota runs out for a whole month, last week's run errored too, and
    the board kept showing "feed failed, treat as provisional" on every token.
    `skip_run` leaves out a run (the one being healed in place). Returns {token: feeds}."""
    from dyor.store import db

    needy = [r for r in records if any(v == "error" for v in (r.get("_feeds") or {}).values())]
    if not needy:
        return {}
    healed: dict[str, list[str]] = {}
    history = [(rid, at) for rid, at in reversed(db.runs(con)) if rid != skip_run][:max_runs]
    for run_id, at in history:
        older = {r.get("token"): r for r in db.records_for_run(con, run_id)}
        still = []
        for rec in needy:
            done = carry_forward(rec, older.get(rec.get("token")), str(at) if at else None)
            if done:
                healed.setdefault(rec["token"], []).extend(done)
            if any(v == "error" for v in (rec.get("_feeds") or {}).values()):
                still.append(rec)
        needy = still
        if not needy:
            break
    return healed


def domains_for_feeds(feeds: list[str], feature_spec: dict[str, list[tuple[str, bool]]]) -> list[str]:
    """Which of a class's domains draw on the given feeds (for the advisory)."""
    fields = {f for feed in feeds for f in FEED_FIELDS.get(feed, [])}
    return [d for d, feats in feature_spec.items() if any(f in fields for f, _ in feats)]


def holder_growth_from_history(records: list[dict[str, Any]], con: Any, *, span_days: int = 60,
                               now: Any = None) -> list[str]:
    """Address growth from DYOR's own stored holder counts, for tokens no activity
    source covers (most contract tokens once Santiment's quota is spent). Compares
    this run's `holder_count` (GoPlus) with the stored run closest to `span_days`
    ago and scales the change to `span_days`: the early/late-third reduction of a
    90-day activity series compares points about 60 days apart, so the figures
    sit on a similar footing. Holder counts move slower than daily activity, so
    the value is labelled `holders` wherever it is shown. Returns the tokens filled."""
    from datetime import datetime, timezone

    from dyor.store import db

    needy = {r.get("token"): r for r in records
             if r.get("address_growth") is None and (r.get("holder_count") or 0) > 0}
    if not needy:
        return []
    now = now or datetime.now(timezone.utc)

    def age(at: Any) -> float | None:
        if at is None:
            return None
        if isinstance(at, str):
            at = datetime.fromisoformat(at.replace("Z", "+00:00"))
        if at.tzinfo is None:
            at = at.replace(tzinfo=timezone.utc)
        return (now - at).total_seconds() / 86400

    aged = [(rid, at, age(at)) for rid, at in db.runs(con)]
    lo, hi = span_days * 2 / 3, span_days * 4 / 3
    pick = min((x for x in aged if x[2] is not None and lo <= x[2] <= hi),
               key=lambda x: abs(x[2] - span_days), default=None)
    if pick is None:
        return []
    run_id, at, days = pick
    then = {r.get("token"): r.get("holder_count") for r in db.records_for_run(con, run_id)}
    filled = []
    for token, rec in needy.items():
        h0 = then.get(token)
        if not h0 or h0 <= 0:
            continue
        growth = (rec["holder_count"] / h0) ** (span_days / days) - 1.0
        rec["address_growth"] = growth
        inputs = rec.setdefault("_inputs", {})
        inputs.setdefault("feature_sources", {})["address_growth"] = "holders"
        inputs["holder_growth"] = {"now": rec["holder_count"], "then": h0, "then_at": str(at),
                                   "days": round(days, 1), "span_days": span_days, "growth": growth}
        filled.append(token)
    return filled
