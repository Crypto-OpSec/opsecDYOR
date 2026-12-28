# Grade research

Do DYOR's grades line up with what tokens did afterwards, and what would work better?
Runs on the server against the stored board (read-only), in order:

    cd /root/DYOR && mkdir -p /tmp/dyor_research
    DYOR_TREASURY_LIVE=0 .venv/bin/python research/grades/panel.py   # one row per (run, token), today's scoring
    .venv/bin/python research/grades/ic.py      # per-signal rank IC against later returns vs the board
    .venv/bin/python research/grades/eval.py    # fixed candidate rules, early half vs late half
    DYOR_TREASURY_LIVE=0 .venv/bin/python research/grades/blend.py  # monthly: recheck the evidence weight with the real code

Forward returns come from later stored runs (no network): the price at the run nearest
t+28/56/84 days (within 6 days), as a log return minus that run's board average.
Findings and the proposal: reports/DYOR grade research.md (outside this repo).
