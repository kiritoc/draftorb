# D-177 phase 4: recalibration and behaviour at the new weights

Measured on 2026-12-15, branch `feat/draft-item-model`. No new modelling: the weights are refitted by the D-177 procedure on the phase 3 engine, then measured. Commits: `176b04c` (size is not a value), `fb9b3b4` (phase 3 caveat counts), `c8aec68` (weights). Metamorphic metrics, before and after: [d177-phase4-metrics.md](./d177-phase4-metrics.md). The scripts behind the numbers no repository command prints (`data/raw/scratch/...`): [d177-scratch-scripts.md](./d177-scratch-scripts.md).

## Preconditions

- `data/raw/item-harness` holds the recorded decisions: `decisions-16.23.jsonl` (409 MB) and `decisions-16.24.jsonl` (95 MB).
- The kept wiki module `data/raw/wiki/16.24/item-data.lua` has SHA-256 `d7aa501283ee92547e04bb269bfb413b38fd8920d62ece24f6175cf52b0dd5ee`, the value recorded in phase 0.
- `pnpm check` was green before any phase 4 change (262 files, 3079 passed, 1 skipped).

## Before phase 4: champion size is not a value (commit `176b04c`)

The ledger classifies a number followed by "increased size" or "bonus size" as `size`, beside range, duration, cooldown and gold. Tests use verbatim 16.24 entries: Protoplasm Harness's Lifeline, the size ratio of Immolate, Heartsteel's Goliath (a non-level table), and Hullbreaker's Boarding Party, whose "bonus armor" grant in the same sentence stays an amount; Focused Will's "3% increased damage" stays an amount. Shop and fixture were rebuilt from the kept module; only `unread` lists changed, no magnitude.

| `item-shop-coverage`, 16.24 legendary and boots effects | Before | After |
| ------------------------------------------------------- | -----: | ----: |
| No value                                                |     54 |    54 |
| Partly valued                                           |     39 |    38 |
| of which with an unread amount                          |     26 |    25 |
| of which with only unread counts                        |     13 |    13 |
| Fully valued                                            |     79 |    80 |
| Unread numbers                                          |    145 |   140 |
| of which counts                                         |     39 |    39 |
| of which amounts                                        |    106 |   101 |
| Size (new non-value class)                              |      - |     5 |

The 5 size numbers: Protoplasm Harness / Lifeline, Hullbreaker / Boarding Party, Heartsteel / Goliath, Sunfire Aegis / Immolate and Hollow Radiance / Immolate (the ratio in "325 (+ 100% bonus size) units"). Lifeline becomes fully valued; Goliath stays without a value; both Immolates stay partly valued (other unread amounts).

Caveat lines of the low-health probe items, every probe game: Protoplasm Harness "Partly valued: Lifeline" -> no caveat; Sterak's Gage, Maw of Malmortius and Immortal Shieldbow no caveat before and after. Ranks and term gains of the probe were unchanged by this commit (the probe output differed only in the partly valued column). The 12 scenario caveat tables of phase 3 were unchanged.

## 1. Reference numbers

`pnpm etl item-model-report --per-cell=400`, test 16.24, priors from 16.23, top-3 agreement. Same cells and sizes in every column (the sampler is deterministic). Baseline = the patch as received (`data/raw/reports/baseline-v2-patch.txt`); D-177 after = the phase 0 run of the amendment (`final-all.txt`; re-run in the follow-up at `506ecd3`, identical cell for cell); Phase 2 = today's engine with the weights of `calibration-final4` (identical to the phase 2 report); Phase 4 = today's engine with the weights of `calibration-phase4` as copied into `draft-config.ts` (identical to `--config=data/raw/reports/calibration-phase4.json`).

| Role    | Slot |   n | Baseline | D-177 after | Phase 2 | Phase 4 | Popularity | P4 - baseline | P4 - popularity | P4 - D-177 after |
| ------- | ---: | --: | -------: | ----------: | ------: | ------: | ---------: | ------------: | --------------: | ---------------: |
| SUPPORT |    1 | 400 |      5.8 |        86.3 |    86.3 |    86.3 |       82.8 |         +80.5 |            +3.5 |              0.0 |
| SUPPORT |    2 | 400 |     12.5 |        71.8 |    71.5 |    73.3 |       67.3 |         +60.8 |            +6.0 |             +1.5 |
| SUPPORT |    3 | 400 |     17.8 |        55.5 |    55.0 |    55.3 |       45.8 |         +37.5 |            +9.5 |             -0.2 |
| SUPPORT |    4 | 135 |     17.8 |        26.7 |    27.4 |    25.2 |       21.5 |          +7.4 |            +3.7 |         **-1.5** |
| SUPPORT |    5 |   7 |     28.6 |        28.6 |    28.6 |    28.6 |       14.3 |           0.0 |           +14.3 |              0.0 |
| TOP     |    1 | 400 |      9.8 |        78.0 |    78.0 |    78.0 |       83.5 |         +68.2 |            -5.5 |              0.0 |
| TOP     |    2 | 400 |      7.8 |        59.0 |    58.8 |    60.5 |       66.5 |         +52.7 |            -6.0 |             +1.5 |
| TOP     |    3 | 400 |      6.8 |        54.8 |    56.0 |    56.0 |       58.8 |         +49.2 |            -2.8 |             +1.2 |
| TOP     |    4 | 400 |      5.5 |        37.3 |    37.0 |    37.5 |       42.3 |         +32.0 |            -4.8 |             +0.2 |
| TOP     |    5 | 169 |      7.1 |        21.9 |    27.8 |    31.4 |       20.1 |         +24.3 |           +11.3 |             +9.5 |
| JUNGLE  |    1 | 400 |     11.0 |        88.5 |    88.0 |    88.3 |       91.3 |         +77.3 |            -3.0 |             -0.2 |
| JUNGLE  |    2 | 400 |      9.5 |        75.8 |    75.8 |    75.0 |       78.3 |         +65.5 |            -3.3 |             -0.8 |
| JUNGLE  |    3 | 400 |      7.2 |        63.0 |    63.2 |    64.0 |       66.0 |         +56.8 |            -2.0 |             +1.0 |
| JUNGLE  |    4 | 400 |      7.5 |        52.3 |    53.0 |    52.0 |       49.8 |         +44.5 |            +2.2 |             -0.3 |
| JUNGLE  |    5 | 385 |      4.9 |        43.9 |    46.8 |    44.2 |       35.3 |         +39.3 |            +8.9 |             +0.3 |

MRR moves by at most 0.007 against D-177 after, except TOP slots 3-5 and JUNGLE slots 4-5 (+0.009 to +0.028). 12.9 ms per decision for D-177 after; 19.1 ms for Phase 2 (measured while the calibration ran); 16.2-17.4 ms for Phase 4.

The value model alone (`--priors=off`), top-3, on the same decisions (follow-up: phase 0 re-run). Phase 0 = commit `506ecd3` (engine and weights of the amendment, run `calibration-final4`) in a worktree, on its own version 2 shop; its priors-on run reproduces the "D-177 after" column above cell for cell, so the decisions are the same. Phase 2 = weights of `calibration-final4` on today's engine; Phase 4 = shipped weights.

| Role    | Slot |   n | Phase 0 | Phase 2 | Phase 4 | P2 vs P0 | P4 vs P2 | P4 vs P0 |
| ------- | ---: | --: | ------: | ------: | ------: | -------- | -------- | -------- |
| SUPPORT |    1 | 400 |    26.8 |    27.3 |    32.0 | up       | up       | up       |
| SUPPORT |    2 | 400 |    11.0 |    15.3 |    11.3 | up       | down     | up       |
| SUPPORT |    3 | 400 |    14.0 |    19.8 |    12.8 | up       | down     | down     |
| SUPPORT |    4 | 135 |    14.1 |    15.6 |    11.1 | up       | down     | down     |
| SUPPORT |    5 |   7 |    14.3 |    14.3 |    14.3 | =        | =        | =        |
| TOP     |    1 | 400 |    14.0 |    14.8 |    15.5 | up       | up       | up       |
| TOP     |    2 | 400 |     8.5 |     7.2 |     8.0 | down     | up       | down     |
| TOP     |    3 | 400 |     6.0 |     9.0 |     8.3 | up       | down     | up       |
| TOP     |    4 | 400 |     3.8 |     6.0 |     6.3 | up       | up       | up       |
| TOP     |    5 | 169 |     7.1 |    11.2 |    11.8 | up       | up       | up       |
| JUNGLE  |    1 | 400 |     8.0 |    10.0 |    11.0 | up       | up       | up       |
| JUNGLE  |    2 | 400 |     3.8 |     5.3 |     5.5 | up       | up       | up       |
| JUNGLE  |    3 | 400 |     2.5 |     4.0 |     4.0 | up       | =        | up       |
| JUNGLE  |    4 | 400 |     6.5 |     8.5 |     8.0 | up       | down     | up       |
| JUNGLE  |    5 | 385 |     5.7 |    10.1 |     9.9 | up       | down     | up       |

Range over the cells with at least 100 decisions: 2.5-26.8 % (phase 0), 4.0-27.3 % (phase 2), 4.0-32.0 % (phase 4). Of those 14 cells, 13 go up from phase 0 to phase 2 and 1 down; from phase 2 to phase 4, 7 up, 6 down and 1 unchanged; from phase 0 to phase 4, 11 up and 3 down (SUPPORT slots 3 and 4, TOP slot 2).

Correction: the amendment's "top-3 3-35 % without priors" (recorded file `final-nopriors.txt`, 2026-12-14 16:05) was measured before run `calibration-final4` (16:18), with the weights of an earlier run. With the weights the amendment shipped, the value model alone gave 2.5-26.8 %. It still agrees poorly with purchases and is still never shown alone.

## 2. Calibration run `calibration-phase4`

```
pnpm etl item-model-calibrate --train=16.23 --test=16.24 --roles=SUPPORT,TOP,JUNGLE --per-cell=300 --steps=60 --out=data/raw/reports/calibration-phase4.json
```

The arguments of `calibration-final4` were not recorded. Used: the command's defaults except `--per-cell=300`, which reproduces its size exactly (4,204 sampled decisions of the odd 16.23 matches, 4,197 feature rows, as in the amendment; `--per-cell=250` gives 3,520 and `350` gives 4,854). `--steps=60` is the default; the learning rate (0.08) and the two rounds are fixed in the code. Like every run, the fit starts from the weights shipped at the time (here those of `calibration-final4`). The run now also writes its arguments and counts (`calibration-phase4.run.json`) and the sweep the rule chose from (`calibration-phase4.fit-sweep.json`); the procedure is unchanged.

- Priors from 78,386 records of the even 16.23 matches; fit on 4,197 decisions (SUPPORT 1,203, TOP 1,497, JUNGLE 1,497).
- Round 1: mean log-likelihood -2.7724 -> -2.7509, fit top-3 53.2 % -> 53.7 %. Round 2: -2.7509 -> -2.7504, 53.7 % -> 53.6 % (SUPPORT -2.5250 / 57.5 %, TOP -3.1214 / 45.7 %, JUNGLE -2.5606 / 58.5 %).
- Validation on 3,910 decisions of 16.24 (priors from every 16.23 match), chosen weights: log-likelihood -2.4339, top-3 61.8 % (SUPPORT 66.4 %, TOP 54.9 %, JUNGLE 64.9 %).
- Evaluated with `item-model-report --config=data/raw/reports/calibration-phase4.json` before `draft-config.ts` was touched (table above).

## 3. Context multipliers

The D-177 rule as written: admissible = top-3 agreement on the fit decisions within 1 point and log-likelihood within 0.1 of the fit (multipliers x1, x1: 53.6 %, -2.7504); among the admissible pairs, keep the one that changes the top pick most often. Sweep on the fit decisions, cells "top-3 % / log-likelihood / top pick changed by context %":

| Lift x | zc x0                | zc x1                | zc x4                           | zc x16                     | zc x64                     |
| -----: | -------------------- | -------------------- | ------------------------------- | -------------------------- | -------------------------- |
|      0 | 53.8 / -2.7509 / 0.0 | 53.6 / -2.7504 / 1.0 | 53.4 / -2.7553 / 4.8            | 51.9 / -2.8869 / 13.5 (no) | 45.4 / -4.3780 / 23.2 (no) |
|      1 | 53.8 / -2.7509 / 0.0 | 53.6 / -2.7504 / 1.0 | 53.4 / -2.7553 / 4.8            | 51.9 / -2.8869 / 13.5 (no) | 45.4 / -4.3781 / 23.2 (no) |
|      2 | 53.8 / -2.7510 / 0.0 | 53.6 / -2.7505 / 1.0 | 53.4 / -2.7553 / 4.8            | 51.9 / -2.8870 / 13.5 (no) | 45.4 / -4.3782 / 23.2 (no) |
|      4 | 53.8 / -2.7510 / 0.1 | 53.6 / -2.7505 / 1.0 | 53.4 / -2.7554 / 4.8            | 51.8 / -2.8870 / 13.6 (no) | 45.4 / -4.3783 / 23.2 (no) |
|      8 | 53.8 / -2.7511 / 0.2 | 53.6 / -2.7506 / 1.1 | 53.4 / -2.7555 / 5.0            | 51.8 / -2.8872 / 13.7 (no) | 45.4 / -4.3786 / 23.4 (no) |
|     16 | 53.7 / -2.7512 / 0.4 | 53.6 / -2.7508 / 1.2 | 53.4 / -2.7557 / 5.1            | 51.9 / -2.8876 / 13.8 (no) | 45.4 / -4.3792 / 23.5 (no) |
|     32 | 53.6 / -2.7517 / 0.9 | 53.7 / -2.7512 / 1.7 | 53.5 / -2.7562 / 5.6 **chosen** | 51.9 / -2.8884 / 14.2 (no) | 45.4 / -4.3804 / 23.8 (no) |

"(no)": not admissible (zc x16 fails both conditions, x64 both). Chosen: x32 on lifts and x4 on `zc`, the same pair as `calibration-final4`. The context now changes the top pick in 5.6 % of the fit decisions (8.6 % with `calibration-final4`). x32 is the largest lift multiplier of the grid; the rule was not applied outside it. Lane value: x2 is admissible again (fit top-3 53.4 %, log-likelihood -2.7806), x4 is not (50.7 %, -3.0992); it keeps its fitted value, as written in D-177. The validation sweep (16.24, reported, never chosen from) is in `calibration-phase4.sweep.json`.

**Grid extended to x64 and x128 on lifts (follow-up; nothing changed).** The same run repeated in a worktree of `fb9b3b4` (the weights it started from) with the lift grid 0..128: fitted parameters byte-identical to `calibration-phase4.fitted.json`, and every row up to x32 identical to the table above. Rows added:

| Lift x | zc x0                | zc x1                | zc x4                         | zc x16                     | zc x64                     |
| -----: | -------------------- | -------------------- | ----------------------------- | -------------------------- | -------------------------- |
|     64 | 53.5 / -2.7529 / 1.6 | 53.5 / -2.7525 / 2.2 | 53.3 / -2.7576 / 6.1          | 51.8 / -2.8903 / 14.7 (no) | 45.4 / -4.3833 / 24.4 (no) |
|    128 | 53.4 / -2.7567 / 3.7 | 53.3 / -2.7563 / 4.2 | 53.0 / -2.7616 / 8.1 **rule** | 51.6 / -2.8956 / 16.3 (no) | 45.3 / -4.3904 / 26.0 (no) |

On this grid the D-177 rule chooses x128 on lifts and x4 on `zc`: top-3 on the fit decisions 53.0 % (0.6 below the fit), log-likelihood -2.7616 (0.011 below), top pick changed by the context in 8.1 % of the fit decisions. The lift weights would be 0.240 / 0.060 / 0.108 (profile / team / me) instead of 0.060 / 0.015 / 0.027; `contextWeight` unchanged. Validation on 16.24 with that choice: log-likelihood -2.4381, top-3 61.9 % (shipped x32: -2.4339, 61.8 %). x128 is again the last value of the grid and still admissible: the choice is set by where the grid ends, not by the rule's bounds. Logged in `data/raw/reports/calibration-phase4-grid128.log`; nothing was copied.

## 4. Acceptance bar

Every cell with at least 100 decisions improves on the baseline (smallest gain +7.4 points, SUPPORT slot 4; it was +8.9 with `calibration-final4`) and stays within 10 points of the popularity reference (largest gap 6.0, TOP slot 2; was 7.5). Met.

Cells with at least 100 decisions that drop more than 1 point against D-177 after: one.

- **SUPPORT slot 4, 26.7 -> 25.2 (n 135, 2 decisions; 27.4 at Phase 2, so 3 decisions lost to the new weights).** Between the Phase 2 and Phase 4 weights, 5 hits are lost and 2 gained (`data/raw/scratch/cell-diff.ts`). Cause: the SUPPORT value channel now reaches the score (`analyticWeight` 0.00446 -> 0.169) with a larger damage weight (0.661 -> 0.908) and a smaller ally-protection weight (4.07 -> 2.05). At the fourth item, AP items with large damage gains (Mejai's Soulstealer, Rabadon's Deathcap, Morellonomicon) move into the top 3 and push out the tank and utility items players bought: Bandlepipes (twice), Protoplasm Harness, Kaenic Rookern, and once Guardian Angel (bought by a marksman playing support, displaced by Chempunk Chainsword). Gains: Mejai's Soulstealer and Knight's Vow.

Cells that drop against Phase 2 (same engine, previous weights), and what moves them. Each weight group is set alone from its Phase 2 to its Phase 4 value ("Phase 2 + group"), or set back alone from Phase 4 to Phase 2 ("Phase 4 - group"); top-3 of the cell (`ablate.ts` in the scratch scripts; role-keyed groups change only the cell's role):

| Group                                     | JUNGLE 5: Phase 2 + group | JUNGLE 5: Phase 4 - group | SUPPORT 4: Phase 2 + group | SUPPORT 4: Phase 4 - group |
| ----------------------------------------- | ------------------------: | ------------------------: | -------------------------: | -------------------------: |
| none                                      |                      46.8 |                      44.2 |                       27.4 |                       25.2 |
| term weights                              |                      46.5 |                      43.9 |                       26.7 |                       25.2 |
| `analyticWeight`                          |                      45.5 |                      44.7 |                       25.2 |                       26.7 |
| `contextWeight`                           |                      46.8 |                      44.2 |                       25.9 |                       25.2 |
| `affordWeight`                            |                      45.2 |                      45.2 |                       27.4 |                       25.2 |
| `laneValueWeight`                         |                      46.8 |                      44.2 |                       27.4 |                       25.2 |
| lift weights                              |                      46.5 |                      44.7 |                       23.7 |                       25.2 |
| prior strengths (role / class / champion) |                      45.5 |                      45.2 |                       25.2 |                       24.4 |
| `analyticTemperature`                     |                      46.5 |                      43.9 |                       27.4 |                       24.4 |

- **JUNGLE slot 5, 46.8 -> 44.2 against Phase 2 (n 385, 10 decisions: 11 hits lost, 1 gained).** Each lost hit was the second or third pick with the Phase 2 weights and falls to fourth or fifth by a small score margin (0.004-0.14). Lost: Death's Dance (4), Immortal Shieldbow (4), Guardian Angel, Randuin's Omen and Rabadon's Deathcap, 3,145 gold on average. The items that take the third place cost 2,900 on average: Edge of Night (3), Serpent's Fang (2), Maw of Malmortius, Phantom Dancer, Lord Dominik's Regards, Warmog's Armor, Void Staff and Axiom Arc. Gained: Void Staff. Cause: no single weight. Three groups move the cell most: the price of time (`affordWeight` JUNGLE 0.055 -> 0.095, which favours the cheaper items: alone -1.6 points, reverted alone +1.0), the value weight (`analyticWeight` 0.442 -> 0.521, which favours the damage-heavy candidates: alone -1.3) and the prior strengths (role 195 -> 172, class 196 -> 233, champion 11.0 -> 11.45, which move the champion's observed shares toward its class: alone -1.3, reverted alone +1.0). Against D-177 after the cell is still +0.3 (43.9 -> 44.2): the recalibration takes back most of the phase 2 gain, which came from Guardian Angel's newly valued heal.
- **SUPPORT slot 4:** the value weight is the group that moves it most (alone -2.2 points, reverted alone +1.5), as stated above; the lift weights alone cost 3.7 points, but reverting them alone changes nothing.

## 5. Weights copied into `draft-config.ts`

Copied from `calibration-phase4.json` by a script (`data/raw/scratch/copy-weights.cjs`), never by hand, with the provenance in the comment (run name, 2026-12-15, 4,197 fit decisions, 78,386 prior records, 3,910 validation decisions). Precision: 4 significant figures. At 3 (the convention of `calibration-final4`), TOP slots 1, 4 and 5 moved by one decision each; at 4, `item-model-report` reproduces the run's config exactly. MID and ADC keep their priors (D-097).

## 6. Weights per role, before (`calibration-final4`) and after (`calibration-phase4`)

| SUPPORT           |  Before |  After |
| ----------------- | ------: | -----: |
| durability        |   0.657 | 0.7921 |
| damage            |   0.661 | 0.9078 |
| allyProtect       |    4.07 |  2.049 |
| teamAmp           |   0.378 |  1.502 |
| counter           | 0.00586 | 0.2593 |
| utility           |   0.226 | 0.4894 |
| `analyticWeight`  | 0.00446 | 0.1691 |
| `contextWeight`   |    1.48 | 0.9894 |
| `affordWeight`    |  0.0196 | 0.0191 |
| `laneValueWeight` |    3.42 |  3.597 |

| TOP               |   Before |     After |
| ----------------- | -------: | --------: |
| durability        |     1.74 |     1.936 |
| damage            |     1.03 |     1.264 |
| allyProtect       | 0.000104 | 0.0000658 |
| teamAmp           | 0.000119 | 0.0000852 |
| counter           |     3.23 |       2.8 |
| utility           | 0.000102 | 0.0000624 |
| `analyticWeight`  |    0.343 |    0.4636 |
| `contextWeight`   | 0.000461 |  0.000261 |
| `affordWeight`    |    0.109 |    0.1539 |
| `laneValueWeight` |     8.31 |     8.743 |

| JUNGLE            |   Before |     After |
| ----------------- | -------: | --------: |
| durability        |     1.29 |     1.297 |
| damage            |     1.45 |     1.501 |
| allyProtect       |      1.7 |     1.795 |
| teamAmp           | 0.000121 | 0.0000862 |
| counter           |     1.56 |     1.407 |
| utility           | 0.000101 | 0.0000631 |
| `analyticWeight`  |    0.442 |    0.5211 |
| `contextWeight`   | 0.000525 |  0.000299 |
| `affordWeight`    |   0.0551 |    0.0952 |
| `laneValueWeight` |     6.79 |     7.249 |

| Shared by the roles                     |                   Before |                    After |
| --------------------------------------- | -----------------------: | -----------------------: |
| `liftWeight` profile / team / me        |   0.204 / 0.0837 / 0.122 | 0.0599 / 0.0150 / 0.0271 |
| fitted, before the x32 of the rule      | 0.0064 / 0.0026 / 0.0038 | 0.0019 / 0.0005 / 0.0008 |
| `priorStrength` role / class / champion |         195 / 196 / 11.0 |    172.3 / 232.7 / 11.45 |
| `analyticTemperature`                   |                     0.37 |                   0.3396 |

**Did the value and context weights rise?** The value weights rose in every role: `analyticWeight` SUPPORT x38 (0.00446 -> 0.169), TOP +35 %, JUNGLE +18 %; with the new effects valued, the SUPPORT counter weight left zero (0.006 -> 0.26) and teamAmp quadrupled. The context weights did not rise: `contextWeight` fell in every role and stays near zero for TOP and JUNGLE (0.00026, 0.00030); the fitted lift weights fell to a third or less (the rule's x32 keeps them small: 0.06, 0.015, 0.027). Not compensated. Options for the owner (no choice made):

1. Accept: in TOP and JUNGLE the game context reaches the score only through the value terms (`analyticWeight x z`, where z already holds the matchup) and the observed lifts; `zc` adds nothing the fit can see.
2. Widen the grid of the rule (lift multipliers above x32, `zc` between x4 and x16); x32 is the edge of today's grid. A rule change, so an owner decision.
3. Fit the context weights on the decisions where the context differs most from the neutral game (lead, damage mix), where purchases may respond to it, instead of all decisions.
4. Fix the context weights as stated priors with a sensitivity table, like `conditionalUptime`, and stop fitting them.
5. One context weight shared by the three roles (pooled fit), so SUPPORT's signal also sets TOP's and JUNGLE's.

## 7. Fixed priors: the minimum use share of long cooldowns (answer f)

`uses = min(2, max(0.5, 30 s / cooldown))` as shipped, against `min(2, 30 s / cooldown)` (no minimum; the 2 cap kept), both at the new weights, without refitting. The no-minimum run used a temporary edit of `draft-value.ts`, reverted after the run (`git diff` empty). Cells that differ (top-3, then top-1 and MRR):

| Cell      | Top-3 with / without minimum | Top-1       | MRR           |
| --------- | ---------------------------- | ----------- | ------------- |
| SUPPORT 1 | 86.3 / 86.3                  | 58.8 / 58.5 | 0.733 / 0.732 |
| SUPPORT 2 | 73.3 / 73.0                  | 41.0 / 41.8 | 0.590 / 0.595 |
| SUPPORT 3 | 55.3 / 55.3                  | 26.5 / 27.0 | 0.458 / 0.460 |
| SUPPORT 4 | 25.2 / 24.4                  | 9.6 / 9.6   | 0.261 / 0.261 |
| SUPPORT 5 | 28.6 / 28.6 (n 7)            | 14.3 / 14.3 | 0.266 / 0.265 |
| TOP 1     | 78.0 / 78.3                  | 62.7 / 62.7 | 0.721 / 0.721 |
| TOP 4     | 37.5 / 37.3                  | 22.0 / 22.0 | 0.349 / 0.348 |
| TOP 5     | 31.4 / 30.8 (n 169)          | 9.5 / 10.1  | 0.235 / 0.239 |
| JUNGLE 4  | 52.0 / 51.5                  | 27.3 / 27.5 | 0.437 / 0.438 |
| JUNGLE 5  | 44.2 / 43.9                  | 24.4 / 25.5 | 0.392 / 0.397 |

Every top-3 difference is 1 to 3 decisions. Nothing was changed.

## 8. Behaviour at the new weights

**Scenarios** (`pnpm etl item-model-scenarios`). 11 of 12 overlap the observed top 5 of their class, role and slot (Shen TOP fourth item still does not: its observed cell is Protoplasm Harness, Sterak's Gage, Rabadon's Deathcap, Mejai's Soulstealer, Dead Man's Plate; bought there: Thornmail). None has an inactive effect in its top 3; every first item is finished before the lane ends. Top-3 changes against Phase 2:

| Scenario                  | Phase 2                                               | Phase 4                                              |
| ------------------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| Shen SUPPORT, second item | Knight's Vow, Locket of the Iron Solari, Frozen Heart | Knight's Vow, Locket of the Iron Solari, Bandlepipes |
| Shen TOP, first item      | Titanic Hydra, Hollow Radiance, Sunfire Aegis         | Titanic Hydra, Hollow Radiance, Zeke's Convergence   |
| Shen TOP, fourth item     | Force of Nature, Kaenic Rookern, Jak'Sho, The Protean | Force of Nature, Kaenic Rookern, Warmog's Armor      |
| Shen JUNGLE, first item   | Heartsteel, Blackfire Torch, Hextech Rocketbelt       | Heartsteel, Hextech Rocketbelt, Thornmail            |
| Nami SUPPORT, third item  | Redemption, Knight's Vow, Mikael's Blessing           | Redemption, Mikael's Blessing, Knight's Vow          |
| Maokai JUNGLE, first item | Blackfire Torch, Heartsteel, Hextech Rocketbelt       | Blackfire Torch, Hextech Rocketbelt, Heartsteel      |

Bandlepipes is in the observed top 5 of Shen SUPPORT's second item; Zeke's Convergence and Thornmail are not in the observed top 5 of their scenario. The other six scenarios keep their top 3.

**Metamorphic relations.** `draft-items-metamorphic.test.ts` and `draft-situational-metamorphic.test.ts`: 270 tests pass, 1 skipped by design, with the metrics printed before and after in [d177-phase4-metrics.md](./d177-phase4-metrics.md) (336 metric rows, 218 changed). Notable: anti-healing items as SUPPORT now move with healing enemies (mean rank 65.5 -> 40.0 without priors, 68.5 -> 59.5 with priors; it was 61 -> 58 and 68.75 -> 67), anti-shield items as SUPPORT without priors 101 -> 78 (was 91 -> 90); anti-healing items as TOP without priors move less (50.5 -> 10.0, was 50 -> 4.25). The phase 2 relations (situational signals) pass at support kit x0.5, x1 and x2: 21 tests per value, 69 with the catalog checks.

**Guards on near-zero weights**, before and after:

| Relation (file)                                                                         | Guard                                                                      | Before (`calibration-final4`)                                            | After (`calibration-phase4`)                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shield items on the enemies move anti-shield items up (`draft-items-metamorphic`)       | strict rank move only if the role's counter weight > 0.05                  | skipped for SUPPORT, both modes (counter 0.006); runs for TOP and JUNGLE | strict for every role without priors and for TOP and JUNGLE with priors; SUPPORT with priors takes the weaker assertion (counter gain and score rise, rank not worse), printed in the metrics output (follow-up, below) |
| Low-health, attack-speed and healing-received signals (`draft-situational-metamorphic`) | rank asserted only if durability x (analyticWeight + contextWeight) > 0.05 | runs everywhere (SUPPORT 0.97, TOP 0.60, JUNGLE 0.57)                    | runs everywhere (SUPPORT 0.92, TOP 0.90, JUNGLE 0.68)                                                                                                                                                                   |
| Cheap items rank better as SUPPORT than as TOP (`draft-items-metamorphic`)              | skipped without priors (a mode guard, not a weight)                        | skipped without priors                                                   | skipped without priors (comment updated to today's `affordWeight`)                                                                                                                                                      |

The anti-shield guard newly activated for SUPPORT (counter weight 0.006 -> 0.26) and its strict rank claim failed with priors: Serpent's Fang, the anti-shield item of the fixture, stays at rank 36 although its counter gain rises 0.039 -> 0.290, its score rises 0.277 and its gap to the item above falls from 0.355 to 0.046. What holds it is the log prior of the observed order: no SUPPORT player of the champion bought it at that slot (share 0 of 173 decisions at the champion level, p = 0.000027). The test now states that: the counter value always rises; where the counter weight is above 0.05 the score rises too (new assertion); the rank must move without priors, and with priors where an anti-shield item was bought at its prior level; otherwise it must not get worse. The same condition now also skips the strict check for TOP with priors (share 0 at the champion level, p = 0.0039), where the rank still moves (20 -> 13).

Follow-up (2026-12-15): the guard is narrowed. The strict rank assertion runs wherever it holds, TOP with priors included. With priors, the weaker assertion applies only where no player of my champion or of its class bought an anti-shield item at this slot of the observed order, so the back-off reaches it only at the role level; there the test asserts that the counter gain and the score rise and that the rank does not get worse, and prints the role and mode with the metrics (row "antiShield weaker assertion"). At today's weights only SUPPORT with priors takes it (the fixture's SUPPORT champion is an enchanter: 0 purchases at the champion and at the enchanter level at slot 2, 39 at the role level). TOP's champion class (fighter) bought it 24 times (rank 20 -> 13, strict); JUNGLE's prior level is the class, with a share of 0.029 (strict). No case is skipped.

**Desktop caveat test** (follow-up). The test on the real engine result no longer touches the purchase counts. With the fixture's priors it checks that each shown option carries the caveats of its engine pick, then ranks every candidate of the same game (the screen's call with `topItems` 1000) and asserts, for every pick, "Partly valued: <effects>" for the effects selected by parsed property (a valued magnitude with an unread amount or a part not modelled, minus those inactive now or not valued), and that no fully valued effect is named. The test with raised purchase counts is kept separate and named as synthetic.

**Probe** (`npx tsx packages/engine/test/situational-probe.ts`, slot 2). Rank and term gains for phase 0 / phase 2 / phase 4. Term gains do not depend on the weights; those that differ between phase 2 and phase 4 differ because the base inventory follows the model's own earlier picks (`followedItems`). Where the rank does not move from phase 2 to phase 4, the last column names what holds it: the score change, the gap to the item above at phase 2 / phase 4 and the weights in the way.

### Low-health heal or shield

| Role    | Priors | Game           | Item               | Rank P0 / P2 / P4           | Term gains P0 / P2 / P4 (changed only)                                                        | Where the rank holds (P2 -> P4)                                                                                                                              |
| ------- | ------ | -------------- | ------------------ | --------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SUPPORT | off    | burst enemies  | Protoplasm Harness | 43/106 / 37/106 / 18/106    | durability 0.388 / 0.443 / 0.504; damage 0.182 / 0.182 / 0.200; utility 0.200 / 0.247 / 0.247 |                                                                                                                                                              |
| SUPPORT | off    | burst enemies  | Sterak's Gage      | 68/106 / 69/106 / 72/106    | durability 0.238 / 0.302 / 0.346                                                              |                                                                                                                                                              |
| SUPPORT | off    | burst enemies  | Maw of Malmortius  | 61/106 / 60/106 / 61/106    | durability 0.155 / 0.167 / 0.191; damage 0.136 / 0.136 / 0.150                                |                                                                                                                                                              |
| SUPPORT | off    | burst enemies  | Immortal Shieldbow | 100/106 / 99/106 / 94/106   | durability 0.054 / 0.081 / 0.096                                                              |                                                                                                                                                              |
| SUPPORT | off    | no burst enemy | Protoplasm Harness | 43/106 / 45/106 / 26/106    | durability 0.390 / 0.402 / 0.467; damage 0.182 / 0.182 / 0.200; utility 0.200 / 0.226 / 0.226 |                                                                                                                                                              |
| SUPPORT | off    | no burst enemy | Sterak's Gage      | 68/106 / 69/106 / 75/106    | durability 0.239 / 0.272 / 0.316; utility 0.102 / 0.102 / 0.101                               |                                                                                                                                                              |
| SUPPORT | off    | no burst enemy | Maw of Malmortius  | 66/106 / 71/106 / 66/106    | durability 0.152 / 0.147 / 0.168; damage 0.136 / 0.136 / 0.150                                |                                                                                                                                                              |
| SUPPORT | off    | no burst enemy | Immortal Shieldbow | 100/106 / 101/106 / 101/106 | durability 0.054 / 0.040 / 0.048                                                              | held (score -0.177; gap to the item above 0.000 / 0.007): value channel analyticWeight 0.169 x z + contextWeight 0.989 x zc                                  |
| SUPPORT | on     | burst enemies  | Protoplasm Harness | 23/106 / 22/106 / 24/106    | durability 0.388 / 0.443 / 0.504; damage 0.182 / 0.182 / 0.200; utility 0.200 / 0.247 / 0.247 |                                                                                                                                                              |
| SUPPORT | on     | burst enemies  | Sterak's Gage      | 49/106 / 49/106 / 58/106    | durability 0.238 / 0.302 / 0.346                                                              |                                                                                                                                                              |
| SUPPORT | on     | burst enemies  | Maw of Malmortius  | 52/106 / 51/106 / 53/106    | durability 0.155 / 0.167 / 0.191; damage 0.136 / 0.136 / 0.150                                |                                                                                                                                                              |
| SUPPORT | on     | burst enemies  | Immortal Shieldbow | 104/106 / 104/106 / 100/106 | durability 0.054 / 0.081 / 0.096                                                              |                                                                                                                                                              |
| SUPPORT | on     | no burst enemy | Protoplasm Harness | 23/106 / 24/106 / 24/106    | durability 0.390 / 0.402 / 0.467; damage 0.182 / 0.182 / 0.200; utility 0.200 / 0.226 / 0.226 | held (score +0.329; gap to the item above 0.003 / 0.191): log prior of the observed order; value channel analyticWeight 0.169 x z + contextWeight 0.989 x zc |
| SUPPORT | on     | no burst enemy | Sterak's Gage      | 49/106 / 49/106 / 58/106    | durability 0.239 / 0.272 / 0.316; utility 0.102 / 0.102 / 0.101                               |                                                                                                                                                              |
| SUPPORT | on     | no burst enemy | Maw of Malmortius  | 52/106 / 52/106 / 54/106    | durability 0.152 / 0.147 / 0.168; damage 0.136 / 0.136 / 0.150                                |                                                                                                                                                              |
| SUPPORT | on     | no burst enemy | Immortal Shieldbow | 104/106 / 104/106 / 105/106 | durability 0.054 / 0.040 / 0.048                                                              |                                                                                                                                                              |
| TOP     | off    | burst enemies  | Protoplasm Harness | 51/106 / 49/106 / 50/106    | durability 0.284 / 0.327 / 0.327; utility 0.200 / 0.247 / 0.247                               |                                                                                                                                                              |
| TOP     | off    | burst enemies  | Sterak's Gage      | 76/106 / 43/106 / 46/106    | durability 0.171 / 0.225 / 0.225; damage 0 / 0.390 / 0.390                                    |                                                                                                                                                              |
| TOP     | off    | burst enemies  | Maw of Malmortius  | 11/106 / 18/106 / 18/106    | durability 0.136 / 0.142 / 0.142                                                              | held (score +0.076; gap to the item above 0.011 / 0.047): analyticWeight 0.464 x z (contextWeight 0.00026)                                                   |
| TOP     | off    | burst enemies  | Immortal Shieldbow | 29/106 / 34/106 / 30/106    | durability 0.053 / 0.080 / 0.080                                                              |                                                                                                                                                              |
| TOP     | off    | no burst enemy | Protoplasm Harness | 51/106 / 53/106 / 54/106    | durability 0.286 / 0.293 / 0.293; utility 0.200 / 0.226 / 0.226                               |                                                                                                                                                              |
| TOP     | off    | no burst enemy | Sterak's Gage      | 75/106 / 48/106 / 50/106    | durability 0.172 / 0.199 / 0.199; damage 0 / 0.390 / 0.390                                    |                                                                                                                                                              |
| TOP     | off    | no burst enemy | Maw of Malmortius  | 12/106 / 19/106 / 17/106    | durability 0.137 / 0.131 / 0.131                                                              |                                                                                                                                                              |
| TOP     | off    | no burst enemy | Immortal Shieldbow | 30/106 / 41/106 / 40/106    | durability 0.054 / 0.040 / 0.040                                                              |                                                                                                                                                              |
| TOP     | on     | burst enemies  | Protoplasm Harness | 70/106 / 69/106 / 70/106    | durability 0.284 / 0.327 / 0.327; utility 0.200 / 0.247 / 0.247                               |                                                                                                                                                              |
| TOP     | on     | burst enemies  | Sterak's Gage      | 11/106 / 6/106 / 7/106      | durability 0.171 / 0.225 / 0.225; damage 0 / 0.390 / 0.390                                    |                                                                                                                                                              |
| TOP     | on     | burst enemies  | Maw of Malmortius  | 20/106 / 21/106 / 21/106    | durability 0.136 / 0.142 / 0.142                                                              | held (score +0.017; gap to the item above 0.106 / 0.139): log prior of the observed order; analyticWeight 0.464 x z (contextWeight 0.00026)                  |
| TOP     | on     | burst enemies  | Immortal Shieldbow | 8/106 / 10/106 / 10/106     | durability 0.053 / 0.080 / 0.080                                                              | held (score +0.100; gap to the item above 0.000 / 0.004): log prior of the observed order; analyticWeight 0.464 x z (contextWeight 0.00026)                  |
| TOP     | on     | no burst enemy | Protoplasm Harness | 69/106 / 70/106 / 70/106    | durability 0.286 / 0.293 / 0.293; utility 0.200 / 0.226 / 0.226                               | held (score +0.081; gap to the item above 0.020 / 0.193): log prior of the observed order; analyticWeight 0.464 x z (contextWeight 0.00026)                  |
| TOP     | on     | no burst enemy | Sterak's Gage      | 11/106 / 6/106 / 9/106      | durability 0.172 / 0.199 / 0.199; damage 0 / 0.390 / 0.390                                    |                                                                                                                                                              |
| TOP     | on     | no burst enemy | Maw of Malmortius  | 20/106 / 21/106 / 21/106    | durability 0.137 / 0.131 / 0.131                                                              | held (score +0.010; gap to the item above 0.127 / 0.158): log prior of the observed order; analyticWeight 0.464 x z (contextWeight 0.00026)                  |
| TOP     | on     | no burst enemy | Immortal Shieldbow | 8/106 / 10/106 / 11/106     | durability 0.054 / 0.040 / 0.040                                                              |                                                                                                                                                              |
| JUNGLE  | off    | burst enemies  | Protoplasm Harness | 48/103 / 51/103 / 51/103    | durability 0.377 / 0.417 / 0.417; utility 0.200 / 0.247 / 0.247                               | held (score -0.005; gap to the item above 0.035 / 0.040): analyticWeight 0.521 x z (contextWeight 0.0003)                                                    |
| JUNGLE  | off    | burst enemies  | Sterak's Gage      | 73/103 / 46/103 / 46/103    | durability 0.228 / 0.269 / 0.269; damage 0 / 0.267 / 0.267                                    | held (score -0.022; gap to the item above 0.005 / 0.018): analyticWeight 0.521 x z (contextWeight 0.0003)                                                    |
| JUNGLE  | off    | burst enemies  | Maw of Malmortius  | 5/103 / 7/103 / 7/103       | durability 0.212 / 0.249 / 0.249                                                              | held (score +0.049; gap to the item above 0.083 / 0.121): analyticWeight 0.521 x z (contextWeight 0.0003)                                                    |
| JUNGLE  | off    | burst enemies  | Immortal Shieldbow | 27/103 / 26/103 / 25/103    | durability 0.069 / 0.104 / 0.104                                                              |                                                                                                                                                              |
| JUNGLE  | off    | no burst enemy | Protoplasm Harness | 48/103 / 52/103 / 52/103    | durability 0.380 / 0.382 / 0.382; utility 0.200 / 0.226 / 0.226                               | held (score -0.010; gap to the item above 0.053 / 0.054): analyticWeight 0.521 x z (contextWeight 0.0003)                                                    |
| JUNGLE  | off    | no burst enemy | Sterak's Gage      | 73/103 / 47/103 / 50/103    | durability 0.230 / 0.250 / 0.250; damage 0 / 0.267 / 0.267                                    |                                                                                                                                                              |
| JUNGLE  | off    | no burst enemy | Maw of Malmortius  | 4/103 / 7/103 / 8/103       | durability 0.215 / 0.220 / 0.220                                                              |                                                                                                                                                              |
| JUNGLE  | off    | no burst enemy | Immortal Shieldbow | 27/103 / 35/103 / 34/103    | durability 0.070 / 0.052 / 0.052                                                              |                                                                                                                                                              |
| JUNGLE  | on     | burst enemies  | Protoplasm Harness | 62/103 / 62/103 / 53/103    | durability 0.377 / 0.417 / 0.417; utility 0.200 / 0.247 / 0.247                               |                                                                                                                                                              |
| JUNGLE  | on     | burst enemies  | Sterak's Gage      | 40/103 / 37/103 / 33/103    | durability 0.228 / 0.269 / 0.269; damage 0 / 0.267 / 0.267                                    |                                                                                                                                                              |
| JUNGLE  | on     | burst enemies  | Maw of Malmortius  | 15/103 / 15/103 / 16/103    | durability 0.212 / 0.249 / 0.249                                                              |                                                                                                                                                              |
| JUNGLE  | on     | burst enemies  | Immortal Shieldbow | 6/103 / 6/103 / 6/103       | durability 0.069 / 0.104 / 0.104                                                              | held (score +0.125; gap to the item above 0.340 / 0.193): log prior of the observed order; analyticWeight 0.521 x z (contextWeight 0.0003)                   |
| JUNGLE  | on     | no burst enemy | Protoplasm Harness | 63/103 / 62/103 / 55/103    | durability 0.380 / 0.382 / 0.382; utility 0.200 / 0.226 / 0.226                               |                                                                                                                                                              |
| JUNGLE  | on     | no burst enemy | Sterak's Gage      | 40/103 / 37/103 / 33/103    | durability 0.230 / 0.250 / 0.250; damage 0 / 0.267 / 0.267                                    |                                                                                                                                                              |
| JUNGLE  | on     | no burst enemy | Maw of Malmortius  | 15/103 / 15/103 / 16/103    | durability 0.215 / 0.220 / 0.220                                                              |                                                                                                                                                              |
| JUNGLE  | on     | no burst enemy | Immortal Shieldbow | 6/103 / 6/103 / 6/103       | durability 0.070 / 0.052 / 0.052                                                              | held (score +0.111; gap to the item above 0.427 / 0.294): log prior of the observed order; analyticWeight 0.521 x z (contextWeight 0.0003)                   |

### Attack-speed reduction

| Role    | Priors | Game                 | Item         | Rank P0 / P2 / P4         | Term gains P0 / P2 / P4 (changed only)                         | Where the rank holds (P2 -> P4)                                                                                                            |
| ------- | ------ | -------------------- | ------------ | ------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| SUPPORT | off    | basic-attack enemies | Frozen Heart | 61/106 / 50/106 / 24/106  | durability 0.125 / 0.317 / 0.359; damage 0.182 / 0.182 / 0.200 |                                                                                                                                            |
| SUPPORT | off    | caster enemies       | Frozen Heart | 87/106 / 105/106 / 75/106 | durability 0.071 / 0.074 / 0.085; damage 0.182 / 0.182 / 0.200 |                                                                                                                                            |
| SUPPORT | on     | basic-attack enemies | Frozen Heart | 21/106 / 20/106 / 17/106  | durability 0.125 / 0.317 / 0.359; damage 0.182 / 0.182 / 0.200 |                                                                                                                                            |
| SUPPORT | on     | caster enemies       | Frozen Heart | 22/106 / 24/106 / 22/106  | durability 0.071 / 0.074 / 0.085; damage 0.182 / 0.182 / 0.200 |                                                                                                                                            |
| TOP     | off    | basic-attack enemies | Frozen Heart | 76/106 / 52/106 / 54/106  | durability 0.131 / 0.305 / 0.305                               |                                                                                                                                            |
| TOP     | off    | caster enemies       | Frozen Heart | 81/106 / 80/106 / 83/106  | durability 0.103 / 0.105 / 0.105                               |                                                                                                                                            |
| TOP     | on     | basic-attack enemies | Frozen Heart | 43/106 / 38/106 / 43/106  | durability 0.131 / 0.305 / 0.305                               |                                                                                                                                            |
| TOP     | on     | caster enemies       | Frozen Heart | 48/106 / 48/106 / 50/106  | durability 0.103 / 0.105 / 0.105                               |                                                                                                                                            |
| JUNGLE  | off    | basic-attack enemies | Frozen Heart | 85/103 / 62/103 / 63/103  | durability 0.081 / 0.246 / 0.246                               |                                                                                                                                            |
| JUNGLE  | off    | caster enemies       | Frozen Heart | 87/103 / 88/103 / 88/103  | durability 0.053 / 0.055 / 0.055                               | held (score -0.047; gap to the item above 0.047 / 0.050): analyticWeight 0.521 x z (contextWeight 0.0003)                                  |
| JUNGLE  | on     | basic-attack enemies | Frozen Heart | 41/103 / 39/103 / 39/103  | durability 0.081 / 0.246 / 0.246                               | held (score +0.199; gap to the item above 0.042 / 0.117): log prior of the observed order; analyticWeight 0.521 x z (contextWeight 0.0003) |
| JUNGLE  | on     | caster enemies       | Frozen Heart | 41/103 / 41/103 / 41/103  | durability 0.053 / 0.055 / 0.055                               | held (score +0.149; gap to the item above 0.144 / 0.223): log prior of the observed order; analyticWeight 0.521 x z (contextWeight 0.0003) |

### Healing and shielding received

| Role    | Priors | Game              | Item          | Rank P0 / P2 / P4        | Term gains P0 / P2 / P4 (changed only)                         | Where the rank holds (P2 -> P4)                                                                                                             |
| ------- | ------ | ----------------- | ------------- | ------------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| SUPPORT | off    | enchanter allies  | Spirit Visage | 5/106 / 5/106 / 5/106    | durability 0.454 / 0.549 / 0.611; damage 0.091 / 0.091 / 0.100 | held (score +0.438; gap to the item above 0.019 / 0.027): value channel analyticWeight 0.169 x z + contextWeight 0.989 x zc                 |
| SUPPORT | off    | no enchanter ally | Spirit Visage | 33/106 / 35/106 / 33/106 | durability 0.450 / 0.495 / 0.546; damage 0.091 / 0.091 / 0.100 |                                                                                                                                             |
| SUPPORT | on     | enchanter allies  | Spirit Visage | 36/106 / 35/106 / 33/106 | durability 0.454 / 0.549 / 0.611; damage 0.091 / 0.091 / 0.100 |                                                                                                                                             |
| SUPPORT | on     | no enchanter ally | Spirit Visage | 37/106 / 38/106 / 40/106 | durability 0.450 / 0.495 / 0.546; damage 0.091 / 0.091 / 0.100 |                                                                                                                                             |
| TOP     | off    | enchanter allies  | Spirit Visage | 29/106 / 27/106 / 31/106 | durability 0.353 / 0.400 / 0.400                               |                                                                                                                                             |
| TOP     | off    | no enchanter ally | Spirit Visage | 39/106 / 44/106 / 49/106 | durability 0.350 / 0.354 / 0.354                               |                                                                                                                                             |
| TOP     | on     | enchanter allies  | Spirit Visage | 38/106 / 38/106 / 36/106 | durability 0.353 / 0.400 / 0.400                               |                                                                                                                                             |
| TOP     | on     | no enchanter ally | Spirit Visage | 38/106 / 38/106 / 38/106 | durability 0.350 / 0.354 / 0.354                               | held (score +0.133; gap to the item above 0.120 / 0.073): log prior of the observed order; analyticWeight 0.464 x z (contextWeight 0.00026) |
| JUNGLE  | off    | enchanter allies  | Spirit Visage | 24/103 / 21/103 / 22/103 | durability 0.533 / 0.597 / 0.597                               |                                                                                                                                             |
| JUNGLE  | off    | no enchanter ally | Spirit Visage | 38/103 / 40/103 / 42/103 | durability 0.527 / 0.532 / 0.532                               |                                                                                                                                             |
| JUNGLE  | on     | enchanter allies  | Spirit Visage | 24/103 / 23/103 / 24/103 | durability 0.533 / 0.597 / 0.597                               |                                                                                                                                             |
| JUNGLE  | on     | no enchanter ally | Spirit Visage | 25/103 / 26/103 / 29/103 | durability 0.527 / 0.532 / 0.532                               |                                                                                                                                             |

Between the contrasting games at phase 4 (burst against no burst, basic-attack against caster enemies, enchanter allies against none), the item ranks better in the game its effect is for, or holds its rank, in every row but one (below). Ranks that do not move between the two games are all with priors, and the observed order holds them (gap to the item above, in the second game): Protoplasm Harness as SUPPORT (24 / 24, gap 0.191) and as TOP (70 / 70, gap 0.193); Sterak's Gage as SUPPORT (58 / 58, gap 0.015) and as JUNGLE (33 / 33, gap 0.120); Maw of Malmortius as TOP (21 / 21, gap 0.158) and as JUNGLE (16 / 16, gap 0.181); Immortal Shieldbow as JUNGLE (6 / 6, gap 0.294). Without priors, only Maw of Malmortius as TOP ranks one place worse against burst (18 against 17) although its score is higher (-4.028 against -4.062): other durability items gain more.

**Probe with priors: is the item on the Game screen?** (follow-up). The same probe games with the role's priors, at phase 0 (`506ecd3`), phase 2 (`fb9b3b4`) and phase 4. Each cell: rank, score, and whether the item is among the options the Game screen shows (the first `topItems` = 3 picks; boots are ranked apart). Where it is not, the part of the score gap to the last shown pick that weighs most, among the parts of the score: observed order (log prior), context lifts, value weight (`analyticWeight x z`), context weight (`contextWeight x zc`) and timing; each part is measured by rerunning with that weight at zero (`probe-priors.ts` in the scratch scripts). The named part can exceed the gap when another part favours the item.

### Low-health heal or shield

| Role    | Item               | Game           | Phase 0                                                 | Phase 2                                                 | Phase 4                                                 |
| ------- | ------------------ | -------------- | ------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------- |
| SUPPORT | Protoplasm Harness | burst enemies  | 23, -9.72, not shown: observed order (7.52 of 7.55)     | 22, -9.67, not shown: observed order (7.52 of 7.51)     | 24, -9.28, not shown: observed order (7.40 of 7.32)     |
| SUPPORT | Sterak's Gage      | burst enemies  | 49, -12.25, not shown: observed order (10.23 of 10.08)  | 49, -12.24, not shown: observed order (10.23 of 10.08)  | 58, -12.37, not shown: observed order (10.13 of 10.40)  |
| SUPPORT | Maw of Malmortius  | burst enemies  | 52, -12.33, not shown: observed order (9.99 of 10.16)   | 51, -12.30, not shown: observed order (9.99 of 10.14)   | 53, -12.09, not shown: observed order (9.88 of 10.13)   |
| SUPPORT | Immortal Shieldbow | burst enemies  | 104, -14.46, not shown: observed order (12.14 of 12.29) | 104, -14.44, not shown: observed order (12.15 of 12.28) | 100, -14.56, not shown: observed order (12.14 of 12.59) |
| SUPPORT | Protoplasm Harness | no burst enemy | 23, -9.73, not shown: observed order (7.52 of 7.56)     | 24, -9.76, not shown: observed order (7.52 of 7.58)     | 24, -9.43, not shown: observed order (7.40 of 7.46)     |
| SUPPORT | Sterak's Gage      | no burst enemy | 49, -12.26, not shown: observed order (10.23 of 10.08)  | 49, -12.26, not shown: observed order (10.23 of 10.09)  | 58, -12.39, not shown: observed order (10.13 of 10.42)  |
| SUPPORT | Maw of Malmortius  | no burst enemy | 52, -12.35, not shown: observed order (9.99 of 10.18)   | 52, -12.36, not shown: observed order (10.00 of 10.19)  | 54, -12.16, not shown: observed order (9.88 of 10.19)   |
| SUPPORT | Immortal Shieldbow | no burst enemy | 104, -14.47, not shown: observed order (12.15 of 12.30) | 104, -14.48, not shown: observed order (12.15 of 12.30) | 105, -14.66, not shown: observed order (12.16 of 12.69) |
| TOP     | Protoplasm Harness | burst enemies  | 70, -9.48, not shown: observed order (7.46 of 7.99)     | 69, -9.45, not shown: observed order (7.45 of 7.87)     | 70, -9.35, not shown: observed order (7.29 of 7.96)     |
| TOP     | Sterak's Gage      | burst enemies  | 11, -4.69, not shown: observed order (2.28 of 3.20)     | 6, -4.34, not shown: observed order (2.28 of 2.76)      | 7, -4.33, not shown: observed order (2.25 of 2.94)      |
| TOP     | Maw of Malmortius  | burst enemies  | 20, -5.27, not shown: observed order (3.60 of 3.78)     | 21, -5.33, not shown: observed order (3.60 of 3.75)     | 21, -5.31, not shown: observed order (3.57 of 3.92)     |
| TOP     | Immortal Shieldbow | burst enemies  | 8, -4.44, not shown: observed order (2.46 of 2.95)      | 10, -4.45, not shown: observed order (2.46 of 2.87)     | 10, -4.35, not shown: observed order (2.43 of 2.96)     |
| TOP     | Protoplasm Harness | no burst enemy | 69, -9.47, not shown: observed order (7.46 of 7.99)     | 70, -9.51, not shown: observed order (7.46 of 7.94)     | 70, -9.43, not shown: observed order (7.30 of 8.04)     |
| TOP     | Sterak's Gage      | no burst enemy | 11, -4.69, not shown: observed order (2.28 of 3.21)     | 6, -4.37, not shown: observed order (2.28 of 2.80)      | 9, -4.38, not shown: observed order (2.25 of 3.00)      |
| TOP     | Maw of Malmortius  | no burst enemy | 20, -5.26, not shown: observed order (3.60 of 3.78)     | 21, -5.34, not shown: observed order (3.60 of 3.77)     | 21, -5.33, not shown: observed order (3.57 of 3.94)     |
| TOP     | Immortal Shieldbow | no burst enemy | 8, -4.44, not shown: observed order (2.46 of 2.95)      | 10, -4.51, not shown: observed order (2.46 of 2.95)     | 11, -4.43, not shown: observed order (2.43 of 3.05)     |
| JUNGLE  | Protoplasm Harness | burst enemies  | 62, -8.59, not shown: observed order (5.20 of 6.22)     | 62, -8.59, not shown: observed order (4.92 of 6.20)     | 53, -7.86, not shown: observed order (4.80 of 5.54)     |
| JUNGLE  | Sterak's Gage      | burst enemies  | 40, -6.80, not shown: observed order (2.51 of 4.43)     | 37, -6.37, not shown: observed order (2.23 of 3.98)     | 33, -5.42, not shown: observed order (2.26 of 3.11)     |
| JUNGLE  | Maw of Malmortius  | burst enemies  | 15, -3.65, not shown: observed order (1.75 of 1.27)     | 15, -3.68, not shown: observed order (1.47 of 1.30)     | 16, -3.70, not shown: observed order (1.50 of 1.39)     |
| JUNGLE  | Immortal Shieldbow | burst enemies  | 6, -2.78, not shown: observed order (0.35 of 0.40)      | 6, -2.81, not shown: value weight (0.20 of 0.42)        | 6, -2.68, not shown: value weight (0.24 of 0.37)        |
| JUNGLE  | Protoplasm Harness | no burst enemy | 63, -8.58, not shown: observed order (5.08 of 6.20)     | 62, -8.65, not shown: observed order (4.93 of 6.26)     | 55, -7.92, not shown: observed order (4.81 of 5.60)     |
| JUNGLE  | Sterak's Gage      | no burst enemy | 40, -6.80, not shown: observed order (2.39 of 4.42)     | 37, -6.39, not shown: observed order (2.23 of 4.00)     | 33, -5.45, not shown: observed order (2.26 of 3.13)     |
| JUNGLE  | Maw of Malmortius  | no burst enemy | 15, -3.64, not shown: observed order (1.63 of 1.26)     | 15, -3.72, not shown: observed order (1.47 of 1.33)     | 16, -3.75, not shown: observed order (1.50 of 1.43)     |
| JUNGLE  | Immortal Shieldbow | no burst enemy | 6, -2.78, not shown: observed order (0.23 of 0.40)      | 6, -2.88, not shown: value weight (0.27 of 0.49)        | 6, -2.77, not shown: value weight (0.32 of 0.45)        |

### Attack-speed reduction

| Role    | Item         | Game                 | Phase 0                                             | Phase 2                                             | Phase 4                                             |
| ------- | ------------ | -------------------- | --------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------- |
| SUPPORT | Frozen Heart | basic-attack enemies | 21, -9.57, not shown: observed order (6.62 of 7.40) | 20, -9.43, not shown: observed order (6.62 of 7.25) | 17, -8.60, not shown: observed order (6.55 of 6.63) |
| SUPPORT | Frozen Heart | caster enemies       | 22, -9.69, not shown: observed order (6.62 of 7.56) | 24, -9.82, not shown: observed order (6.62 of 7.69) | 22, -9.28, not shown: observed order (6.55 of 7.30) |
| TOP     | Frozen Heart | basic-attack enemies | 43, -6.92, not shown: observed order (4.94 of 5.44) | 38, -6.63, not shown: observed order (4.94 of 5.07) | 43, -6.92, not shown: observed order (4.89 of 5.53) |
| TOP     | Frozen Heart | caster enemies       | 48, -7.62, not shown: observed order (5.57 of 5.91) | 48, -7.65, not shown: observed order (4.94 of 6.12) | 50, -7.57, not shown: observed order (4.90 of 6.19) |
| JUNGLE  | Frozen Heart | basic-attack enemies | 41, -6.80, not shown: observed order (3.21 of 4.43) | 39, -6.54, not shown: observed order (3.05 of 4.15) | 39, -6.34, not shown: observed order (3.05 of 4.02) |
| JUNGLE  | Frozen Heart | caster enemies       | 41, -6.85, not shown: observed order (3.33 of 4.46) | 41, -6.87, not shown: observed order (3.05 of 4.48) | 41, -6.72, not shown: observed order (3.05 of 4.40) |

### Healing and shielding received

| Role    | Item          | Game              | Phase 0                                              | Phase 2                                              | Phase 4                                              |
| ------- | ------------- | ----------------- | ---------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------- |
| SUPPORT | Spirit Visage | enchanter allies  | 36, -10.76, not shown: observed order (9.05 of 8.68) | 35, -10.75, not shown: observed order (9.05 of 8.66) | 33, -10.37, not shown: observed order (8.93 of 8.50) |
| SUPPORT | Spirit Visage | no enchanter ally | 37, -11.10, not shown: observed order (9.06 of 8.92) | 38, -11.12, not shown: observed order (9.06 of 8.94) | 40, -10.93, not shown: observed order (8.94 of 8.96) |
| TOP     | Spirit Visage | enchanter allies  | 38, -6.58, not shown: observed order (4.55 of 5.07)  | 38, -6.54, not shown: observed order (4.55 of 4.94)  | 36, -6.36, not shown: observed order (4.50 of 4.94)  |
| TOP     | Spirit Visage | no enchanter ally | 38, -6.65, not shown: observed order (4.55 of 5.17)  | 38, -6.70, not shown: observed order (4.55 of 5.13)  | 38, -6.57, not shown: observed order (4.50 of 5.18)  |
| JUNGLE  | Spirit Visage | enchanter allies  | 24, -5.04, not shown: observed order (2.60 of 2.68)  | 23, -4.99, not shown: observed order (2.60 of 2.55)  | 24, -4.88, not shown: observed order (2.43 of 2.48)  |
| JUNGLE  | Spirit Visage | no enchanter ally | 25, -5.14, not shown: observed order (2.60 of 2.76)  | 26, -5.20, not shown: observed order (2.44 of 2.81)  | 29, -5.13, not shown: observed order (2.43 of 2.81)  |

No probe item is among the shown options in any game, role or phase with priors. The observed order holds it in 36 of 36 rows at phase 0 and 34 of 36 at phases 2 and 4: its log-prior gap to the last shown pick is 1.5 to 12.2 points of score, while the scores move by -0.29 to +0.95 between phase 2 and phase 4. The exception is Immortal Shieldbow as JUNGLE (rank 6 in both games): the third pick (Voltaic Cyclosword) leads it by 0.37 with burst enemies and 0.45 without, of which the value weight 0.24 and 0.32, the observed order 0.09 and the context lifts 0.03 (phase 2: 0.20 and 0.27 of 0.42 and 0.49, the lifts 0.15). The context weight is never the main part.

## 9. Cost

One Game-screen snapshot (finished items, boots, both scenarios), measured as D-177 did: Node on the development Mac, inputs of `packages/engine/test/item-model-fixture.ts`, SUPPORT, TOP and JUNGLE at slots 1 to 5, median of 30 calls after 5 warm-up calls (`data/raw/scratch/snapshot-bench.ts`): 10.1-19.1 ms (TOP slot 5 the slowest; the slowest single call 45.5 ms, TOP slot 3). With the previous weights the same script gives 10.3-19.5 ms: the weights do not change the cost; the effects valued since phase 2 do (D-177: 12-17 ms). Budget: 50 ms per snapshot at the 2 s poll. `item-model-report` time per decision (full ranking, no scenarios): 16.2-17.4 ms (D-177 after 12.9 ms, phase 2 15.5-17.6 ms).

## 10. Fixture

`pnpm etl item-model-fixture --patch-dir=data/public/16.24 --out=packages/engine/test/fixtures/item-model --train=16.23` rewrites the fixture byte for byte (no diff after the size commit, whose `item-shop.json` came from the same kept module). README updated.

## 11. Release path

- **First scheduled run after merge.** The runner starts without `data/public`: it is gitignored, and the job downloads only the database asset of the state release (no `pnpm etl pull`, no cache or artifact of `data/public`). `pnpm etl static` (step "Import latest static data") writes `item-shop.json` with the checked-out code, so `schemaVersion` 3; for the database's patch, the presence check in "Import static data for the database's latest patch" can only see a file this run wrote. A failed wiki fetch writes no file; the export then omits it and its item priors.
- **A version 2 file beside a version 3 app.** Not through the scheduled job, for the reason above, so the workflow keeps its presence check. It can happen through a manual `pnpm etl publish-public` from a machine whose `data/public/<patch>/item-shop.json` is still version 2: `pnpm etl export` carries the optional static files into the manifest without reading their version. The app then treats it as absent: `game-items.ts` reads the draft model files with `safeParse` and returns nothing on failure, so the Game screen keeps the previous advice (tested: "treats a version-2 item-shop.json as absent and keeps the previous advice"); the export also omits `roles/<ROLE>/item-priors.json` for an unreadable shop. In the app's cache, a file from an earlier download survives a refresh whose archive lacks it (cache writes are per file), but a file the current manifest does not list is never read.
- **An already installed app.** No desktop release exists: `release.yml` publishes on `v*` tags and there is none, locally or on `origin` (`git ls-remote --tags`). A build of `main` does not read `item-shop.json` at all: it accepts the archive (same manifest schema version 10, sha256 checks pass) and parses the extra files without a schema, so a version 3 file changes nothing for it.

## What could not be verified

- No Tauri window was run: the Game screen with the new weights is checked through the desktop unit tests only.
- The baseline column is a recorded output, not re-run (its commit was not recorded). The D-177 "after" column was re-run in the follow-up at `506ecd3` and is identical.
- Timings come from one development Mac, with no other load except where stated (the phase 2 column of the report ran beside the calibration).
- The content of the live `data-latest` asset was not downloaded.
