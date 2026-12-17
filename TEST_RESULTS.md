# Test results — Pump.fun 6H Paper Sprint (Dec 16), entry e8

Board state being answered (server board, 2026-12-17
~08:15Z): our e6 (01a282a2) at rank 10, exactly the
paid-10 cutoff, net_pnl +85.508 SOL. e7 was built but
never submitted. Submission rule is Force_Last: e8
replaces e6 as the live entry, so e8 had to clear e6
on the local screen, not merely differ from it. Every
number below is local sim, an iteration tool only.
None of it is board evidence, and no local number here
proves margin on the board. The final is a fresh 6h
window, so the screen weights rolling 6h windows and
multi-key stability alongside the dev path.

Method: the kit pilot local engine (`tools/sim.ts` in
the kit baselines), reproduced first against e6's
published screen: official-key +87.386 SOL, 2,469
fills, 107 mints, 8-key mean +86.754, worst key
+86.028. Dev scored as the mean over 8 failed-tx keys
(official seed plus keys 11/22/33/44/55/66/77), plus
thirteen rolling 6h windows cut from the dev tape
(54,000 slots each, 27,000 step, fresh 10 SOL, only
mints created inside the window): median, q3, worst,
guardrail pass (20+ distinct round-tripped mints,
drawdown at most 50%). The shipped strategy file was
then run through the same engine as shipped: official
+87.915, 2,248 fills, 107 mints, 107 trips, drawdown
0.160, and two reruns reproduced net (+87.915197) and
fills exactly — deterministic, byte for byte.

## Diagnosis

e6 sits on the cutoff line itself. e7 (sell chunks 3,
probe time 140, reserve cap 0.45) traded dev mean for
rolling median: +86.56 dev mean against e6's +86.75,
rolling medians ahead on three of four keys. Neither
alone buys margin on both regimes. The screen asked
for a combination that clears e6 on dev mean, worst
key and official key while holding e7's rolling
medians. Two structural facts drove it: sell-chunk
count is regime-dependent (3 chunks win the fresh
window, 6 win the long tape), and the first cost tier
latching late lets proven winners absorb seed-rate
cost long after they have proven themselves.

## What shipped

Four changes inside the e6/e7 engine, nothing else:

- `tierMarks[0]` 1.4 -> 1.32: the first cost-target
  tier latches at bestMark 1.32. Past it, target
  fraction steps down to the tier ladder (0.12 of
  equity) instead of seed size, capping winner cost
  earlier and keeping compounding size in breadth.
  Plateau 1.30–1.38: dev mean 87.36–87.48 on the
  shipped stack, so 1.32 sits inside it, with the
  best worst key (86.51) and official key (87.92).
- `guardStopMult` 0.85 -> 0.9 with `guardTimeStop`
  140 (from e7): probes stop sooner when dead, keep
  their 140 slots to promote at 1.3x when alive.
  Alone on the adaptive stack it lifts dev mean from
  86.72 to 87.11 and worst key from 83.37 to 86.32.
- `reserveCapMult` 0.6 -> 0.45 (from e7): cost target
  caps at 0.45x real reserve.
- Adaptive sell chunks: 3 while equity < 30 SOL, 6 at
  or above. Rolling windows live under 30 and keep
  e7's medians exactly; the dev tape compounds past
  30 and keeps e6's 6-chunk fill quality. Fixed 3
  chunks cost 0.19 dev mean (e7); fixed 6 lose the
  rolling medians (2.15/2.61/3.04/2.65 for the
  gt140+resCap stack against e8's 3.59/2.97/3.21/2.66).

| Entry | Dev mean | Dev worst | Official | Fills/mints | Roll med k11/22/33/44 | Pass |
|---|---|---|---|---|---|---|
| e6 (board rank 10) | +86.75 | +86.03 | +87.39 | 2,469 / 107 | 2.68/2.61/2.68/2.68 | 12/11/12/12 |
| e7 (unsubmitted) | +86.56 | +85.40 | +87.37 | 1,876 / 107 | 3.55/2.62/3.14/2.66 | 12/11/12/12 |
| **e8 shipped** | **+87.43** | **+86.51** | **+87.92** | **2,248 / 107** | **3.59/2.97/3.21/2.66** | **12/11/12/12** |

e8 dev nets by key: 87.9/87.5/86.5/87.4/87.3/88.4/
86.6/87.8. No key collapses; every key is at or above
e6's corresponding screen line in mean terms, and
the worst key clears e6's worst by 0.48 SOL. Rolling
trips are 21+ in every window, keeping the one-trip
margin over the 20-trip guardrail. Harness-rejected
orders on the official key: 315 for e8 against 386
for e6 (max-order-size class rejections inherent to
the ladder hitting the 1% buy cap; fewer, not zero —
no variant screened reaches zero, including e6).

## Screened and rejected

Dev figures are 8-key means on the gt140+resCap0.45
stack unless noted; e6 base +86.75, that stack +87.00.

- **More breadth** (breadthTarget 12, waveExtra 5,
  earlyBreadth 6): dev mean +86.11 / +84.92 / +84.03.
  Breadth is already bought; more seeds dilute the
  compounding chain instead of feeding it. waveExtra 2
  and breadth 11 change nothing that matters.
- **Dead-flow exit earlier** (flowExit -3 / -3.25):
  dev mean +87.04 / +87.03 on the stack, but rolling
  window 9 drops from -1.2 to -2.6 and medians fall.
  -2.8 collapses dev to +59.36; -4 loses both. The
  -3.5 line stays.
- **Pyramid into strength** (addMaxMult 1.5, non-dip
  adds): worst key up (86.41) but dev mean down and
  rolling windows 10–11 crater (-3.0/-4.1). 1.3
  collapses dev to +59.00. Adds stay pullback-only.
- **Tier fraction up** (tierFracs[0] 0.18, mid tiers
  raised): dev mean +80.47 / +86.68. The cap is the
  point; raising it gives the profit back.
- **Early stop tighter** (earlyStopMult 0.62): rolling
  medians jump (4.25/3.43/3.81/4.16) but dev mean
  falls to +86.70 and worst key to 85.75, below e6.
  0.64 on the shipped stack: dev mean +87.31, worst
  86.50 — no gain over shipped, one more knob. Left out.
- **Sniper target 60**: dev mean +86.82 on the stack,
  98 mints, rolling unchanged. Cosmetic mint cut.
- **Guard cap 0.02, breadth fraction 0.01, add flow
  2.5, bank marks lower, skim faster**: each loses
  dev mean or a key when stacked. Single-knob winners
  from earlier screens were not stacked blindly.
