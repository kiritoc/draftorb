/**
 * D-177 answer e (measurement only, prints Markdown): Spirit Visage-like
 * items (parsed `received`) at slot 2 with the support kit prior halved,
 * as shipped and doubled, per role, with and without priors, with enchanter
 * allies and with none. Run: `npx tsx packages/engine/test/kit-sensitivity.ts`.
 */
import type { ChampionId, ItemId } from '@draftorb/shared';

import { DEFAULT_DRAFT_ITEM_CONFIG } from '../src/index.js';
import {
  FIXTURE_ROLES,
  PRIORS,
  SHOP,
  allyTeam,
  baseLineup,
  entryOf,
  followedItems,
  gameAt,
  pickOf,
  profile,
  rankGame,
  type FixtureRole,
} from './item-model-fixture.js';

const SLOT = 2;
const ITEMS: ItemId[] = Object.entries(SHOP.items)
  .filter(([, e]) => e.kind === 'legendary' && e.effects.some((f) => f.magnitudes.received))
  .map(([id]) => Number(id));
const enchanter = (id: ChampionId) => profile(id).class === 'enchanter';
function game(role: FixtureRole, enchanters: boolean) {
  const base = baseLineup(role);
  const used = new Set([base.me, ...base.enemies.map((e) => e.championId)]);
  const allies = allyTeam(role, used, (id) => enchanters === enchanter(id));
  return gameAt(role, { ...base, allies }, SLOT, followedItems(role, base, SLOT - 1));
}
const lines = [
  '| Role | Priors | Allies | Item | kit x0.5: durability, rank | kit x1 | kit x2 |',
  '| --- | --- | --- | --- | --- | --- | --- |',
];
for (const role of FIXTURE_ROLES) {
  for (const priors of [false, true]) {
    for (const enchanters of [true, false]) {
      for (const id of ITEMS) {
        const cells = [0.5, 1, 2].map((k) => {
          const c = DEFAULT_DRAFT_ITEM_CONFIG;
          const config = {
            ...c,
            supportKit: { base: c.supportKit.base * k, perLevel: c.supportKit.perLevel * k },
          };
          const r = rankGame(game(role, enchanters), {
            config,
            ...(priors ? { priors: PRIORS[role] } : {}),
          });
          const p = pickOf(r, id);
          const at = r.picks.findIndex((x) => x.itemId === id);
          return p === undefined
            ? '-'
            : `${p.gains.durability.toFixed(3)}, ${String(at + 1)}/${String(r.picks.length)}`;
        });
        lines.push(
          `| ${role} | ${priors ? 'on' : 'off'} | ${enchanters ? 'enchanters' : 'no enchanter'} | ${entryOf(id)?.name ?? String(id)} | ${cells.join(' | ')} |`,
        );
      }
    }
  }
}
console.log(lines.join('\n'));
