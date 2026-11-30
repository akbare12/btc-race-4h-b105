/* Apex-Ultra V8 V101 — BTC race 4h (btc-race-4h-20261129-1500), akun trial b105. L1 anti-chop, L2 trend+pure-LP, L3 scale-in $200, L4 stop -72 / trailing 106, L5 quota engine probe $292.50. */
import { runBars } from './vendor/makefun-bars.ts';
const SYM = 'CBBTC';
const MIC = 1000000n;
const TRANCHE = 200000000n;
const PROBE_AMT = 292500000n;
const TRIM_AMT = 298000000n;
const REBUY_AMT = 295000000n;
const TARGET = 1000000000n;
const EXIT_CHUNK = 100000000n;
const MIN_BUY = 100000000n;
const DUST = 1000000n;
const STOP_BPS = -72n;
const TRAIL_ARM = 30n;
const TRAIL_GIVE = 106n;
const TRIM_GAIN = 300000000n;
const STALE_GAIN = 100000000n;
let closes: bigint[] = [];
let highs: bigint[] = [];
let lows: bigint[] = [];
let pureLs: bigint[] = [];
let emaF = 0n;
let emaS = 0n;
let trades = 0;
let probe: 'idle' | 'open' | 'cool' = 'idle';
let coolUntil = -1;
let probeSellSent = false;
let exitSent = false;
let posKind = '';
let entryBar = -1;
let peak = 0n;
let trimDone = false;
let rebuyPending = false;
let rebuyAt = -1;
let rebuySent = false;
let lastDustBar = -100;
let qFac = 10000000n;
function isqrt(n: bigint): bigint { if (n < 2n) return n < 0n ? 0n : n; let x = n; let y = (x + 1n) / 2n; while (y < x) { x = y; y = (x + n / x) / 2n; } return x; }
function qtyFor(v: bigint, p: bigint): bigint { return p > 0n ? (v * qFac) / p : 0n; }
function entryOk(c: bigint): boolean {
  if (closes.length < 41 || highs.length < 30 || pureLs.length < 23 || emaF === 0n || emaS === 0n) return false;
  let hi = 0n; let lo = 0n;
  for (let k = highs.length - 30; k < highs.length; k++) { const h = highs[k] as bigint; const l = lows[k] as bigint; if (hi === 0n || h > hi) hi = h; if (lo === 0n || l < lo) lo = l; }
  if (c <= 0n || lo <= 0n) return false;
  const rangeBps = ((hi - lo) * 10000n) / c;
  let sum = 0n;
  for (let k = closes.length - 30; k < closes.length; k++) { const d = (closes[k] as bigint) - (closes[k - 1] as bigint); sum += d < 0n ? -d : d; }
  if (sum <= 0n) return false;
  const c30 = closes[closes.length - 31] as bigint;
  const dc = c - c30;
  const er = ((dc < 0n ? -dc : dc) * 10000n) / sum;
  if (rangeBps < 58n || er < 3300n) return false;
  const c35 = closes[closes.length - 36] as bigint;
  const c10 = closes[closes.length - 11] as bigint;
  const roc35 = ((c - c35) * 10000n) / c35;
  const roc10 = ((c - c10) * 10000n) / c10;
  const pNow = pureLs[pureLs.length - 1] as bigint;
  const p22 = pureLs[pureLs.length - 23] as bigint;
  if (p22 <= 0n) return false;
  const pureRise = ((pNow - p22) * 10000n) / p22;
  return emaF > emaS && roc35 >= 47n && pureRise >= 8n && roc10 < 75n;
}
await runBars({
  onHello(state) { const s = state.symbols.get(SYM); if (s) qFac = 10n ** BigInt(s.qty_scale + s.price_scale - state.hello.capital.quote_scale); },
  onBatch(state, batch) {
    const i = state.seq - state.warmupBars;
    const bar = state.latest.get(SYM);
    if (bar) {
      const c = BigInt(bar.c);
      closes.push(c); if (closes.length > 64) closes.shift();
      highs.push(BigInt(bar.h)); if (highs.length > 32) highs.shift();
      lows.push(BigInt(bar.l)); if (lows.length > 32) lows.shift();
      if (emaF === 0n) { emaF = c; emaS = c; } else { emaF = (emaF * 15n + c * 2n) / 17n; emaS = (emaS * 39n + c * 2n) / 41n; }
      const dep = state.depthAt(SYM);
      if (dep && dep.length > 0 && dep[0] > 0n && c > 0n) { pureLs.push((dep[0] * 1000000n) / isqrt(c)); if (pureLs.length > 32) pureLs.shift(); }
    }
    for (const f of batch.fills) {
      if (f.status === 'filled') trades++;
      const id = f.client_id;
      if (id.startsWith('pb')) { if (f.status === 'filled') probe = 'open'; else { probe = 'cool'; coolUntil = i + 12; } }
      else if (id.startsWith('ps')) { if (f.status === 'filled') { probe = 'cool'; coolUntil = i + 12; } probeSellSent = false; }
      else if (id.startsWith('rb')) { if (f.status === 'filled') rebuySent = false; else { rebuyPending = true; rebuyAt = i + 1; rebuySent = false; } }
      else if (id.startsWith('xs')) { exitSent = false; }
    }
    if (state.warmingUp) return [];
    const c = state.close(SYM);
    if (c === null) return [];
    if (probe === 'cool' && i > coolUntil) probe = 'idle';
    const held = state.positions.get(SYM);
    const qty = held ? held.qty : 0n;
    const val = qty > 0n ? state.value(SYM, qty) : 0n;
    const holding = qty > 0n && val >= DUST;
    if (probe === 'open' && !holding) { probe = 'cool'; coolUntil = i + 12; probeSellSent = false; }
    if (holding && held) {
      const cost = held.cost;
      const gainBps = cost > 0n ? ((val - cost) * 10000n) / cost : 0n;
      const gainUsd = val - cost;
      if (posKind === 'trend' && gainBps > peak) peak = gainBps;
      if (posKind === 'trend' && !exitSent && gainBps <= STOP_BPS) { exitSent = true; return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: 'xs' + i }]; }
      if (posKind === 'trend' && !exitSent && peak >= TRAIL_ARM && gainBps <= peak - TRAIL_GIVE) { exitSent = true; return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: 'xs' + i }]; }
      if (posKind === 'trend' && entryBar >= 0 && entryBar < 220 && i - entryBar >= 60 && gainUsd < STALE_GAIN) { if (val <= 150000000n) return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: 'xe' + i }]; const q = qtyFor(EXIT_CHUNK, c); if (q > 0n && q < qty) return [{ side: 'sell', symbol: SYM, qty: q, max_slippage_bps: 100, client_id: 'xe' + i }]; return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: 'xe' + i }]; }
      if (posKind === 'trend' && !trimDone && gainUsd >= TRIM_GAIN) { trimDone = true; rebuyPending = true; rebuyAt = i + 1; const q = qtyFor(TRIM_AMT, c); if (q > 0n && q < qty) return [{ side: 'sell', symbol: SYM, qty: q, max_slippage_bps: 100, client_id: 'tr' + i }]; if (q >= qty) return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: 'tr' + i }]; return []; }
      if (posKind === 'probe' && !probeSellSent) { probeSellSent = true; return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: 'ps' + i }]; }
      if (rebuyPending && i >= rebuyAt && !rebuySent && state.cash >= REBUY_AMT) { rebuyPending = false; rebuySent = true; return [{ side: 'buy', symbol: SYM, notional_quote_units: REBUY_AMT, max_slippage_bps: 12, client_id: 'rb' + i }]; }
      if (posKind === 'trend' && entryOk(c) && val < TARGET) { let chunk = TARGET - val; if (chunk > TRANCHE) chunk = TRANCHE; const room = state.weightRoom(SYM); if (chunk > room) chunk = room; if (chunk >= MIN_BUY && state.cash >= chunk) return [{ side: 'buy', symbol: SYM, notional_quote_units: chunk, max_slippage_bps: 12, client_id: 'tb' + i }]; }
      return [];
    }
    posKind = ''; peak = 0n; trimDone = false; entryBar = -1; exitSent = false; rebuyPending = false; rebuySent = false;
    if (qty > 0n && val < DUST && i - lastDustBar >= 12) { lastDustBar = i; return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: 'dc' + i }]; }
    if (i >= 40 && entryOk(c) && state.cash >= TRANCHE) { let chunk = TRANCHE; const room = state.weightRoom(SYM); if (chunk > room) chunk = room; if (chunk >= MIN_BUY) { entryBar = i; posKind = 'trend'; return [{ side: 'buy', symbol: SYM, notional_quote_units: chunk, max_slippage_bps: 12, client_id: 'tb' + i }]; } }
    if (i >= 200 && trades < 20 && probe === 'idle' && state.cash >= PROBE_AMT) { posKind = 'probe'; return [{ side: 'buy', symbol: SYM, notional_quote_units: PROBE_AMT, max_slippage_bps: 12, client_id: 'pb' + i }]; }
    return [];
  },
});
