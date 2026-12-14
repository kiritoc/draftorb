/**
 * D-177 situational-item probe (measurement only, prints Markdown): the rank
 * and term gains of three groups of items in two contrasting games each,
 * on the committed 16.24 fixture, without and with the role's priors.
 *
 * - Low-health heal or shield (selected by parsed property): enemies all
 *   burst classes (assassin, mage) against no burst class.
 * - Attack-speed reduction on enemies: enemies all basic-attack classes
 *   (marksman, fighter) against all casters (mage, enchanter).
 * - Healing and shielding received: allies all enchanters against none.
 *
 * Teams follow the fixture's seat rule (lowest champion id of the seat's
 * classes and damage type) restricted to the classes above. Run:
 * `npx tsx packages/engine/test/situational-probe.ts`.
 */

import type { ChampionId, ChampionProfile, ItemId, Role } from '@draftorb/shared';

import {
  FIXTURE_ROLES,
  MIXED_DAMAGE,
  PRIORS,
  SHOP,
  allyTeam,
  baseLineup,
  enemyTeam,
  entryOf,
  followedItems,
  gameAt,
  profile,
  rankGame,
  type FixtureRole,
  type Lineup,
} from './item-model-fixture.js';
import type { ValueTerm } from '../src/index.js';

const SLOT = 2;
const TERMS: readonly ValueTerm[] = [
  'durability',
  'damage',
  'allyProtect',
  'teamAmp',
  'counter',
  'utility',
];

/** Legendary and boots items with an effect healing or shielding me below a health threshold. */
const LOW_HEALTH: readonly ItemId[] = Object.entries(SHOP.items)
  .filter(
    ([, e]) =>
      (e.kind === 'legendary' || e.kind === 'boots') &&
      e.effects.some(
        (f) =>
          f.conditions.healthBelow !== undefined &&
          (f.kinds.includes('selfHeal') || f.kinds.includes('selfShield')),
      ),
  )
  .map(([id]) => Number(id));
// Named for the report only: before the phase 1 parser no parsed property marks them.
const ATTACK_SPEED_REDUCTION: readonly ItemId[] = [3110];
const HEALING_RECEIVED: readonly ItemId[] = [3065, 3168];

type Classes = readonly ChampionProfile['class'][];
const ofClass =
  (classes: Classes) =>
  (id: ChampionId): boolean =>
    classes.includes(profile(id).class);
const notOfClass =
  (classes: Classes) =>
  (id: ChampionId): boolean =>
    !classes.includes(profile(id).class);

function enemiesWhere(role: FixtureRole, test: (id: ChampionId) => boolean): Lineup {
  const base = baseLineup(role);
  const used = new Set<ChampionId>([base.me, ...base.allies.map((a) => a.championId)]);
  return {
    ...base,
    enemies: enemyTeam(
      (r) => MIXED_DAMAGE[r],
      used,
      (id) => test(id),
    ),
  };
}

function alliesWhere(role: FixtureRole, test: (id: ChampionId) => boolean): Lineup {
  const base = baseLineup(role);
  const used = new Set<ChampionId>([base.me, ...base.enemies.map((e) => e.championId)]);
  return { ...base, allies: allyTeam(role, used, (id) => test(id)) };
}

interface Case {
  readonly name: string;
  readonly items: readonly ItemId[];
  readonly games: readonly {
    readonly label: string;
    readonly lineup: (r: FixtureRole) => Lineup;
  }[];
}

const BURST: Classes = ['assassin', 'mage'];
const AUTOS: Classes = ['marksman', 'fighter'];
const CASTERS: Classes = ['mage', 'enchanter'];

const CASES: readonly Case[] = [
  {
    name: 'Low-health heal or shield',
    items: LOW_HEALTH,
    games: [
      { label: 'burst enemies', lineup: (r) => enemiesWhere(r, ofClass(BURST)) },
      { label: 'no burst enemy', lineup: (r) => enemiesWhere(r, notOfClass(BURST)) },
    ],
  },
  {
    name: 'Attack-speed reduction',
    items: ATTACK_SPEED_REDUCTION,
    games: [
      { label: 'basic-attack enemies', lineup: (r) => enemiesWhere(r, ofClass(AUTOS)) },
      { label: 'caster enemies', lineup: (r) => enemiesWhere(r, ofClass(CASTERS)) },
    ],
  },
  {
    name: 'Healing and shielding received',
    items: HEALING_RECEIVED,
    games: [
      { label: 'enchanter allies', lineup: (r) => alliesWhere(r, ofClass(['enchanter'])) },
      { label: 'no enchanter ally', lineup: (r) => alliesWhere(r, notOfClass(['enchanter'])) },
    ],
  },
];

const fmt = (v: number): string => (Math.abs(v) < 0.0005 ? '0' : v.toFixed(3));
const names = (lineup: Lineup, side: 'enemies' | 'allies'): string =>
  lineup[side].map((s) => `${s.role[0] ?? ''}:${String(s.championId)}`).join(' ');

const lines: string[] = [];
for (const c of CASES) {
  lines.push(`### ${c.name}`, '');
  lines.push(
    `Items: ${c.items.map((id) => `${entryOf(id)?.name ?? String(id)} (${String(id)})`).join(', ')}. Slot ${String(SLOT)}.`,
    '',
  );
  lines.push(
    `| Role | Priors | Game | Team (role:champion id) | Item | Rank | ${TERMS.join(' | ')} | Not valued | Inactive |`,
    `| --- | --- | --- | --- | --- | ---: | ${TERMS.map(() => '---:').join(' | ')} | --- | --- |`,
  );
  for (const role of FIXTURE_ROLES) {
    const owned = followedItems(role, baseLineup(role), SLOT - 1);
    for (const priors of [false, true]) {
      for (const game of c.games) {
        const lineup = game.lineup(role);
        const result = rankGame(
          gameAt(role as Role, lineup, SLOT, owned),
          priors ? { priors: PRIORS[role] } : {},
        );
        for (const id of c.items) {
          // Boots are ranked apart and only the best one is returned.
          const boots = entryOf(id)?.kind === 'boots';
          const at = result.picks.findIndex((p) => p.itemId === id);
          const pick = boots
            ? result.boots?.itemId === id
              ? result.boots
              : undefined
            : result.picks[at];
          const where = boots
            ? pick !== undefined
              ? 'best boots'
              : `not best boots (best: ${entryOf(result.boots?.itemId ?? 0)?.name ?? 'none'})`
            : at < 0
              ? 'absent'
              : `${String(at + 1)}/${String(result.picks.length)}`;
          const team = names(lineup, c.name.startsWith('Healing') ? 'allies' : 'enemies');
          const cells =
            pick === undefined ? TERMS.map(() => '-') : TERMS.map((term) => fmt(pick.gains[term]));
          lines.push(
            `| ${role} | ${priors ? 'on' : 'off'} | ${game.label} | ${team} | ${entryOf(id)?.name ?? String(id)} | ${where} | ${cells.join(' | ')} | ${pick?.unvalued.join('; ') ?? ''} | ${pick?.inactive.join('; ') ?? ''} |`,
          );
        }
      }
    }
  }
  lines.push('');
}
console.log(lines.join('\n'));
