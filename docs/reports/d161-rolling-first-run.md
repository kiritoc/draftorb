# D-161 rolling evaluation — first real-data run

- Date: 2026-12-11
- Git commit: `e1f6cb2` (branch `feat/d161-rolling-harness`)
- Command: `pnpm etl backtest rolling --resamples=1000` (window 3, default cap 8,000 matches per patch, `--user-rank=DIAMOND`)
- Machine: macOS (arm64), Node via tsx
- Report: `data/public/backtest-rolling.json` (gitignored)

## Patches

| Patch | Matches available | Matches evaluated |  Picks | Seconds |
| ----- | ----------------: | ----------------: | -----: | ------: |
| 16.21 |            12,884 |             8,000 | 48,000 |   100.3 |
| 16.22 |            34,905 |             8,000 | 48,000 |   535.9 |
| 16.23 |           106,392 |             8,000 | 48,000 | 1,204.6 |

Open (newest) patch, never evaluated: 16.24.

## Cost

- Wall time: 1,843 s (~30.7 min); per-patch time grows with the training window (16.23 trains on ~152k matches).
- Peak memory (RSS): 3,158,392,832 bytes (~2.94 GiB). No heap flag needed.
- Sample cap: 8,000 kept. The window run is under the ~60 min target and the size rule passes with margin (24,000 matches per role vs the 5,000 minimum). Runtime is dominated by the training-window size, not the evaluated sample, so the cap mainly bounds pick evaluation; as patches accumulate the per-patch cost will keep growing even at a fixed cap.

## Sizes (item 7)

| Role    | Matches | Points | Kish effective points |
| ------- | ------: | -----: | --------------------: |
| SUPPORT |  24,000 | 48,000 |              41,194.0 |
| TOP     |  24,000 | 48,000 |              41,194.0 |
| JUNGLE  |  24,000 | 48,000 |              41,194.0 |

`sizeRulePassed: true`.

Masking check (`hiddenEnemies`, weighted points per hidden-enemy count 0-5):
15,779.1 / 15,731.7 / 15,640.6 / 15,896.6 / 15,710.3 / 15,697.9 — roughly uniform.

## Predictions per variant (whole window, rank-weighted)

| Variant       | Log-loss |   Brier | Calib. slope | Calib. intercept | Scored share | Agreement top-5 |
| ------------- | -------: | ------: | -----------: | ---------------: | -----------: | --------------: |
| baseline      |  0.69309 | 0.24997 |        0.686 |          -0.0022 |       0.9616 |          0.1356 |
| full          |  0.69346 | 0.25015 |        0.320 |          -0.0074 |       0.9616 |          0.1220 |
| no-allyPairs  |  0.69346 | 0.25016 |        0.294 |          -0.0067 |       0.9616 |          0.1142 |
| no-enemyPairs |  0.69347 | 0.25016 |        0.294 |          -0.0067 |       0.9616 |          0.1190 |
| no-lane       |  0.69345 | 0.25015 |        0.327 |          -0.0075 |       0.9616 |          0.1218 |
| no-comp       |  0.69312 | 0.24999 |        0.542 |         -0.00003 |       0.9616 |          0.1439 |
| no-blind      |  0.69344 | 0.25015 |        0.337 |          -0.0090 |       0.9616 |          0.1245 |

References: constant 0.5 log-loss 0.69315; team side only 0.69231.
Candidate-centered model log-loss 0.69318, calibration slope 0.465.

Per-role log-loss (baseline / full / no-comp): SUPPORT 0.69300 / 0.69369 / 0.69303; TOP 0.69313 / 0.69326 / 0.69308; JUNGLE 0.69313 / 0.69343 / 0.69324.

## Comparisons (paired match-unit bootstrap, 1,000 resamples, 95%)

Mean delta = reference − candidate log-loss; positive = candidate better.

| Comparison                                   |  meanDelta | 95% CI                  | Status   | Activation |
| -------------------------------------------- | ---------: | ----------------------- | -------- | ---------- |
| model: baseline → full (centered)            | -0.0000953 | [-0.000245, +0.000054]  | negative | turn-off   |
| model: baseline → full (raw, reference only) |  -0.000369 | [-0.000539, -0.000206]  | negative | turn-off   |
| layer allyPairs                              | -0.0000227 | [-0.000085, +0.000037]  | negative | turn-off   |
| layer enemyPairs                             | -0.0000008 | [-0.000044, +0.000047]  | negative | turn-off   |
| layer lane                                   | -0.0000105 | [-0.000023, +0.0000004] | negative | turn-off   |
| layer comp                                   | -0.0000382 | [-0.000166, +0.000088]  | negative | turn-off   |
| layer blind                                  | -0.0000234 | [-0.000062, +0.000017]  | negative | turn-off   |

All statuses are `negative` (estimate below 0), so per D-161 item 4 / D-174 item 6 each comparison maps to `turn-off`. Note the magnitudes: the centered model delta is about -0.0001 log-loss, two orders of magnitude below the ~0.0003-0.0007 ceiling estimated in D-161 for perfect champion-strength knowledge; the raw (uncentered) comparison is significantly negative while the centered one is not — most of the raw gap comes from candidate-invariant terms.

## Item 6 checks

- Agreement top-5 (weighted share of picks in each variant's first 5): baseline 0.1356, full 0.1220, no-allyPairs 0.1142, no-enemyPairs 0.1190, no-lane 0.1218, no-comp 0.1439, no-blind 0.1245.
- Difference consistency (slope of outcome − baseline on centered model − baseline, through origin): 0.331, 95% CI [0.078, 0.609].

## Notes

- The frozen `backtest draft` holdout report (`backtest-draft.json`, generated 2026-12-10, holdout 16.24, 1,044 games) has baseline log-loss 0.69254; the rolling baseline here is 0.69309 — same range, different patches and weighting.
- This report activates nothing: activation also needs the sealed holdout (D-161 item 4), which was not run (`--sealed` is once per model version; no model change in this ticket).
