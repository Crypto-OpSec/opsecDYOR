"""The market-evidence lens and the blend with the first-principles model."""
from __future__ import annotations

import math

from dyor.scoring import evidence as ev
from dyor.scoring.composite import score_token

CFG_ON = {"scoring": {"evidence": {"weight": 0.5}}}


def _rec(cls="defi", vol=1e6, mc=1e8, chg=0.0):
    return {"_class": cls, "_market": {"market_cap": mc, "volume_24h": vol, "price_change_30d_pct": chg}}


def test_market_signals_reward_calm_trading_and_no_runup():
    calm = ev.market_signals(_rec(vol=1e5, chg=-30))      # 0.1% turnover, fell 30%
    hot = ev.market_signals(_rec(vol=5e7, chg=+80))       # 50% turnover, up 80%
    assert calm["low_turnover"] > 0.9 and calm["no_runup"] > 0.7
    assert hot["low_turnover"] < 0.1 and hot["no_runup"] < 0.1
    assert ev.market_signals({"_market": {}}) == {}


def test_tokenomics_counts_twice_and_missing_parts_drop_out():
    s, parts = ev.evidence_score({"fundamental": 0.2, "tokenomics": 0.8}, {"_class": "defi"}, CFG_ON)
    assert set(parts) == {"fundamental", "tokenomics"} and math.isclose(s, (0.2 + 2 * 0.8) / 3)


def test_lens_is_off_for_stablecoins_without_basics_or_at_zero_weight():
    assert ev.evidence_score({"tokenomics": 0.5}, _rec(cls="stablecoin"), CFG_ON) == (None, {})
    assert ev.evidence_score({"social": 0.9}, _rec(), CFG_ON) == (None, {})
    assert ev.evidence_score({"tokenomics": 0.5}, _rec(), {"scoring": {"evidence": {"weight": 0}}}) == (None, {})


def test_blend_splits_the_difference():
    assert ev.blend(0.6, 0.4, 0.5) == 0.5
    assert ev.blend(0.6, None, 0.5) == 0.6
    assert math.isnan(ev.blend(float("nan"), 0.4, 0.5))


def test_score_token_blends_before_the_gates():
    import copy

    from dyor.config import load_config

    cfg = copy.deepcopy(load_config())
    cfg["scoring"]["evidence"]["weight"] = 0.5
    doms = {"fundamental": 0.9, "tokenomics": 0.3, "onchain": 0.5, "social": 0.5, "dev": 0.5}
    rec = {**_rec(vol=1e5, chg=-30), "contract_verified": True, "audited": True}
    r = score_token("x", doms, record=rec, config=cfg)
    assert r.evidence_score is not None and r.evidence_weight == 0.5
    assert math.isclose(r.raw_score, 0.5 * r.fundamentals_score + 0.5 * r.evidence_score)
    cfg["scoring"]["evidence"]["weight"] = 0.0
    r0 = score_token("x", doms, record=rec, config=cfg)
    assert r0.evidence_score is None and r0.raw_score == r0.fundamentals_score
