"""The live 10-year Treasury yield: parsing both sources, and never failing a score."""
from __future__ import annotations

import json

from dyor.ingestion import treasury as tr

TREASURY_CSV = '''Date,"1 Mo","2 Mo","3 Mo","10 Yr","30 Yr"
12/24/2026,4.35,4.48,4.46,5.04,5.43
12/23/2026,4.35,4.46,4.46,5.03,5.42
'''
FRED_CSV = "observation_date,DGS10\n2026-12-21,5.02\n2026-12-22,5.02\n2026-12-25,\n"


def test_parsers_take_the_newest_figure():
    assert tr.parse_treasury_csv(TREASURY_CSV) == (5.04, "2026-12-24")
    assert tr.parse_fred_csv(FRED_CSV) == (5.02, "2026-12-22")
    assert tr.parse_treasury_csv('Date,"10 Yr"\n') is None


def test_offline_uses_stored_value_then_config(tmp_path, monkeypatch):
    monkeypatch.setattr(tr, "cache_path", lambda: tmp_path / "treasury.json")
    tr._memo.clear()
    cfg = {"reference": {"treasury_10y_yield_pct": 4.46, "reference_date": "2026-06-18"}}
    assert tr.ten_year(cfg, live=False) == {"pct": 4.46, "date": "2026-06-18", "source": "config"}
    (tmp_path / "treasury.json").write_text(json.dumps({"value": {"pct": 5.0, "date": "2026-12-01", "source": "fred"}, "checked_at": 0}))
    tr._memo.clear()
    assert tr.ten_year(cfg, live=False)["pct"] == 5.0


def test_a_failed_fetch_holds_the_last_good_value(tmp_path, monkeypatch):
    monkeypatch.setattr(tr, "cache_path", lambda: tmp_path / "treasury.json")
    tr._memo.clear()
    cfg = {"reference": {"treasury_10y_yield_pct": 4.46}}
    monkeypatch.setattr(tr, "fetch_live", lambda now=None: {"pct": 5.04, "date": "2026-12-24", "source": "treasury.gov"})
    assert tr.ten_year(cfg, live=True)["pct"] == 5.04
    tr._memo.clear()
    (tmp_path / "treasury.json").write_text(json.dumps({"value": {"pct": 5.04, "date": "2026-12-24", "source": "treasury.gov"}, "checked_at": 0}))
    monkeypatch.setattr(tr, "fetch_live", lambda now=None: None)
    assert tr.ten_year(cfg, live=True) == {"pct": 5.04, "date": "2026-12-24", "source": "treasury.gov"}
    ref = tr.live_reference({"reference": {"treasury_10y_yield_pct": 4.46, "reference_date": "x"}})
    assert ref["treasury_10y_yield_pct"] == 5.04 and ref["treasury_source"] == "treasury.gov"
