"""Candidate grade rules, judged per run on later relative returns, early half vs late half.
Rules are fixed in advance (no fitted weights), so the late half is an honest test."""
import numpy as np
import pandas as pd

df = pd.read_pickle("/tmp/dyor_research/panel_r.pkl")
df = df[df["cls"] != "stablecoin"].copy()


def rk(col, sign=1):
    """Percentile rank within the run (0..1), missing = middle."""
    r = df.groupby("run")[col].rank(pct=True)
    r = r if sign > 0 else 1 - r
    return r.fillna(0.5)


def rk_cls(col, sign=1):
    """Percentile rank within run and class (as DYOR scores against class peers)."""
    r = df.groupby(["run", "cls"])[col].rank(pct=True)
    r = r if sign > 0 else 1 - r
    return r.fillna(0.5)


C = {}
C["current"] = df["final"]
C["current_raw"] = df["raw"]
C["tokenomics"] = df["d_tokenomics"]
C["fund+tok"] = (rk("d_fundamental") + rk("d_tokenomics")) / 2
# current domains, minus the two that pointed the wrong way (on-chain growth, dev activity)
dom = [c for c in ["d_fundamental", "d_tokenomics", "d_social"] if c in df]
C["current_minus_onchain_dev"] = sum(rk(c) for c in dom) / len(dom)
C["tok_x2+fund+social"] = (2 * rk("d_tokenomics") + rk("d_fundamental") + rk("d_social")) / 4
# add market behaviour: avoid what is already hot (high turnover, a big run-up)
C["fund+tok+cool"] = (rk("d_fundamental") + rk("d_tokenomics") + rk("m_turnover", -1) + rk("m_mom28", -1)) / 4
C["tok_x2+fund+cool"] = (rk("d_fundamental") + 2 * rk("d_tokenomics") + rk("m_turnover", -1) + rk("m_mom28", -1)) / 5
C["current+cool"] = (rk("final") + rk("m_turnover", -1) + rk("m_mom28", -1)) / 3
C["cool_only"] = (rk("m_turnover", -1) + rk("m_mom28", -1)) / 2
for k, v in C.items():
    df[f"c_{k}"] = v

runs = sorted(df["run"].unique())
half = runs[len(runs) // 2]
print("runs", len(runs), "split at", half)


def evaluate(h):
    e = f"e{h}"
    rows = []
    for k in C:
        col = f"c_{k}"
        for part, sel in (("early", df["run"] < half), ("late", df["run"] >= half), ("all", df["run"].notna())):
            d = df[sel].dropna(subset=[e])
            ics, spreads, tops = [], [], []
            for _, g in d.groupby("run"):
                if len(g) < 25:
                    continue
                ics.append(g[col].rank().corr(g[e].rank()))
                q = pd.qcut(g[col].rank(method="first"), 5, labels=False)
                spreads.append(g.loc[q == 4, e].mean() - g.loc[q == 0, e].mean())
                tops.append(g.loc[q == 4, e].mean())
            if ics:
                rows.append({"rule": k, "part": part, "runs": len(ics), "ic": np.mean(ics), "pos": np.mean(np.array(ics) > 0),
                             "top_vs_bottom": np.mean(spreads), "top_vs_board": np.mean(tops)})
    t = pd.DataFrame(rows).pivot(index="rule", columns="part", values=["ic", "top_vs_bottom"]).round(3)
    return t.sort_values(("ic", "all"))


pd.set_option("display.width", 220)
for h in (28, 56, 84):
    print(f"\n=== {h} days: rank IC and top-fifth minus bottom-fifth (log excess return)")
    print(evaluate(h).to_string())

# grades from the best fixed rules: share of A..D and their later excess
print("\n=== 56d by class for 'tok_x2+fund+cool' vs current")
for c, g in df.dropna(subset=["e56"]).groupby("cls"):
    a = [gg["c_tok_x2+fund+cool"].rank().corr(gg["e56"].rank()) for _, gg in g.groupby("run") if len(gg) >= 8]
    b = [gg["c_current"].rank().corr(gg["e56"].rank()) for _, gg in g.groupby("run") if len(gg) >= 8]
    if a:
        print(f"  {c:12s} n={len(g):4d} new={np.mean(a):+.3f} current={np.mean(b):+.3f}")
df.to_pickle("/tmp/dyor_research/panel_c.pkl")
