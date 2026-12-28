---
name: dyor-token-check
description: Check whether a crypto token is legit before trusting it. Use when the user asks if a token is safe, a scam or worth a look, what its red flags are, how two tokens compare, or how risky a set of holdings is. Uses the DYOR MCP server (https://dyor.cryptoopsec.com/mcp) to grade tokens A to D on fundamentals and market evidence, with red flags called out.
---

# Checking a crypto token with DYOR

DYOR grades a token against similar tokens (a DeFi app against DeFi apps, a memecoin against memecoins) and caps the grade when a hard red flag trips. Connect the MCP server first:

```
claude mcp add --transport http dyor https://dyor.cryptoopsec.com/mcp
```

## Which tool to use

| The user asks | Call |
|---|---|
| "Is X legit?", "red flags on X?", "should I look at X?" | `analyze_token(query)` |
| A ticker that several coins share, or a contract address | `resolve_token(query)` first; if `alternatives` is not empty, confirm which coin they mean |
| "X or Y?", "which is stronger?" | `compare_tokens([x, y])` |
| "Write it up", "explain the case" | `analyst_memo(query)` |
| "Find DeFi tokens rated B or better with no flags" | `screen_tokens(asset_class="defi", min_tier="B", no_flags=true)` |
| "How risky is my portfolio?" | `score_portfolio([...])` |

## Reading the result

- Scores are already 0 to 100. Never multiply by 100. 62.6 means 62.6 out of 100.
- Tiers: A is 80 and above, B is 60 to 79.9, C is 40 to 59.9 (watchlist), D is below 40 (avoid).
- Lead with the tier and the red flags (`score.flags`), in plain words: "mintable supply" rather than `supply_control`. If `score.gates_applied` is false, the flags did not cap the score: say so.
- Quote `summary` for the one-paragraph explanation. Each asset class has its own domain weights in `record.class.weights`; use those, not the DeFi defaults in `methodology`.
- A feed marked `stale` carried last week's values because the source failed this run. A feed in `error` makes the score provisional: say so.
- Link the permanent report: `https://dyor.cryptoopsec.com/token/{gecko_id}`.

## How to say it

Present the grade as research, never as a buy or sell call. Good: "DYOR grades it C: earns real fees, but most supply is still locked and unlocks next month." Avoid: "buy", "safe investment", price predictions. End with the report link so the user can check every figure.
