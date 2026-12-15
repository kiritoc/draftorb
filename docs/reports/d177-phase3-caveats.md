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

- 36 options. Caveat lines: 15 before, 32 after (17 new "Partly valued" lines, one per option that has one). No option shows "Inactive now" or the after-lane line in these decisions, and no name is both not valued and partly valued, so the precedence rule removes no name here; it is covered by the unit tests.
- Options with at least one caveat: 15 before, 21 after; 15 with no caveat in both.
- Longest caveat line: 39 characters ("Partly valued: Cleave, Titanic Crescent"). The longest line any option can show in its other parts is the after-lane line (59 characters) and the reason lines (about 115). Caveat lines are `<p>` elements in a `min-w-0` column (`DraftAdvice.tsx`), so they wrap; none looks too long for the card.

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

Protoplasm Harness's Lifeline was already partly valued in phase 2; phase 3 makes that visible. Its heal, movement speed and health and tenacity buff are valued; the one unread amount is "15% increased size" (family "N% increased size"). The caveat is correct by the ledger but names an effect whose missing part is the champion's size (open question in the phase report).
