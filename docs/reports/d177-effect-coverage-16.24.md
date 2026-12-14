# Item effect coverage, patch 16.24

Source: `data/raw/wiki/16.24/item-data.lua`. Legendary and boots effects of the ranked shop (melee text).

## Effects

| Coverage                                                  | Effects |
| --------------------------------------------------------- | ------: |
| No value                                                  |      96 |
| of which with unread numbers                              |      83 |
| of which a counter kind the engine values with a constant |       6 |
| of which shown as "Not valued" by the engine              |      90 |
| Partly valued (a value, numbers left unread)              |      38 |
| Fully valued                                              |      38 |
| Total                                                     |     172 |

## Numbers

| Status   | Numbers |
| -------- | ------: |
| read     |     115 |
| range    |      30 |
| duration |     107 |
| cooldown |      16 |
| gold     |       1 |
| unread   |     242 |

## Unread numbers by phrasing family

| Family                                                        | Numbers | Effects | Examples                                                                                                 |
| ------------------------------------------------------------- | ------: | ------: | -------------------------------------------------------------------------------------------------------- |
| count: N stacks                                               |      20 |      12 | Black Cleaver / Carve; Bloodletter's Curse / Vile Decay; Dead Man's Plate / Shipwrecker                  |
| N bonus mana                                                  |      14 |       9 | Archangel's Staff / Manaflow; Archangel's Staff / pass3; Manamune / Manaflow                             |
| count: N times                                                |      12 |      12 | Black Cleaver / Carve; Blade of the Ruined King / Clawing Shadows; Bloodletter's Curse / Vile Decay      |
| N% bonus attack speed                                         |       8 |       7 | Ardent Censer / Sanctify; Bandlepipes / Fanfare; Experimental Hexplate / Overdrive                       |
| up to N                                                       |       7 |       7 | Blackfire Torch / Baleful Blaze; Echoes of Helia / Soul Siphon; Rapid Firecannon / Energized             |
| N bonus movement speed                                        |       6 |       6 | Bandlepipes / Fanfare; Black Cleaver / Fervor; Cosmic Drive / Spelldance                                 |
| N% base ad                                                    |       6 |       5 | Dusk and Dawn / Spellblade; Essence Reaver / Spellblade; Hullbreaker / Skipper                           |
| ratio (+ N per N lethality)                                   |       6 |       3 | Bastionbreaker / Shaped Charge; Bastionbreaker / Sabotage; Umbral Glaive / Nightstalker                  |
| ratio (+ N% ap)                                               |       5 |       4 | Blackfire Torch / Baleful Blaze; Cryptbloom / Life From Death; Dusk and Dawn / Spellblade                |
| count: N charges                                              |       4 |       4 | Archangel's Staff / Manaflow; Manamune / Manaflow; Whispering Circlet / Manaflow                         |
| ratio (+ N% bonus ad)                                         |       4 |       4 | Eclipse / Ever Rising Moon; Endless Hunger / Famine; Maw of Malmortius / Lifeline                        |
| N ability power                                               |       4 |       3 | Dawncore / First Light; Rod of Ages / Timeless; Staff of Flowing Water / Rapids                          |
| capped at N                                                   |       3 |       3 | Liandry's Torment / Torment; Rapid Firecannon / Sharpshooter; Voltaic Cyclosword / Firmament             |
| count: N targets                                              |       3 |       3 | Manamune / Manaflow; Whispering Circlet / Manaflow; Winter's Approach / Manaflow                         |
| equal to N% bonus mana                                        |       3 |       3 | Archangel's Staff / Awe; Whispering Circlet / Harmony; Winter's Approach / Awe                           |
| ratio (+ N% bonus health)                                     |       3 |       3 | Armored Advance / Noxian Endurance; Chainlaced Crushers / Noxian Persistence; Dusk and Dawn / Spellblade |
| N bonus health                                                |       3 |       2 | Protoplasm Harness / Lifeline; Rod of Ages / Timeless                                                    |
| N% of your maximum health                                     |       3 |       2 | Immortal Path / Now and Forever; Knight's Vow / Sacrifice                                                |
| N% total critical damage                                      |       3 |       2 | Fiendhunter Bolts / Opening Barrage; Sundered Sky / Lightshield Strike                                   |
| ratio (+ N% maximum health)                                   |       3 |       2 | Heartsteel / Colossal Consumption; Hullbreaker / Skipper                                                 |
| equal to N% base ad                                           |       2 |       2 | Essence Reaver / Spellblade; Sterak's Gage / The Claws that Catch                                        |
| equal to N% bonus health                                      |       2 |       2 | Overlord's Bloodmail / Tyranny; Riftmaker / Void Infusion                                                |
| incoming basic damage by N%                                   |       2 |       2 | Armored Advance / Plating; Plated Steelcaps / Plating                                                    |
| increased to N                                                |       2 |       2 | Archangel's Staff / Manaflow; Statikk Shiv / Electrospark                                                |
| increased to N%                                               |       2 |       2 | Hollow Radiance / Immolate; Sunfire Aegis / Immolate                                                     |
| N ability haste                                               |       2 |       2 | Imperial Mandate / Control; Staff of Flowing Water / Rapids                                              |
| N bonus armor                                                 |       2 |       2 | Hullbreaker / Boarding Party; Terminus / Juxtaposition                                                   |
| N summoner spell haste                                        |       2 |       2 | Crimson Lucidity / Ionian Lucidity; Ionian Boots of Lucidity / Ionian Insight                            |
| N% base ad bonus physical                                     |       2 |       2 | Iceborn Gauntlet / Spellblade; Trinity Force / Spellblade                                                |
| N% damage                                                     |       2 |       2 | Luden's Echo / Echo; Shadowflame / Cinderbloom                                                           |
| N% effectiveness                                              |       2 |       2 | Ravenous Hydra / Ravenous Crescent; Ravenous Hydra / Cleave                                              |
| N% increased size                                             |       2 |       2 | Hullbreaker / Boarding Party; Protoplasm Harness / Lifeline                                              |
| N% maximum health physical damage                             |       2 |       2 | Titanic Hydra / Cleave; Titanic Hydra / Titanic Crescent                                                 |
| N% of the post-mitigation damage dealt                        |       2 |       2 | Knight's Vow / Sacrifice; Unending Despair / Anguish                                                     |
| N% of the target's current health                             |       2 |       2 | Blade of the Ruined King / Mist's Edge; Voltaic Cyclosword / Firmament                                   |
| N% of their maximum health                                    |       2 |       2 | Stormsurge / Stormraider; The Collector / Death                                                          |
| N% omnivamp                                                   |       2 |       2 | Endless Hunger / Feast; Maw of Malmortius / Lifeline                                                     |
| ratio (+ N% bonus armor)                                      |       2 |       2 | Protoplasm Harness / Lifeline; Thornmail / Thorns                                                        |
| ratio (+ N% bonus size)                                       |       2 |       2 | Hollow Radiance / Immolate; Sunfire Aegis / Immolate                                                     |
| your ability power by N%                                      |       2 |       2 | Blackfire Torch / Blackfire; Rabadon's Deathcap / Magical Opus                                           |
| [non-level table] ratio (+ N based on critical strike chance) |       2 |       1 | Essence Reaver / Spellblade                                                                              |
| N% of immolate's damage                                       |       2 |       1 | Hollow Radiance / Desolate                                                                               |
| N% of the heal                                                |       2 |       1 | Moonstone Renewer / Starlit Grace                                                                        |
| ratio (+ N% per N bonus mana)                                 |       2 |       1 | Actualizer / Mana Made Real                                                                              |
| ratio (+ N% per N lethality)                                  |       2 |       1 | Axiom Arc / Flux                                                                                         |
| [non-level table] count: N targets                            |       1 |       1 | Statikk Shiv / Electrospark                                                                              |
| [non-level table] heal for N                                  |       1 |       1 | Rod of Ages / Eternity                                                                                   |
| [non-level table] increased by N%                             |       1 |       1 | Kraken Slayer / Bring It Down                                                                            |
| [non-level table] N% increased basic damage                   |       1 |       1 | Hexoptics C44 / Magnification                                                                            |
| [non-level table] N% increased damage                         |       1 |       1 | Lord Dominik's Regards / Giant Slayer                                                                    |
| [non-level table] N% increased size                           |       1 |       1 | Heartsteel / Goliath                                                                                     |
| [non-level table] N% of your total attack damage              |       1 |       1 | Overlord's Bloodmail / Retribution                                                                       |
| [non-level table] ratio (+ N% base ad)                        |       1 |       1 | Dead Man's Plate / Shipwrecker                                                                           |
| [non-level table] to deal N                                   |       1 |       1 | Dead Man's Plate / Shipwrecker                                                                           |
| ability at N                                                  |       1 |       1 | Horizon Focus / Hypershot                                                                                |
| and to N%                                                     |       1 |       1 | Sunfire Aegis / Immolate                                                                                 |
| as health regeneration by N%                                  |       1 |       1 | Spirit Visage / Boundless Vitality                                                                       |
| bonus magic resistance by N%                                  |       1 |       1 | Jak'Sho, The Protean / Voidborn Resilience                                                               |
| count: N attacks                                              |       1 |       1 | Fiendhunter Bolts / Opening Barrage                                                                      |
| count: N enemies                                              |       1 |       1 | Runaan's Hurricane / Wind's Fury                                                                         |
| count: N rockets                                              |       1 |       1 | Hextech Rocketbelt / Supersonic                                                                          |
| count: N stack                                                |       1 |       1 | Force of Nature / Steadfast                                                                              |
| equal to N                                                    |       1 |       1 | Heartsteel / Colossal Consumption                                                                        |
| equal to N% maximum mana                                      |       1 |       1 | Manamune / Awe                                                                                           |
| from critical strikes by N%                                   |       1 |       1 | Randuin's Omen / Resilience                                                                              |
| gain N                                                        |       1 |       1 | Endless Hunger / Famine                                                                                  |
| grants you N                                                  |       1 |       1 | Hubris / Eminence                                                                                        |
| impacts after N                                               |       1 |       1 | Luden's Echo / Echo                                                                                      |
| increase of N%                                                |       1 |       1 | Spear of Shojin / Focused Will                                                                           |
| maximum of N                                                  |       1 |       1 | Blade of the Ruined King / Mist's Edge                                                                   |
| N basic ability haste                                         |       1 |       1 | Spear of Shojin / Dragonforce                                                                            |
| N bonus attack range                                          |       1 |       1 | Hexoptics C44 / Arcane Aim                                                                               |
| N bonus magic damage                                          |       1 |       1 | Blackfire Torch / Baleful Blaze                                                                          |
| N bonus physical damage                                       |       1 |       1 | Kraken Slayer / Bring It Down                                                                            |
| N bonus resistances                                           |       1 |       1 | Terminus / Juxtaposition                                                                                 |
| N bonus true damage                                           |       1 |       1 | Umbral Glaive / Blackout                                                                                 |
| N lethality                                                   |       1 |       1 | Voltaic Cyclosword / Firmament                                                                           |
| N% ap                                                         |       1 |       1 | Dusk and Dawn / Spellblade                                                                               |
| N% armor penetration                                          |       1 |       1 | Terminus / Juxtaposition                                                                                 |
| N% armor reduction                                            |       1 |       1 | Black Cleaver / Carve                                                                                    |
| N% base mana regeneration                                     |       1 |       1 | Dawncore / First Light                                                                                   |
| N% bonus ad                                                   |       1 |       1 | Death's Dance / Defy                                                                                     |
| N% bonus movement speed                                       |       1 |       1 | Protoplasm Harness / Lifeline                                                                            |
| N% bonus range                                                |       1 |       1 | Rapid Firecannon / Sharpshooter                                                                          |
| N% critical strike chance                                     |       1 |       1 | Yun Tal Wildarrows / Practice Makes Lethal                                                               |
| N% critical strike chance permanently                         |       1 |       1 | Yun Tal Wildarrows / Practice Makes Lethal                                                               |
| N% faster                                                     |       1 |       1 | Actualizer / Mana Made Real                                                                              |
| N% heal                                                       |       1 |       1 | Dawncore / First Light                                                                                   |
| N% increased damage                                           |       1 |       1 | Spear of Shojin / Focused Will                                                                           |
| N% increased healing                                          |       1 |       1 | Immortal Path / Now and Forever                                                                          |
| N% magic resistance reduction                                 |       1 |       1 | Bloodletter's Curse / Vile Decay                                                                         |
| N% maximum health                                             |       1 |       1 | Shadowflame / Cinderbloom                                                                                |
| N% more mana                                                  |       1 |       1 | Actualizer / Mana Made Real                                                                              |
| N% of all post-mitigation physical                            |       1 |       1 | Death's Dance / Ignore Pain                                                                              |
| N% of base health                                             |       1 |       1 | Guardian Angel / Rebirth                                                                                 |
| N% of bonus health                                            |       1 |       1 | Sterak's Gage / Lifeline                                                                                 |
| N% of maximum health                                          |       1 |       1 | Kaenic Rookern / Magebane                                                                                |
| N% of maximum mana                                            |       1 |       1 | Guardian Angel / Rebirth                                                                                 |
| N% of pre-mitigation damage dealt                             |       1 |       1 | Echoes of Helia / Soul Siphon                                                                            |
| N% of pre-mitigation damage taken                             |       1 |       1 | Rod of Ages / Eternity                                                                                   |
| N% of the pre-mitigation physical                             |       1 |       1 | Knight's Vow / Sacrifice                                                                                 |
| N% of the shield                                              |       1 |       1 | Moonstone Renewer / Starlit Grace                                                                        |
| N% of the shield's initial strength                           |       1 |       1 | Moonstone Renewer / Starlit Grace                                                                        |
| N% of the triggering attack's damage pre-mitigation           |       1 |       1 | Fiendhunter Bolts / Opening Barrage                                                                      |
| N% of their maximum health slows them                         |       1 |       1 | Serylda's Grudge / Bitter Cold                                                                           |
| N% of your total movement speed                               |       1 |       1 | Swiftmarch / Noxian Fervor                                                                               |
| N% resistances penetration                                    |       1 |       1 | Terminus / Juxtaposition                                                                                 |
| N% tenacity                                                   |       1 |       1 | Protoplasm Harness / Lifeline                                                                            |
| ratio (+ N per stack)                                         |       1 |       1 | Hubris / Eminence                                                                                        |
| ratio (+ N% bonus magic resistance)                           |       1 |       1 | Protoplasm Harness / Lifeline                                                                            |
| ratio (+ N% of your missing health)                           |       1 |       1 | Sundered Sky / Lightshield Strike                                                                        |
| them refunds N%                                               |       1 |       1 | Axiom Arc / Flux                                                                                         |
| total of N                                                    |       1 |       1 | Blackfire Torch / Baleful Blaze                                                                          |
| units by N%                                                   |       1 |       1 | Frozen Heart / Winter's Caress                                                                           |
| within the duration by N%                                     |       1 |       1 | Serpent's Fang / Shield Reaver                                                                           |
| you gain N%                                                   |       1 |       1 | Actualizer / Mana Made Real                                                                              |
| your basic abilities by N%                                    |       1 |       1 | Navori Flickerblade / Transcendence                                                                      |

## Partly valued effects

- Ardent Censer / Sanctify: 25% (N% bonus attack speed)
- Armored Advance / Noxian Endurance: 8% (ratio (+ N% bonus health))
- Bastionbreaker / Shaped Charge: 1.5 (ratio (+ N per N lethality)); 1 (ratio (+ N per N lethality))
- Bastionbreaker / Sabotage: 25 (ratio (+ N per N lethality)); 1 (ratio (+ N per N lethality))
- Black Cleaver / Carve: 5 (count: N times); 6% (N% armor reduction); 5 (count: N stacks)
- Blackfire Torch / Baleful Blaze: 10 (N bonus magic damage); 20 (total of N); 1% (ratio (+ N% ap)); 120 (up to N); 6% (ratio (+ N% ap))
- Blade of the Ruined King / Clawing Shadows: 3 (count: N times)
- Bloodletter's Curse / Vile Decay: 4 (count: N times); 7.5% (N% magic resistance reduction); 4 (count: N stacks)
- Chainlaced Crushers / Noxian Persistence: 8% (ratio (+ N% bonus health))
- Cryptbloom / Life From Death: 20% (ratio (+ N% ap))
- Eclipse / Ever Rising Moon: 2 (count: N stacks); 40% (ratio (+ N% bonus ad))
- Experimental Hexplate / Overdrive: 50% (N% bonus attack speed)
- Force of Nature / Steadfast: 8 (count: N times); 2 (count: N stacks); 1 (count: N stack)
- Heartsteel / Colossal Consumption: 3 (count: N times); 3 (count: N stacks); 7 (equal to N); 0.6% (ratio (+ N% maximum health))
- Hextech Rocketbelt / Supersonic: 7 (count: N rockets)
- Hollow Radiance / Immolate: 100% (ratio (+ N% bonus size)); 125% (increased to N%)
- Horizon Focus / Hypershot: 600 (ability at N)
- Iceborn Gauntlet / Spellblade: 150% (N% base ad bonus physical)
- Immortal Path / Now and Forever: 50% (N% of your maximum health); 50% (N% of your maximum health); 12% (N% increased healing)
- Kraken Slayer / Bring It Down: 2 (count: N stacks); 2 (count: N stacks); ⟦1⟧% ([non-level table] increased by N%); ⟦2⟧ (N bonus physical damage)
- Liandry's Torment / Torment: 120 (capped at N)
- Luden's Echo / Echo: 6 (count: N stacks); 0.5 (impacts after N); 20% (N% damage)
- Maw of Malmortius / Lifeline: 150% (ratio (+ N% bonus ad)); 10% (N% omnivamp)
- Mejai's Soulstealer / Glory: 4 (count: N stacks); 2 (count: N stacks); 25 (count: N stacks); 10 (count: N stacks); 10 (count: N stacks)
- Protoplasm Harness / Lifeline: ⟦0⟧ (N bonus health); 175% (ratio (+ N% bonus armor)); 175% (ratio (+ N% bonus magic resistance)); 15% (N% increased size); 10% (N% bonus movement speed); 25% (N% tenacity)
- Rapid Firecannon / Sharpshooter: 35% (N% bonus range); 150 (capped at N)
- Ravenous Hydra / Ravenous Crescent: 100% (N% effectiveness)
- Ravenous Hydra / Cleave: 100% (N% effectiveness)
- Runaan's Hurricane / Wind's Fury: 2 (count: N enemies)
- Serylda's Grudge / Bitter Cold: 50% (N% of their maximum health slows them)
- Statikk Shiv / Electrospark: 90 (increased to N); ⟦0⟧ ([non-level table] count: N targets)
- Sunfire Aegis / Immolate: 100% (ratio (+ N% bonus size)); 150% (increased to N%); 180% (and to N%)
- Terminus / Shadow: 10% (ratio (+ N% bonus ad))
- Thornmail / Thorns: 10% (ratio (+ N% bonus armor))
- Titanic Hydra / Cleave: 3% (N% maximum health physical damage)
- Titanic Hydra / Titanic Crescent: 9% (N% maximum health physical damage)
- Umbral Glaive / Nightstalker: 1.5 (ratio (+ N per N lethality)); 1 (ratio (+ N per N lethality))
- Unending Despair / Anguish: 250% (N% of the post-mitigation damage dealt)

## No value, with unread numbers

- Actualizer / Mana Made Real: 100% (N% more mana); 15% (you gain N%); 0.5% (ratio (+ N% per N bonus mana)); 100 (ratio (+ N% per N bonus mana)); 30% (N% faster)
- Archangel's Staff / Awe: 1% (equal to N% bonus mana)
- Archangel's Staff / Manaflow: 5 (count: N charges); 5 (N bonus mana); 10 (increased to N); 360 (N bonus mana)
- Archangel's Staff / pass3: 360 (N bonus mana)
- Armored Advance / Plating: 10% (incoming basic damage by N%)
- Axiom Arc / Flux: 10% (them refunds N%); 0.25% (ratio (+ N% per N lethality)); 1 (ratio (+ N% per N lethality))
- Bandlepipes / Fanfare: 20 (N bonus movement speed); 30% (N% bonus attack speed)
- Black Cleaver / Fervor: 20 (N bonus movement speed)
- Blackfire Torch / Blackfire: 4% (your ability power by N%)
- Blade of the Ruined King / Mist's Edge: 9% (N% of the target's current health); 100 (maximum of N)
- Cosmic Drive / Spelldance: 20 (N bonus movement speed)
- Crimson Lucidity / Ionian Lucidity: 20 (N summoner spell haste)
- Dawncore / First Light: 2% (N% heal); 15 (N ability power); 100% (N% base mana regeneration)
- Dead Man's Plate / Shipwrecker: 7 (count: N stacks); 20 (N bonus movement speed); 100 (count: N stacks); ⟦0⟧ ([non-level table] to deal N); ⟦1⟧% ([non-level table] ratio (+ N% base ad))
- Death's Dance / Ignore Pain: 30% (N% of all post-mitigation physical)
- Death's Dance / Defy: 75% (N% bonus ad)
- Dusk and Dawn / Spellblade: 75% (N% base ad); 10% (ratio (+ N% ap)); 10% (N% ap); 3% (ratio (+ N% bonus health))
- Echoes of Helia / Soul Siphon: 30% (N% of pre-mitigation damage dealt); ⟦0⟧ (up to N)
- Endless Hunger / Famine: 5 (gain N); 13% (ratio (+ N% bonus ad))
- Endless Hunger / Feast: 15% (N% omnivamp)
- Essence Reaver / Spellblade: 125% (N% base ad); ⟦0⟧ ([non-level table] ratio (+ N based on critical strike chance)); 62.5% (equal to N% base ad); ⟦1⟧ ([non-level table] ratio (+ N based on critical strike chance))
- Fiendhunter Bolts / Opening Barrage: 3 (count: N attacks); 50% (N% bonus attack speed); 80% (N% total critical damage); 100% (N% total critical damage); 15% (N% of the triggering attack's damage pre-mitigation)
- Frozen Heart / Winter's Caress: 20% (units by N%)
- Guardian Angel / Rebirth: 50% (N% of base health); 100% (N% of maximum mana)
- Guinsoo's Rageblade / Seething Strike: 8% (N% bonus attack speed); 4 (count: N times); 32% (N% bonus attack speed); 2 (count: N stacks); 2 (count: N stacks)
- Heartsteel / Goliath: ⟦0⟧% ([non-level table] N% increased size)
- Hexoptics C44 / Magnification: ⟦0⟧% ([non-level table] N% increased basic damage)
- Hexoptics C44 / Arcane Aim: 100 (N bonus attack range)
- Hollow Radiance / Desolate: 200% (N% of immolate's damage); 400% (N% of immolate's damage)
- Hubris / Eminence: 15 (grants you N); 3 (ratio (+ N per stack))
- Hullbreaker / Skipper: 5 (count: N times); 4 (count: N stacks); 120% (N% base ad); 5% (ratio (+ N% maximum health)); 300% (N% base ad); 10% (ratio (+ N% maximum health))
- Hullbreaker / Boarding Party: ⟦0⟧ (N bonus armor); 10% (N% increased size)
- Imperial Mandate / Control: 20 (N ability haste)
- Ionian Boots of Lucidity / Ionian Insight: 10 (N summoner spell haste)
- Jak'Sho, The Protean / Voidborn Resilience: 5 (count: N times); 30% (bonus magic resistance by N%)
- Kaenic Rookern / Magebane: 15% (N% of maximum health)
- Knight's Vow / Sacrifice: 30% (N% of your maximum health); 14% (N% of the pre-mitigation physical); 12% (N% of the post-mitigation damage dealt)
- Lich Bane / Spellblade: 50% (N% bonus attack speed); 75% (N% base ad); 45% (ratio (+ N% ap))
- Lord Dominik's Regards / Giant Slayer: ⟦0⟧% ([non-level table] N% increased damage)
- Manamune / Awe: 2% (equal to N% maximum mana)
- Manamune / Manaflow: 4 (count: N charges); 3 (N bonus mana); 6 (count: N targets); 360 (N bonus mana)
- Manamune / pass3: 360 (N bonus mana)
- Moonstone Renewer / Starlit Grace: 30% (N% of the heal); 35% (N% of the shield's initial strength); 30% (N% of the heal); 35% (N% of the shield)
- Navori Flickerblade / Transcendence: 15% (your basic abilities by N%)
- Overlord's Bloodmail / Tyranny: 2.5% (equal to N% bonus health)
- Overlord's Bloodmail / Retribution: ⟦0⟧% ([non-level table] N% of your total attack damage)
- Plated Steelcaps / Plating: 10% (incoming basic damage by N%)
- Rabadon's Deathcap / Magical Opus: 30% (your ability power by N%)
- Randuin's Omen / Resilience: 30% (from critical strikes by N%)
- Rapid Firecannon / Energized: 100 (up to N)
- Riftmaker / Void Infusion: 2% (equal to N% bonus health)
- Rod of Ages / Timeless: 10 (N bonus health); 30 (N bonus mana); 3 (N ability power); 10 (count: N times); 100 (N bonus health); 300 (N bonus mana); 30 (N ability power)
- Rod of Ages / Eternity: 10% (N% of pre-mitigation damage taken); ⟦0⟧ ([non-level table] heal for N); 20 (up to N)
- Serpent's Fang / Shield Reaver: 50% (within the duration by N%)
- Shadowflame / Cinderbloom: 120% (N% damage); 40% (N% maximum health)
- Spear of Shojin / Dragonforce: 25 (N basic ability haste)
- Spear of Shojin / Focused Will: 4 (count: N times); 3% (N% increased damage); 12% (increase of N%)
- Spirit Visage / Boundless Vitality: 25% (as health regeneration by N%)
- Staff of Flowing Water / Rapids: 40 (N ability power); 15 (N ability haste)
- Statikk Shiv / Energized: 100 (up to N)
- Statikk Shiv / Electroshock: 9 (count: N stacks); 15 (count: N stacks)
- Sterak's Gage / The Claws that Catch: 50% (equal to N% base ad)
- Sterak's Gage / Lifeline: 60% (N% of bonus health)
- Stormrazor / Energized: 100 (up to N)
- Stormsurge / Stormraider: 25% (N% of their maximum health)
- Sundered Sky / Lightshield Strike: 80% (N% total critical damage); 90% (N% base ad); 4% (ratio (+ N% of your missing health))
- Swiftmarch / Noxian Fervor: 5% (N% of your total movement speed)
- Terminus / Juxtaposition: 3 (count: N times); ⟦0⟧ (N bonus armor); 10% (N% armor penetration); ⟦1⟧ (N bonus resistances); 30% (N% resistances penetration)
- The Collector / Death: 5% (N% of their maximum health)
- Trinity Force / Spellblade: 200% (N% base ad bonus physical)
- Trinity Force / Quicken: 20 (N bonus movement speed)
- Umbral Glaive / Blackout: 2 (N bonus true damage)
- Voltaic Cyclosword / Energized: 100 (up to N)
- Voltaic Cyclosword / Firmament: 15 (N lethality); 8% (N% of the target's current health); 200 (capped at N)
- Whispering Circlet / Harmony: 0.5% (equal to N% bonus mana)
- Whispering Circlet / Manaflow: 5 (count: N charges); 4 (N bonus mana); 8 (count: N targets); 360 (N bonus mana)
- Whispering Circlet / pass3: 360 (N bonus mana)
- Winter's Approach / Awe: 15% (equal to N% bonus mana)
- Winter's Approach / Manaflow: 4 (count: N charges); 3 (N bonus mana); 6 (count: N targets); 360 (N bonus mana)
- Winter's Approach / pass3: 360 (N bonus mana)
- Youmuu's Ghostblade / Haunt: 20 (N bonus movement speed)
- Yun Tal Wildarrows / Practice Makes Lethal: 0.4% (N% critical strike chance permanently); 63 (count: N times); 25% (N% critical strike chance)
- Yun Tal Wildarrows / Flurry: 30% (N% bonus attack speed)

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
