"""The market-evidence lens: a top-down score from what has lined up with later returns.

DYOR's grade blends two theses:

  fundamentals  the bottom-up, first-principles model (``combine`` over the class's
                domains): what a token SHOULD be worth over time and in an upturn
  evidence      this module: the rule that best matched later returns relative to the
                board in DYOR's own stored runs (research/grades, Jun to Dec 2026):
                fundamentals, tokenomics counted twice, and two market-behaviour
                signals, low turnover and no recent run-up

``scoring.evidence.weight`` in config.yaml sets the blend (0 = fundamentals only).
The market signals are ranked against fixed breakpoints taken from that history, not
against whichever tokens are on the board today, so a token's evidence score is the
same on the analyze page, its token page and the screener.

Stablecoins are left out: their price is not the point.
"""
from __future__ import annotations

import math
from typing import Any

import numpy as np

# Quantiles of 24h volume / market cap and of the 30-day price change across the
# non-stablecoin board, 2,613 and 1,918 token-runs (Jun to Dec 2026).
QUANTILES = [0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95]
TURNOVER_BREAKS = [0.0016, 0.0073, 0.0158, 0.0293, 0.0418, 0.0579, 0.0809, 0.107, 0.15, 0.2262, 0.3517]
RUNUP_BREAKS = [-0.4197, -0.3419, -0.2663, -0.2165, -0.1626, -0.0886, -0.0089, 0.0701, 0.172, 0.3521, 0.5737]

DEFAULT_PARTS = {"fundamental": 1.0, "tokenomics": 2.0, "low_turnover": 1.0, "no_runup": 1.0}
PART_LABEL = {
    "fundamental": "Fundamentals",
    "tokenomics": "Tokenomics",
    "low_turnover": "Not overtraded",
    "no_runup": "No recent run-up",
}


def _num(x: Any) -> float | None:
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(v) or math.isinf(v) else v


def market_signals(record: dict) -> dict[str, float]:
    """The two market-behaviour parts, each 0 to 1 (1 = the calmer end)."""
    m = record.get("_market") or {}
    out: dict[str, float] = {}
    mc, vol = _num(m.get("market_cap")), _num(m.get("volume_24h"))
    if mc and mc > 0 and vol is not None and vol >= 0:
        out["low_turnover"] = 1.0 - float(np.interp(vol / mc, TURNOVER_BREAKS, QUANTILES))
    chg = _num(m.get("price_change_30d_pct"))
    if chg is not None:
        out["no_runup"] = 1.0 - float(np.interp(chg / 100.0, RUNUP_BREAKS, QUANTILES))
    return out


def settings(cfg: dict) -> tuple[float, dict[str, float], set[str]]:
    ev = (cfg.get("scoring") or {}).get("evidence") or {}
    weight = float(ev.get("weight", 0.0))
    parts = {k: float(v) for k, v in (ev.get("parts") or DEFAULT_PARTS).items()}
    return max(0.0, min(1.0, weight)), parts, set(ev.get("exclude_classes") or ["stablecoin"])


def evidence_score(domain_scores: dict[str, float], record: dict, cfg: dict) -> tuple[float | None, dict[str, float]]:
    """(score 0 to 1, the parts used) or (None, {}) when the lens does not apply: an
    excluded class, or neither fundamentals nor tokenomics to go on."""
    weight, parts_w, excluded = settings(cfg)
    if weight <= 0 or (record.get("_class") in excluded):
        return None, {}
    parts: dict[str, float] = {}
    for d in ("fundamental", "tokenomics"):
        v = _num(domain_scores.get(d))
        if v is not None:
            parts[d] = v
    if not parts:
        return None, {}
    parts.update(market_signals(record))
    used = {k: v for k, v in parts.items() if parts_w.get(k, 0) > 0}
    total = sum(parts_w[k] for k in used)
    if not total:
        return None, {}
    return sum(parts_w[k] * v for k, v in used.items()) / total, used


def blend(fundamentals: float, evidence: float | None, weight: float) -> float:
    """The headline score before gates. Without evidence it is the fundamentals score."""
    if evidence is None or math.isnan(fundamentals):
        return fundamentals
    return (1.0 - weight) * fundamentals + weight * evidence


def describe(cfg: dict) -> dict[str, Any]:
    """The blend as the methodology endpoints report it."""
    weight, parts, excluded = settings(cfg)
    return {
        "fundamentals_weight": round(1 - weight, 4),
        "evidence_weight": round(weight, 4),
        "evidence_parts": {k: {"label": PART_LABEL.get(k, k), "weight": v} for k, v in parts.items()},
        "excluded_classes": sorted(excluded),
        "meaning": ("The grade blends two lenses. Fundamentals is the first-principles model: class-weighted "
                    "domain percentiles. Market evidence is the rule that best matched later returns in DYOR's "
                    "own run history: tokenomics (double weight), the fundamentals score, low volume/market cap "
                    "and no sharp 30-day run-up, scored on fixed breakpoints. Gates apply after the blend."),
    }
