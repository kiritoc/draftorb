# Item effect coverage, patch 16.24

Source: `data/raw/wiki/16.24/item-data.lua`. Legendary and boots effects of the ranked shop (melee text).

## Effects

| Coverage                                                  | Effects |
| --------------------------------------------------------- | ------: |
| No value                                                  |      54 |
| of which with unread numbers                              |      41 |
| of which a counter kind the engine values with a constant |       6 |
| of which shown as "Not valued" by the engine              |      48 |
| Partly valued (a value, numbers left unread)              |      39 |
| of which with an unread amount                            |      26 |
| of which with only unread counts                          |      13 |
| Fully valued                                              |      79 |
| Total                                                     |     172 |

## Numbers

| Status                 | Numbers |
| ---------------------- | ------: |
| read                   |     226 |
| range                  |      30 |
| duration               |      93 |
| cooldown               |      16 |
| gold                   |       1 |
| unread                 |     145 |
| of the unread: counts  |      39 |
| of the unread: amounts |     106 |

## Mutation check

Each number is changed in turn and the effect read again: a claimed number must move what its reader stored and nothing else (`inert`, `leak`); a restated number may move nothing; any other number must move nothing (`unclaimed`). Tables not keyed by a level are not mutated (`skipped`).

| Verdict   | Numbers |
| --------- | ------: |
| ok        |     499 |
| inert     |       0 |
| leak      |       0 |
| unclaimed |       0 |
| skipped   |      12 |

## Unread numbers by phrasing family

| Family                                                        | Numbers | Effects | Examples                                                                                            |
| ------------------------------------------------------------- | ------: | ------: | --------------------------------------------------------------------------------------------------- |
| count: N stacks                                               |      18 |      10 | Dead Man's Plate / Shipwrecker; Eclipse / Ever Rising Moon; Force of Nature / Steadfast             |
| count: N times                                                |      10 |      10 | Black Cleaver / Carve; Blade of the Ruined King / Clawing Shadows; Bloodletter's Curse / Vile Decay |
| up to N                                                       |       7 |       7 | Blackfire Torch / Baleful Blaze; Echoes of Helia / Soul Siphon; Rapid Firecannon / Energized        |
| count: N charges                                              |       4 |       4 | Archangel's Staff / Manaflow; Manamune / Manaflow; Whispering Circlet / Manaflow                    |
| N bonus mana                                                  |       4 |       4 | Archangel's Staff / pass3; Manamune / pass3; Whispering Circlet / pass3                             |
| capped at N                                                   |       3 |       3 | Liandry's Torment / Torment; Rapid Firecannon / Sharpshooter; Voltaic Cyclosword / Firmament        |
| N% total critical damage                                      |       3 |       2 | Fiendhunter Bolts / Opening Barrage; Sundered Sky / Lightshield Strike                              |
| increased to N%                                               |       2 |       2 | Hollow Radiance / Immolate; Sunfire Aegis / Immolate                                                |
| N bonus armor                                                 |       2 |       2 | Hullbreaker / Boarding Party; Terminus / Juxtaposition                                              |
| N bonus movement speed                                        |       2 |       2 | Dead Man's Plate / Shipwrecker; Youmuu's Ghostblade / Haunt                                         |
| N summoner spell haste                                        |       2 |       2 | Crimson Lucidity / Ionian Lucidity; Ionian Boots of Lucidity / Ionian Insight                       |
| N% bonus attack speed                                         |       2 |       2 | Fiendhunter Bolts / Opening Barrage; Lich Bane / Spellblade                                         |
| N% damage                                                     |       2 |       2 | Luden's Echo / Echo; Shadowflame / Cinderbloom                                                      |
| N% effectiveness                                              |       2 |       2 | Ravenous Hydra / Ravenous Crescent; Ravenous Hydra / Cleave                                         |
| N% increased size                                             |       2 |       2 | Hullbreaker / Boarding Party; Protoplasm Harness / Lifeline                                         |
| N% maximum health physical damage                             |       2 |       2 | Titanic Hydra / Cleave; Titanic Hydra / Titanic Crescent                                            |
| N% of their maximum health                                    |       2 |       2 | Stormsurge / Stormraider; The Collector / Death                                                     |
| ratio (+ N% bonus size)                                       |       2 |       2 | Hollow Radiance / Immolate; Sunfire Aegis / Immolate                                                |
| ratio (+ N% maximum health)                                   |       2 |       2 | Heartsteel / Colossal Consumption; Hullbreaker / Skipper                                            |
| [non-level table] ratio (+ N based on critical strike chance) |       2 |       1 | Essence Reaver / Spellblade                                                                         |
| N% of immolate's damage                                       |       2 |       1 | Hollow Radiance / Desolate                                                                          |
| N% of the heal                                                |       2 |       1 | Moonstone Renewer / Starlit Grace                                                                   |
| N% of your maximum health                                     |       2 |       1 | Immortal Path / Now and Forever                                                                     |
| ratio (+ N per N lethality)                                   |       2 |       1 | Bastionbreaker / Sabotage                                                                           |
| ratio (+ N% ap)                                               |       2 |       1 | Blackfire Torch / Baleful Blaze                                                                     |
| ratio (+ N% per N bonus mana)                                 |       2 |       1 | Actualizer / Mana Made Real                                                                         |
| ratio (+ N% per N lethality)                                  |       2 |       1 | Axiom Arc / Flux                                                                                    |
| [non-level table] count: N targets                            |       1 |       1 | Statikk Shiv / Electrospark                                                                         |
| [non-level table] heal for N                                  |       1 |       1 | Rod of Ages / Eternity                                                                              |
| [non-level table] increased by N%                             |       1 |       1 | Kraken Slayer / Bring It Down                                                                       |
| [non-level table] N% increased basic damage                   |       1 |       1 | Hexoptics C44 / Magnification                                                                       |
| [non-level table] N% increased damage                         |       1 |       1 | Lord Dominik's Regards / Giant Slayer                                                               |
| [non-level table] N% increased size                           |       1 |       1 | Heartsteel / Goliath                                                                                |
| [non-level table] N% of your total attack damage              |       1 |       1 | Overlord's Bloodmail / Retribution                                                                  |
| [non-level table] ratio (+ N% base ad)                        |       1 |       1 | Dead Man's Plate / Shipwrecker                                                                      |
| [non-level table] to deal N                                   |       1 |       1 | Dead Man's Plate / Shipwrecker                                                                      |
| ability at N                                                  |       1 |       1 | Horizon Focus / Hypershot                                                                           |
| and to N%                                                     |       1 |       1 | Sunfire Aegis / Immolate                                                                            |
| count: N attacks                                              |       1 |       1 | Fiendhunter Bolts / Opening Barrage                                                                 |
| count: N enemies                                              |       1 |       1 | Runaan's Hurricane / Wind's Fury                                                                    |
| count: N rockets                                              |       1 |       1 | Hextech Rocketbelt / Supersonic                                                                     |
| count: N stack                                                |       1 |       1 | Force of Nature / Steadfast                                                                         |
| equal to N                                                    |       1 |       1 | Heartsteel / Colossal Consumption                                                                   |
| equal to N% base ad                                           |       1 |       1 | Essence Reaver / Spellblade                                                                         |
| impacts after N                                               |       1 |       1 | Luden's Echo / Echo                                                                                 |
| increase of N%                                                |       1 |       1 | Spear of Shojin / Focused Will                                                                      |
| increased to N                                                |       1 |       1 | Statikk Shiv / Electrospark                                                                         |
| maximum of N                                                  |       1 |       1 | Blade of the Ruined King / Mist's Edge                                                              |
| N ability haste                                               |       1 |       1 | Imperial Mandate / Control                                                                          |
| N basic ability haste                                         |       1 |       1 | Spear of Shojin / Dragonforce                                                                       |
| N bonus attack range                                          |       1 |       1 | Hexoptics C44 / Arcane Aim                                                                          |
| N bonus magic damage                                          |       1 |       1 | Blackfire Torch / Baleful Blaze                                                                     |
| N bonus physical damage                                       |       1 |       1 | Kraken Slayer / Bring It Down                                                                       |
| N bonus resistances                                           |       1 |       1 | Terminus / Juxtaposition                                                                            |
| N bonus true damage                                           |       1 |       1 | Umbral Glaive / Blackout                                                                            |
| N% armor penetration                                          |       1 |       1 | Terminus / Juxtaposition                                                                            |
| N% base ad                                                    |       1 |       1 | Hullbreaker / Skipper                                                                               |
| N% bonus range                                                |       1 |       1 | Rapid Firecannon / Sharpshooter                                                                     |
| N% critical strike chance                                     |       1 |       1 | Yun Tal Wildarrows / Practice Makes Lethal                                                          |
| N% critical strike chance permanently                         |       1 |       1 | Yun Tal Wildarrows / Practice Makes Lethal                                                          |
| N% faster                                                     |       1 |       1 | Actualizer / Mana Made Real                                                                         |
| N% increased damage                                           |       1 |       1 | Spear of Shojin / Focused Will                                                                      |
| N% increased healing                                          |       1 |       1 | Immortal Path / Now and Forever                                                                     |
| N% maximum health                                             |       1 |       1 | Shadowflame / Cinderbloom                                                                           |
| N% more mana                                                  |       1 |       1 | Actualizer / Mana Made Real                                                                         |
| N% of all post-mitigation physical                            |       1 |       1 | Death's Dance / Ignore Pain                                                                         |
| N% of maximum mana                                            |       1 |       1 | Guardian Angel / Rebirth                                                                            |
| N% of pre-mitigation damage dealt                             |       1 |       1 | Echoes of Helia / Soul Siphon                                                                       |
| N% of pre-mitigation damage taken                             |       1 |       1 | Rod of Ages / Eternity                                                                              |
| N% of the shield                                              |       1 |       1 | Moonstone Renewer / Starlit Grace                                                                   |
| N% of the shield's initial strength                           |       1 |       1 | Moonstone Renewer / Starlit Grace                                                                   |
| N% of the triggering attack's damage pre-mitigation           |       1 |       1 | Fiendhunter Bolts / Opening Barrage                                                                 |
| N% of their maximum health slows them                         |       1 |       1 | Serylda's Grudge / Bitter Cold                                                                      |
| N% of your total movement speed                               |       1 |       1 | Swiftmarch / Noxian Fervor                                                                          |
| N% resistances penetration                                    |       1 |       1 | Terminus / Juxtaposition                                                                            |
| ratio (+ N per stack)                                         |       1 |       1 | Hubris / Eminence                                                                                   |
| them refunds N%                                               |       1 |       1 | Axiom Arc / Flux                                                                                    |
| to deal N                                                     |       1 |       1 | Bastionbreaker / Sabotage                                                                           |
| total of N                                                    |       1 |       1 | Blackfire Torch / Baleful Blaze                                                                     |
| within the duration by N%                                     |       1 |       1 | Serpent's Fang / Shield Reaver                                                                      |
| you gain N%                                                   |       1 |       1 | Actualizer / Mana Made Real                                                                         |
| your ability power by N%                                      |       1 |       1 | Blackfire Torch / Blackfire                                                                         |
| your basic abilities by N%                                    |       1 |       1 | Navori Flickerblade / Transcendence                                                                 |

## Partly valued effects

- Archangel's Staff / Manaflow: 5 (count: N charges)
- Black Cleaver / Carve: 5 (count: N times)
- Blackfire Torch / Baleful Blaze: 10 (N bonus magic damage); 20 (total of N); 1% (ratio (+ N% ap)); 120 (up to N); 6% (ratio (+ N% ap))
- Blade of the Ruined King / Mist's Edge: 100 (maximum of N)
- Blade of the Ruined King / Clawing Shadows: 3 (count: N times)
- Bloodletter's Curse / Vile Decay: 4 (count: N times)
- Eclipse / Ever Rising Moon: 2 (count: N stacks)
- Essence Reaver / Spellblade: ⟦0⟧ ([non-level table] ratio (+ N based on critical strike chance)); 62.5% (equal to N% base ad); ⟦1⟧ ([non-level table] ratio (+ N based on critical strike chance))
- Force of Nature / Steadfast: 8 (count: N times); 2 (count: N stacks); 1 (count: N stack)
- Guardian Angel / Rebirth: 100% (N% of maximum mana)
- Guinsoo's Rageblade / Seething Strike: 2 (count: N stacks); 2 (count: N stacks)
- Heartsteel / Colossal Consumption: 3 (count: N times); 3 (count: N stacks); 7 (equal to N); 0.6% (ratio (+ N% maximum health))
- Hextech Rocketbelt / Supersonic: 7 (count: N rockets)
- Hollow Radiance / Immolate: 100% (ratio (+ N% bonus size)); 125% (increased to N%)
- Horizon Focus / Hypershot: 600 (ability at N)
- Hubris / Eminence: 3 (ratio (+ N per stack))
- Hullbreaker / Skipper: 5 (count: N times); 4 (count: N stacks); 300% (N% base ad); 10% (ratio (+ N% maximum health))
- Immortal Path / Now and Forever: 50% (N% of your maximum health); 50% (N% of your maximum health); 12% (N% increased healing)
- Jak'Sho, The Protean / Voidborn Resilience: 5 (count: N times)
- Kraken Slayer / Bring It Down: 2 (count: N stacks); 2 (count: N stacks); ⟦1⟧% ([non-level table] increased by N%); ⟦2⟧ (N bonus physical damage)
- Liandry's Torment / Torment: 120 (capped at N)
- Lich Bane / Spellblade: 50% (N% bonus attack speed)
- Luden's Echo / Echo: 6 (count: N stacks); 0.5 (impacts after N); 20% (N% damage)
- Manamune / Manaflow: 4 (count: N charges)
- Mejai's Soulstealer / Glory: 4 (count: N stacks); 2 (count: N stacks); 25 (count: N stacks); 10 (count: N stacks); 10 (count: N stacks)
- Protoplasm Harness / Lifeline: 15% (N% increased size)
- Rapid Firecannon / Sharpshooter: 35% (N% bonus range); 150 (capped at N)
- Ravenous Hydra / Ravenous Crescent: 100% (N% effectiveness)
- Ravenous Hydra / Cleave: 100% (N% effectiveness)
- Runaan's Hurricane / Wind's Fury: 2 (count: N enemies)
- Serylda's Grudge / Bitter Cold: 50% (N% of their maximum health slows them)
- Statikk Shiv / Electrospark: 90 (increased to N); ⟦0⟧ ([non-level table] count: N targets)
- Sundered Sky / Lightshield Strike: 80% (N% total critical damage)
- Sunfire Aegis / Immolate: 100% (ratio (+ N% bonus size)); 150% (increased to N%); 180% (and to N%)
- Titanic Hydra / Cleave: 3% (N% maximum health physical damage)
- Titanic Hydra / Titanic Crescent: 9% (N% maximum health physical damage)
- Voltaic Cyclosword / Firmament: 200 (capped at N)
- Whispering Circlet / Manaflow: 5 (count: N charges)
- Winter's Approach / Manaflow: 4 (count: N charges)

## No value, with unread numbers

- Actualizer / Mana Made Real: 100% (N% more mana); 15% (you gain N%); 0.5% (ratio (+ N% per N bonus mana)); 100 (ratio (+ N% per N bonus mana)); 30% (N% faster)
- Archangel's Staff / pass3: 360 (N bonus mana)
- Axiom Arc / Flux: 10% (them refunds N%); 0.25% (ratio (+ N% per N lethality)); 1 (ratio (+ N% per N lethality))
- Bastionbreaker / Sabotage: 300 (to deal N); 25 (ratio (+ N per N lethality)); 1 (ratio (+ N per N lethality))
- Blackfire Torch / Blackfire: 4% (your ability power by N%)
- Crimson Lucidity / Ionian Lucidity: 20 (N summoner spell haste)
- Dead Man's Plate / Shipwrecker: 7 (count: N stacks); 20 (N bonus movement speed); 100 (count: N stacks); ⟦0⟧ ([non-level table] to deal N); ⟦1⟧% ([non-level table] ratio (+ N% base ad))
- Death's Dance / Ignore Pain: 30% (N% of all post-mitigation physical)
- Echoes of Helia / Soul Siphon: 30% (N% of pre-mitigation damage dealt); ⟦0⟧ (up to N)
- Fiendhunter Bolts / Opening Barrage: 3 (count: N attacks); 50% (N% bonus attack speed); 80% (N% total critical damage); 100% (N% total critical damage); 15% (N% of the triggering attack's damage pre-mitigation)
- Heartsteel / Goliath: ⟦0⟧% ([non-level table] N% increased size)
- Hexoptics C44 / Magnification: ⟦0⟧% ([non-level table] N% increased basic damage)
- Hexoptics C44 / Arcane Aim: 100 (N bonus attack range)
- Hollow Radiance / Desolate: 200% (N% of immolate's damage); 400% (N% of immolate's damage)
- Hullbreaker / Boarding Party: ⟦0⟧ (N bonus armor); 10% (N% increased size)
- Imperial Mandate / Control: 20 (N ability haste)
- Ionian Boots of Lucidity / Ionian Insight: 10 (N summoner spell haste)
- Lord Dominik's Regards / Giant Slayer: ⟦0⟧% ([non-level table] N% increased damage)
- Manamune / pass3: 360 (N bonus mana)
- Moonstone Renewer / Starlit Grace: 30% (N% of the heal); 35% (N% of the shield's initial strength); 30% (N% of the heal); 35% (N% of the shield)
- Navori Flickerblade / Transcendence: 15% (your basic abilities by N%)
- Overlord's Bloodmail / Retribution: ⟦0⟧% ([non-level table] N% of your total attack damage)
- Rapid Firecannon / Energized: 100 (up to N)
- Rod of Ages / Eternity: 10% (N% of pre-mitigation damage taken); ⟦0⟧ ([non-level table] heal for N); 20 (up to N)
- Serpent's Fang / Shield Reaver: 50% (within the duration by N%)
- Shadowflame / Cinderbloom: 120% (N% damage); 40% (N% maximum health)
- Spear of Shojin / Dragonforce: 25 (N basic ability haste)
- Spear of Shojin / Focused Will: 4 (count: N times); 3% (N% increased damage); 12% (increase of N%)
- Statikk Shiv / Energized: 100 (up to N)
- Statikk Shiv / Electroshock: 9 (count: N stacks); 15 (count: N stacks)
- Stormrazor / Energized: 100 (up to N)
- Stormsurge / Stormraider: 25% (N% of their maximum health)
- Swiftmarch / Noxian Fervor: 5% (N% of your total movement speed)
- Terminus / Juxtaposition: 3 (count: N times); ⟦0⟧ (N bonus armor); 10% (N% armor penetration); ⟦1⟧ (N bonus resistances); 30% (N% resistances penetration)
- The Collector / Death: 5% (N% of their maximum health)
- Umbral Glaive / Blackout: 2 (N bonus true damage)
- Voltaic Cyclosword / Energized: 100 (up to N)
- Whispering Circlet / pass3: 360 (N bonus mana)
- Winter's Approach / pass3: 360 (N bonus mana)
- Youmuu's Ghostblade / Haunt: 20 (N bonus movement speed)
- Yun Tal Wildarrows / Practice Makes Lethal: 0.4% (N% critical strike chance permanently); 63 (count: N times); 25% (N% critical strike chance)

## No value, no unread number

- Banshee's Veil / Annul
- Chempunk Chainsword / Hackshorn
- Edge of Night / Annul
- Horizon Focus / Focus
- Knight's Vow / Pledge
- Morellonomicon / Grievous Wounds
- Mortal Reminder / Grievous Wounds
- Phantom Dancer / Spectral Waltz
- The Collector / Taxes
- Umbral Glaive / Blackout
- Voltaic Cyclosword / Galvanize
- Warmog's Armor / pass
- Zhonya's Hourglass / Time Stop
