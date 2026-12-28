"""Build a research panel: one row per (run, token) with today's scoring of that run's
record and forward returns measured from later stored runs (no network)."""
import math
import sys

import pandas as pd

from dyor.pipeline import score_universe
from dyor.store import db

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/dyor_research/panel.pkl"

con = db.connect(read_only=True)
runs = db.runs(con)
data = [(rid, at, db.records_for_run(con, rid)) for rid, at in runs]
con.close()

rows = []
for rid, at, recs in data:
    if len(recs) < 50:
        continue
    res = {r.token: r for r in score_universe(recs, None)}
    for rec in recs:
        tok = rec.get("token")
        r = res.get(tok)
        m = rec.get("_market") or {}
        if not r or not m.get("price") or math.isnan(r.final_score):
            continue
        row = {"run": rid, "t": pd.Timestamp(at), "token": tok, "cls": rec.get("_class"),
               "price": m["price"], "mcap": m.get("market_cap"), "vol24": m.get("volume_24h"),
               "ath_pct": m.get("ath_change_pct"), "fdv": m.get("fdv"), "chg24": m.get("price_change_24h_pct"),
               "final": r.final_score, "raw": r.raw_score, "tier": r.tier.strip()[:1], "nflags": len(r.flags),
               "flags": "|".join(r.flags), "coverage": r.coverage, "stability": r.tier_stability,
               "capped": r.gate_cap is not None}
        for d, v in (r.domain_scores or {}).items():
            row[f"d_{d}"] = v
        for f, v in (r.feature_scores or {}).items():
            row[f"p_{f}"] = v
        for k, v in rec.items():
            if not k.startswith("_") and isinstance(v, (int, float)) and not isinstance(v, bool):
                row[f"x_{k}"] = v
        rows.append(row)

df = pd.DataFrame(rows)
df.to_pickle(OUT)
print(df.shape, df["run"].nunique(), "runs", df["token"].nunique(), "tokens", df["t"].min(), df["t"].max())
