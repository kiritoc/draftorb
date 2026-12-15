# D-177 phase 3: caveat lines on the Game screen

Caveat lines under each calculated option (`draftPickCaveats`, `apps/desktop/ui/src/game/draft-advice.ts`), before and after phase 3, for the top 3 options of the 12 named scenarios of `pnpm etl item-model-scenarios` (test patch 16.24, priors from 16.23, default config, the same decision per scenario). "Before" is the phase 2 screen: "Not valued", "Inactive now", the after-lane line. "After" adds "Partly valued" from `pick.partlyValued`. Each effect is named once, in the list of its strongest caveat: inactive now, then not valued, then partly valued. Lines are shown in full; none is truncated or collapsed.

Generated with a scratch script that reproduces the scenario selection of `runScenarios` and calls the real `draftPickCaveats` (not committed, `data/raw/scratch/`).

| Scenario                                    | #   | Option                    | Before                              | After                                                              |
| ------------------------------------------- | --- | ------------------------- | ----------------------------------- | ------------------------------------------------------------------ |
| Shen SUPPORT, first item                    | 1   | Locket of the Iron Solari | (none)                              | (none)                                                             |
|                                             | 2   | Zeke's Convergence        | (none)                              | (none)                                                             |
|                                             | 3   | Knight's Vow              | Not valued: Pledge                  | Not valued: Pledge<br>Partly valued: Sacrifice                     |
| Shen SUPPORT, second item                   | 1   | Knight's Vow              | Not valued: Pledge                  | Not valued: Pledge<br>Partly valued: Sacrifice                     |
|                                             | 2   | Locket of the Iron Solari | (none)                              | (none)                                                             |
|                                             | 3   | Frozen Heart              | (none)                              | (none)                                                             |
| Shen TOP, first item                        | 1   | Titanic Hydra             | (none)                              | Partly valued: Cleave, Titanic Crescent                            |
|                                             | 2   | Hollow Radiance           | Not valued: Desolate                | Not valued: Desolate<br>Partly valued: Immolate                    |
|                                             | 3   | Sunfire Aegis             | (none)                              | Partly valued: Immolate                                            |
| Shen TOP, fourth item                       | 1   | Force of Nature           | (none)                              | (none)                                                             |
|                                             | 2   | Kaenic Rookern            | (none)                              | (none)                                                             |
|                                             | 3   | Jak'Sho, The Protean      | (none)                              | (none)                                                             |
| Shen JUNGLE, first item                     | 1   | Heartsteel                | Not valued: Goliath                 | Not valued: Goliath<br>Partly valued: Colossal Consumption         |
|                                             | 2   | Blackfire Torch           | Not valued: Blackfire               | Not valued: Blackfire<br>Partly valued: Baleful Blaze              |
|                                             | 3   | Hextech Rocketbelt        | (none)                              | (none)                                                             |
| Nami SUPPORT, first item                    | 1   | Echoes of Helia           | Not valued: Soul Siphon             | Not valued: Soul Siphon                                            |
|                                             | 2   | Staff of Flowing Water    | (none)                              | Partly valued: Rapids                                              |
|                                             | 3   | Moonstone Renewer         | Not valued: Starlit Grace           | Not valued: Starlit Grace                                          |
| Nami SUPPORT, third item                    | 1   | Redemption                | (none)                              | (none)                                                             |
|                                             | 2   | Knight's Vow              | Not valued: Pledge                  | Not valued: Pledge<br>Partly valued: Sacrifice                     |
|                                             | 3   | Mikael's Blessing         | (none)                              | (none)                                                             |
| Maokai SUPPORT, first item                  | 1   | Locket of the Iron Solari | (none)                              | (none)                                                             |
|                                             | 2   | Bandlepipes               | (none)                              | Partly valued: Fanfare                                             |
|                                             | 3   | Knight's Vow              | Not valued: Pledge                  | Not valued: Pledge<br>Partly valued: Sacrifice                     |
| Maokai JUNGLE, first item                   | 1   | Blackfire Torch           | Not valued: Blackfire               | Not valued: Blackfire<br>Partly valued: Baleful Blaze              |
|                                             | 2   | Heartsteel                | Not valued: Goliath                 | Not valued: Goliath<br>Partly valued: Colossal Consumption         |
|                                             | 3   | Hextech Rocketbelt        | (none)                              | (none)                                                             |
| Maokai JUNGLE, third item, AP-heavy enemies | 1   | Rabadon's Deathcap        | (none)                              | (none)                                                             |
|                                             | 2   | Zhonya's Hourglass        | Not valued: Time Stop               | Not valued: Time Stop                                              |
|                                             | 3   | Shadowflame               | Not valued: Cinderbloom             | Not valued: Cinderbloom                                            |
| Teemo TOP, first item                       | 1   | Statikk Shiv              | Not valued: Energized, Electroshock | Not valued: Energized, Electroshock<br>Partly valued: Electrospark |
|                                             | 2   | Dusk and Dawn             | (none)                              | (none)                                                             |
|                                             | 3   | Liandry's Torment         | (none)                              | Partly valued: Torment                                             |
| Teemo JUNGLE, first item                    | 1   | Blackfire Torch           | Not valued: Blackfire               | Not valued: Blackfire<br>Partly valued: Baleful Blaze              |
|                                             | 2   | Liandry's Torment         | (none)                              | Partly valued: Torment                                             |
|                                             | 3   | Hextech Rocketbelt        | (none)                              | (none)                                                             |

## Summary

Counted from the script output (36 options):

|                        | Before | After |
| ---------------------- | -----: | ----: |
| Caveat lines           |     15 |    32 |
| "Not valued" lines     |     15 |    15 |
| "Partly valued" lines  |      0 |    17 |
| "Inactive now" lines   |      0 |     0 |
| After-lane lines       |      0 |     0 |
| Options with a caveat  |     15 |    21 |
| Options with no caveat |     21 |    15 |

- Every option with a caveat before keeps it; the 6 options that gain their first caveat are Titanic Hydra, Sunfire Aegis, Staff of Flowing Water, Bandlepipes and Liandry's Torment (twice).
- No option shows "Inactive now" or the after-lane line in these decisions, and no name is both not valued and partly valued, so the precedence rule removes no name here; it is covered by the unit tests.
- Longest caveat line: 39 characters ("Partly valued: Cleave, Titanic Crescent"). The other lines of an option are longer: the after-lane line has 58 characters, and the longest reason line of these 36 options has 123. Caveat lines are `<p>` elements in a `min-w-0` column (`DraftAdvice.tsx`), so they wrap; none looks too long for the card.
- After the size class (commit `176b04c`), the 12 scenario tables are identical: none of the 36 options names Lifeline, Boarding Party or Goliath as partly valued, and the Immolate lines stay because other amounts are unread.

## Probe items (low-health, attack-speed reduction, healing received)

Caveat lines of the probe items at slot 2 in every probe game, role and prior setting (`npx tsx packages/engine/test/situational-probe.ts`, 12 rows per item, identical in each):

| Item               | Before | After                   |
| ------------------ | ------ | ----------------------- |
| Protoplasm Harness | (none) | Partly valued: Lifeline |
| Sterak's Gage      | (none) | (none)                  |
| Maw of Malmortius  | (none) | (none)                  |
| Immortal Shieldbow | (none) | (none)                  |
| Frozen Heart       | (none) | (none)                  |
| Spirit Visage      | (none) | (none)                  |

Protoplasm Harness's Lifeline was already partly valued in phase 2; phase 3 made that visible. Its heal, movement speed and health and tenacity buff are valued; its one unread amount was "15% increased size". Since commit `176b04c` the ledger classifies the champion's size as not a value, Lifeline is fully valued and Protoplasm Harness shows no caveat in any probe game. Ranks and term gains of the probe are unchanged (the probe output differs only in that column).
