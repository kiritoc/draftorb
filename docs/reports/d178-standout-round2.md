# D-178 second measurement round: the narrower stand-out pick

Measured on 2026-12-16, branch `feat/bl-082-standout-round2`, priors on, on the same recorded decisions as the phase-4 calibration (state release `state-20261213T0951Z`; `pnpm etl item-model-report` reproduces the cells of `d177-phase4-calibration.md` exactly). Round 1: [d177-standout-pick.md](./d177-standout-pick.md). Definition, owner decisions and stop rule: the D-178 amendment of 2026-12-16. Scripts: `standout2-*.ts`, `reference-field.ts`, `bench2.ts` in [d177-scratch-scripts.md](./d177-scratch-scripts.md) (`data/raw/scratch/`, gitignored).

**Outcome: the stop rule was not met.** At every threshold the pick is a property-selected item in 0 of 9 "for" games and 0 of 9 contrasting games (the rule needs at least 6 of 9 "for"). Per the rule fixed before the run, D-178 is "measured twice, not retained" and the code (`draft-standout.ts`, its tests, its export, the `field` option of `prepareDraft`) is removed in this pull request. Both reports stay as the record.

## Definition (round 2, as measured)

The owner's seven decisions of 2026-10-16 (D-178 amendment):

1. Leads are out of the context part: base weights on both sides.
2. Reference team: for the pick only, the measured average enemy field of the role replaces the neutral priors. `neutralField` and `neutralSignals` do not change — the ranking uses them.
3. Effects only: for each candidate, its value with its effects minus its value with the effects removed (stats kept, same purchase path), in this game, minus the same difference against the reference team.
4. Reason: the Battlefield signal that carries most of that difference. Leads and frontline need cannot be a reason.
5. Candidates, the first-item lane rule and the scale (sd of the candidates' game values) stay as in round 1.
6. Threshold not chosen: 0.5, 1.0, 1.5 and 2.0 sd reported.
7. "Pick is the item bought" is not a success criterion; reported for continuity only.

Because the finished item enters the purchase path only at its last step, the horizon mean of the effects' difference is the finished inventory's difference times the share of the horizon left. The pick exists only at or above the threshold; ties go to the lower item id.

## Reference team per role (16.23 decisions)

Every signal `neutralField` replaces, measured on all recorded 16.23 decisions of the role (`reference-field.ts`): mean and spread (sd) beside the neutral value. `alliesBring` is a set, not a scalar: a family enters the reference when allies bring it in at least half of the role's decisions — no family reaches that share in any role, so the reference set is empty, as the neutral one.

| Role    |     n | Signal         | Reference mean | Spread (sd) | Neutral value |
| ------- | ----: | -------------- | -------------: | ----------: | ------------: |
| ADC     | 41059 | physicalShare  |          0.615 |       0.185 |         0.550 |
| ADC     | 41059 | healing        |          0.128 |       0.107 |         0.300 |
| ADC     | 41059 | shields        |          0.059 |       0.068 |         0.200 |
| ADC     | 41059 | burst          |          0.299 |       0.204 |         0.350 |
| ADC     | 41059 | crowdControl   |          0.458 |       0.072 |         0.550 |
| ADC     | 41059 | autoReliance   |          0.523 |       0.151 |         0.400 |
| ADC     | 41059 | critShare      |          0.064 |       0.100 |         0.050 |
| ADC     | 41059 | allyHealing    |          0.056 |       0.060 |         0.300 |
| ADC     | 41059 | allyShielding  |          0.062 |       0.055 |         0.200 |
| ADC     | 41059 | alliesPhysical |          0.412 |       0.215 |         0.550 |
| JUNGLE  | 56921 | physicalShare  |          0.618 |       0.251 |         0.550 |
| JUNGLE  | 56921 | healing        |          0.094 |       0.109 |         0.300 |
| JUNGLE  | 56921 | shields        |          0.044 |       0.071 |         0.200 |
| JUNGLE  | 56921 | burst          |          0.342 |       0.274 |         0.350 |
| JUNGLE  | 56921 | crowdControl   |          0.460 |       0.105 |         0.550 |
| JUNGLE  | 56921 | autoReliance   |          0.476 |       0.156 |         0.400 |
| JUNGLE  | 56921 | critShare      |          0.049 |       0.086 |         0.050 |
| JUNGLE  | 56921 | allyHealing    |          0.055 |       0.059 |         0.300 |
| JUNGLE  | 56921 | allyShielding  |          0.061 |       0.055 |         0.200 |
| JUNGLE  | 56921 | alliesPhysical |          0.560 |       0.199 |         0.550 |
| MID     | 59159 | physicalShare  |          0.543 |       0.213 |         0.550 |
| MID     | 59159 | healing        |          0.093 |       0.105 |         0.300 |
| MID     | 59159 | shields        |          0.038 |       0.062 |         0.200 |
| MID     | 59159 | burst          |          0.427 |       0.241 |         0.350 |
| MID     | 59159 | crowdControl   |          0.452 |       0.083 |         0.550 |
| MID     | 59159 | autoReliance   |          0.428 |       0.152 |         0.400 |
| MID     | 59159 | critShare      |          0.042 |       0.078 |         0.050 |
| MID     | 59159 | allyHealing    |          0.054 |       0.058 |         0.300 |
| MID     | 59159 | allyShielding  |          0.060 |       0.055 |         0.200 |
| MID     | 59159 | alliesPhysical |          0.674 |       0.206 |         0.550 |
| SUPPORT | 48423 | physicalShare  |          0.630 |       0.192 |         0.550 |
| SUPPORT | 48423 | healing        |          0.110 |       0.090 |         0.300 |
| SUPPORT | 48423 | shields        |          0.051 |       0.061 |         0.200 |
| SUPPORT | 48423 | burst          |          0.281 |       0.211 |         0.350 |
| SUPPORT | 48423 | crowdControl   |          0.457 |       0.072 |         0.550 |
| SUPPORT | 48423 | autoReliance   |          0.538 |       0.159 |         0.400 |
| SUPPORT | 48423 | critShare      |          0.042 |       0.082 |         0.050 |
| SUPPORT | 48423 | allyHealing    |          0.051 |       0.054 |         0.300 |
| SUPPORT | 48423 | allyShielding  |          0.050 |       0.053 |         0.200 |
| SUPPORT | 48423 | alliesPhysical |          0.717 |       0.245 |         0.550 |
| TOP     | 55260 | physicalShare  |          0.628 |       0.215 |         0.550 |
| TOP     | 55260 | healing        |          0.105 |       0.108 |         0.300 |
| TOP     | 55260 | shields        |          0.042 |       0.067 |         0.200 |
| TOP     | 55260 | burst          |          0.300 |       0.223 |         0.350 |
| TOP     | 55260 | crowdControl   |          0.471 |       0.102 |         0.550 |
| TOP     | 55260 | autoReliance   |          0.483 |       0.136 |         0.400 |
| TOP     | 55260 | critShare      |          0.044 |       0.079 |         0.050 |
| TOP     | 55260 | allyHealing    |          0.055 |       0.059 |         0.300 |
| TOP     | 55260 | allyShielding  |          0.061 |       0.055 |         0.200 |
| TOP     | 55260 | alliesPhysical |          0.562 |       0.200 |         0.550 |

`alliesBring` families never reach a 50 % share in any role (largest: ADC `armorShred` 9.1 %, JUNGLE `magicShred` 7.3 %, MID `armorShred` 6.9 %, SUPPORT `magicShred` 5.1 %, TOP `magicShred` 6.3 %). The measured fields differ most from the neutral priors on `healing`, `shields`, `allyHealing` and `allyShielding` (the neutral field assumes far more sustain than recorded games show) and on `alliesPhysical` for MID and SUPPORT (0.67 / 0.72 against 0.55).

## a. Probe (slot 2, the role's priors)

Property-selected items: low-health Protoplasm Harness, Sterak's Gage, Maw of Malmortius, Immortal Shieldbow; attack-speed reduction Frozen Heart; healing received Spirit Visage. "Best item of the case" is the case's best item among the candidates not shown, by context part, with its rank by context (1 = it is the pick). "Property-selected" says whether the stand-out candidate is one of the case's items ("this case") — a candidate of another case's item counts as no.

| Case                           | Role    | Game                 | Shown (top 3)                                       | Stand-out candidate | Context (sd) | Signal (part, sd)     | Property-selected | Best item of the case: context (sd), rank by context |
| ------------------------------ | ------- | -------------------- | --------------------------------------------------- | ------------------- | -----------: | --------------------- | ----------------- | ---------------------------------------------------- |
| Low-health heal or shield      | SUPPORT | burst enemies        | Redemption, Dawncore, Mikael's Blessing             | Banshee's Veil      |         0.09 | burst (0.08)          | no                | Protoplasm Harness: 0.08, 3                          |
| Low-health heal or shield      | SUPPORT | no burst enemy       | Redemption, Dawncore, Mikael's Blessing             | Knight's Vow        |         0.17 | burst (0.16)          | no                | Maw of Malmortius: 0.00, 11                          |
| Low-health heal or shield      | TOP     | burst enemies        | Death's Dance, Experimental Hexplate, Stridebreaker | Banshee's Veil      |         0.70 | burst (0.62)          | no                | Immortal Shieldbow: 0.12, 5                          |
| Low-health heal or shield      | TOP     | no burst enemy       | Death's Dance, Experimental Hexplate, Stridebreaker | Force of Nature     |         0.13 | physicalShare (0.13)  | no                | Maw of Malmortius: 0.01, 5                           |
| Low-health heal or shield      | JUNGLE  | burst enemies        | Black Cleaver, Death's Dance, Voltaic Cyclosword    | Banshee's Veil      |         0.62 | burst (0.50)          | no                | Maw of Malmortius: 0.14, 5                           |
| Low-health heal or shield      | JUNGLE  | no burst enemy       | Black Cleaver, Death's Dance, Voltaic Cyclosword    | Force of Nature     |         0.30 | physicalShare (0.30)  | no                | Maw of Malmortius: 0.03, 5                           |
| Attack-speed reduction         | SUPPORT | basic-attack enemies | Redemption, Dawncore, Mikael's Blessing             | Knight's Vow        |         0.17 | burst (0.16)          | no                | Frozen Heart: 0.11, 2                                |
| Attack-speed reduction         | SUPPORT | caster enemies       | Redemption, Dawncore, Mikael's Blessing             | Force of Nature     |         0.13 | physicalShare (0.13)  | no                | Frozen Heart: -0.28, 102                             |
| Attack-speed reduction         | TOP     | basic-attack enemies | Death's Dance, Experimental Hexplate, Stridebreaker | Frozen Heart        |         0.21 | autoReliance (0.24)   | yes, this case    | Frozen Heart: 0.21, 1                                |
| Attack-speed reduction         | TOP     | caster enemies       | Death's Dance, Experimental Hexplate, Stridebreaker | Banshee's Veil      |         0.74 | burst (0.62)          | no                | Frozen Heart: -0.55, 103                             |
| Attack-speed reduction         | JUNGLE  | basic-attack enemies | Black Cleaver, Death's Dance, Voltaic Cyclosword    | Force of Nature     |         0.28 | physicalShare (0.28)  | no                | Frozen Heart: 0.15, 2                                |
| Attack-speed reduction         | JUNGLE  | caster enemies       | Black Cleaver, Death's Dance, Voltaic Cyclosword    | Banshee's Veil      |         0.63 | burst (0.48)          | no                | Frozen Heart: -0.46, 100                             |
| Healing and shielding received | SUPPORT | enchanter allies     | Redemption, Dawncore, Mikael's Blessing             | Abyssal Mask        |         0.41 | alliesPhysical (0.41) | no                | Spirit Visage: 0.10, 4                               |
| Healing and shielding received | SUPPORT | no enchanter ally    | Redemption, Dawncore, Mikael's Blessing             | Knight's Vow        |         0.09 | burst (0.08)          | no                | Spirit Visage: 0.01, 7                               |
| Healing and shielding received | TOP     | enchanter allies     | Death's Dance, Experimental Hexplate, Stridebreaker | Spirit Visage       |         0.16 | allyHealing (0.08)    | yes, this case    | Spirit Visage: 0.16, 1                               |
| Healing and shielding received | TOP     | no enchanter ally    | Death's Dance, Experimental Hexplate, Stridebreaker | Force of Nature     |         0.11 | physicalShare (0.11)  | no                | Spirit Visage: -0.03, 96                             |
| Healing and shielding received | JUNGLE  | enchanter allies     | Black Cleaver, Death's Dance, Voltaic Cyclosword    | Force of Nature     |         0.27 | physicalShare (0.27)  | no                | Spirit Visage: 0.19, 2                               |
| Healing and shielding received | JUNGLE  | no enchanter ally    | Black Cleaver, Death's Dance, Voltaic Cyclosword    | Force of Nature     |         0.28 | physicalShare (0.28)  | no                | Spirit Visage: -0.03, 94                             |

**Stop-rule counts** (property-selected item of the case among the 9 "for" / 9 contrasting games; a pick exists only at or above the threshold):

| Threshold | "For" games        | Contrasting games  |
| --------- | ------------------ | ------------------ |
| 0.5 sd    | 0/9 (picks in 2/9) | 0/9 (picks in 2/9) |
| 1.0 sd    | 0/9 (picks in 0/9) | 0/9 (picks in 0/9) |
| 1.5 sd    | 0/9 (picks in 0/9) | 0/9 (picks in 0/9) |
| 2.0 sd    | 0/9 (picks in 0/9) | 0/9 (picks in 0/9) |

Two games do select a property item without a threshold — Frozen Heart as TOP against basic-attack enemies and Spirit Visage as TOP with enchanter allies — but their context parts (0.21 and 0.16 sd) stay below even the lowest threshold, and their contrasting twins select unrelated items (Banshee's Veil, 0.74 and 0.63 sd, the largest context parts of the whole probe). The effects-only definition compresses every context part below 0.75 sd: an item's effects are worth little more in the game they are for than against the role's average enemy field, because the reference team already carries most of what makes them good.

## b. The 12 scenarios

| Scenario                                    | Shown (top 3)                                               | Stand-out candidate   | Context (sd) | Signal (part, sd)    | Bought                    |
| ------------------------------------------- | ----------------------------------------------------------- | --------------------- | -----------: | -------------------- | ------------------------- |
| Shen SUPPORT, first item                    | Locket of the Iron Solari, Zeke's Convergence, Knight's Vow | Shurelya's Battlesong |         0.00 | physicalShare (0.00) | Zeke's Convergence        |
| Shen SUPPORT, second item                   | Knight's Vow, Locket of the Iron Solari, Bandlepipes        | Shurelya's Battlesong |         0.00 | physicalShare (0.00) | Locket of the Iron Solari |
| Shen TOP, first item                        | Titanic Hydra, Hollow Radiance, Zeke's Convergence          | Frozen Heart          |         0.05 | autoReliance (0.05)  | Titanic Hydra             |
| Shen TOP, fourth item                       | Force of Nature, Kaenic Rookern, Warmog's Armor             | Thornmail             |         0.57 | healing (0.57)       | Thornmail                 |
| Shen JUNGLE, first item                     | Heartsteel, Hextech Rocketbelt, Thornmail                   | Frozen Heart          |         0.12 | autoReliance (0.09)  | Dusk and Dawn             |
| Nami SUPPORT, first item                    | Echoes of Helia, Staff of Flowing Water, Moonstone Renewer  | Knight's Vow          |         0.03 | burst (0.03)         | Echoes of Helia           |
| Nami SUPPORT, third item                    | Redemption, Mikael's Blessing, Knight's Vow                 | Randuin's Omen        |         0.14 | critShare (0.14)     | Dawncore                  |
| Maokai SUPPORT, first item                  | Locket of the Iron Solari, Bandlepipes, Knight's Vow        | Force of Nature       |         0.12 | physicalShare (0.12) | Dead Man's Plate          |
| Maokai JUNGLE, first item                   | Blackfire Torch, Hextech Rocketbelt, Heartsteel             | Frozen Heart          |         0.10 | autoReliance (0.07)  | Liandry's Torment         |
| Maokai JUNGLE, third item, AP-heavy enemies | Rabadon's Deathcap, Zhonya's Hourglass, Shadowflame         | Thornmail             |         0.38 | healing (0.38)       | Thornmail                 |
| Teemo TOP, first item                       | Statikk Shiv, Dusk and Dawn, Liandry's Torment              | Knight's Vow          |         0.00 | physicalShare (0.00) | Statikk Shiv              |
| Teemo JUNGLE, first item                    | Blackfire Torch, Liandry's Torment, Hextech Rocketbelt      | Force of Nature       |         0.01 | physicalShare (0.01) | Nashor's Tooth            |

Context parts stay under 0.6 sd; two picks coincide with the item bought (Shen TOP fourth item, Maokai JUNGLE third item — both Thornmail against healing-heavy enemy teams). Signals: `physicalShare` 5, `healing` 2, `autoReliance` 2, `burst` 1, `critShare` 1 — Battlefield signals only, as decided.

## c. Recorded 16.24 decisions (the same 5,096 as `item-model-report`)

Columns: how often a pick exists; pick = bought (of all decisions, and of the decisions with a pick — continuity only, not a success criterion); how often the pick matches the bought item when the bought item was not shown; how often the same game at the reference team still has a pick (every 50th decision); stability under a poll 5 s later and two more minions (same pick or both none, among the decisions where any of the three has one; that count in brackets).

#### Threshold 0.5 sd

| Cell      |    n | Pick exists | Pick = bought (of all) | Pick = bought (of picks) | Bought not shown | Reference game has a pick | Stable (5 s, +2 cs) |
| --------- | ---: | ----------: | ---------------------: | -----------------------: | ---------------: | ------------------------: | ------------------: |
| JUNGLE 1  |  400 |         0.8 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           100.0 (3) |
| JUNGLE 2  |  400 |         1.5 |                    0.0 |                      0.0 |              0.0 |                       0.0 |            85.7 (7) |
| JUNGLE 3  |  400 |         7.5 |                    0.3 |                      3.3 |              9.1 |                       0.0 |           90.0 (30) |
| JUNGLE 4  |  400 |        18.5 |                    1.0 |                      5.4 |              8.2 |                       0.0 |           92.0 (75) |
| JUNGLE 5  |  385 |        20.5 |                    0.5 |                      2.5 |              4.4 |                       0.0 |           89.9 (79) |
| SUPPORT 1 |  400 |         0.3 |                    0.0 |                      0.0 |                - |                       0.0 |           100.0 (1) |
| SUPPORT 2 |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |             0.0 (1) |
| SUPPORT 3 |  400 |         0.8 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           100.0 (3) |
| SUPPORT 4 |  135 |         3.7 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           100.0 (5) |
| SUPPORT 5 |    7 |         0.0 |                    0.0 |                        - |                - |                         - |               - (0) |
| TOP 1     |  400 |         1.5 |                    0.3 |                     16.7 |             20.0 |                       0.0 |           100.0 (6) |
| TOP 2     |  400 |        13.3 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           96.3 (54) |
| TOP 3     |  400 |        25.8 |                    0.3 |                      1.0 |              2.4 |                       0.0 |          99.0 (104) |
| TOP 4     |  400 |        43.0 |                    2.3 |                      5.2 |              8.3 |                       0.0 |          97.7 (174) |
| TOP 5     |  169 |        57.4 |                    0.6 |                      1.0 |              1.5 |                       0.0 |           98.0 (98) |
| All       | 5096 |        12.4 |                    0.4 |                      3.0 |              5.4 |                       0.0 |          95.6 (640) |

#### Threshold 1 sd

| Cell      |    n | Pick exists | Pick = bought (of all) | Pick = bought (of picks) | Bought not shown | Reference game has a pick | Stable (5 s, +2 cs) |
| --------- | ---: | ----------: | ---------------------: | -----------------------: | ---------------: | ------------------------: | ------------------: |
| JUNGLE 1  |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| JUNGLE 2  |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| JUNGLE 3  |  400 |         0.3 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           100.0 (1) |
| JUNGLE 4  |  400 |         0.5 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           100.0 (2) |
| JUNGLE 5  |  385 |         2.1 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           100.0 (8) |
| SUPPORT 1 |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| SUPPORT 2 |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| SUPPORT 3 |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| SUPPORT 4 |  135 |         0.7 |                    0.0 |                      0.0 |                - |                       0.0 |           100.0 (1) |
| SUPPORT 5 |    7 |         0.0 |                    0.0 |                        - |                - |                         - |               - (0) |
| TOP 1     |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| TOP 2     |  400 |         1.3 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           100.0 (5) |
| TOP 3     |  400 |         3.5 |                    0.0 |                      0.0 |              0.0 |                       0.0 |          100.0 (14) |
| TOP 4     |  400 |         8.5 |                    0.5 |                      5.9 |              9.5 |                       0.0 |           97.1 (34) |
| TOP 5     |  169 |        20.1 |                    0.6 |                      2.9 |              4.5 |                       0.0 |          100.0 (34) |
| All       | 5096 |         1.9 |                    0.1 |                      3.0 |              5.4 |                       0.0 |           99.0 (99) |

#### Threshold 1.5 sd

| Cell      |    n | Pick exists | Pick = bought (of all) | Pick = bought (of picks) | Bought not shown | Reference game has a pick | Stable (5 s, +2 cs) |
| --------- | ---: | ----------: | ---------------------: | -----------------------: | ---------------: | ------------------------: | ------------------: |
| JUNGLE 1  |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| JUNGLE 2  |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| JUNGLE 3  |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| JUNGLE 4  |  400 |         0.3 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           100.0 (1) |
| JUNGLE 5  |  385 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| SUPPORT 1 |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| SUPPORT 2 |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| SUPPORT 3 |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| SUPPORT 4 |  135 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| SUPPORT 5 |    7 |         0.0 |                    0.0 |                        - |                - |                         - |               - (0) |
| TOP 1     |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| TOP 2     |  400 |         0.5 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           100.0 (2) |
| TOP 3     |  400 |         0.5 |                    0.0 |                      0.0 |                - |                       0.0 |           100.0 (2) |
| TOP 4     |  400 |         1.0 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           100.0 (4) |
| TOP 5     |  169 |         3.0 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           100.0 (5) |
| All       | 5096 |         0.3 |                    0.0 |                      0.0 |              0.0 |                       0.0 |          100.0 (14) |

#### Threshold 2 sd

| Cell      |    n | Pick exists | Pick = bought (of all) | Pick = bought (of picks) | Bought not shown | Reference game has a pick | Stable (5 s, +2 cs) |
| --------- | ---: | ----------: | ---------------------: | -----------------------: | ---------------: | ------------------------: | ------------------: |
| JUNGLE 1  |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| JUNGLE 2  |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| JUNGLE 3  |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| JUNGLE 4  |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| JUNGLE 5  |  385 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| SUPPORT 1 |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| SUPPORT 2 |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| SUPPORT 3 |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| SUPPORT 4 |  135 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| SUPPORT 5 |    7 |         0.0 |                    0.0 |                        - |                - |                         - |               - (0) |
| TOP 1     |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| TOP 2     |  400 |         0.3 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           100.0 (1) |
| TOP 3     |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| TOP 4     |  400 |         0.0 |                    0.0 |                        - |                - |                       0.0 |               - (0) |
| TOP 5     |  169 |         1.2 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           100.0 (2) |
| All       | 5096 |         0.1 |                    0.0 |                      0.0 |              0.0 |                       0.0 |           100.0 (3) |

Reason signals (share of picks at each threshold):

| Threshold |      healing |      shields |       burst |   critShare | physicalShare | autoReliance | alliesPhysical |
| --------- | -----------: | -----------: | ----------: | ----------: | ------------: | -----------: | -------------: |
| 0.5 sd    | 48.4 % (306) | 22.0 % (139) | 12.0 % (76) | 10.0 % (63) |    5.2 % (33) |   2.1 % (13) |      0.3 % (2) |
| 1.0 sd    |  68.7 % (68) |  18.2 % (18) | 10.1 % (10) |   2.0 % (2) |             - |    1.0 % (1) |              - |
| 1.5 sd    |  78.6 % (11) |   21.4 % (3) |           - |           - |             - |            - |              - |
| 2.0 sd    |    100 % (3) |            - |           - |           - |             - |            - |              - |

Reading: the effects-only context part is far smaller than round 1's — a pick exists in 12.4 % of the decisions at 0.5 sd (round 1: 86.3 %), 1.9 % at 1.0, 0.3 % at 1.5 and 0.1 % at 2.0. What remains concentrates in TOP slots 4-5 and JUNGLE slots 4-5, and the reasons are `healing` and `shields` (enemy sustain the reference team has less of than the priors assumed). The reference-team check behaves as designed: 0 of 101 sampled decisions keep a pick when the game is already the reference team. Pick = bought stays in the noise (0-5.4 % of picks, continuity only). Stability is 95.6-100 %.

## d. Owner sample (fixed seed, picks at 1.5 sd)

Only 14 of the 5,096 decisions have a pick at 1.5 sd — 13 TOP and 1 JUNGLE, none SUPPORT — so the draw of 10 per role yields 11 decisions (seed `0xd1782`, mulberry32), not 30. All picks are `healing` or `shields` reasons; none is the item bought.

### TOP slot 5 — champion 13 (pick Mortal Reminder, 1.52 sd, healing; bought Zhonya's Hourglass)

- Me + allies: mage[Actualizer, Plated Steelcaps, Rabadon's Deathcap, Frozen Heart, Rod of Ages] ; mage[Needlessly Large Rod, Elixir of Sorcery, Sorcerer's Shoes, Rabadon's Deathcap, Hextech Rocketbelt, Zhonya's Hourglass, Riftmaker] ; mage[Dark Seal, Sorcerer's Shoes, Zhonya's Hourglass, Oracle Lens, Shadowflame, Luden's Echo] ; marksman[Cloth Armor, Infinity Edge, Lord Dominik's Regards, Randuin's Omen, Farsight Alteration, Essence Reaver, Navori Flickerblade] ; assassin[Control Ward, Control Ward, Knight's Vow, Ionian Boots of Lucidity, Mikael's Blessing, Oracle Lens, Echoes of Helia, Dawncore]
- Enemies: fighter[Lich Bane, Banshee's Veil, Mercury's Treads, Cryptbloom, Hextech Alternator, Stealth Ward] ; fighter[Ruby Crystal, Long Sword, Trinity Force, Mercury's Treads, Oracle Lens, Death's Dance, Stridebreaker] ; mage[Sorcerer's Shoes, Farsight Alteration, Shadowflame, Stormsurge, Luden's Echo] ; marksman[Elixir of Wrath, Fiendhunter Bolts, Berserker's Greaves, Guardian Angel, Infinity Edge, Mortal Reminder, Bloodthirster, Stealth Ward, The Collector] ; enchanter[Kindlegem, Ionian Boots of Lucidity, Oracle Lens, Ardent Censer, Staff of Flowing Water, Echoes of Helia]
- Shown: Void Staff, Banshee's Veil, Morellonomicon

### JUNGLE slot 4 — champion 35 (pick Mortal Reminder, 1.80 sd, healing; bought Black Cleaver)

- Me + allies: assassin[Plated Steelcaps, Blade of The Ruined King, Oracle Lens, Death's Dance, Stridebreaker] ; fighter[Cloth Armor, Doran's Shield, Dark Seal, Mercury's Treads, Stealth Ward, Stealth Ward, Stealth Ward, Cosmic Drive] ; assassin[Pickaxe, Steel Sigil, Gluttonous Greaves, Blade of The Ruined King, Terminus, Farsight Alteration, Kraken Slayer] ; marksman[Berserker's Greaves, Nashor's Tooth, Guinsoo's Rageblade, Zhonya's Hourglass, Terminus, Farsight Alteration, Kraken Slayer] ; enchanter[Faerie Charm, Control Ward, Control Ward, Kindlegem, Oracle Lens, Ardent Censer, Staff of Flowing Water, Moonstone Renewer]
- Enemies: assassin[Sorcerer's Shoes, Rabadon's Deathcap, Hextech Gunblade, Farsight Alteration, Shadowflame] ; tank[Cloth Armor, Boots of Swiftness, Hextech Rocketbelt, Dead Man's Plate, Riftmaker] ; fighter[Doran's Shield, Steel Sigil, Plated Steelcaps, Ravenous Hydra, Trinity Force, Stealth Ward, Death's Dance] ; marksman[Boots of Swiftness, Infinity Edge, Lord Dominik's Regards, Bloodthirster, Rapid Firecannon, Serrated Dirk, Farsight Alteration, The Collector] ; tank[Unending Despair, Plated Steelcaps, Thornmail, Heartsteel, Oracle Lens]
- Shown: Lord Dominik's Regards, Infinity Edge, Cryptbloom

### TOP slot 3 — champion 897 (pick Thornmail, 1.53 sd, healing; bought Kaenic Rookern)

- Me + allies: tank[Doran's Helm, Bramble Vest, Mercury's Treads, Iceborn Gauntlet, Jak'Sho, The Protean] ; fighter[Boots, Serrated Dirk, Youmuu's Ghostblade, Voltaic Cyclosword] ; assassin[Blasting Wand, Dark Seal, Refillable Potion, Sheen, Oracle Lens, Stormsurge] ; marksman[Boots, Cull, Doran's Bow, Refillable Potion, Infinity Edge, Runaan's Hurricane, Stormrazor] ; enchanter[Chain Vest, Dark Seal, Control Ward, Kindlegem, Forbidden Idol, Oracle Lens, Ardent Censer]
- Enemies: fighter[Boots, Ruby Crystal, Pickaxe, Doran's Blade, Phage, Ravenous Hydra] ; tank[Ruby Crystal, Unending Despair, Plated Steelcaps, Warden's Mail, Heartsteel, Stealth Ward, Stealth Ward, Stealth Ward, Stealth Ward, Oracle Lens] ; mage[Doran's Ring, Needlessly Large Rod, Needlessly Large Rod, Stealth Ward, Rod of Ages] ; marksman[Cull, Doran's Bow, Gluttonous Greaves, Yun Tal Wildarrows, Zeal, Scout's Slingshot, Farsight Alteration] ; enchanter[Control Ward, Kindlegem, Ionian Boots of Lucidity, Oracle Lens, Moonstone Renewer]
- Shown: Spirit Visage, Kaenic Rookern, Randuin's Omen

### TOP slot 4 — champion 10 (pick Thornmail, 1.89 sd, healing; bought Lich Bane)

- Me + allies: marksman[Dark Seal, Boots of Swiftness, Rabadon's Deathcap, Nashor's Tooth, Guinsoo's Rageblade, Farsight Alteration] ; assassin[Boots, Control Ward, Umbral Glaive, Serylda's Grudge, Serpent's Fang, Voltaic Cyclosword] ; assassin[Dark Seal, Dusk and Dawn, Sorcerer's Shoes, Rabadon's Deathcap, Zhonya's Hourglass, Oracle Lens, Stormsurge] ; marksman[Cloak of Agility, Doran's Bow, Gluttonous Greaves, Infinity Edge, Last Whisper, Farsight Alteration, Essence Reaver, Navori Flickerblade] ; enchanter[Cloth Armor, Ionian Boots of Lucidity, Oracle Lens, Staff of Flowing Water, Moonstone Renewer, Echoes of Helia]
- Enemies: assassin[Dark Seal, Sorcerer's Shoes, Rabadon's Deathcap, Hextech Gunblade, Oracle Lens, Blighting Jewel, Stormsurge] ; assassin[Long Sword, Umbral Glaive, Stealth Ward, Death's Dance, Hubris, Voltaic Cyclosword] ; assassin[The Brutalizer, Serrated Dirk, Oracle Lens, Eclipse, Axiom Arc, Voltaic Cyclosword] ; assassin[Doran's Blade, Steel Sigil, Gluttonous Greaves, Caulfield's Warhammer, Blade of The Ruined King, Terminus, Stealth Ward, Kraken Slayer] ; enchanter[Amplifying Tome, Control Ward, Ionian Boots of Lucidity, Oracle Lens, Moonstone Renewer, Echoes of Helia]
- Shown: Kaenic Rookern, Force of Nature, Morellonomicon

### TOP slot 3 — champion 10 (pick Serpent's Fang, 1.82 sd, shields; bought Rabadon's Deathcap)

- Me + allies: marksman[Doran's Blade, Dusk and Dawn, Boots of Swiftness, Nashor's Tooth] ; tank[Unending Despair, Zeke's Convergence, Sunfire Aegis, Mercury's Treads, Oracle Lens] ; mage[Doran's Ring, Blackfire Torch, Oracle Lens, Blighting Jewel, Liandry's Torment] ; marksman[Doran's Blade, Aether Wisp, Nashor's Tooth, Hextech Alternator, Farsight Alteration, Shadowflame] ; enchanter[Refillable Potion, Plated Steelcaps, Knight's Vow, Forbidden Idol, Oracle Lens, Staff of Flowing Water]
- Enemies: tank[Doran's Shield, Negatron Cloak, Refillable Potion, Kaenic Rookern, Plated Steelcaps, Kindlegem] ; fighter[Pickaxe, Black Cleaver, Ionian Boots of Lucidity, Eclipse] ; mage[Dark Seal, Refillable Potion, Lich Bane, Scout's Slingshot, Oracle Lens, Rod of Ages] ; marksman[Doran's Blade, Mortal Reminder, Stormrazor, Farsight Alteration, Eclipse] ; tank[Negatron Cloak, Control Ward, Mercury's Treads, Locket of the Iron Solari, Spectre's Cowl, Oracle Lens]
- Shown: Rabadon's Deathcap, Death's Dance, Lord Dominik's Regards

### TOP slot 2 — champion 10 (pick Serpent's Fang, 1.51 sd, shields; bought Dusk and Dawn)

- Me + allies: marksman[Doran's Blade, Cull, Refillable Potion, Boots of Swiftness, Nashor's Tooth] ; tank[Ruby Crystal, Chain Vest, Control Ward, Kindlegem, Sunfire Aegis, Mercury's Treads, Oracle Lens] ; mage[Amplifying Tome, Doran's Ring, Refillable Potion, Blackfire Torch, Fated Ashes, Oracle Lens] ; marksman[Amplifying Tome, Doran's Blade, Nashor's Tooth, Hextech Alternator] ; enchanter[Refillable Potion, Plated Steelcaps, Kindlegem, Oracle Lens, Staff of Flowing Water]
- Enemies: tank[Doran's Shield, Refillable Potion, Kaenic Rookern, Plated Steelcaps] ; fighter[Phage, Ionian Boots of Lucidity, Eclipse] ; mage[Doran's Ring, Dark Seal, Refillable Potion, Sheen, Oracle Lens, Rod of Ages] ; marksman[Doran's Blade, Stormrazor, Farsight Alteration, Eclipse] ; tank[Boots, Null-Magic Mantle, Control Ward, Control Ward, Locket of the Iron Solari, Oracle Lens]
- Shown: Dusk and Dawn, Stormrazor, Shadowflame

### TOP slot 2 — champion 81 (pick Thornmail, 2.24 sd, healing; bought Shadowflame)

- Me + allies: marksman[Amplifying Tome, Amplifying Tome, Dark Seal, Sorcerer's Shoes, Hextech Gunblade, Farsight Alteration] ; fighter[Long Sword, Long Sword, Black Cleaver, Trinity Force, Stealth Ward] ; marksman[Long Sword, Doran's Blade, Gluttonous Greaves, Tear of the Goddess, Trinity Force, Caulfield's Warhammer, Farsight Alteration] ; mage[Doran's Ring, Dark Seal, Refillable Potion, Sorcerer's Shoes, Oblivion Orb, Stormsurge] ; tank[Glowing Mote, Plated Steelcaps, Locket of the Iron Solari, Oracle Lens]
- Enemies: fighter[Cloak of Agility, Doran's Bow, Berserker's Greaves, Phantom Dancer, Ravenous Hydra] ; fighter[Control Ward, Black Cleaver, Profane Hydra] ; assassin[Blasting Wand, Amplifying Tome, Doran's Ring, Dark Seal, Sorcerer's Shoes, Hextech Gunblade, Oracle Lens] ; fighter[Long Sword, Long Sword, Pickaxe, Doran's Blade, Plated Steelcaps, Ravenous Hydra, Farsight Alteration, Farsight Alteration, Farsight Alteration] ; mage[Control Ward, Kindlegem, Forbidden Idol, Ionian Boots of Lucidity, Oracle Lens, Moonstone Renewer]
- Shown: Dusk and Dawn, Stormrazor, Guinsoo's Rageblade

### TOP slot 4 — champion 897 (pick Mortal Reminder, 1.60 sd, healing; bought Protoplasm Harness)

- Me + allies: tank[Negatron Cloak, Frozen Heart, Mercury's Treads, Randuin's Omen, Jak'Sho, The Protean] ; marksman[Cloak of Agility, Hexoptics C44, Lord Dominik's Regards, Trinity Force, Mercury's Treads, The Collector] ; mage[Elixir of Sorcery, Blackfire Torch, Sorcerer's Shoes, Mejai's Soulstealer, Rabadon's Deathcap, Zhonya's Hourglass, Oracle Lens, Shadowflame] ; marksman[Glowing Mote, Trinity Force, Frozen Heart, Ionian Boots of Lucidity, Spear of Shojin, Farsight Alteration, Farsight Alteration, Farsight Alteration, Serylda's Grudge] ; mage[Knight's Vow, Ionian Boots of Lucidity, Oracle Lens, Moonstone Renewer, Echoes of Helia]
- Enemies: marksman[B. F. Sword, Gluttonous Greaves, Lord Dominik's Regards, Rapid Firecannon, Farsight Alteration, Kraken Slayer, The Collector] ; tank[Ruby Crystal, Plated Steelcaps, Spirit Visage, Warden's Mail, Hextech Rocketbelt, Oracle Lens, Liandry's Torment] ; mage[Needlessly Large Rod, Elixir of Sorcery, Mejai's Soulstealer, Rapid Firecannon, Lich Bane, Farsight Alteration, Rod of Ages] ; marksman[Gluttonous Greaves, Guardian Angel, Infinity Edge, Yun Tal Wildarrows, Lord Dominik's Regards, Bloodthirster, Runaan's Hurricane, Farsight Alteration] ; enchanter[Control Ward, Control Ward, Shurelya's Battlesong, Redemption, Knight's Vow, Ionian Boots of Lucidity, Oracle Lens, Ardent Censer]
- Shown: Protoplasm Harness, Spirit Visage, Death's Dance

### TOP slot 4 — champion 150 (pick Mortal Reminder, 1.51 sd, healing; bought Terminus)

- Me + allies: fighter[Doran's Blade, Plated Steelcaps, Sterak's Gage, Trinity Force, Wit's End, Stealth Ward] ; mage[Boots, Needlessly Large Rod, Dark Seal, Blackfire Torch, Zhonya's Hourglass, Shadowflame] ; mage[Needlessly Large Rod, Seeker's Armguard, Sorcerer's Shoes, Farsight Alteration, Rod of Ages] ; marksman[Long Sword, Doran's Bow, Fiendhunter Bolts, Infinity Edge, Executioner's Calling, Farsight Alteration, The Collector] ; enchanter[Glowing Mote, Control Ward, Control Ward, Forbidden Idol, Ionian Boots of Lucidity, Mikael's Blessing, Oracle Lens, Ardent Censer]
- Enemies: fighter[Ruby Crystal, Pickaxe, Tunneler, Plated Steelcaps, Farsight Alteration, Sundered Sky, Stridebreaker] ; enchanter[Control Ward, Mejai's Soulstealer, Redemption, Ionian Boots of Lucidity, Oracle Lens, Ardent Censer, Moonstone Renewer] ; assassin[Doran's Ring, Dark Seal, Seeker's Armguard, Sorcerer's Shoes, Oracle Lens, Shadowflame, Stormsurge] ; marksman[Long Sword, Doran's Blade, Control Ward, Infinity Edge, Plated Steelcaps, Runaan's Hurricane, Farsight Alteration, The Collector] ; tank[Control Ward, Boots of Swiftness, Zeke's Convergence, Kindlegem, Locket of the Iron Solari, Oracle Lens]
- Shown: Death's Dance, Kaenic Rookern, Randuin's Omen

### TOP slot 5 — champion 150 (pick Thornmail, 1.57 sd, healing; bought Jak'Sho, The Protean)

- Me + allies: fighter[Plated Steelcaps, Sterak's Gage, Trinity Force, Wit's End, Terminus, Stealth Ward] ; mage[Blackfire Torch, Sorcerer's Shoes, Rabadon's Deathcap, Zhonya's Hourglass, Shadowflame] ; mage[Blasting Wand, Amplifying Tome, Sorcerer's Shoes, Zhonya's Hourglass, Farsight Alteration, Rod of Ages] ; marksman[Doran's Bow, Fiendhunter Bolts, Infinity Edge, Mortal Reminder, Farsight Alteration, The Collector] ; enchanter[Control Ward, Control Ward, Fiendish Codex, Forbidden Idol, Ionian Boots of Lucidity, Mikael's Blessing, Oracle Lens, Ardent Censer]
- Enemies: fighter[Control Ward, Plated Steelcaps, Sterak's Gage, Farsight Alteration, Sundered Sky, Stridebreaker] ; enchanter[Blasting Wand, Mejai's Soulstealer, Redemption, Ionian Boots of Lucidity, Oracle Lens, Ardent Censer, Moonstone Renewer] ; assassin[Doran's Ring, Dark Seal, Sorcerer's Shoes, Oracle Lens, Shadowflame, Stormsurge] ; marksman[Cloak of Agility, Long Sword, Doran's Blade, Infinity Edge, Plated Steelcaps, Runaan's Hurricane, Farsight Alteration, The Collector] ; tank[Control Ward, Control Ward, Boots of Swiftness, Zeke's Convergence, Kindlegem, Forbidden Idol, Locket of the Iron Solari, Oracle Lens]
- Shown: Guardian Angel, Death's Dance, Kaenic Rookern

### TOP slot 4 — champion 8 (pick Serpent's Fang, 1.94 sd, shields; bought Mejai's Soulstealer)

- Me + allies: mage[Rabadon's Deathcap, Cryptbloom, Ionian Boots of Lucidity, Stormsurge] ; assassin[Needlessly Large Rod, Blackfire Torch, Hextech Alternator, Ionian Boots of Lucidity, Oracle Lens, Oblivion Orb, Imperial Mandate] ; fighter[Long Sword, Infinity Edge, Blade of The Ruined King, Farsight Alteration, Immortal Shieldbow] ; marksman[Pickaxe, B. F. Sword, Hexoptics C44, Lord Dominik's Regards, Phantom Dancer, Farsight Alteration, Kraken Slayer] ; tank[Ruby Crystal, Cloth Armor, Control Ward, Boots of Swiftness, Knight's Vow, Locket of the Iron Solari, Oracle Lens]
- Enemies: fighter[Doran's Shield, Control Ward, Overlord's Bloodmail, Boots of Swiftness, Sterak's Gage, Black Cleaver] ; assassin[Black Cleaver, Mercury's Treads, Hexdrinker, Death's Dance, Hubris] ; tank[Doran's Ring, Dark Seal, Sorcerer's Shoes, Hextech Rocketbelt, Bandleglass Mirror, Shadowflame] ; marksman[B. F. Sword, Doran's Bow, Gluttonous Greaves, Infinity Edge, Yun Tal Wildarrows, Runaan's Hurricane, Farsight Alteration, Immortal Shieldbow] ; enchanter[Boots of Swiftness, Forbidden Idol, Oracle Lens, Ardent Censer, Echoes of Helia]
- Shown: Zhonya's Hourglass, Randuin's Omen, Shadowflame

The picks are coherent in isolation — Mortal Reminder and Thornmail against healing/shielding-heavy enemy teams, Serpent's Fang against shield-heavy ones — but they exist in 0.3 % of decisions at 1.5 sd, are never SUPPORT, and do not discriminate the probe's "for" games from the contrasting ones.

## e. Cost

One Game-screen snapshot (finished items, boots, both scenarios) plus the stand-out pick, fixture inputs, SUPPORT, TOP and JUNGLE at slots 1-5, median of 30 calls (`standout2-bench.ts`): 19.1-36.0 ms; the slowest single call was 67.9 ms (JUNGLE slot 3; TOP slot 3's slowest was 52.5 ms). On the recorded decisions the pick alone took 16.4 ms per call (5,096 calls). Budget: 50 ms per snapshot at the 2 s poll — two single calls exceeded it. Round 1's slowest call was 98.7 ms; the narrower definition is cheaper but not within budget either. No optimisation was attempted, per the brief.

## What was removed

`packages/engine/src/items/draft-standout.ts` and `packages/engine/test/draft-standout.test.ts` deleted; the `export * from './draft-standout.js'` line removed from `items/index.ts`; `prepareDraft` lost the measurement-only `field` option and the `field` it returned (nothing else consumed it); `Purchase.finalInventory` / `Planned.finalInventory` removed (added for the pick's effects-on/off comparison). `neutralField`, `neutralSignals`, the ranking, the fitted weights and the desktop UI are unchanged; `pnpm etl item-model-report` reproduces the phase-4 calibration cells.
