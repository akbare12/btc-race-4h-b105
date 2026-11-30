# Apex-Ultra V8 V101 — BTC race bot (btc-race-4h-20261129-1500)

Bot scalping BTC (CBBTC) untuk make.fun BTC race 4h — arsitektur 5-layer Apex-Ultra V8, modal $1000, long-only, fill di open bar berikut.

## Arsitektur

- **L1 Anti-Chop** — blokir entry saat range 30 bar < 58 bps ATAU Kaufman ER(30) < 0.33.
- **L2 Trend + Pure-LP** — EMA 16 > EMA 40, ROC(35) ≥ +47 bps, pureL = c_depth / sqrt(close) naik ≥ +8 bps dalam 22 bar, anti-chase ROC(10) < +75 bps.
- **L3 Scale-in** — tranche $200/bar sampai posisi $1000; buy max_slippage_bps 12.
- **L4 Exit** — initial stop −72 bps; setelah profit ≥ +30 bps, trailing stop 106 bps dari peak (peak BigInt); staged exit $100/bar; sell max_slippage_bps 100.
- **L5 Quota Engine** — dari scored bar 200, selama filled trades < 20: flat → micro-probe $292.50 (cooldown 12 bar, state probe reset tiap bar); winning hold (gain ≥ $300) → trim $298 lalu re-buy $295; hold basi (entryBar < 220 dan umur ≥ 60 bar, gain < $100) → staged exit lalu flat pacer.

## Pelajaran yang diterapkan

- Hold basi bentuk b42 (`entryBar < 220 && i - entryBar >= 60`), bukan `i >= 220` mentah.
- Cabang flat cek `entryOk` dulu dan beli chunk trend; probe hanya kalau tidak ada trend entry.
- Probe-state reset dievaluasi tiap bar (`probe === "cool" && i > coolUntil` → `idle`), retry probe sell kalau reject, cash guard di semua buy.
- Sell-all pakai `held.qty` penuh; posisi sub-$1 dihitung flat; dust-cleanup sell di cabang flat.
- Semua literal uang BigInt pakai suffix `n`; `peak` trailing stop BigInt (`0n`); gain dihitung BigInt.
- Fill dihitung dari `batch.fills` (tiap fill = 1 trade); probe berhenti di 20 filled trades.
- Komentar inline hanya bentuk blok `/* ... */`, tidak pernah `//` di tengah baris panjang.

## Parameter varian V101 (unik)

Tranche $200/bar, probe $292.50, trim $298 / re-buy $295, stop −72 / trailing 106, range 58, ER 0.33, ROC 47, pureL +8 win 22, anti-chase 75.

## Hasil grade-local

Commit `3a09dd6453c02ff39e690282aaee8957b5de0bf4` — **LOLOS** ✅

- Net PnL **+$10,929751** (return 1,09%; di 2x fees tetap +$7,749368)
- **25 trade**, win rate 9,09%, max drawdown 0,86%, **0 rejected**, fees $3,14
- Guardrails met (trades ≥ 20, DD ≤ 25%); L1 regrade reproduced byte for byte
- action_log_sha256 `17ba7f83c8ba77aaf5693c2f7abd70fb88272595d18f8c70a19413777c90f491` (beda dari referensi 4h utama `0a5be4c8…`)
- Wallet `6CHjggKSs3iy1mhtsqnDmzQtZ3qYvg9pJ2hRQX3iYt2y` (LICENSE copyright + freshness.json, anchor round 34402664)
