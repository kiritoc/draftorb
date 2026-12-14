# D-177 phase 0 baseline: effect coverage and situational items (16.24)

Measured on 2026-12-14 on branch `feat/draft-item-model` (parent commit `aa0dd46`), before any parser or engine change. Phase 1 (parser) and phase 2 (engine) are compared against these numbers on the same source.

## Source

- Wiki module `Module:ItemData/data` fetched from `https://wiki.leagueoflegends.com/en-us/Module:ItemData/data?action=raw` on 2026-12-14 and kept by `pnpm etl item-model-data 16.24` in `data/raw/wiki/16.24/item-data.lua` (gitignored): 414,049 bytes, SHA-256 `d7aa5012...b0dd5ee` (full: `d7aa501283ee92547e04bb269bfb413b38fd8920d62ece24f6175cf52b0dd5ee`).
- The address still returns the whole item table: the response is one complete `return { ... }` Lua table (334 item records), and parsing it with the current parser gives the same 193 ranked-shop items as the committed fixture. `item-shop.json` rebuilt from it is byte-identical to `packages/engine/test/fixtures/item-model/item-shop.json` and to `data/public/16.24/item-shop.json` (0 differing items), so the fixture and this baseline share one source.
- Rebuild from the kept copy: `pnpm etl item-model-data 16.24 --wiki-module=data/raw/wiki/16.24/item-data.lua`.

## Effect coverage (legendary and boots)

`pnpm etl item-shop-coverage --wiki-module=data/raw/wiki/16.24/item-data.lua --out=docs/reports/d177-effect-coverage-16.24.md`; full output, with the unread numbers by phrasing family and every partly valued or unvalued effect, in [d177-effect-coverage-16.24.md](./d177-effect-coverage-16.24.md).

| Coverage                                                  | Effects |
| --------------------------------------------------------- | ------: |
| No value (no parsed magnitude)                            |      96 |
| of which with unread numbers                              |      83 |
| of which a counter kind the engine values with a constant |       6 |
| of which shown as "Not valued" by the engine              |      90 |
| Partly valued (a value, numbers left unread)              |      38 |
| Fully valued                                              |      38 |
| Total                                                     |     172 |

Numbers in those 172 effect texts: 115 read, 30 range, 107 duration, 16 cooldown, 1 gold, 242 unread.

**Reconciliation with D-177 ("90 of the 172 ... have no parsed magnitude").** 96 effects have no parsed magnitude (`valued: false`). Six of them carry a counter kind that `draft-value.ts` values with a game constant or a fixed share and does not list as "Not valued": Mortal Reminder, Morellonomicon and Chempunk Chainsword (Grievous Wounds), Banshee's Veil and Edge of Night (spell shield), Serpent's Fang (shield reduction). 96 - 6 = 90, the number the Game screen shows as "Not valued". The D-177 sentence counts the engine's view; it should read "90 of the 172 ... are shown as Not valued (96 have no parsed magnitude)". The amendment is updated in phase 4.

## Ledger definitions

Every number or table token of the rendered melee text is claimed by the reader that stored its value (`read`), classified as not a value when the text that follows says so (`range`: units, radius, range; `duration`: seconds, minutes; `cooldown`: second cooldown; `gold`), or left `unread`. Counts (stacks, times, charges) are not one of the four non-value classes and stay unread unless a reader consumed them (a stacked total). "Partly valued" = at least one magnitude and at least one unread number.

## Draft item model on recorded decisions (`pnpm etl item-model-report`)

Defaults (weights of run `calibration-final4` in `draft-config.ts`), test 16.24, priors from 16.23, up to 400 decisions per cell; 13.2 ms per decision. Identical to the "after" row of the D-177 amendment.

| Role    | Slot |   n |  top1 |  top3 |   MRR | popularity top3 | even n | even top3 |
| ------- | ---: | --: | ----: | ----: | ----: | --------------: | -----: | --------: |
| SUPPORT |    1 | 400 | 59.3% | 86.3% | 0.735 |           82.8% |    182 |     85.7% |
| SUPPORT |    2 | 400 | 41.8% | 71.8% | 0.591 |           67.3% |     89 |     74.2% |
| SUPPORT |    3 | 400 | 26.8% | 55.5% | 0.461 |           45.8% |     72 |     55.6% |
| SUPPORT |    4 | 135 |  8.9% | 26.7% | 0.262 |           21.5% |     23 |     39.1% |
| SUPPORT |    5 |   7 | 14.3% | 28.6% | 0.263 |           14.3% |      1 |      0.0% |
| TOP     |    1 | 400 | 63.0% | 78.0% | 0.721 |           83.5% |    178 |     73.6% |
| TOP     |    2 | 400 | 40.0% | 59.0% | 0.520 |           66.5% |     90 |     62.2% |
| TOP     |    3 | 400 | 29.3% | 54.8% | 0.447 |           58.8% |     70 |     48.6% |
| TOP     |    4 | 400 | 20.5% | 37.3% | 0.335 |           42.3% |     65 |     41.5% |
| TOP     |    5 | 169 |  8.9% | 21.9% | 0.207 |           20.1% |     37 |     24.3% |
| JUNGLE  |    1 | 400 | 66.8% | 88.5% | 0.781 |           91.3% |    222 |     89.6% |
| JUNGLE  |    2 | 400 | 55.3% | 75.8% | 0.667 |           78.3% |    107 |     73.8% |
| JUNGLE  |    3 | 400 | 38.3% | 63.0% | 0.532 |           66.0% |     74 |     60.8% |
| JUNGLE  |    4 | 400 | 25.8% | 52.3% | 0.426 |           49.8% |     79 |     57.0% |
| JUNGLE  |    5 | 385 | 23.9% | 43.9% | 0.383 |           35.3% |     67 |     46.3% |

## Scenarios (`pnpm etl item-model-scenarios`)

12 scenarios, identical to D-177: 11 overlap the observed top 5 of their class, role and slot; Shen TOP fourth item does not (Force of Nature, Kaenic Rookern, Warmog's Armor against Protoplasm Harness, Sterak's Gage, Rabadon's Deathcap, Mejai's Soulstealer, Dead Man's Plate); none has an inactive effect in its top 3; every first item is finished before the lane ends.

## Metamorphic relations

`ITEM_MODEL_METRICS=1 npx vitest run packages/engine/test/draft-items-metamorphic.test.ts --disableConsoleIntercept`: 201 passed, 1 skipped (202). The 171 measured rows are in the appendix.

## Situational items (`npx tsx packages/engine/test/situational-probe.ts`)

Committed fixture, slot 2 (my first item: the engine's own slot-1 pick in the base game), every player at the expected level and minions, even gold, without and with the role's priors. Teams: the fixture's seat rule (lowest champion id of the seat's classes and the base team's damage type) restricted to a class set, everything else as in the base lineup.

- Low-health heal or shield: items selected by parsed property (an effect with a `healthBelow` condition and a self-heal or self-shield kind). Enemies all assassin or mage (the engine's `burst` = 1) against no assassin or mage (`burst` = 0).
- Attack-speed reduction: no parsed property marks it before phase 1; the only shop effect with that phrasing (found with the ledger) is Frozen Heart's Winter's Caress, named here for the report. Enemies all marksman or fighter against all mage or enchanter.
- Healing and shielding received: Spirit Visage (Boundless Vitality) and Immortal Path (Now and Forever, below 50 % health), named for the report. Allies all enchanters against no enchanter. Boots are ranked apart and only the best boots is returned, so Immortal Path shows whether it is the best boots.

Reading: in every role and mode the low-health items have the same term gains against a burst team and a team without burst (durability 0.388 against 0.390 for the first one at SUPPORT) and the same rank; the heal counts at 0.4 x 0.5 uses whatever the enemies are. Frozen Heart's Winter's Caress is "Not valued" everywhere; its durability moves only through its armor against a physical team (0.125 against 0.071 at SUPPORT). Spirit Visage's Boundless Vitality is "Not valued"; its gains are the same with or without enchanter allies (0.454 against 0.450); its rank moves at SUPPORT without priors (5 against 33) only because other candidates change value with the allies. Immortal Path is never the best boots. These are the before values for phase 2.

### Low-health heal or shield

Items: Protoplasm Harness (2525), Sterak's Gage (3053), Maw of Malmortius (3156), Immortal Shieldbow (6673). Slot 2.

| Role    | Priors | Game           | Team (role:champion id) | Item               |    Rank | durability | damage | allyProtect | teamAmp | counter | utility | Not valued                     | Inactive |
| ------- | ------ | -------------- | ----------------------- | ------------------ | ------: | ---------: | -----: | ----------: | ------: | ------: | ------: | ------------------------------ | -------- |
| SUPPORT | off    | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Protoplasm Harness |  43/106 |      0.388 |  0.182 |           0 |       0 |       0 |   0.200 |                                |          |
| SUPPORT | off    | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Sterak's Gage      |  68/106 |      0.238 |      0 |           0 |       0 |       0 |   0.080 | The Claws that Catch; Lifeline |          |
| SUPPORT | off    | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Maw of Malmortius  |  61/106 |      0.155 |  0.136 |           0 |       0 |       0 |   0.150 |                                |          |
| SUPPORT | off    | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Immortal Shieldbow | 100/106 |      0.054 |      0 |           0 |       0 |       0 |       0 |                                |          |
| SUPPORT | off    | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Protoplasm Harness |  43/106 |      0.390 |  0.182 |           0 |       0 |       0 |   0.200 |                                |          |
| SUPPORT | off    | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Sterak's Gage      |  68/106 |      0.239 |      0 |           0 |       0 |       0 |   0.102 | The Claws that Catch; Lifeline |          |
| SUPPORT | off    | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Maw of Malmortius  |  66/106 |      0.152 |  0.136 |           0 |       0 |       0 |   0.150 |                                |          |
| SUPPORT | off    | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Immortal Shieldbow | 100/106 |      0.054 |      0 |           0 |       0 |       0 |       0 |                                |          |
| SUPPORT | on     | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Protoplasm Harness |  23/106 |      0.388 |  0.182 |           0 |       0 |       0 |   0.200 |                                |          |
| SUPPORT | on     | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Sterak's Gage      |  49/106 |      0.238 |      0 |           0 |       0 |       0 |   0.080 | The Claws that Catch; Lifeline |          |
| SUPPORT | on     | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Maw of Malmortius  |  52/106 |      0.155 |  0.136 |           0 |       0 |       0 |   0.150 |                                |          |
| SUPPORT | on     | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Immortal Shieldbow | 104/106 |      0.054 |      0 |           0 |       0 |       0 |       0 |                                |          |
| SUPPORT | on     | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Protoplasm Harness |  23/106 |      0.390 |  0.182 |           0 |       0 |       0 |   0.200 |                                |          |
| SUPPORT | on     | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Sterak's Gage      |  49/106 |      0.239 |      0 |           0 |       0 |       0 |   0.102 | The Claws that Catch; Lifeline |          |
| SUPPORT | on     | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Maw of Malmortius  |  52/106 |      0.152 |  0.136 |           0 |       0 |       0 |   0.150 |                                |          |
| SUPPORT | on     | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Immortal Shieldbow | 104/106 |      0.054 |      0 |           0 |       0 |       0 |       0 |                                |          |
| TOP     | off    | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Protoplasm Harness |  51/106 |      0.284 |  0.072 |           0 |       0 |       0 |   0.200 |                                |          |
| TOP     | off    | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Sterak's Gage      |  76/106 |      0.171 |      0 |           0 |       0 |       0 |   0.080 | The Claws that Catch; Lifeline |          |
| TOP     | off    | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Maw of Malmortius  |  11/106 |      0.136 |  0.790 |           0 |       0 |       0 |   0.150 |                                |          |
| TOP     | off    | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Immortal Shieldbow |  29/106 |      0.053 |  0.763 |           0 |       0 |       0 |       0 |                                |          |
| TOP     | off    | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Protoplasm Harness |  51/106 |      0.286 |  0.072 |           0 |       0 |       0 |   0.200 |                                |          |
| TOP     | off    | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Sterak's Gage      |  75/106 |      0.172 |      0 |           0 |       0 |       0 |   0.102 | The Claws that Catch; Lifeline |          |
| TOP     | off    | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Maw of Malmortius  |  12/106 |      0.137 |  0.790 |           0 |       0 |       0 |   0.150 |                                |          |
| TOP     | off    | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Immortal Shieldbow |  30/106 |      0.054 |  0.763 |           0 |       0 |       0 |       0 |                                |          |
| TOP     | on     | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Protoplasm Harness |  70/106 |      0.284 |  0.072 |           0 |       0 |       0 |   0.200 |                                |          |
| TOP     | on     | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Sterak's Gage      |  11/106 |      0.171 |      0 |           0 |       0 |       0 |   0.080 | The Claws that Catch; Lifeline |          |
| TOP     | on     | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Maw of Malmortius  |  20/106 |      0.136 |  0.790 |           0 |       0 |       0 |   0.150 |                                |          |
| TOP     | on     | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Immortal Shieldbow |   8/106 |      0.053 |  0.763 |           0 |       0 |       0 |       0 |                                |          |
| TOP     | on     | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Protoplasm Harness |  69/106 |      0.286 |  0.072 |           0 |       0 |       0 |   0.200 |                                |          |
| TOP     | on     | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Sterak's Gage      |  11/106 |      0.172 |      0 |           0 |       0 |       0 |   0.102 | The Claws that Catch; Lifeline |          |
| TOP     | on     | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Maw of Malmortius  |  20/106 |      0.137 |  0.790 |           0 |       0 |       0 |   0.150 |                                |          |
| TOP     | on     | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Immortal Shieldbow |   8/106 |      0.054 |  0.763 |           0 |       0 |       0 |       0 |                                |          |
| JUNGLE  | off    | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Protoplasm Harness |  48/103 |      0.377 |  0.071 |           0 |       0 |       0 |   0.200 |                                |          |
| JUNGLE  | off    | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Sterak's Gage      |  73/103 |      0.228 |      0 |           0 |       0 |       0 |   0.080 | The Claws that Catch; Lifeline |          |
| JUNGLE  | off    | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Maw of Malmortius  |   5/103 |      0.212 |  0.589 |           0 |       0 |       0 |   0.150 |                                |          |
| JUNGLE  | off    | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Immortal Shieldbow |  27/103 |      0.069 |  0.561 |           0 |       0 |       0 |       0 |                                |          |
| JUNGLE  | off    | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Protoplasm Harness |  48/103 |      0.380 |  0.071 |           0 |       0 |       0 |   0.200 |                                |          |
| JUNGLE  | off    | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Sterak's Gage      |  73/103 |      0.230 |      0 |           0 |       0 |       0 |   0.103 | The Claws that Catch; Lifeline |          |
| JUNGLE  | off    | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Maw of Malmortius  |   4/103 |      0.215 |  0.589 |           0 |       0 |       0 |   0.150 |                                |          |
| JUNGLE  | off    | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Immortal Shieldbow |  27/103 |      0.070 |  0.560 |           0 |       0 |       0 |       0 |                                |          |
| JUNGLE  | on     | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Protoplasm Harness |  62/103 |      0.377 |  0.071 |           0 |       0 |       0 |   0.200 |                                |          |
| JUNGLE  | on     | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Sterak's Gage      |  40/103 |      0.228 |      0 |           0 |       0 |       0 |   0.080 | The Claws that Catch; Lifeline |          |
| JUNGLE  | on     | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Maw of Malmortius  |  15/103 |      0.212 |  0.589 |           0 |       0 |       0 |   0.150 |                                |          |
| JUNGLE  | on     | burst enemies  | T:21 J:7 M:8 A:80 S:9   | Immortal Shieldbow |   6/103 |      0.069 |  0.561 |           0 |       0 |       0 |       0 |                                |          |
| JUNGLE  | on     | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Protoplasm Harness |  63/103 |      0.380 |  0.071 |           0 |       0 |       0 |   0.200 |                                |          |
| JUNGLE  | on     | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Sterak's Gage      |  40/103 |      0.230 |      0 |           0 |       0 |       0 |   0.103 | The Claws that Catch; Lifeline |          |
| JUNGLE  | on     | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Maw of Malmortius  |  15/103 |      0.215 |  0.589 |           0 |       0 |       0 |   0.150 |                                |          |
| JUNGLE  | on     | no burst enemy | T:6 J:68 M:3 A:18 S:26  | Immortal Shieldbow |   6/103 |      0.070 |  0.560 |           0 |       0 |       0 |       0 |                                |          |

### Attack-speed reduction

Items: Frozen Heart (3110). Slot 2.

| Role    | Priors | Game                 | Team (role:champion id)  | Item         |   Rank | durability | damage | allyProtect | teamAmp | counter | utility | Not valued      | Inactive |
| ------- | ------ | -------------------- | ------------------------ | ------------ | -----: | ---------: | -----: | ----------: | ------: | ------: | ------: | --------------- | -------- |
| SUPPORT | off    | basic-attack enemies | T:6 J:68 M:82 A:18 S:517 | Frozen Heart | 61/106 |      0.125 |  0.182 |           0 |       0 |       0 |   0.280 | Winter's Caress |          |
| SUPPORT | off    | caster enemies       | T:21 J:8 M:9 A:4 S:26    | Frozen Heart | 87/106 |      0.071 |  0.182 |           0 |       0 |       0 |   0.280 | Winter's Caress |          |
| SUPPORT | on     | basic-attack enemies | T:6 J:68 M:82 A:18 S:517 | Frozen Heart | 21/106 |      0.125 |  0.182 |           0 |       0 |       0 |   0.280 | Winter's Caress |          |
| SUPPORT | on     | caster enemies       | T:21 J:8 M:9 A:4 S:26    | Frozen Heart | 22/106 |      0.071 |  0.182 |           0 |       0 |       0 |   0.280 | Winter's Caress |          |
| TOP     | off    | basic-attack enemies | T:6 J:68 M:82 A:18 S:517 | Frozen Heart | 76/106 |      0.131 |  0.072 |           0 |       0 |       0 |   0.280 | Winter's Caress |          |
| TOP     | off    | caster enemies       | T:21 J:8 M:9 A:4 S:26    | Frozen Heart | 81/106 |      0.103 |  0.072 |           0 |       0 |       0 |   0.280 | Winter's Caress |          |
| TOP     | on     | basic-attack enemies | T:6 J:68 M:82 A:18 S:517 | Frozen Heart | 43/106 |      0.131 |  0.072 |           0 |       0 |       0 |   0.280 | Winter's Caress |          |
| TOP     | on     | caster enemies       | T:21 J:8 M:9 A:4 S:26    | Frozen Heart | 48/106 |      0.103 |  0.072 |           0 |       0 |       0 |   0.280 | Winter's Caress |          |
| JUNGLE  | off    | basic-attack enemies | T:6 J:68 M:82 A:18 S:517 | Frozen Heart | 85/103 |      0.081 |  0.071 |           0 |       0 |       0 |   0.280 | Winter's Caress |          |
| JUNGLE  | off    | caster enemies       | T:21 J:8 M:9 A:4 S:26    | Frozen Heart | 87/103 |      0.053 |  0.071 |           0 |       0 |       0 |   0.280 | Winter's Caress |          |
| JUNGLE  | on     | basic-attack enemies | T:6 J:68 M:82 A:18 S:517 | Frozen Heart | 41/103 |      0.081 |  0.071 |           0 |       0 |       0 |   0.280 | Winter's Caress |          |
| JUNGLE  | on     | caster enemies       | T:21 J:8 M:9 A:4 S:26    | Frozen Heart | 41/103 |      0.053 |  0.071 |           0 |       0 |       0 |   0.280 | Winter's Caress |          |

### Healing and shielding received

Items: Spirit Visage (3065), Immortal Path (3168). Slot 2.

| Role    | Priors | Game              | Team (role:champion id) | Item          |                                            Rank | durability | damage | allyProtect | teamAmp | counter | utility | Not valued         | Inactive |
| ------- | ------ | ----------------- | ----------------------- | ------------- | ----------------------------------------------: | ---------: | -----: | ----------: | ------: | ------: | ------: | ------------------ | -------- |
| SUPPORT | off    | enchanter allies  | T:37 J:40 M:43 A:117    | Spirit Visage |                                           5/106 |      0.454 |  0.091 |           0 |       0 |       0 |   0.100 | Boundless Vitality |          |
| SUPPORT | off    | enchanter allies  | T:37 J:40 M:43 A:117    | Immortal Path |      not best boots (best: Chainlaced Crushers) |          - |      - |           - |       - |       - |       - |                    |          |
| SUPPORT | off    | no enchanter ally | T:2 J:5 M:1 A:15        | Spirit Visage |                                          33/106 |      0.450 |  0.091 |           0 |       0 |       0 |   0.100 | Boundless Vitality |          |
| SUPPORT | off    | no enchanter ally | T:2 J:5 M:1 A:15        | Immortal Path |         not best boots (best: Crimson Lucidity) |          - |      - |           - |       - |       - |       - |                    |          |
| SUPPORT | on     | enchanter allies  | T:37 J:40 M:43 A:117    | Spirit Visage |                                          36/106 |      0.454 |  0.091 |           0 |       0 |       0 |   0.100 | Boundless Vitality |          |
| SUPPORT | on     | enchanter allies  | T:37 J:40 M:43 A:117    | Immortal Path | not best boots (best: Ionian Boots of Lucidity) |          - |      - |           - |       - |       - |       - |                    |          |
| SUPPORT | on     | no enchanter ally | T:2 J:5 M:1 A:15        | Spirit Visage |                                          37/106 |      0.450 |  0.091 |           0 |       0 |       0 |   0.100 | Boundless Vitality |          |
| SUPPORT | on     | no enchanter ally | T:2 J:5 M:1 A:15        | Immortal Path | not best boots (best: Ionian Boots of Lucidity) |          - |      - |           - |       - |       - |       - |                    |          |
| TOP     | off    | enchanter allies  | J:16 M:37 A:40 S:43     | Spirit Visage |                                          29/106 |      0.353 |  0.036 |           0 |       0 |       0 |   0.100 | Boundless Vitality |          |
| TOP     | off    | enchanter allies  | J:16 M:37 A:40 S:43     | Immortal Path |      not best boots (best: Chainlaced Crushers) |          - |      - |           - |       - |       - |       - |                    |          |
| TOP     | off    | no enchanter ally | J:5 M:1 A:15 S:3        | Spirit Visage |                                          39/106 |      0.350 |  0.036 |           0 |       0 |       0 |   0.100 | Boundless Vitality |          |
| TOP     | off    | no enchanter ally | J:5 M:1 A:15 S:3        | Immortal Path |      not best boots (best: Chainlaced Crushers) |          - |      - |           - |       - |       - |       - |                    |          |
| TOP     | on     | enchanter allies  | J:16 M:37 A:40 S:43     | Spirit Visage |                                          38/106 |      0.353 |  0.036 |           0 |       0 |       0 |   0.100 | Boundless Vitality |          |
| TOP     | on     | enchanter allies  | J:16 M:37 A:40 S:43     | Immortal Path |         not best boots (best: Plated Steelcaps) |          - |      - |           - |       - |       - |       - |                    |          |
| TOP     | on     | no enchanter ally | J:5 M:1 A:15 S:3        | Spirit Visage |                                          38/106 |      0.350 |  0.036 |           0 |       0 |       0 |   0.100 | Boundless Vitality |          |
| TOP     | on     | no enchanter ally | J:5 M:1 A:15 S:3        | Immortal Path |         not best boots (best: Plated Steelcaps) |          - |      - |           - |       - |       - |       - |                    |          |
| JUNGLE  | off    | enchanter allies  | T:16 M:37 A:40 S:43     | Spirit Visage |                                          24/103 |      0.533 |  0.035 |           0 |       0 |       0 |   0.100 | Boundless Vitality |          |
| JUNGLE  | off    | enchanter allies  | T:16 M:37 A:40 S:43     | Immortal Path |      not best boots (best: Chainlaced Crushers) |          - |      - |           - |       - |       - |       - |                    |          |
| JUNGLE  | off    | no enchanter ally | T:2 M:1 A:15 S:3        | Spirit Visage |                                          38/103 |      0.527 |  0.035 |           0 |       0 |       0 |   0.100 | Boundless Vitality |          |
| JUNGLE  | off    | no enchanter ally | T:2 M:1 A:15 S:3        | Immortal Path |      not best boots (best: Chainlaced Crushers) |          - |      - |           - |       - |       - |       - |                    |          |
| JUNGLE  | on     | enchanter allies  | T:16 M:37 A:40 S:43     | Spirit Visage |                                          24/103 |      0.533 |  0.035 |           0 |       0 |       0 |   0.100 | Boundless Vitality |          |
| JUNGLE  | on     | enchanter allies  | T:16 M:37 A:40 S:43     | Immortal Path |         not best boots (best: Mercury's Treads) |          - |      - |           - |       - |       - |       - |                    |          |
| JUNGLE  | on     | no enchanter ally | T:2 M:1 A:15 S:3        | Spirit Visage |                                          25/103 |      0.527 |  0.035 |           0 |       0 |       0 |   0.100 | Boundless Vitality |          |
| JUNGLE  | on     | no enchanter ally | T:2 M:1 A:15 S:3        | Immortal Path |         not best boots (best: Mercury's Treads) |          - |      - |           - |       - |       - |       - |                    |          |

## Appendix: metamorphic metrics

```
AD->AP mean rank mr>armor slot 1 | SUPPORT | no priors | 84.556 -> 24.000
AD->AP mean rank mr>armor slot 1 | SUPPORT | priors | 75.556 -> 48.667
AD->AP mean rank mr>armor slot 1 | TOP | no priors | 72.222 -> 28.667
AD->AP mean rank mr>armor slot 1 | TOP | priors | 74.222 -> 59.889
AD->AP mean rank mr>armor slot 1 | JUNGLE | no priors | 77.556 -> 36.333
AD->AP mean rank mr>armor slot 1 | JUNGLE | priors | 80.222 -> 58.000
AP->AD mean rank armor>mr slot 1 | SUPPORT | no priors | 79.909 -> 26.000
AP->AD mean rank armor>mr slot 1 | SUPPORT | priors | 64.364 -> 42.909
AP->AD mean rank armor>mr slot 1 | TOP | no priors | 68.727 -> 30.364
AP->AD mean rank armor>mr slot 1 | TOP | priors | 60.000 -> 50.727
AP->AD mean rank armor>mr slot 1 | JUNGLE | no priors | 76.182 -> 40.727
AP->AD mean rank armor>mr slot 1 | JUNGLE | priors | 67.000 -> 51.636
AD->AP mean rank mr>armor slot 3 | SUPPORT | no priors | 80.889 -> 12.667
AD->AP mean rank mr>armor slot 3 | SUPPORT | priors | 59.667 -> 34.778
AD->AP mean rank mr>armor slot 3 | TOP | no priors | 65.889 -> 6.000
AD->AP mean rank mr>armor slot 3 | TOP | priors | 34.778 -> 22.444
AD->AP mean rank mr>armor slot 3 | JUNGLE | no priors | 68.333 -> 10.667
AD->AP mean rank mr>armor slot 3 | JUNGLE | priors | 41.111 -> 25.667
AP->AD mean rank armor>mr slot 3 | SUPPORT | no priors | 79.727 -> 12.091
AP->AD mean rank armor>mr slot 3 | SUPPORT | priors | 48.364 -> 28.000
AP->AD mean rank armor>mr slot 3 | TOP | no priors | 69.636 -> 9.091
AP->AD mean rank armor>mr slot 3 | TOP | priors | 36.091 -> 24.364
AP->AD mean rank armor>mr slot 3 | JUNGLE | no priors | 72.545 -> 19.000
AP->AD mean rank armor>mr slot 3 | JUNGLE | priors | 36.455 -> 24.818
slot1 mr>armor rank gain lane vs mid | SUPPORT | no priors | mid 5.111 -> lane 43.444
slot1 mr>armor rank gain lane vs mid | SUPPORT | priors | mid 2.111 -> lane 18.889
slot1 mr>armor rank gain lane vs mid | TOP | no priors | mid 3.667 -> lane 17.667
slot1 mr>armor rank gain lane vs mid | TOP | priors | mid 1.222 -> lane 6.333
slot1 mr>armor rank gain lane vs mid | JUNGLE | no priors | mid 3.111 -> lane 28.667
slot1 mr>armor rank gain lane vs mid | JUNGLE | priors | mid 1.778 -> lane 16.333
mr>armor lane-mid gap slot1 -> slot4 | SUPPORT | no priors | 38.333 -> 17.889
mr>armor lane-mid gap slot1 -> slot4 | SUPPORT | priors | 16.778 -> 10.778
mr>armor lane-mid gap slot1 -> slot4 | TOP | no priors | 14.000 -> -4.000
mr>armor lane-mid gap slot1 -> slot4 | TOP | priors | 5.111 -> -1.333
mr>armor lane-mid gap slot1 -> slot4 | JUNGLE | no priors | 25.556 -> -2.111
mr>armor lane-mid gap slot1 -> slot4 | JUNGLE | priors | 14.556 -> -0.556
slot1 magic share lane vs mid | SUPPORT | no priors | mid 0.079 -> lane 0.652
slot1 magic share lane vs mid | SUPPORT | priors | mid 0.079 -> lane 0.652
slot1 magic share lane vs mid | TOP | no priors | mid 0.079 -> lane 0.388
slot1 magic share lane vs mid | TOP | priors | mid 0.079 -> lane 0.388
slot1 magic share lane vs mid | JUNGLE | no priors | mid 0.079 -> lane 0.713
slot1 magic share lane vs mid | JUNGLE | priors | mid 0.079 -> lane 0.713
magic share lane-mid gap slot1 -> slot4 | SUPPORT | no priors | 0.573 -> 0.176
magic share lane-mid gap slot1 -> slot4 | SUPPORT | priors | 0.573 -> 0.176
magic share lane-mid gap slot1 -> slot4 | TOP | no priors | 0.310 -> -0.041
magic share lane-mid gap slot1 -> slot4 | TOP | priors | 0.310 -> -0.041
magic share lane-mid gap slot1 -> slot4 | JUNGLE | no priors | 0.635 -> -0.042
magic share lane-mid gap slot1 -> slot4 | JUNGLE | priors | 0.635 -> -0.042
mean rank antiHeal, plain -> healing enemies | SUPPORT | no priors | 59.750 -> 57.000
mean rank antiHeal, plain -> healing enemies | SUPPORT | priors | 68.000 -> 66.750
mean rank antiHeal, plain -> healing enemies | TOP | no priors | 45.250 -> 3.500
mean rank antiHeal, plain -> healing enemies | TOP | priors | 66.250 -> 52.000
mean rank antiHeal, plain -> healing enemies | JUNGLE | no priors | 48.000 -> 22.500
mean rank antiHeal, plain -> healing enemies | JUNGLE | priors | 68.000 -> 58.750
mean rank antiShield, plain -> shielding enemies | SUPPORT | no priors | 91.000 -> 90.000
mean rank antiShield, plain -> shielding enemies | SUPPORT | priors | 35.000 -> 35.000
mean rank antiShield, plain -> shielding enemies | TOP | no priors | 28.000 -> 0.000
mean rank antiShield, plain -> shielding enemies | TOP | priors | 22.000 -> 10.000
mean rank antiShield, plain -> shielding enemies | JUNGLE | no priors | 27.000 -> 0.000
mean rank antiShield, plain -> shielding enemies | JUNGLE | priors | 11.000 -> 5.000
minStat 3083 score gain of gated effects below -> above | SUPPORT | no priors | 0.000 -> 0.000
minStat 3083 score gain of gated effects below -> above | SUPPORT | priors | 0.000 -> 0.000
minStat 3083 score gain of gated effects below -> above | TOP | no priors | 0.000 -> 0.642
minStat 3083 score gain of gated effects below -> above | TOP | priors | 0.000 -> 0.642
minStat 3083 score gain of gated effects below -> above | JUNGLE | no priors | 0.000 -> 0.415
minStat 3083 score gain of gated effects below -> above | JUNGLE | priors | 0.000 -> 0.415
mean rank ally-gated items, allies -> none | SUPPORT | no priors | 8.000 -> 13.333
mean rank ally-gated items, allies -> none | SUPPORT | priors | 12.000 -> 12.500
mean rank ally-gated items, allies -> none | TOP | no priors | 32.167 -> 35.333
mean rank ally-gated items, allies -> none | TOP | priors | 73.833 -> 74.833
mean rank ally-gated items, allies -> none | JUNGLE | no priors | 57.000 -> 67.167
mean rank ally-gated items, allies -> none | JUNGLE | priors | 69.333 -> 71.833
seconds to finish, gold elsewhere -> in a component | SUPPORT | no priors | 348.816 -> 132.898
seconds to finish, gold elsewhere -> in a component | SUPPORT | priors | 348.816 -> 132.898
seconds to finish, gold elsewhere -> in a component | TOP | no priors | 145.431 -> 7.614
seconds to finish, gold elsewhere -> in a component | TOP | priors | 403.838 -> 197.113
seconds to finish, gold elsewhere -> in a component | JUNGLE | no priors | 261.966 -> 65.036
seconds to finish, gold elsewhere -> in a component | JUNGLE | priors | 335.815 -> 138.885
mean rank allyProtect/allyBuff TOP -> SUPPORT | champion 7 | no priors | 12.000 -> 10.000
mean rank allyProtect/allyBuff TOP -> SUPPORT | champion 7 | priors | 57.909 -> 15.000
mean rank cost<=2500 TOP -> SUPPORT | champion 7 | priors | 51.684 -> 20.105
mean rank offensive, even -> me ahead | SUPPORT | no priors | 54.052 -> 50.013
mean rank offensive, even -> me ahead | SUPPORT | priors | 54.104 -> 52.506
mean rank offensive, even -> me ahead | TOP | no priors | 55.987 -> 53.597
mean rank offensive, even -> me ahead | TOP | priors | 51.987 -> 51.532
mean rank offensive, even -> me ahead | JUNGLE | no priors | 53.108 -> 51.135
mean rank offensive, even -> me ahead | JUNGLE | priors | 49.257 -> 48.500
mean rank durable, even -> me behind | SUPPORT | no priors | 46.962 -> 33.115
mean rank durable, even -> me behind | SUPPORT | priors | 45.769 -> 43.423
mean rank durable, even -> me behind | TOP | no priors | 45.885 -> 40.385
mean rank durable, even -> me behind | TOP | priors | 55.538 -> 54.154
mean rank durable, even -> me behind | JUNGLE | no priors | 48.615 -> 43.654
mean rank durable, even -> me behind | JUNGLE | priors | 58.923 -> 57.769
mean rank durable, even -> team behind | SUPPORT | no priors | 46.962 -> 41.385
mean rank allyProtect, even -> team behind | SUPPORT | no priors | 16.833 -> 15.500
mean rank durable, even -> team behind | SUPPORT | priors | 45.769 -> 44.538
mean rank allyProtect, even -> team behind | SUPPORT | priors | 10.667 -> 12.000
mean rank durable, even -> team behind | TOP | no priors | 45.885 -> 42.192
mean rank allyProtect, even -> team behind | TOP | no priors | 78.000 -> 76.000
mean rank durable, even -> team behind | TOP | priors | 55.538 -> 54.654
mean rank allyProtect, even -> team behind | TOP | priors | 88.143 -> 86.857
mean rank durable, even -> team behind | JUNGLE | no priors | 48.615 -> 44.769
mean rank allyProtect, even -> team behind | JUNGLE | no priors | 68.143 -> 66.143
mean rank durable, even -> team behind | JUNGLE | priors | 58.923 -> 57.962
mean rank allyProtect, even -> team behind | JUNGLE | priors | 73.429 -> 75.000
horizon my early -> late team | SUPPORT | no priors | 348.000 -> 540.000
horizon my early -> late team | SUPPORT | priors | 348.000 -> 540.000
horizon my early -> late team | TOP | no priors | 300.000 -> 540.000
horizon my early -> late team | TOP | priors | 300.000 -> 540.000
horizon my early -> late team | JUNGLE | no priors | 300.000 -> 540.000
horizon my early -> late team | JUNGLE | priors | 300.000 -> 540.000
mean rank cost>=3000, my early -> late team | SUPPORT | no priors | 77.224 -> 76.918
score gap cost>=3000 - rest, my early -> late team | SUPPORT | no priors | -0.977 -> -0.945
mean rank cost>=3000, my early -> late team | SUPPORT | priors | 73.347 -> 73.122
score gap cost>=3000 - rest, my early -> late team | SUPPORT | priors | -3.800 -> -3.773
mean rank cost>=3000, my early -> late team | TOP | no priors | 69.735 -> 67.265
score gap cost>=3000 - rest, my early -> late team | TOP | no priors | -0.835 -> -0.678
mean rank cost>=3000, my early -> late team | TOP | priors | 52.122 -> 51.531
score gap cost>=3000 - rest, my early -> late team | TOP | priors | 0.503 -> 0.646
mean rank cost>=3000, my early -> late team | JUNGLE | no priors | 54.367 -> 52.633
score gap cost>=3000 - rest, my early -> late team | JUNGLE | no priors | -0.196 -> -0.132
mean rank cost>=3000, my early -> late team | JUNGLE | priors | 51.163 -> 50.429
score gap cost>=3000 - rest, my early -> late team | JUNGLE | priors | 0.478 -> 0.540
horizon neutral -> early enemies | SUPPORT | no priors | 600.000 -> 540.000
horizon neutral -> early enemies | SUPPORT | priors | 600.000 -> 540.000
horizon neutral -> early enemies | TOP | no priors | 600.000 -> 540.000
horizon neutral -> early enemies | TOP | priors | 600.000 -> 540.000
horizon neutral -> early enemies | JUNGLE | no priors | 600.000 -> 540.000
horizon neutral -> early enemies | JUNGLE | priors | 600.000 -> 540.000
mean rank cost>=3000, neutral -> early enemies | SUPPORT | no priors | 77.143 -> 77.143
score gap cost>=3000 - rest, neutral -> early enemies | SUPPORT | no priors | -0.931 -> -0.939
mean rank cost>=3000, neutral -> early enemies | SUPPORT | priors | 73.082 -> 73.122
score gap cost>=3000 - rest, neutral -> early enemies | SUPPORT | priors | -3.761 -> -3.768
mean rank cost>=3000, neutral -> early enemies | TOP | no priors | 67.000 -> 67.286
score gap cost>=3000 - rest, neutral -> early enemies | TOP | no priors | -0.658 -> -0.678
mean rank cost>=3000, neutral -> early enemies | TOP | priors | 51.510 -> 51.531
score gap cost>=3000 - rest, neutral -> early enemies | TOP | priors | 0.664 -> 0.646
mean rank cost>=3000, neutral -> early enemies | JUNGLE | no priors | 52.449 -> 52.633
score gap cost>=3000 - rest, neutral -> early enemies | JUNGLE | no priors | -0.123 -> -0.131
mean rank cost>=3000, neutral -> early enemies | JUNGLE | priors | 50.347 -> 50.429
score gap cost>=3000 - rest, neutral -> early enemies | JUNGLE | priors | 0.549 -> 0.541
goldInHand base -> +20 cs / +2 kills | SUPPORT | no priors | 1506.000 -> 1926.000 / 2106.000
goldInHand base -> +20 cs / +2 kills | SUPPORT | priors | 1506.000 -> 1926.000 / 2106.000
goldInHand base -> +20 cs / +2 kills | TOP | no priors | 2725.000 -> 3145.000 / 3325.000
goldInHand base -> +20 cs / +2 kills | TOP | priors | 2725.000 -> 3145.000 / 3325.000
goldInHand base -> +20 cs / +2 kills | JUNGLE | no priors | 2733.500 -> 3153.500 / 3333.500
goldInHand base -> +20 cs / +2 kills | JUNGLE | priors | 2733.500 -> 3153.500 / 3333.500
items later / sooner with +40 cs | SUPPORT | no priors | 0.000 -> 105.000
items later / sooner with +40 cs | SUPPORT | priors | 0.000 -> 105.000
items later / sooner with +40 cs | TOP | no priors | 0.000 -> 74.000
items later / sooner with +40 cs | TOP | priors | 0.000 -> 74.000
items later / sooner with +40 cs | JUNGLE | no priors | 0.000 -> 70.000
items later / sooner with +40 cs | JUNGLE | priors | 0.000 -> 70.000
focus AP enemy 68 mean rank mr>armor | SUPPORT | no priors | 44.333 -> 36.333
focus AP enemy 68 mean rank mr>armor | SUPPORT | priors | 52.222 -> 49.778
focus AP enemy 68 mean rank mr>armor | TOP | no priors | 41.333 -> 34.222
focus AP enemy 68 mean rank mr>armor | TOP | priors | 56.222 -> 54.667
focus AP enemy 68 mean rank mr>armor | JUNGLE | no priors | 34.333 -> 32.333
focus AP enemy 68 mean rank mr>armor | JUNGLE | priors | 47.778 -> 47.556
team amp 4005 score lead, ally owns its twin -> the amplifier | SUPPORT | no priors | 0.494 -> 0.358 (change -1.36e-1)
team amp 8020 score lead, ally owns its twin -> the amplifier | SUPPORT | no priors | 0.184 -> 0.153 (change -3.05e-2)
team amp 4005 score lead, ally owns its twin -> the amplifier | SUPPORT | priors | 4.851 -> 4.741 (change -1.09e-1)
team amp 8020 score lead, ally owns its twin -> the amplifier | SUPPORT | priors | 2.420 -> 2.396 (change -2.45e-2)
team amp 4005 score lead, ally owns its twin -> the amplifier | TOP | no priors | -1.031 -> -1.031 (change -1.54e-5)
team amp 8020 score lead, ally owns its twin -> the amplifier | TOP | no priors | 0.152 -> 0.152 (change -1.33e-5)
team amp 4005 score lead, ally owns its twin -> the amplifier | TOP | priors | -2.266 -> -2.266 (change -8.54e-6)
team amp 8020 score lead, ally owns its twin -> the amplifier | TOP | priors | -2.346 -> -2.346 (change -8.00e-6)
team amp 4005 score lead, ally owns its twin -> the amplifier | JUNGLE | no priors | -1.192 -> -1.192 (change -1.95e-5)
team amp 8020 score lead, ally owns its twin -> the amplifier | JUNGLE | no priors | 0.337 -> 0.337 (change -1.72e-5)
team amp 4005 score lead, ally owns its twin -> the amplifier | JUNGLE | priors | 0.079 -> 0.079 (change -1.09e-5)
team amp 8020 score lead, ally owns its twin -> the amplifier | JUNGLE | priors | -0.657 -> -0.657 (change -1.16e-5)
```
