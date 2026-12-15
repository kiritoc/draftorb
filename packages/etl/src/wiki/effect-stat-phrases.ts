/** How the wiki names the stats of an item effect, and their `stats` keys. */

import type { ItemStatKey } from '@draftorb/shared';

/** Phrase, key for a flat value, key for a percent value (longest phrases first). */
const STAT_PHRASES: readonly (readonly [
  string,
  ItemStatKey | undefined,
  ItemStatKey | undefined,
])[] = [
  ['heal and shield power', undefined, 'healShieldPower'],
  ['ultimate haste', 'ultimateHaste', undefined],
  ['ability haste', 'abilityHaste', undefined],
  ['ability power', 'ap', undefined],
  ['attack damage', 'ad', undefined],
  ['magic resistance', 'mr', undefined],
  ['armor penetration', undefined, 'armorPenPct'],
  ['magic penetration', 'magicPenFlat', 'magicPenPct'],
  ['critical strike chance', undefined, 'crit'],
  ['attack speed', undefined, 'attackSpeed'],
  ['movement speed', 'moveSpeedFlat', 'moveSpeedPct'],
  ['slow resist', undefined, 'slowResist'],
  ['life steal', undefined, 'lifeSteal'],
  ['lethality', 'lethality', undefined],
  ['omnivamp', undefined, 'omnivamp'],
  ['tenacity', 'tenacity', 'tenacity'],
  ['health', 'hp', undefined],
  ['armor', 'armor', undefined],
  ['mana', 'mana', undefined],
  ['ap', 'ap', undefined],
  ['ad', 'ad', undefined],
];

/** The stat phrases as a regex alternation. */
export const STAT_ALT = STAT_PHRASES.map(([phrase]) => phrase).join('|');

/** The stat key of a stat phrase, flat or percent ("30% bonus attack speed"). */
export function keyOf(phrase: string | undefined, percent: boolean): ItemStatKey | undefined {
  const entry = STAT_PHRASES.find(([p]) => p === phrase);
  return entry === undefined ? undefined : percent ? entry[2] : entry[1];
}

/** The key of a granted stat whatever its unit ("heal and shield power" is a percent). */
export const anyKey = (phrase: string | undefined): ItemStatKey | undefined =>
  keyOf(phrase, false) ?? keyOf(phrase, true);
