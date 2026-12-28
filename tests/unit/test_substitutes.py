"""Santiment substitutes: GitHub commit counts and holder-count growth."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import httpx
import pytest

from dyor import feeds
from dyor.explain import feature_working
from dyor.ingestion.github import GitHubSearchClient


def _client(monkeypatch, answers):
    c = GitHubSearchClient(use_cache=False)
    calls = []

    def fake(url, params=None):
        calls.append(params["q"].split(" ")[0])
        a = answers[params["q"].split(" ")[0]]
        if isinstance(a, int) and a >= 400:
            raise httpx.HTTPStatusError("x", request=httpx.Request("GET", url),
                                        response=httpx.Response(a))
        return {"total_count": a}

    monkeypatch.setattr(c, "get_json", fake)
    return c, calls


def test_commits_org_answers_first(monkeypatch):
    c, calls = _client(monkeypatch, {"org:aave": 157, "user:aave": 0})
    assert c.commits_since("aave", "2026-09-29") == 157
    assert calls == ["org:aave"]


def test_commits_falls_back_to_user(monkeypatch):
    c, calls = _client(monkeypatch, {"org:xvi10": 422, "user:xvi10": 12})
    assert c.commits_since("xvi10", "2026-09-29") == 12
    assert calls == ["org:xvi10", "user:xvi10"]


def test_commits_zero_is_a_value(monkeypatch):
    c, _ = _client(monkeypatch, {"org:dead": 0, "user:dead": 0})
    assert c.commits_since("dead", "2026-09-29") == 0


def test_commits_unknown_is_none(monkeypatch):
    c, _ = _client(monkeypatch, {"org:nope": 422, "user:nope": 422})
    assert c.commits_since("nope", "2026-09-29") is None


def test_commits_real_failure_raises(monkeypatch):
    c, _ = _client(monkeypatch, {"org:x": 403, "user:x": 0})
    with pytest.raises(httpx.HTTPStatusError):
        c.commits_since("x", "2026-09-29")


NOW = datetime(2026, 12, 28, tzinfo=timezone.utc)


@pytest.fixture
def history(monkeypatch):
    runs = [("r90", NOW - timedelta(days=90)), ("r63", NOW - timedelta(days=63)),
            ("r7", NOW - timedelta(days=7))]
    stored = {"r63": [{"token": "a", "holder_count": 1000}, {"token": "b", "holder_count": 0}],
              "r90": [{"token": "a", "holder_count": 900}], "r7": [{"token": "a", "holder_count": 1090}]}
    from dyor.store import db
    monkeypatch.setattr(db, "runs", lambda con: runs)
    monkeypatch.setattr(db, "records_for_run", lambda con, rid: stored[rid])


def test_holder_growth_fills_missing_address_growth(history):
    recs = [{"token": "a", "holder_count": 1100, "address_growth": None},
            {"token": "b", "holder_count": 50, "address_growth": None},      # no usable baseline
            {"token": "c", "holder_count": 10, "address_growth": 0.2}]       # already covered
    filled = feeds.holder_growth_from_history(recs, None, now=NOW)
    assert filled == ["a"]
    a = recs[0]
    # the run closest to 60 days ago (63) is the baseline, scaled to 60 days
    assert a["address_growth"] == pytest.approx(1.1 ** (60 / 63) - 1)
    assert a["_inputs"]["feature_sources"]["address_growth"] == "holders"
    assert a["_inputs"]["holder_growth"]["then"] == 1000
    assert recs[1]["address_growth"] is None and recs[2]["address_growth"] == 0.2
    inputs, formula = feature_working("address_growth", a["_inputs"])
    assert formula and "holders_now" in formula and inputs[0]["value"] == 1100


def test_holder_growth_needs_a_run_near_the_span(monkeypatch):
    from dyor.store import db
    monkeypatch.setattr(db, "runs", lambda con: [("r7", NOW - timedelta(days=7))])
    recs = [{"token": "a", "holder_count": 1100}]
    assert feeds.holder_growth_from_history(recs, None, now=NOW) == []


def test_dev_activity_working_from_commits():
    inputs, formula = feature_working("dev_activity", {
        "feature_sources": {"dev_activity": "github_commits"},
        "dev_commits": {"commits": 180, "days": 90, "per_day": 2.0, "accounts": {"aave": 180}}})
    assert formula == "{dev_commits} ÷ {dev_days}"
    assert inputs[0]["value"] == 180 and "aave" in inputs[0]["label"]


def test_server_card_matches_registry_entry():
    import json
    from pathlib import Path

    from dyor.mcp_server import SERVER_CARD
    reg = json.loads((Path(__file__).parents[2] / "server.json").read_text())
    for k in ("name", "version", "description", "remotes", "title"):
        assert SERVER_CARD[k] == reg[k]
    assert len(SERVER_CARD["description"]) <= 100
