"""Monthly check of the two-lens blend (config scoring.evidence.weight).

Scores every stored run with the real scoring code at several evidence weights and
reports the 56-day rank IC, tier shares and excess return by tier. Stored records
before 2026-12-28 lack the 30-day change, so it is rebuilt from run history.
Read-only; run on the server:

    cd /root/DYOR && DYOR_TREASURY_LIVE=0 .venv/bin/python research/grades/blend.py

Keep the weight while the blended IC beats weight 0 and the tiers stay ordered
(A above B above C above D); lower it if the evidence fades.
"""
import copy, math
import numpy as np, pandas as pd
from dyor.config import load_config
from dyor.pipeline import score_universe
from dyor.store import db

con = db.connect(read_only=True)
runs = [(rid, pd.Timestamp(at), db.records_for_run(con, rid)) for rid, at in db.runs(con)]
con.close()
runs = [r for r in runs if len(r[2]) >= 50]
hist = {}
for rid, t, recs in runs:
    for r in recs:
        p = (r.get("_market") or {}).get("price")
        if p: hist.setdefault(r["token"], []).append((t, p))
def price_near(tok, target, tol=6):
    best = None
    for t, p in hist.get(tok, []):
        d = abs((t - target).days)
        if d <= tol and (best is None or d < best[0]): best = (d, p)
    return best[1] if best else None

rows = []
for w in (0.0, 0.25, 0.5, 0.75):
    cfg = copy.deepcopy(load_config()); cfg["scoring"]["evidence"]["weight"] = w
    for rid, t, recs in runs:
        recs = copy.deepcopy(recs)
        for r in recs:
            m = r.get("_market") or {}
            past = price_near(r["token"], t - pd.Timedelta(days=30))
            if m.get("price_change_30d_pct") is None and m.get("price") and past: m["price_change_30d_pct"] = (m["price"] / past - 1) * 100
        for s in score_universe(recs, cfg):
            if math.isnan(s.final_score): continue
            rec = next(r for r in recs if r["token"] == s.token)
            p0 = (rec.get("_market") or {}).get("price"); p56 = price_near(s.token, t + pd.Timedelta(days=56))
            rows.append({"w": w, "run": rid, "token": s.token, "cls": rec.get("_class"), "final": s.final_score,
                         "tier": s.tier[:1], "r56": math.log(p56 / p0) if p0 and p56 else np.nan})
df = pd.DataFrame(rows)
df["e56"] = df["r56"] - df.groupby(["w", "run"])["r56"].transform("mean")
ns = df[df.cls != "stablecoin"]
for w, g in ns.groupby("w"):
    ics = [gg["final"].rank().corr(gg["e56"].rank()) for _, gg in g.dropna(subset=["e56"]).groupby("run") if len(gg) >= 25]
    print(f"weight {w}: 56d IC {np.mean(ics):+.3f} over {len(ics)} runs; tiers", g["tier"].value_counts(normalize=True).round(3).to_dict())
    print("   by tier 56d excess:", g.dropna(subset=["e56"]).groupby("tier")["e56"].mean().round(3).to_dict())
    print("   final quantiles:", g["final"].quantile([0.5, 0.8, 0.9, 0.95, 0.99]).round(3).to_dict())
