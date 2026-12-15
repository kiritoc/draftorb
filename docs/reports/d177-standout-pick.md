# D-177: a "stands out in this game" pick (measurement only)

Measured on 2026-12-15, branch `feat/draft-item-model`, shipped weights (run `calibration-phase4`), priors on. Nothing on the ranking, the weights or the screen changed: the pick is a separate engine function (`standoutPick`, `packages/engine/src/items/draft-standout.ts`) that nothing calls outside tests and the measurement scripts. Proposal and open questions: D-178 (PROPOSED). Scripts: `standout-*.ts` in [d177-scratch-scripts.md](./d177-scratch-scripts.md).

Why: with priors no probe item reaches the three shown options, and the observed order holds 34 of 36 probe rows (phase 4 report). The ranking is not where situational items surface.

## Definition (as implemented)

- **Candidates:** the ones the ranking plans (purchasable, not owned, not excluded, no blocking uniqueness group, legendary), minus the options the screen shows (the top `topItems` picks and the best boots). At the first item the ranking's lane rule holds: while at least `topItems` candidates can be finished before the lane ends, an item finished only after it is never the pick. Affordability is the ranking's own: the value is averaged over the slot's horizon along the purchase path, so a late item earns little of it. No new rule.
- **Context part:** value in this game (game weights: leads and frontline need; real field) minus value against the neutral field (base weights, no lead), divided by the standard deviation of the candidates' game values (the scale of `z` and `zc`), in "sd". The pick is the candidate with the largest context part; ties go to the lower item id.
- **Threshold:** the pick exists only when its context part reaches the threshold. Measured at 0.5, 1.0, 1.5 and 2.0 sd. A neutral game (neutral field, no lead) can only keep the frontline-need part; on the recorded decisions that part never exceeds 0.84 sd, so from 1.0 sd on a neutral game never has a pick.
- **Reason, from the engine's numbers:** the value term with the largest context part (`durability`, `damage`, `allyProtect`, `teamAmp`, `counter`, `utility`), and the source that carries most of it: a Battlefield signal (the part the term loses when that signal alone takes its neutral value, along the same purchase path) or a weight (`myLead`, `teamLead`, `frontlineNeed`: the part of the term that weight adds). The signals are the 11 the neutral field replaces; a test checks the list against `neutralField`.
- **Tests** (`packages/engine/test/draft-standout.test.ts`, 34): never a shown, owned, excluded or unpurchasable item; the context part is the sum of its terms and the named term and signal are the largest; the largest among the candidates not shown; nothing below the threshold; in a neutral game only the frontline need remains; the lane rule at the first item; deterministic and the ranking unchanged; a poll 5 s later and two more minions keep the pick (3 roles, slots 1 and 2, fixture games).
- `prepareDraft` gained an optional field transform (used only for the neutral game) and returns the field it valued on; with no option it is unchanged.

## Probe (slot 2, the role's priors)

Property-selected items: low-health Protoplasm Harness, Sterak's Gage, Maw of Malmortius, Immortal Shieldbow; attack-speed reduction Frozen Heart; healing received Spirit Visage. "Rank by context" is the rank of the case's best item among the candidates not shown, by context part (1 = it is the pick).

| Case                           | Role    | Game                 | Enemy physical share / burst | Shown (top 3)                                       | Stand-out candidate | Context (sd) | Term       | Signal (part, sd)    | Property-selected | Best item of the case: context (sd), rank by context |
| ------------------------------ | ------- | -------------------- | ---------------------------- | --------------------------------------------------- | ------------------- | -----------: | ---------- | -------------------- | ----------------- | ---------------------------------------------------- |
| Low-health heal or shield      | SUPPORT | burst enemies        | 0.46 / 1.00                  | Redemption, Dawncore, Mikael's Blessing             | Kaenic Rookern      |         0.29 | durability | physicalShare (0.18) | no                | Protoplasm Harness: 0.18, 4                          |
| Low-health heal or shield      | SUPPORT | no burst enemy       | 0.47 / 0.00                  | Redemption, Dawncore, Mikael's Blessing             | Kaenic Rookern      |         0.26 | durability | physicalShare (0.16) | no                | Maw of Malmortius: 0.08, 34                          |
| Low-health heal or shield      | TOP     | burst enemies        | 0.46 / 1.00                  | Death's Dance, Experimental Hexplate, Stridebreaker | Banshee's Veil      |         0.80 | counter    | burst (0.61)         | no                | Protoplasm Harness: 0.23, 7                          |
| Low-health heal or shield      | TOP     | no burst enemy       | 0.45 / 0.00                  | Death's Dance, Experimental Hexplate, Stridebreaker | Kaenic Rookern      |         0.46 | durability | physicalShare (0.29) | no                | Maw of Malmortius: 0.14, 12                          |
| Low-health heal or shield      | JUNGLE  | burst enemies        | 0.27 / 1.00                  | Black Cleaver, Death's Dance, Voltaic Cyclosword    | Banshee's Veil      |         0.91 | counter    | burst (0.53)         | no                | Maw of Malmortius: 0.41, 5                           |
| Low-health heal or shield      | JUNGLE  | no burst enemy       | 0.27 / 0.00                  | Black Cleaver, Death's Dance, Voltaic Cyclosword    | Kaenic Rookern      |         0.88 | durability | physicalShare (0.85) | no                | Maw of Malmortius: 0.30, 7                           |
| Attack-speed reduction         | SUPPORT | basic-attack enemies | 0.50 / 0.00                  | Redemption, Dawncore, Mikael's Blessing             | Frozen Heart        |         0.22 | durability | autoReliance (0.21)  | yes, this case    | Frozen Heart: 0.22, 1                                |
| Attack-speed reduction         | SUPPORT | caster enemies       | 0.29 / 0.84                  | Redemption, Dawncore, Mikael's Blessing             | Kaenic Rookern      |         0.49 | durability | physicalShare (0.49) | no                | Frozen Heart: -0.38, 102                             |
| Attack-speed reduction         | TOP     | basic-attack enemies | 0.47 / 0.00                  | Death's Dance, Experimental Hexplate, Stridebreaker | Kaenic Rookern      |         0.39 | durability | physicalShare (0.22) | no                | Frozen Heart: 0.34, 3                                |
| Attack-speed reduction         | TOP     | caster enemies       | 0.39 / 0.92                  | Death's Dance, Experimental Hexplate, Stridebreaker | Banshee's Veil      |         0.90 | counter    | burst (0.61)         | no                | Frozen Heart: -0.63, 102                             |
| Attack-speed reduction         | JUNGLE  | basic-attack enemies | 0.29 / 0.00                  | Black Cleaver, Death's Dance, Voltaic Cyclosword    | Kaenic Rookern      |         0.81 | durability | physicalShare (0.79) | no                | Frozen Heart: -0.11, 86                              |
| Attack-speed reduction         | JUNGLE  | caster enemies       | 0.20 / 0.92                  | Black Cleaver, Death's Dance, Voltaic Cyclosword    | Kaenic Rookern      |         1.07 | durability | physicalShare (1.05) | no                | Frozen Heart: -0.82, 99                              |
| Healing and shielding received | SUPPORT | enchanter allies     | 0.50 / 0.13                  | Redemption, Dawncore, Mikael's Blessing             | Abyssal Mask        |         0.82 | durability | frontlineNeed (0.32) | no                | Spirit Visage: 0.74, 5                               |
| Healing and shielding received | SUPPORT | no enchanter ally    | 0.50 / 0.13                  | Redemption, Dawncore, Mikael's Blessing             | Kaenic Rookern      |         0.21 | durability | myLead (0.11)        | no                | Spirit Visage: 0.13, 9                               |
| Healing and shielding received | TOP     | enchanter allies     | 0.47 / 0.15                  | Death's Dance, Experimental Hexplate, Stridebreaker | Kaenic Rookern      |         0.75 | durability | frontlineNeed (0.34) | no                | Spirit Visage: 0.65, 3                               |
| Healing and shielding received | TOP     | no enchanter ally    | 0.47 / 0.15                  | Death's Dance, Experimental Hexplate, Stridebreaker | Kaenic Rookern      |         0.39 | durability | physicalShare (0.22) | no                | Spirit Visage: 0.14, 10                              |
| Healing and shielding received | JUNGLE  | enchanter allies     | 0.29 / 0.15                  | Black Cleaver, Death's Dance, Voltaic Cyclosword    | Kaenic Rookern      |         1.20 | durability | physicalShare (0.88) | no                | Spirit Visage: 0.85, 3                               |
| Healing and shielding received | JUNGLE  | no enchanter ally    | 0.29 / 0.15                  | Black Cleaver, Death's Dance, Voltaic Cyclosword    | Kaenic Rookern      |         0.81 | durability | physicalShare (0.79) | no                | Spirit Visage: 0.31, 5                               |

The pick is a property-selected item in 1 of 18 games (Frozen Heart, SUPPORT against basic-attack enemies, carried by `autoReliance`). In every case the case's own best item has a larger context part in the game its effect is for than in the contrasting game (Spirit Visage 0.74 against 0.13 as SUPPORT; Frozen Heart 0.34 against -0.63 as TOP; Maw of Malmortius 0.41 against 0.30 as JUNGLE), but in the games its effect is for it ranks 3rd to 7th by context, 1st once, and 86th once (Frozen Heart as JUNGLE against basic-attack enemies, context -0.11). What takes the pick: Kaenic Rookern (13 games), Banshee's Veil (3), Abyssal Mask (1), Frozen Heart (1). The probe teams are magic-leaning (enemy physical share 0.20-0.50 against 0.55 in the neutral field), so magic resistance items gain durability through `physicalShare`; in burst games Banshee's Veil's spell shield gains `counter` through `burst`.

## The 12 scenarios

| Scenario                                    | Shown (top 3)                                               | Stand-out candidate       | Context (sd) | Term       | Signal (part, sd)    | Bought                    |
| ------------------------------------------- | ----------------------------------------------------------- | ------------------------- | -----------: | ---------- | -------------------- | ------------------------- |
| Shen SUPPORT, first item                    | Locket of the Iron Solari, Zeke's Convergence, Knight's Vow | Bandlepipes               |         0.32 | durability | myLead (0.17)        | Zeke's Convergence        |
| Shen SUPPORT, second item                   | Knight's Vow, Locket of the Iron Solari, Bandlepipes        | Lich Bane                 |         0.71 | damage     | myLead (0.38)        | Locket of the Iron Solari |
| Shen TOP, first item                        | Titanic Hydra, Hollow Radiance, Zeke's Convergence          | Warmog's Armor            |         0.96 | durability | myLead (0.91)        | Titanic Hydra             |
| Shen TOP, fourth item                       | Force of Nature, Kaenic Rookern, Warmog's Armor             | Jak'Sho, The Protean      |         0.65 | durability | myLead (0.58)        | Thornmail                 |
| Shen JUNGLE, first item                     | Heartsteel, Hextech Rocketbelt, Thornmail                   | Frozen Heart              |         1.30 | durability | physicalShare (1.16) | Dusk and Dawn             |
| Nami SUPPORT, first item                    | Echoes of Helia, Staff of Flowing Water, Moonstone Renewer  | Locket of the Iron Solari |         0.25 | durability | myLead (0.16)        | Echoes of Helia           |
| Nami SUPPORT, third item                    | Redemption, Mikael's Blessing, Knight's Vow                 | Randuin's Omen            |         0.49 | durability | frontlineNeed (0.23) | Dawncore                  |
| Maokai SUPPORT, first item                  | Locket of the Iron Solari, Bandlepipes, Knight's Vow        | Mejai's Soulstealer       |         0.43 | damage     | myLead (0.24)        | Dead Man's Plate          |
| Maokai JUNGLE, first item                   | Blackfire Torch, Hextech Rocketbelt, Heartsteel             | Frozen Heart              |         0.82 | durability | physicalShare (0.69) | Liandry's Torment         |
| Maokai JUNGLE, third item, AP-heavy enemies | Rabadon's Deathcap, Zhonya's Hourglass, Shadowflame         | Kaenic Rookern            |         1.22 | durability | physicalShare (1.20) | Thornmail                 |
| Teemo TOP, first item                       | Statikk Shiv, Dusk and Dawn, Liandry's Torment              | Cryptbloom                |         0.77 | damage     | teamLead (0.40)      | Statikk Shiv              |
| Teemo JUNGLE, first item                    | Blackfire Torch, Liandry's Torment, Hextech Rocketbelt      | Banshee's Veil            |         0.33 | damage     | teamLead (0.19)      | Nashor's Tooth            |

Reasons: `myLead` 6, `physicalShare` 3, `teamLead` 2, `frontlineNeed` 1. The pick is never the item bought in these 12 decisions.

## Recorded 16.24 decisions (up to 400 per cell, the report's sample)

Same 5,096 decisions as `item-model-report`. Columns: how often a pick exists; how often it is the item bought (of all decisions, and of the decisions with a pick); for comparison, how often the item ranked fourth by the ranking is the item bought, and how often the item bought is not among the shown options; how often the neutral game of the same decision (neutral field, no lead) still has a pick; how often a poll 5 s later and two more minions keep it (same pick or both none, among the decisions where any of the three has one; that count in brackets).

#### Threshold 0.5 sd

| Cell      |    n | Pick exists | Pick = bought (of all) | Pick = bought (of picks) | 4th ranked = bought | Bought not shown | Neutral game has a pick | Stable (5 s, +2 cs) |
| --------- | ---: | ----------: | ---------------------: | -----------------------: | ------------------: | ---------------: | ----------------------: | ------------------: |
| SUPPORT 1 |  400 |        46.0 |                    0.0 |                      0.0 |                 2.5 |             22.3 |                     0.0 |          83.0 (194) |
| SUPPORT 2 |  400 |        82.3 |                    0.3 |                      0.3 |                 5.8 |             26.8 |                     1.0 |          94.2 (330) |
| SUPPORT 3 |  400 |        88.5 |                    1.8 |                      2.0 |                10.8 |             44.8 |                     0.3 |          97.7 (354) |
| SUPPORT 4 |  135 |        94.1 |                    2.2 |                      2.4 |                 7.4 |             74.8 |                     0.7 |         100.0 (127) |
| SUPPORT 5 |    7 |        85.7 |                    0.0 |                      0.0 |                 0.0 |             71.4 |                     0.0 |           100.0 (6) |
| TOP 1     |  400 |        79.3 |                    0.5 |                      0.6 |                 3.5 |             33.5 |                     3.0 |          92.2 (321) |
| TOP 2     |  400 |        96.0 |                    0.5 |                      0.5 |                 3.0 |             39.5 |                     5.5 |          98.4 (384) |
| TOP 3     |  400 |        97.0 |                    1.5 |                      1.5 |                 3.3 |             44.0 |                     7.0 |          96.4 (388) |
| TOP 4     |  400 |        98.3 |                    1.0 |                      1.0 |                 6.5 |             62.5 |                     8.0 |          97.2 (393) |
| TOP 5     |  169 |       100.0 |                    2.4 |                      2.4 |                 3.0 |             68.6 |                     5.9 |          97.6 (169) |
| JUNGLE 1  |  400 |        68.3 |                    0.0 |                      0.0 |                 1.8 |             11.8 |                     0.8 |          96.7 (276) |
| JUNGLE 2  |  400 |        87.5 |                    0.3 |                      0.3 |                 3.3 |             25.0 |                     0.8 |          95.1 (350) |
| JUNGLE 3  |  400 |        93.8 |                    0.8 |                      0.8 |                 5.5 |             36.0 |                     0.5 |          97.1 (376) |
| JUNGLE 4  |  400 |        94.5 |                    0.5 |                      0.5 |                 7.3 |             48.0 |                     1.8 |          97.9 (378) |
| JUNGLE 5  |  385 |        95.8 |                    1.3 |                      1.4 |                 8.8 |             55.8 |                     1.3 |          99.7 (369) |
| All       | 5096 |        86.3 |                    0.8 |                      0.9 |                 5.1 |             39.5 |                     2.6 |         96.2 (4415) |

#### Threshold 1 sd

| Cell      |    n | Pick exists | Pick = bought (of all) | Pick = bought (of picks) | 4th ranked = bought | Bought not shown | Neutral game has a pick | Stable (5 s, +2 cs) |
| --------- | ---: | ----------: | ---------------------: | -----------------------: | ------------------: | ---------------: | ----------------------: | ------------------: |
| SUPPORT 1 |  400 |        11.3 |                    0.0 |                      0.0 |                 2.5 |             22.3 |                     0.0 |           93.3 (45) |
| SUPPORT 2 |  400 |        38.5 |                    0.3 |                      0.6 |                 5.8 |             26.8 |                     0.0 |          94.9 (156) |
| SUPPORT 3 |  400 |        44.0 |                    1.5 |                      3.4 |                10.8 |             44.8 |                     0.0 |          97.7 (177) |
| SUPPORT 4 |  135 |        42.2 |                    1.5 |                      3.5 |                 7.4 |             74.8 |                     0.0 |          100.0 (57) |
| SUPPORT 5 |    7 |        28.6 |                    0.0 |                      0.0 |                 0.0 |             71.4 |                     0.0 |           100.0 (2) |
| TOP 1     |  400 |        42.5 |                    0.5 |                      1.2 |                 3.5 |             33.5 |                     0.0 |          91.9 (173) |
| TOP 2     |  400 |        67.0 |                    0.3 |                      0.4 |                 3.0 |             39.5 |                     0.0 |          97.4 (268) |
| TOP 3     |  400 |        76.0 |                    1.5 |                      2.0 |                 3.3 |             44.0 |                     0.0 |          96.1 (304) |
| TOP 4     |  400 |        77.3 |                    0.8 |                      1.0 |                 6.5 |             62.5 |                     0.0 |          96.8 (309) |
| TOP 5     |  169 |        76.3 |                    2.4 |                      3.1 |                 3.0 |             68.6 |                     0.0 |          97.7 (129) |
| JUNGLE 1  |  400 |        30.3 |                    0.0 |                      0.0 |                 1.8 |             11.8 |                     0.0 |          95.1 (123) |
| JUNGLE 2  |  400 |        50.3 |                    0.3 |                      0.5 |                 3.3 |             25.0 |                     0.0 |          94.5 (201) |
| JUNGLE 3  |  400 |        63.8 |                    0.3 |                      0.4 |                 5.5 |             36.0 |                     0.0 |          96.9 (255) |
| JUNGLE 4  |  400 |        73.8 |                    0.5 |                      0.7 |                 7.3 |             48.0 |                     0.0 |          97.6 (297) |
| JUNGLE 5  |  385 |        75.8 |                    0.8 |                      1.0 |                 8.8 |             55.8 |                     0.0 |          99.3 (293) |
| All       | 5096 |        54.5 |                    0.6 |                      1.2 |                 5.1 |             39.5 |                     0.0 |         96.6 (2789) |

#### Threshold 1.5 sd

| Cell      |    n | Pick exists | Pick = bought (of all) | Pick = bought (of picks) | 4th ranked = bought | Bought not shown | Neutral game has a pick | Stable (5 s, +2 cs) |
| --------- | ---: | ----------: | ---------------------: | -----------------------: | ------------------: | ---------------: | ----------------------: | ------------------: |
| SUPPORT 1 |  400 |         3.0 |                    0.0 |                      0.0 |                 2.5 |             22.3 |                     0.0 |           91.7 (12) |
| SUPPORT 2 |  400 |        11.0 |                    0.3 |                      2.3 |                 5.8 |             26.8 |                     0.0 |           95.5 (44) |
| SUPPORT 3 |  400 |        10.3 |                    0.5 |                      4.9 |                10.8 |             44.8 |                     0.0 |          100.0 (41) |
| SUPPORT 4 |  135 |         7.4 |                    0.0 |                      0.0 |                 7.4 |             74.8 |                     0.0 |          100.0 (10) |
| SUPPORT 5 |    7 |         0.0 |                    0.0 |                        - |                 0.0 |             71.4 |                     0.0 |               - (0) |
| TOP 1     |  400 |        15.5 |                    0.5 |                      3.2 |                 3.5 |             33.5 |                     0.0 |           92.4 (66) |
| TOP 2     |  400 |        30.8 |                    0.0 |                      0.0 |                 3.0 |             39.5 |                     0.0 |          97.6 (124) |
| TOP 3     |  400 |        37.5 |                    1.0 |                      2.7 |                 3.3 |             44.0 |                     0.0 |          94.7 (150) |
| TOP 4     |  400 |        28.0 |                    0.3 |                      0.9 |                 6.5 |             62.5 |                     0.0 |          92.2 (115) |
| TOP 5     |  169 |        26.6 |                    0.0 |                      0.0 |                 3.0 |             68.6 |                     0.0 |           91.3 (46) |
| JUNGLE 1  |  400 |         7.5 |                    0.0 |                      0.0 |                 1.8 |             11.8 |                     0.0 |           96.7 (30) |
| JUNGLE 2  |  400 |        14.5 |                    0.3 |                      1.7 |                 3.3 |             25.0 |                     0.0 |           93.1 (58) |
| JUNGLE 3  |  400 |        24.0 |                    0.0 |                      0.0 |                 5.5 |             36.0 |                     0.0 |           96.9 (96) |
| JUNGLE 4  |  400 |        28.5 |                    0.3 |                      0.9 |                 7.3 |             48.0 |                     0.0 |          95.7 (116) |
| JUNGLE 5  |  385 |        29.4 |                    0.3 |                      0.9 |                 8.8 |             55.8 |                     0.0 |         100.0 (113) |
| All       | 5096 |        19.8 |                    0.3 |                      1.3 |                 5.1 |             39.5 |                     0.0 |         95.6 (1021) |

#### Threshold 2 sd

| Cell      |    n | Pick exists | Pick = bought (of all) | Pick = bought (of picks) | 4th ranked = bought | Bought not shown | Neutral game has a pick | Stable (5 s, +2 cs) |
| --------- | ---: | ----------: | ---------------------: | -----------------------: | ------------------: | ---------------: | ----------------------: | ------------------: |
| SUPPORT 1 |  400 |         0.3 |                    0.0 |                      0.0 |                 2.5 |             22.3 |                     0.0 |           100.0 (1) |
| SUPPORT 2 |  400 |         1.0 |                    0.0 |                      0.0 |                 5.8 |             26.8 |                     0.0 |            75.0 (4) |
| SUPPORT 3 |  400 |         2.0 |                    0.0 |                      0.0 |                10.8 |             44.8 |                     0.0 |           100.0 (8) |
| SUPPORT 4 |  135 |         3.0 |                    0.0 |                      0.0 |                 7.4 |             74.8 |                     0.0 |           100.0 (4) |
| SUPPORT 5 |    7 |         0.0 |                    0.0 |                        - |                 0.0 |             71.4 |                     0.0 |               - (0) |
| TOP 1     |  400 |         4.3 |                    0.0 |                      0.0 |                 3.5 |             33.5 |                     0.0 |           94.4 (18) |
| TOP 2     |  400 |        10.3 |                    0.0 |                      0.0 |                 3.0 |             39.5 |                     0.0 |           97.6 (42) |
| TOP 3     |  400 |        11.3 |                    0.8 |                      6.7 |                 3.3 |             44.0 |                     0.0 |           97.8 (45) |
| TOP 4     |  400 |         6.5 |                    0.3 |                      3.8 |                 6.5 |             62.5 |                     0.0 |           96.2 (26) |
| TOP 5     |  169 |         3.0 |                    0.0 |                      0.0 |                 3.0 |             68.6 |                     0.0 |           100.0 (5) |
| JUNGLE 1  |  400 |         1.8 |                    0.0 |                      0.0 |                 1.8 |             11.8 |                     0.0 |            87.5 (8) |
| JUNGLE 2  |  400 |         3.8 |                    0.3 |                      6.7 |                 3.3 |             25.0 |                     0.0 |          100.0 (15) |
| JUNGLE 3  |  400 |         3.5 |                    0.0 |                      0.0 |                 5.5 |             36.0 |                     0.0 |          100.0 (14) |
| JUNGLE 4  |  400 |         4.5 |                    0.0 |                      0.0 |                 7.3 |             48.0 |                     0.0 |           94.4 (18) |
| JUNGLE 5  |  385 |         1.0 |                    0.0 |                      0.0 |                 8.8 |             55.8 |                     0.0 |           100.0 (4) |
| All       | 5096 |         4.1 |                    0.1 |                      2.4 |                 5.1 |             39.5 |                     0.0 |          96.7 (212) |

- **Pick = bought.** 40 of the 4,396 picks at 0.5 sd, 32 of 2,778 at 1.0, 13 of 1,010 at 1.5, 5 of 209 at 2.0. Among the decisions where the item bought was not shown (2,013), the pick matches it in 2.2 %, 2.6 %, 2.9 % and 5.1 % of those with a pick; one candidate of about 100 drawn at random would match about 1 %; the item ranked fourth matches 13.0 %. The pick does not foretell purchases; it was not built to.
- **What carries the pick** (share of the picks): at 0.5 sd `myLead` 51.5 %, `physicalShare` 34.5 %, `teamLead` 7.2 %, `frontlineNeed` 1.6 %, `critShare` 1.6 %, `autoReliance` 1.5 %, `burst` 1.2 %, `healing` 0.8 %, `shields` 0.1 %; at 1.0 sd `myLead` 57.0 %, `physicalShare` 34.2 %; at 2.0 sd `physicalShare` 72.7 %, `myLead` 19.6 %. Terms at 1.0 sd: durability 1,621, damage 1,084, counter 70, allyProtect 3. A lead moves the weight of a whole term, so it favours the items strongest in that term (Warmog's Armor, Lich Bane in the scenarios) whatever the enemies; the situational signals (`autoReliance`, `critShare`, `burst`, `healing`, `shields`) carry 5-8 % of the picks.
- **Neutral game:** 2.6 % of the decisions keep a pick at 0.5 sd (frontline need only); none from 1.0 sd.
- **Stability:** 95.6-96.7 % of the decisions keep the pick under a poll 5 s later and two more minions; without a threshold, 206 of 5,096 decisions change the pick under one of the two (the fixture tests at slots 1 and 2 hold).

## Cost

One Game-screen snapshot (finished items, boots, both scenarios) plus the stand-out pick, fixture inputs, SUPPORT, TOP and JUNGLE at slots 1-5, median of 30 calls: 18.3-35.0 ms (the snapshot alone: 10.5-20.3 ms in the same run). The slowest single call was 98.7 ms (SUPPORT slot 5); in every other game the slowest call stayed under 46 ms. On the recorded decisions the pick alone took 13.7 ms per call. It re-plans every candidate (`prepareDraft`) and values the pick once per signal; sharing the ranking's plan would remove most of the extra cost, which this measurement did not do. Budget: 50 ms per snapshot at the 2 s poll.

## Open questions (D-178)

1. Threshold: 0.5, 1.0, 1.5 or 2.0 sd, or another? From 1.0 sd a neutral game never has a pick; at 1.0 sd a pick exists in 54.5 % of the decisions, at 1.5 sd in 19.8 %, at 2.0 sd in 4.1 %.
2. Leads: they carry 51-57 % of the picks below 2.0 sd because they scale a whole term. Keep the owner's definition (value in this game minus the neutral field and no lead), or measure a field-only context part (base weights on both sides)?
3. The neutral field's physical share (0.55) makes magic resistance items stand out against any team below it (the probe teams, 0.20-0.50). Keep it as a prior, or compare against the role's average enemy physical share?
4. Cost: share the ranking's plan if the pick is ever shown.
