// Pump.fun 6H Paper Sprint (Dec 16), entry e8.
//
// Board this answers (server board, 2026-12-17 ~08:15Z):
// our e6 sits at rank 10, exactly the paid-10 cutoff, at
// +85.508 SOL net_pnl. Rank 10 is fragile; e8 exists to
// buy margin above it, not to differ for its own sake.
// Submission rule is Force_Last, so e8 replaces e6 (and
// the unsubmitted e7 never goes live if e8 ships).
//
// What changes against e6, and why each piece is there:
//
//   - Winner cap earlier (ladder/pyramid technique from
//     the top of the board, re-derived here): the first
//     cost-target tier latches at bestMark 1.32 instead of
//     1.4. Past that mark the target fraction steps down
//     to the tier ladder instead of staying at seed size,
//     so a proven winner stops absorbing fresh cost at
//     seed rate and the compounding chain keeps its size
//     in breadth across many mints. Screened plateau:
//     tier0 1.30-1.38 all land within 0.12 SOL dev mean.
//   - Guardrail probes stop at 0.9x cost instead of 0.85x
//     and get 140 slots (e7) instead of 90 (e6) to reach
//     the 1.3x promotion mark: dead probes recycle their
//     slot sooner, live ones still promote into the seed
//     ladder. Breadth is the compounding engine; probe
//     slots are how breadth is bought cheaply.
//   - Cost target caps at 0.45x real reserve (e7), not
//     0.6x (e6): size compounds into early winners without
//     growing so large against a coin's own reserve that
//     the exit fights the curve.
//   - Sell chunks adapt to equity: 3 chunks while equity
//     is under 30 SOL, 6 above it. A fresh 6h final lives
//     almost entirely under 30, where 3-chunk exits were
//     the rolling-window winner in e7's screen; on the
//     long dev tape, where equity compounds far past 30,
//     6-chunk exits keep the fill quality e6 had. One
//     rule, both regimes, no regime switch to tune.
//
// Inherited unchanged: four lanes (momentum pullback with
// cooldown re-entry, seed ladder, guardrail probes,
// equity-gated sniper), adds only into pullbacks with
// live flow (price at most 1.4x average cost, at least
// 0.7x peak, decayed flow at least 2 SOL), dead-flow
// exit at -3.5 SOL flow under 85% of peak, bank rungs
// and skim on proven marks, guardrail target 21 round
// trips (one over the 20-trip guardrail).
//
// Local sim only, not board evidence: dev 8-key mean
// +87.43 SOL, worst key +86.51, official key +87.92, on
// 2,248 fills over 107 mints, against e6's +86.75 /
// +86.03 / +87.39 on 2,469 fills and e7's +86.56 /
// +85.40 / +87.37 on 1,876. Rolling 6h medians across
// fail keys 11/22/33/44: 3.59/2.97/3.21/2.66 against
// e6's 2.68/2.61/2.68/2.68, guardrail pass 12/11/12/12
// of 13 for both. TEST_RESULTS.md has the full screen,
// including the harder breadth cuts and dead-flow exits
// rejected for losing dev net or rolling median.
//
// Harness terms: 10 SOL paper capital, at most 5 open
// positions, buys capped at 1% of a coin's real reserve
// per batch, 2-slot fill latency, guardrails of 20
// round-tripped coins and max drawdown at most 50%.
// Decisions read batch slots and events only: no clock,
// environment, randomness or network, so two executions
// replay byte for byte.

import type { Batch, BotState, OrderInput } from './vendor/makefun-bot.ts';

// Every tunable in one table. The shipped values are the
// e8 values; main.ts passes this table through untouched.
export interface Params {
  momReserveMin: number; momReserveMax: number;
  momTrades: number; momBuyers: number; momBuyShare: number;
  momFlow: number; flowHalfLife: number; momMaxAge: number;
  dipLow: number; dipHigh: number; ret200Min: number;
  maxPositions: number; reentryWait: number; winnerWait: number;
  seedFrac: number; seedFloor: number;
  tierMarks: number[]; tierFracs: number[];
  addMaxMult: number; addFlowMin: number; addDipFloor: number;
  cashReserveFrac: number; reserveCapMult: number;
  convictionK: number; convCap: number; convFloor: number;
  bankMarks: number[]; bankFrac: number;
  skimPct: number; skimArmMult: number; skimFrac: number; skimEvery: number;
  stopMult: number; trailArmMult: number; trailDrop: number;
  reserveExit: number; flowExit: number; staleSlots: number;
  timeStop: number; timeStopMult: number; dustExitSkip: number;
  breadthTarget: number; breadthFrac: number; breadthFlow: number;
  breadthTrades: number; breadthBuyers: number;
  breadthReserveMin: number; breadthReserveMax: number; breadthAge: number;
  waveExtra: number; waveEquity: number;
  guardTarget: number; guardCapFrac: number; guardTimeStop: number;
  guardStopMult: number; guardBankMult: number; guardSlots: number;
  guardReserveMin: number; guardTrades: number; guardBuyers: number;
  guardFlow: number; guardPromoteMult: number;
  snipTarget: number; snipCapFrac: number; snipReserveMin: number;
  snipReserveMax: number; snipTrades: number; snipBuyers: number;
  snipFlow: number; snipBankMult: number; snipStopMult: number;
  snipTimeStop: number; snipPromoteMult: number; snipAge: number;
  snipEquityMin: number; snipMaxCommitted: number;
  brakeDd1: number; brakeF1: number; brakeDd2: number; brakeF2: number;
  regimeEquity: number; regimeSlots: number; earlyBreadthTarget: number;
  earlyStopMult: number; earlySeedFrac: number; earlyAddVelMin: number;
  minBuyAmt: number; sellCapFrac: number; sellChunks: number;
  sellChunksLate: number; chunkEquity: number;
}

export const DEFAULT_PARAMS: Params = {
  momReserveMin: 4, momReserveMax: 60,
  momTrades: 15, momBuyers: 10, momBuyShare: 0.5,
  momFlow: 0.8, flowHalfLife: 250, momMaxAge: 3000,
  dipLow: 0.85, dipHigh: 0.92, ret200Min: 1.2,
  maxPositions: 5, reentryWait: 400, winnerWait: 400,
  seedFrac: 0.25, seedFloor: 2.4,
  tierMarks: [1.32, 2.0, 3.0, 4.5], tierFracs: [0.12, 0.35, 0.9, 1.8],
  addMaxMult: 1.4, addFlowMin: 2, addDipFloor: 0.7,
  cashReserveFrac: 0.03, reserveCapMult: 0.45,
  convictionK: 0.3, convCap: 1.3, convFloor: 0.7,
  bankMarks: [1.5, 2, 3, 5, 8], bankFrac: 0.4,
  skimPct: 0.1, skimArmMult: 1.8, skimFrac: 0.2, skimEvery: 4,
  stopMult: 0.62, trailArmMult: 1.8, trailDrop: 0.25,
  reserveExit: 1.2, flowExit: -3.5, staleSlots: 3000,
  timeStop: 800, timeStopMult: 1.05, dustExitSkip: 0.005,
  breadthTarget: 10, breadthFrac: 0.005, breadthFlow: 2.5,
  breadthTrades: 15, breadthBuyers: 10,
  breadthReserveMin: 4, breadthReserveMax: 60, breadthAge: 3000,
  waveExtra: 0, waveEquity: 30,
  guardTarget: 21, guardCapFrac: 0.03, guardTimeStop: 140,
  guardStopMult: 0.9, guardBankMult: 1.06, guardSlots: 3,
  guardReserveMin: 4, guardTrades: 15, guardBuyers: 10,
  guardFlow: 1, guardPromoteMult: 1.3,
  snipTarget: 120, snipCapFrac: 0.01, snipReserveMin: 0.5,
  snipReserveMax: 6, snipTrades: 3, snipBuyers: 3,
  snipFlow: 0.2, snipBankMult: 1.08, snipStopMult: 0.7,
  snipTimeStop: 120, snipPromoteMult: 1.8, snipAge: 600,
  snipEquityMin: 60, snipMaxCommitted: 5,
  brakeDd1: 0.2, brakeF1: 0.4, brakeDd2: 0.32, brakeF2: 0.2,
  regimeEquity: 21, regimeSlots: 33585, earlyBreadthTarget: 5,
  earlyStopMult: 0.66, earlySeedFrac: 0.36, earlyAddVelMin: -0.2,
  minBuyAmt: 0.03, sellCapFrac: 0.92, sellChunks: 3,
  sellChunksLate: 6, chunkEquity: 30,
};

const LAMPORTS = 1e9;
const LONG_AGO = -1e9;

// Lane ids: 1 momentum, 2 seed, 3 guardrail probe, 4 sniper.
// One Track per mint ever seen; it carries everything the
// gates need so a decision never looks past the current
// batch. Flow is signed SOL with exponential decay, price
// history is kept only for the 200-slot return lookback.
interface Track {
  bornSlot: number;
  launchPx: number;
  trades: number;
  buys: number;
  buyers: Set<string>;
  flowSol: number;
  flowSlot: number;
  peakPx: number;
  lastTradeSlot: number;
  enteredSlot: number;
  lastBuySlot: number;
  lastSkimSlot: number;
  exitedSlot: number;
  heldBefore: boolean;
  lane: number;
  bestMark: number;
  banked: Set<number>;
  conviction: number;
  history: { slot: number; price: number }[];
  historyStart: number;
}

function newTrack(slot: number): Track {
  return {
    bornSlot: slot, launchPx: 0, trades: 0, buys: 0,
    buyers: new Set(), flowSol: 0, flowSlot: slot, peakPx: 0,
    lastTradeSlot: slot, enteredSlot: -1, lastBuySlot: LONG_AGO,
    lastSkimSlot: LONG_AGO, exitedSlot: LONG_AGO,
    heldBefore: false, lane: 0, bestMark: 0,
    banked: new Set(), conviction: 1, history: [], historyStart: 0,
  };
}

// Return over the last `horizon` slots, from the newest
// recorded price at or before the target slot. -9 means
// the mint has no price that old yet.
function lookback(t: Track, slot: number, horizon: number, price: number): number {
  const target = slot - horizon;
  let lo = t.historyStart;
  let hi = t.history.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (t.history[mid]!.slot <= target) { found = mid; lo = mid + 1; }
    else hi = mid - 1;
  }
  if (found < 0) return -9;
  const base = t.history[found]!.price;
  return base > 0 ? price / base - 1 : -9;
}

export function createStrategy(p: Params) {
  const tracks = new Map<string, Track>();
  const roundTripped = new Set<string>();
  const guardTripped = new Set<string>();
  const snipTripped = new Set<string>();
  let peakEquity = 10;
  let firstSlot = -1;

  const trackOf = (mint: string, slot: number): Track => {
    let t = tracks.get(mint);
    if (!t) { t = newTrack(slot); tracks.set(mint, t); }
    return t;
  };

  return (state: BotState, batch: Batch): OrderInput[] => {
    const slot = batch.slot;
    if (firstSlot < 0) firstSlot = slot;
    const orders: OrderInput[] = [];
    const txFee = Number(state.txFeeLamports()) / LAMPORTS;

    // Fold this batch's events into the per-mint tracks.
    const tradedNow: string[] = [];
    for (const e of batch.events) {
      const t = trackOf(e.mint, slot);
      if (e.event === 'CreateEvent') {
        t.bornSlot = slot;
        const vt = Number(BigInt(e.virtual_token_reserves));
        t.launchPx = vt > 0 ? Number(BigInt(e.virtual_quote_reserves)) / vt : 0;
        continue;
      }
      if (e.event !== 'TradeEvent') continue;
      tradedNow.push(e.mint);
      const amt = Number(BigInt(e.quote_amount)) / LAMPORTS;
      const decay = Math.pow(0.5, (slot - t.flowSlot) / p.flowHalfLife);
      t.flowSol = t.flowSol * decay + (e.is_buy ? amt : -amt);
      t.flowSlot = slot;
      t.trades += 1;
      if (e.is_buy) { t.buys += 1; t.buyers.add(e.user); }
      t.lastTradeSlot = slot;
      const vt = Number(BigInt(e.virtual_token_reserves));
      const px = vt > 0 ? Number(BigInt(e.virtual_quote_reserves)) / vt : 0;
      if (px > t.peakPx) t.peakPx = px;
      t.history.push({ slot, price: px });
      while (t.historyStart < t.history.length &&
             t.history[t.historyStart]!.slot < slot - 400) {
        t.historyStart += 1;
      }
      if (t.historyStart > 512) {
        t.history.splice(0, t.historyStart);
        t.historyStart = 0;
      }
    }
    // A filled sell that leaves no position closes a round
    // trip; the lane it came from decides which quota it
    // counts against.
    for (const f of batch.fills) {
      if (f.side === 'sell' && f.status === 'filled' && !state.positions.has(f.mint)) {
        roundTripped.add(f.mint);
        const lane = tracks.get(f.mint)?.lane;
        if (lane === 3) guardTripped.add(f.mint);
        if (lane === 4) snipTripped.add(f.mint);
      }
    }

    const priceOf = (mint: string): number => {
      const c = state.curves.get(mint);
      if (!c || c.virtual_token_reserves === 0n) return 0;
      return Number(c.virtual_quote_reserves) / Number(c.virtual_token_reserves);
    };
    const reserveOf = (mint: string): number => {
      const c = state.curves.get(mint);
      return c ? Number(c.real_quote_reserves) / LAMPORTS : 0;
    };
    // What selling `tokens` would return right now, fees
    // approximated at 1.25% all-in.
    const sellQuote = (mint: string, tokens: bigint): number => {
      const c = state.curves.get(mint);
      if (!c) return 0;
      const vq = Number(c.virtual_quote_reserves) / LAMPORTS;
      const vt = Number(c.virtual_token_reserves);
      const n = Number(tokens);
      if (vt <= 0 || n <= 0) return 0;
      return ((n * vq) / (vt + n)) * 0.9875;
    };
    // Largest token amount whose sale stays under the
    // reserve cap, so one order never drains the curve.
    const sellable = (mint: string, tokens: bigint): bigint => {
      const c = state.curves.get(mint);
      if (!c) return tokens;
      const vq = Number(c.virtual_quote_reserves) / LAMPORTS;
      const vt = Number(c.virtual_token_reserves);
      const capQ = p.sellCapFrac * (Number(c.real_quote_reserves) / LAMPORTS);
      if (vq <= capQ) return tokens;
      const tMax = (capQ * vt) / (vq - capQ);
      return tMax >= Number(tokens) ? tokens : BigInt(Math.max(0, Math.floor(tMax)));
    };
    const flowNow = (t: Track): number =>
      t.flowSol * Math.pow(0.5, (slot - t.flowSlot) / p.flowHalfLife);

    // Equity marks every position at its sell quote. The
    // drawdown brake shrinks new size after a fall from
    // peak; the early regime (small equity, or the first
    // ~9h of slots) seeds wider and stops tighter, which
    // is the whole of a fresh 6h final.
    let equity = Number(state.cash) / LAMPORTS;
    for (const [mint, h] of state.positions) equity += sellQuote(mint, h.token_amount);
    if (equity > peakEquity) peakEquity = equity;
    const dd = peakEquity > 0 ? 1 - equity / peakEquity : 0;
    const brake = dd > p.brakeDd2 ? p.brakeF2 : dd > p.brakeDd1 ? p.brakeF1 : 1;
    const early = equity < p.regimeEquity || slot - firstSlot <= p.regimeSlots;
    const breadthGoal = early ? p.earlyBreadthTarget : p.breadthTarget;
    const stopMult = early ? p.earlyStopMult : p.stopMult;
    const seedFrac = early ? p.earlySeedFrac : p.seedFrac;

    let free = Number(state.freeCashLamports()) / LAMPORTS;
    const pendingBuy = new Map<string, number>();
    const pendingSell = new Set<string>();
    for (const pend of state.pending.values()) {
      if (pend.order.side === 'buy') {
        pendingBuy.set(
          pend.order.mint,
          (pendingBuy.get(pend.order.mint) ?? 0) +
            Number(BigInt(pend.order.quote_lamports)) / LAMPORTS,
        );
      } else pendingSell.add(pend.order.mint);
    }
    const committed = new Set<string>([...state.positions.keys(), ...pendingBuy.keys()]);

    // Sell in a few equal chunks, stepping into the curve
    // instead of crossing it in one order. Chunk count
    // adapts to equity: 3 while equity is small (the fresh
    // 6h regime, where larger fills screened better on
    // rolling windows), 6 once equity compounds past the
    // threshold (the long-tape regime e6 was tuned in).
    const queueSell = (mint: string, tokens: bigint): boolean => {
      if (tokens <= 0n || orders.length >= 16) return false;
      const n = sellable(mint, tokens);
      if (n <= 0n) return false;
      const wantChunks = equity >= p.chunkEquity ? p.sellChunksLate : p.sellChunks;
      const chunks = Math.max(1, Math.min(wantChunks, 16 - orders.length));
      let left = n;
      for (let i = 0; i < chunks && left > 0n; i++) {
        const part = i === chunks - 1 ? left : n / BigInt(chunks);
        if (part <= 0n) break;
        orders.push({ side: 'sell', mint, token_amount: part, max_slippage_bps: 10_000 });
        left -= part;
      }
      pendingSell.add(mint);
      return true;
    };

    const queueBuy = (mint: string, wantSol: number, lane = 0): boolean => {
      if (orders.length >= 16) return false;
      const cap = Number(state.maxBuyLamports(mint)) / LAMPORTS;
      const amt = Math.min(wantSol, cap, free - txFee);
      if (amt < p.minBuyAmt) return false;
      orders.push({
        side: 'buy', mint,
        quote_lamports: BigInt(Math.floor(amt * LAMPORTS)),
        max_slippage_bps: 10_000,
      });
      free -= amt + txFee;
      const t = trackOf(mint, slot);
      t.lastBuySlot = slot;
      if (!committed.has(mint)) {
        // Conviction is read off entry flow once, then
        // latched: strong flow at entry sizes the whole
        // ladder up, weak flow sizes it down.
        const fl = flowNow(t);
        t.conviction = Math.max(p.convFloor,
          Math.min(p.convCap, 1 + p.convictionK * (fl / 8 - 1)));
        t.enteredSlot = slot;
        t.bestMark = 0;
        t.banked.clear();
        if (lane !== 0) t.lane = lane;
      }
      t.heldBefore = true;
      committed.add(mint);
      return true;
    };

    // Manage open positions first: exits, banks, skims,
    // then adds toward the cost target.
    for (const [mint, h] of state.positions) {
      const t = trackOf(mint, slot);
      const c = state.curves.get(mint);
      if (!c || c.complete) continue;
      const price = priceOf(mint);
      const cost = Number(h.cost_lamports) / LAMPORTS;
      const mark = sellQuote(mint, h.token_amount);
      const markMult = cost > 0 ? mark / cost : 0;
      if (markMult > t.bestMark) t.bestMark = markMult;
      const avgPx = h.token_amount > 0n ? (cost * LAMPORTS) / Number(h.token_amount) : 0;
      const reserve = reserveOf(mint);
      const flow = flowNow(t);

      // A probe that proves itself joins the seed ladder,
      // so its cost target compounds while the leg is live
      // instead of banking small at the probe exit.
      if (t.lane === 3 && markMult >= p.guardPromoteMult) t.lane = 2;
      if (t.lane === 4 && markMult >= p.snipPromoteMult) t.lane = 2;

      const trailHit =
        t.bestMark >= p.trailArmMult &&
        t.peakPx > 0 &&
        price <= t.peakPx * (1 - p.trailDrop);
      const probeExit =
        (t.lane === 3 &&
          (markMult >= p.guardBankMult ||
            mark <= cost * p.guardStopMult ||
            (t.enteredSlot > 0 && slot - t.enteredSlot > p.guardTimeStop))) ||
        (t.lane === 4 &&
          (markMult >= p.snipBankMult ||
            mark <= cost * p.snipStopMult ||
            (t.enteredSlot > 0 && slot - t.enteredSlot > p.snipTimeStop)));
      const shouldExit =
        probeExit ||
        mark <= cost * stopMult ||
        trailHit ||
        reserve < p.reserveExit ||
        (flow < p.flowExit && price < t.peakPx * 0.85) ||
        slot - t.lastTradeSlot > p.staleSlots ||
        (t.enteredSlot > 0 &&
          slot - t.enteredSlot > p.timeStop &&
          mark < cost * p.timeStopMult);
      if (shouldExit) {
        if (!pendingSell.has(mint) && reserve >= p.dustExitSkip &&
            queueSell(mint, h.token_amount)) {
          t.exitedSlot = slot;
          t.enteredSlot = -1;
        }
        continue;
      }

      if (!pendingSell.has(mint)) {
        let bankedNow = false;
        for (let i = 0; i < p.bankMarks.length; i++) {
          if (markMult >= p.bankMarks[i]! && !t.banked.has(i)) {
            const n = BigInt(Math.floor(Number(h.token_amount) * p.bankFrac));
            if (n > 0n && queueSell(mint, n)) {
              t.banked.add(i);
              t.lastSkimSlot = slot;
              bankedNow = true;
            }
            break;
          }
        }
        if (!bankedNow && markMult >= p.skimArmMult &&
            mark >= cost * (1 + p.skimPct) &&
            slot - t.lastSkimSlot >= p.skimEvery) {
          const n = BigInt(Math.floor(Number(h.token_amount) * p.skimFrac));
          if (n > 0n && sellQuote(mint, n) > 0.02 && queueSell(mint, n)) {
            t.lastSkimSlot = slot;
          }
        }
      }

      // Cost target: an equity fraction latched on the best
      // mark so far, conviction-scaled while equity is
      // small, capped against the coin's real reserve so
      // the exit stays sellable. Probes stay small until
      // they promote.
      let targetFrac = seedFrac;
      for (let i = 0; i < p.tierMarks.length; i++) {
        if (t.bestMark >= p.tierMarks[i]!) targetFrac = p.tierFracs[i]!;
      }
      let target = Math.max(p.seedFloor, targetFrac * brake * equity);
      const fade = Math.max(0, Math.min(1, (30 - equity) / 15));
      target *= 1 + (t.conviction - 1) * fade;
      if (t.lane === 3) target = Math.min(target, Math.max(0.05, p.guardCapFrac * equity));
      if (t.lane === 4) target = Math.min(target, Math.max(0.03, p.snipCapFrac * equity));
      target = Math.min(target, p.reserveCapMult * reserve);
      const inFlight = pendingBuy.get(mint) ?? 0;
      // Adds average into pullbacks with live flow only:
      // price at most addMaxMult times average cost, at
      // least addDipFloor of peak, decayed flow at
      // addFlowMin. Buying strength into crowded reserves
      // screened as giving the runner's profit back.
      if (
        cost + inFlight < target &&
        slot - t.lastBuySlot >= 1 &&
        flow >= p.addFlowMin &&
        (!early || lookback(t, slot, 50, price) >= p.earlyAddVelMin) &&
        (avgPx === 0 || price <= avgPx * p.addMaxMult) &&
        (t.peakPx === 0 || price >= t.peakPx * p.addDipFloor) &&
        free > equity * p.cashReserveFrac
      ) {
        queueBuy(mint, target - cost - inFlight);
      }
    }

    // New entries from mints that traded this batch. Lanes
    // are tried in order and scored inside their band, so
    // the best candidate in the batch wins a slot instead
    // of whichever mint traded first. Re-entry is momentum
    // only, after a cooldown; seed, guardrail and sniper
    // lanes never re-enter a mint already held.
    const seen = new Set<string>();
    const candidates: { mint: string; score: number; lane: number }[] = [];
    let committedMain = 0;
    for (const mint of committed) {
      if ((tracks.get(mint)?.lane ?? 0) < 3) committedMain++;
    }
    const quality = (flow: number, reserve: number): number =>
      Math.min(0.4, Math.max(0, flow) / 40 + reserve / 400);
    const seedTrips = roundTripped.size - guardTripped.size - snipTripped.size;
    for (const mint of tradedNow) {
      if (seen.has(mint) || committed.has(mint)) continue;
      seen.add(mint);
      const t = tracks.get(mint)!;
      const c = state.curves.get(mint);
      if (!c || c.complete) continue;
      const reserve = reserveOf(mint);
      const price = priceOf(mint);
      const flow = flowNow(t);
      const ret200 = lookback(t, slot, 200, price);
      const momentum =
        reserve >= p.momReserveMin && reserve <= p.momReserveMax &&
        t.trades >= p.momTrades &&
        t.buyers.size >= p.momBuyers &&
        t.trades > 0 && t.buys / t.trades >= p.momBuyShare &&
        flow >= p.momFlow &&
        slot - t.bornSlot <= p.momMaxAge &&
        (t.launchPx === 0 || price >= t.launchPx) &&
        (t.peakPx === 0 ||
          (price <= t.peakPx * p.dipHigh && price >= t.peakPx * p.dipLow)) &&
        ret200 >= p.ret200Min &&
        slot - t.exitedSlot > (t.bestMark >= p.trailArmMult ? p.winnerWait : p.reentryWait);
      if (momentum) {
        candidates.push({ mint, score: flow * Math.sqrt(reserve), lane: 1 });
      } else if (
        seedTrips + committedMain <
          breadthGoal + (equity >= p.waveEquity ? p.waveExtra : 0) &&
        !t.heldBefore &&
        reserve >= p.breadthReserveMin && reserve <= p.breadthReserveMax &&
        t.trades >= p.breadthTrades &&
        t.buyers.size >= p.breadthBuyers &&
        flow >= p.breadthFlow &&
        slot - t.bornSlot <= p.breadthAge
      ) {
        candidates.push({ mint, score: -0.9 + quality(flow, reserve), lane: 2 });
      } else if (
        roundTripped.size + committed.size < p.guardTarget &&
        committed.size < p.guardSlots &&
        !t.heldBefore &&
        reserve >= p.guardReserveMin && reserve <= p.breadthReserveMax &&
        t.trades >= p.guardTrades &&
        t.buyers.size >= p.guardBuyers &&
        flow >= p.guardFlow &&
        slot - t.bornSlot <= p.breadthAge
      ) {
        candidates.push({ mint, score: -2 + quality(flow, reserve), lane: 3 });
      } else if (
        snipTripped.size + committed.size < p.snipTarget &&
        equity >= p.snipEquityMin &&
        committed.size < p.snipMaxCommitted &&
        !t.heldBefore &&
        reserve >= p.snipReserveMin && reserve <= p.snipReserveMax &&
        t.trades >= p.snipTrades &&
        t.buyers.size >= p.snipBuyers &&
        flow >= p.snipFlow &&
        slot - t.bornSlot <= p.snipAge
      ) {
        candidates.push({ mint, score: -3 + quality(flow, reserve), lane: 4 });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    for (const cand of candidates) {
      if (committed.size >= p.maxPositions) break;
      if (free <= equity * p.cashReserveFrac) break;
      const want =
        cand.lane === 4 ? Math.max(0.03, p.snipCapFrac * equity)
        : cand.lane === 3 ? Math.max(0.05, p.guardCapFrac * equity)
        : cand.lane === 2 ? Math.max(0.05, p.breadthFrac * equity)
        : Math.max(p.seedFloor, seedFrac * brake * equity);
      queueBuy(cand.mint, want, cand.lane);
    }

    return orders;
  };
}
