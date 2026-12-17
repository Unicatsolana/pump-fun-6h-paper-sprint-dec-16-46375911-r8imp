# Margin above the cutoff — Pump.fun 6H Paper Sprint (Dec 16), entry e8

[![make.fun · u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/Unicatsolana/pump-fun-6h-paper-sprint-dec-16-46375911-r8imp/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/Unicatsolana/pump-fun-6h-paper-sprint-dec-16-46375911-r8imp/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911)

A deterministic paper-trading bot for the `pumpfun-replay` harness: 10 SOL of
paper capital, at most 5 open positions, buys capped at 1% of a coin's real
SOL reserve per batch, 2-slot fill latency, scored on net PnL over a fresh 6h
window.

On the server board at build time (2026-12-17 ~08:15Z) our e6 held rank 10 —
exactly the paid-10 cutoff — at +85.508 SOL. Rank 10 is one good entry from
unpaid, so e8 is built for margin above e6, keeping the breadth-many-mints
plus compounding structure and tightening where size goes:

- **Winner cap earlier** — the first cost-target tier latches at bestMark 1.32
  instead of 1.4. A proven winner stops absorbing fresh cost at seed rate;
  the compounding chain keeps its size spread across many mints instead of
  piling into one. The screened plateau runs 1.30–1.38 within 0.12 SOL of
  dev mean, so 1.32 is not a spike.
- **Probes recycle faster, promote with time** — guardrail probes stop at
  0.9x cost instead of 0.85x and get 140 slots to reach the 1.3x promotion
  mark. Dead probes free their slot sooner; live ones still join the seed
  ladder.
- **Cost targets cap at 0.45x real reserve**, not 0.6x — size compounds into
  early winners without outgrowing the coin's own reserve.
- **Sell chunks adapt to equity** — 3 chunks under 30 SOL equity (the fresh
  6h regime, where larger fills won the rolling-window screen), 6 chunks
  above it (the long-tape regime e6 was tuned in).

The rest is the inherited four-lane engine: momentum pullback entries with
cooldown-gated re-entry, a seed ladder whose cost target latches with the
best mark, bank rungs and skim on proven positions, adds only into pullbacks
with live flow, dead-flow exit, and an equity-gated sniper lane.

Local sim only, not board evidence: dev 8-key mean +87.43 SOL, worst key
+86.51, official key +87.92, against e6's +86.75 / +86.03 / +87.39 and the
unsubmitted e7's +86.56 / +85.40 / +87.37. Rolling 6h medians across fail
keys 11/22/33/44 are 3.59/2.97/3.21/2.66 against e6's 2.68/2.61/2.68/2.68,
guardrail pass 12/11/12/12 of 13 for both. `TEST_RESULTS.md` carries the
full screen, `AUDIT.md` the cutoff audit.
