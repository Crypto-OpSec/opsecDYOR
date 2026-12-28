"""The US 10-year Treasury yield, live: the risk-free hurdle a token's real yield is held to.

Sources, in order (both keyless, both daily):
  1. Treasury.gov's daily par yield curve CSV (the official figure, "10 Yr" column)
  2. FRED's DGS10 series (the same rate, republished by the St. Louis Fed)
then the last good value stored on disk, then ``reference.treasury_10y_yield_pct`` in
config.yaml as the floor of last resort.

The figure is fetched at most every few hours per process and shared across processes
through ``data/treasury.json``, so scoring never waits on the network more than once
in a while, and an outage at either source never moves a score.
"""
from __future__ import annotations

import csv
import io
import json
import os
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

from dyor.config import PROJECT_ROOT

TREASURY_URL = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/"
                "daily-treasury-rates.csv/{year}/all?type=daily_treasury_yield_curve&field_tdr_date_value={year}&page&_format=csv")
FRED_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10"
FRESH_SEC = 6 * 3600          # re-check a few times a day (the rate is published once, after the close)
RETRY_SEC = 3600              # after a failed fetch, keep the stored value an hour before trying again
TIMEOUT = 6.0

_lock = threading.Lock()
_memo: dict[str, Any] = {}


def cache_path() -> Path:
    return PROJECT_ROOT / "data" / "treasury.json"


def parse_treasury_csv(text: str) -> tuple[float, str] | None:
    """(10-year yield %, ISO date) from the newest row of Treasury's CSV (newest first)."""
    rows = list(csv.DictReader(io.StringIO(text)))
    for row in rows:
        val = (row.get("10 Yr") or "").strip()
        if val:
            d = datetime.strptime(row["Date"].strip(), "%m/%d/%Y").date().isoformat()
            return float(val), d
    return None


def parse_fred_csv(text: str) -> tuple[float, str] | None:
    """(yield %, ISO date) from FRED's CSV (oldest first; holidays are '.' or empty)."""
    last = None
    for row in csv.reader(io.StringIO(text)):
        if len(row) != 2 or not row[0][:1].isdigit():
            continue
        try:
            last = (float(row[1]), row[0])
        except ValueError:
            continue
    return last


def fetch_live(now: datetime | None = None) -> dict[str, Any] | None:
    now = now or datetime.now(timezone.utc)
    with httpx.Client(timeout=TIMEOUT, follow_redirects=True, headers={"User-Agent": "dyor/1.0"}) as http:
        # Early January has no rows for the new year yet: fall back to last year's file.
        for year in (now.year, now.year - 1):
            try:
                r = http.get(TREASURY_URL.format(year=year))
                if r.status_code == 200 and (got := parse_treasury_csv(r.text)):
                    return {"pct": got[0], "date": got[1], "source": "treasury.gov"}
            except (httpx.HTTPError, ValueError, KeyError):
                break
        try:
            r = http.get(FRED_URL)
            if r.status_code == 200 and (got := parse_fred_csv(r.text)):
                return {"pct": got[0], "date": got[1], "source": "fred"}
        except (httpx.HTTPError, ValueError):
            pass
    return None


def _read_disk() -> dict[str, Any] | None:
    try:
        return json.loads(cache_path().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _write_disk(v: dict[str, Any]) -> None:
    p = cache_path()
    try:
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_suffix(".tmp")
        tmp.write_text(json.dumps(v), encoding="utf-8")
        tmp.replace(p)
    except OSError:
        pass


def ten_year(cfg: dict | None = None, *, live: bool | None = None) -> dict[str, Any]:
    """{pct, date, source} for the 10-year yield. Never raises; ``live=False`` (tests,
    offline scoring; also DYOR_TREASURY_LIVE=0) uses only what is stored, then config."""
    if live is None:
        live = os.environ.get("DYOR_TREASURY_LIVE", "1") != "0"
    ref = (cfg or {}).get("reference") or {}
    floor = {"pct": float(ref.get("treasury_10y_yield_pct", 4.46)), "date": ref.get("reference_date"), "source": "config"}
    with _lock:
        now = time.time()
        if _memo.get("value") and now < _memo.get("until", 0):
            return _memo["value"]
        disk = _read_disk()
        if disk and now - disk.get("checked_at", 0) < FRESH_SEC:
            _memo.update(value=disk["value"], until=disk["checked_at"] + FRESH_SEC)
            return disk["value"]
        if not live:
            return (disk or {}).get("value") or floor
        got = fetch_live()
        if got:
            _write_disk({"value": got, "checked_at": now})
            _memo.update(value=got, until=now + FRESH_SEC)
            return got
        held = (disk or {}).get("value") or floor
        _memo.update(value=held, until=now + RETRY_SEC)
        return held


def live_reference(cfg: dict[str, Any]) -> dict[str, Any]:
    """config's macro reference with today's 10-year yield in place of the stored figure."""
    t = ten_year(cfg)
    return {**cfg["reference"], "treasury_10y_yield_pct": t["pct"], "reference_date": t["date"], "treasury_source": t["source"]}
