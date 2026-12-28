"""Which signals line up with later relative returns? Per-run Spearman IC, aggregated."""
import sys

import numpy as np
import pandas as pd

df = pd.read_pickle("/tmp/dyor_research/panel.pkl")
H = [28, 56, 84]
TOL = pd.Timedelta(days=6)

# ---- forward prices from later runs ---------------------------------------------------
px = df[["token", "t", "price"]].sort_values("t")
by_tok = {k: g.set_index("t")["price"] for k, g in px.groupby("token")}
for h in H:
    out = []
    for tok, t, p in zip(df["token"], df["t"], df["price"]):
        s = by_tok[tok]
        target = t + pd.Timedelta(days=h)
        cand = s[(s.index >= target - TOL) & (s.index <= target + TOL)]
        if len(cand):
            j = np.argmin(np.abs((cand.index - target).values.astype("int64")))
            out.append(np.log(cand.iloc[j] / p))
        else:
            out.append(np.nan)
    df[f"r{h}"] = out
    df[f"e{h}"] = df[f"r{h}"] - df.groupby("run")[f"r{h}"].transform("mean")   # vs the board, same run

# past momentum (the run ~4 weeks earlier)
past = []
for tok, t, p in zip(df["token"], df["t"], df["price"]):
    s = by_tok[tok]
    target = t - pd.Timedelta(days=28)
    cand = s[(s.index >= target - TOL) & (s.index <= target + TOL)]
    past.append(np.log(p / cand.iloc[np.argmin(np.abs((cand.index - target).values.astype("int64")))]) if len(cand) else np.nan)
df["m_mom28"] = past
df["m_logcap"] = np.log(df["mcap"].where(df["mcap"] > 0))
df["m_turnover"] = np.log((df["vol24"] / df["mcap"]).where((df["mcap"] > 0) & (df["vol24"] > 0)))
df["m_ath"] = df["ath_pct"]
df["m_fdvmcap"] = np.log((df["fdv"] / df["mcap"]).where(df["mcap"] > 0))
df["m_stable"] = (df["cls"] == "stablecoin").astype(float)
df.to_pickle("/tmp/dyor_research/panel_r.pkl")

factors = ["final", "raw", "coverage", "nflags"] + [c for c in df.columns if c[:2] in ("d_", "p_", "x_", "m_")]
nonstable = df[df["cls"] != "stablecoin"]


def ic_table(d, h, min_n=25):
    e = f"e{h}"
    res = []
    for f in factors:
        ics = []
        for run, g in d.groupby("run"):
            g = g[[f, e]].dropna()
            if len(g) >= min_n and g[f].nunique() > 3:
                ics.append(g[f].rank().corr(g[e].rank()))
        if len(ics) >= 3:
            a = np.array(ics)
            # non-overlapping: every (h/7)th run, so windows do not share days
            step = max(1, h // 7)
            no = a[::step]
            res.append({"factor": f, "runs": len(a), "ic": a.mean(), "pos": (a > 0).mean(),
                        "t_naive": a.mean() / (a.std(ddof=1) / np.sqrt(len(a))) if len(a) > 1 and a.std() > 0 else np.nan,
                        "ic_nonoverlap": no.mean(), "n_nonoverlap": len(no)})
    return pd.DataFrame(res).sort_values("ic")


pd.set_option("display.width", 200, "display.max_rows", 200)
for h in H:
    print(f"\n=== horizon {h}d, excluding stablecoins: samples with a forward price",
          nonstable[f"e{h}"].notna().sum(), "runs", nonstable.dropna(subset=[f"e{h}"])["run"].nunique())
    t = ic_table(nonstable, h)
    print(t.round(3).to_string(index=False))

# ---- grade and score buckets ------------------------------------------------------------
for h in H:
    d = nonstable.dropna(subset=[f"e{h}"]).copy()
    d["q"] = d.groupby("run")["final"].transform(lambda s: pd.qcut(s.rank(method="first"), 5, labels=False))
    print(f"\n--- {h}d mean excess log return by final-score quintile (0 = lowest) and by tier")
    print(d.groupby("q")[f"e{h}"].agg(["mean", "count"]).round(3).T.to_string())
    print(d.groupby("tier")[f"e{h}"].agg(["mean", "median", "count"]).round(3).T.to_string())
    print("by class: IC of final")
    for c, g in d.groupby("cls"):
        ics = [gg["final"].rank().corr(gg[f"e{h}"].rank()) for _, gg in g.groupby("run") if len(gg) >= 8]
        if ics:
            print(f"  {c:22s} n={len(g):5d} runs={len(ics):3d} ic={np.mean(ics):+.3f}")

# ---- gates ------------------------------------------------------------------------------------
d = nonstable.dropna(subset=["e56"])
print("\n--- 56d excess by gate flag")
flags = sorted({f for s in d["flags"] for f in s.split("|") if f})
for f in flags:
    hit = d["flags"].str.contains(f.split(":")[0], regex=False)
    print(f"  {f[:60]:60s} flagged n={hit.sum():4d} mean={d.loc[hit, 'e56'].mean():+.3f}  others={d.loc[~hit, 'e56'].mean():+.3f}")
