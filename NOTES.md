# PumpDec16 e8imp — satu perubahan

## Scoring (RULES.txt / competition.yaml kit)
- Tipe: house template `pumpfun-replay` (`pumpfun-forward-6h`), rank by
  `net_pnl` (SOL), higher better. Dev board = frozen dev window; final =
  6h window sesudah deadline. Modal paper 10 SOL, maks 5 posisi terbuka,
  buy maks 1% real reserve per batch, latency 2 slot.
- Guardrail: round trip >=0,01 SOL di >=20 coin, max drawdown <=50%;
  gagal guardrail rank di bawah semua yang lolos. Prize hanya net_pnl > 0.
- 3 penentu skor terbesar: (1) ukuran posisi saat winner jalan
  (compounding cost target vs equity/reserve), (2) berapa lama modal
  ter-deploy di posisi yang hidup (coverage), bukan duduk di cash/probe
  kecil, (3) kualitas exit (bank/skim/trail) lawan fee+slippage per fill.

## Angka board (server, dari parent)
- Kita rank 11: +85,508 SOL, fills 2.588, mints 108, coverage 0,342.
- Cutoff rank 10: +90,130 SOL, fills 907, coverage 0,922. Gap -4,622 SOL.
- Leader: +426,727 SOL, fills 10.848, mints 141, coverage 0,528.
- Target: jauh di atas +90,130 (cutoff naik dekat deadline 13:50 WIB).
  Pola kita: fills banyak tapi coverage rendah — modal sering tidak
  ter-deploy penuh di winner; cutoff coverage 0,922 dengan fills sedikit,
  leader fills 4x kita dengan mints lebih banyak. Sumber gap yang
  diserang: adds ke winner yang sudah terbukti masih digerbang flow
  decayed >= 2 SOL, jadi cost target tier tidak pernah terisi cepat
  selagi leg hidup; posisi winner kekecilan terhadap equity.

## Satu variabel diubah
Ladder pyramid winner dibuat benar-benar terisi. Sekarang tierFracs
[0,12, 0,35, 0,9, 1,8] membuat cost target winner tier pertama jatuh di
bawah cost seed (0,36x equity early), jadi winner terbukti justru tidak
pernah di-add dan modal menganggur (coverage 0,342). Diubah jadi
[0,45, 0,9, 1,8, 3,2] dan winner terbukti (bestMark >= 1,32) boleh add
menuju target itu tanpa gerbang flow >= 2 SOL. Syarat lain tetap: harga
<=1,4x avg cost, >=0,7x peak, target cap 0,45x reserve, cash reserve,
brake drawdown. Entry baru, exit, bank, skim, ukuran seed tidak diubah.
