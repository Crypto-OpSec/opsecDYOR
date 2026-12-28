"""A short-lived cache of finished live analyses (the /api/analyze response).

A live analysis takes 15-20 s and spends upstream quota (CoinGecko, Santiment).
The same token is often analyzed again within hours: a visitor reloads, an ad
sends many people to one token, a bot repeats a query. Serving a recent result
makes the repeat instant and costs nothing upstream.

Entries are JSON files under data/analyze_cache/, keyed by a hash of the query
and the scoring options. A finished analysis is stored under the query as typed
AND under the resolved CoinGecko id, so "AAVE", "aave" and "Aave" all hit the
same entry once one of them has run. Only successful analyses are cached.

Concurrent requests for the same key share one computation (single flight), so
a burst of identical searches costs one live analysis, not one each.
"""

from __future__ import annotations

import hashlib
import json
import os
import threading
import time
from pathlib import Path
from typing import Any, Callable

from dyor.config import PROJECT_ROOT

TTL_S = float(os.environ.get("DYOR_ANALYZE_CACHE_SECONDS", str(6 * 3600)))
_DIR = Path(os.environ.get("DYOR_ANALYZE_CACHE_DIR") or (PROJECT_ROOT / "data" / "analyze_cache"))

_inflight: dict[str, threading.Event] = {}
_inflight_lock = threading.Lock()


def key_for(query: str, peer_mode: str, penalize: bool | None, apply_gates: bool) -> str:
    q = " ".join(query.strip().lower().split())
    raw = json.dumps([q, peer_mode, penalize, apply_gates])
    return hashlib.sha256(raw.encode()).hexdigest()[:32]


def _path(key: str) -> Path:
    return _DIR / f"{key}.json"


def get(key: str) -> dict[str, Any] | None:
    """A cached response younger than the TTL, with `cached_at` (epoch s) set; else None."""
    if TTL_S <= 0:
        return None
    p = _path(key)
    try:
        age = time.time() - p.stat().st_mtime
        if age > TTL_S:
            return None
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def put(keys: list[str], value: dict[str, Any]) -> None:
    """Store one response under several keys. Never raises: a cache is optional."""
    if TTL_S <= 0:
        return
    try:
        _DIR.mkdir(parents=True, exist_ok=True)
        body = json.dumps(value, default=str)
        for key in dict.fromkeys(keys):
            tmp = _path(key).with_suffix(".tmp")
            tmp.write_text(body, encoding="utf-8")
            os.replace(tmp, _path(key))
    except OSError:
        pass


def has(key: str) -> bool:
    return get(key) is not None


def single_flight(key: str, compute: Callable[[], dict[str, Any] | None], wait_s: float = 90.0) -> tuple[dict[str, Any] | None, bool]:
    """(response, from_cache). The first caller for a key computes; callers arriving
    meanwhile wait for it and then read the cache. `compute` returns the response to
    cache, or None for a result that must not be cached (it is then computed again)."""
    hit = get(key)
    if hit is not None:
        return hit, True
    with _inflight_lock:
        ev = _inflight.get(key)
        leader = ev is None
        if leader:
            ev = _inflight[key] = threading.Event()
    if not leader:
        ev.wait(wait_s)
        hit = get(key)
        if hit is not None:
            return hit, True
        return compute(), False
    try:
        return compute(), False
    finally:
        with _inflight_lock:
            _inflight.pop(key, None)
        ev.set()


def prune(max_age_s: float | None = None) -> int:
    """Delete entries older than `max_age_s` (default 4x the TTL). Returns how many."""
    limit = max_age_s if max_age_s is not None else TTL_S * 4
    n = 0
    try:
        for p in _DIR.glob("*.json"):
            if time.time() - p.stat().st_mtime > limit:
                p.unlink(missing_ok=True)
                n += 1
    except OSError:
        pass
    return n
