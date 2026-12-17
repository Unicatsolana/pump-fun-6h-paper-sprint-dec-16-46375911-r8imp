// Pump.fun 6H Paper Sprint (Dec 16), entry e8.
//
// Wiring only. Every trading decision lives in
// strategy.ts; this file hands that strategy, with its
// shipped parameter table, to the kit SDK shim in
// vendor/makefun-bot.ts and does nothing else.
//
// Board state this entry answers (server board,
// 2026-12-17 ~08:15Z): our e6 at rank 10, exactly the
// paid-10 cutoff, +85.508 SOL net_pnl. e8 buys margin
// above that line: first cost-target tier latches at
// bestMark 1.32 instead of 1.4 (winner cap earlier,
// size stays in breadth across many mints), guardrail
// probes stop at 0.9x cost with 140 slots to promote,
// cost targets cap at 0.45x real reserve, and sell
// chunks adapt to equity (3 under 30 SOL, 6 above).
// Local sim only, not board evidence: dev 8-key mean
// +87.43 SOL (worst key +86.51, official key +87.92)
// on 2,248 fills over 107 mints, against e6's +86.75 /
// +86.03 / +87.39 on 2,469 fills; rolling 6h medians
// 3.59/2.97/3.21/2.66 across fail keys 11/22/33/44
// against e6's 2.68/2.61/2.68/2.68, guardrail pass
// 12/11/12/12 of 13 for both. TEST_RESULTS.md has the
// screen; AUDIT.md has the cutoff audit.
//
// Harness terms: 10 SOL paper capital, at most 5 open
// positions, buys capped at 1% of a coin's real reserve
// per batch, 2-slot fill latency, guardrails of 20
// round-tripped coins and max drawdown at most 50%. No
// clock, environment, randomness or network reads
// anywhere in the entry.

import { runBot } from './vendor/makefun-bot.ts';
import { createStrategy, DEFAULT_PARAMS } from './strategy.ts';

await runBot({ onBatch: createStrategy(DEFAULT_PARAMS) });
