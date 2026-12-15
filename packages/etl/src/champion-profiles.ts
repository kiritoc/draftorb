/**
 * `champion-profiles.json`: what the item model needs to know about every
 * champion, derived from Data Dragon so a new champion needs no hand tagging.
 * The manual `champion-tags.json` still overrides class and damage type.
 */

import {
  championProfilesSchema,
  type ChampionClass,
  type ChampionProfile,
  type ChampionProfiles,
} from '@draftorb/shared';

export interface RawProfileChampion {
  readonly key: string;
  readonly tags?: readonly string[];
  readonly info?: { readonly attack?: number; readonly magic?: number };
  /** Data Dragon resource name: "Mana", "Energy", "None", "Fury", "Blood Well"... */
  readonly partype?: string;
  readonly stats?: Readonly<Record<string, number>>;
}

function classOf(tags: readonly string[]): ChampionClass {
  const [first, second] = tags;
  if (first === 'Tank' || (first === 'Support' && second === 'Tank')) return 'tank';
  if (first === 'Support') return 'enchanter';
  if (first === 'Mage') return 'mage';
  if (first === 'Marksman') return 'marksman';
  if (first === 'Assassin') return 'assassin';
  return 'fighter';
}

function resourceOf(partype: string | undefined): ChampionProfile['resource'] {
  const name = (partype ?? '').trim().toLowerCase();
  if (name === 'mana') return 'mana';
  if (name === 'energy') return 'energy';
  if (name === '' || name === 'none') return 'none';
  return 'other';
}

export function buildChampionProfiles(
  data: Readonly<Record<string, RawProfileChampion>>,
): ChampionProfiles {
  const profiles: ChampionProfiles = {};
  for (const champion of Object.values(data)) {
    const stats = champion.stats;
    if (stats === undefined) continue;
    const attack = champion.info?.attack ?? 0;
    const magic = champion.info?.magic ?? 0;
    const growth = (base: string, perLevel: string) => ({
      base: stats[base] ?? 0,
      perLevel: stats[perLevel] ?? 0,
    });
    profiles[champion.key] = {
      class: classOf(champion.tags ?? []),
      damage: magic >= attack + 2 ? 'AP' : attack >= magic + 2 ? 'AD' : 'MIXED',
      hp: growth('hp', 'hpperlevel'),
      armor: growth('armor', 'armorperlevel'),
      mr: growth('spellblock', 'spellblockperlevel'),
      ad: growth('attackdamage', 'attackdamageperlevel'),
      resource: resourceOf(champion.partype),
      mana: growth('mp', 'mpperlevel'),
      attackRange: stats['attackrange'] ?? 0,
      attackSpeed: stats['attackspeed'] ?? 0,
    };
  }
  return championProfilesSchema.parse(profiles);
}
