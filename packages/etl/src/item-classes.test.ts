import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import type { RawDDragonItem } from './ddragon';
import { buildItemClasses, classifyItem, loadItemClasses } from './item-classes';

const item = (over: Partial<RawDDragonItem>): RawDDragonItem => ({
  name: 'test',
  tags: [],
  from: [],
  into: [],
  stats: {},
  gold: { purchasable: true, total: 1000 },
  // Realistic classic-pool signature: map 11 plus at least one more map.
  maps: { '11': true, '12': true, '453': true },
  ...over,
});

describe('classifyItem', () => {
  it('classifies a laning starter (Doran-style, Lane tag, no into)', () => {
    expect(classifyItem(1055, item({ name: "Doran's Shield", tags: ['Health', 'Lane'] }))).toEqual({
      cls: 'starter',
    });
  });

  it('classifies World Atlas as quest_line/support', () => {
    expect(classifyItem(3865, item({ name: 'World Atlas', tags: ['Lane', 'Quest'] }))).toEqual({
      cls: 'quest_line',
      laneFamily: 'support',
    });
  });

  it('classifies each support quest reward id as quest_reward', () => {
    for (const id of [3869, 3870, 3871, 3876, 3877]) {
      expect(classifyItem(id, item({ name: `reward-${id}`, tags: ['Lane'] })).cls).toBe(
        'quest_reward',
      );
    }
  });

  it('classifies jungle pets as jungle_path', () => {
    expect(classifyItem(1101, item({ name: 'Gustwalker', tags: ['Jungle', 'Pet'] })).cls).toBe(
      'jungle_path',
    );
  });

  it('classifies boots as boots', () => {
    expect(classifyItem(1001, item({ name: 'Boots', tags: ['Boots'] })).cls).toBe('boots');
  });

  it('classifies a legendary with empty into as completed', () => {
    expect(classifyItem(3031, item({ name: 'Infinity Edge', tags: ['CriticalStrike'] })).cls).toBe(
      'completed',
    );
  });

  it('classifies a build component as component', () => {
    expect(
      classifyItem(1036, item({ name: 'Long Sword', tags: ['Damage'], into: ['3031'] })).cls,
    ).toBe('component');
  });

  it('classifies consumables as consumable', () => {
    expect(classifyItem(2003, item({ name: 'Health Potion', tags: ['Consumable'] })).cls).toBe(
      'consumable',
    );
    expect(
      classifyItem(2055, item({ name: 'Control Ward', tags: ['Consumable', 'Trinket'] })).cls,
    ).toBe('consumable');
  });

  it('excludes non-SR and hidden items', () => {
    expect(classifyItem(9999, item({ maps: { '30': true } })).cls).toBe('excluded');
    expect(classifyItem(9998, item({ hideFromAll: true })).cls).toBe('excluded');
  });

  it('excludes SR-map-only mode variants whatever their gameplay shape (B-185)', () => {
    const onlySr = { '11': true, '12': false, '30': false, '453': false };
    // Would be a starter by tags, a completed item by empty `into`, and a
    // component by `into` — the lone map-11 flag excludes all of them.
    expect(
      classifyItem(663039, item({ name: "Atma's Reckoning", tags: ['Lane'], maps: onlySr })).cls,
    ).toBe('excluded');
    expect(
      classifyItem(667101, item({ name: "Gambler's Blade", tags: ['Damage'], maps: onlySr })).cls,
    ).toBe('excluded');
    expect(
      classifyItem(
        322526,
        item({ name: 'Whispering Circlet', tags: ['Damage'], into: ['1'], maps: onlySr }),
      ).cls,
    ).toBe('excluded');
  });

  it('keeps items flagged on map 11 plus any other map (B-185)', () => {
    expect(
      classifyItem(1083, item({ name: 'Cull', maps: { '11': true, '453': true } })).cls,
    ).not.toBe('excluded');
    expect(
      classifyItem(2051, item({ name: "Guardian's Horn", maps: { '11': true, '12': true } })).cls,
    ).not.toBe('excluded');
  });

  it('keeps quest/path classes ahead of the mode-variant check (B-185)', () => {
    expect(
      classifyItem(
        1105,
        item({ name: 'Mosstomper Seedling', tags: ['Jungle', 'Pet'], maps: { '11': true } }),
      ).cls,
    ).toBe('jungle_path');
  });

  it('does not treat missing maps as a mode variant (B-185)', () => {
    const { maps: _maps, ...noMaps } = item({ name: 'Legacy Item' });
    expect(classifyItem(1, noMaps).cls).not.toBe('excluded');
  });

  it('buildItemClasses covers every named raw item', () => {
    const classes = buildItemClasses({
      '3865': item({ name: 'World Atlas', tags: ['Lane', 'Quest'] }),
      '1101': item({ name: 'Gustwalker', tags: ['Jungle', 'Pet'] }),
    });
    expect(classes['3865']?.cls).toBe('quest_line');
    expect(classes['1101']?.cls).toBe('jungle_path');
  });
});

describe('generated file completeness (CI)', () => {
  it('data/item-classes.generated.json parses and covers the taxonomy invariants', async () => {
    const { readFileSync } = await import('node:fs');
    const { generatedClassesPath } = await import('./item-classes');
    const { itemClassesExportSchema } = await import('@draftorb/shared');
    const raw = JSON.parse(readFileSync(generatedClassesPath(), 'utf8')) as {
      patch?: string;
      items?: Record<string, { cls: string; laneFamily?: string }>;
    };
    const parsed = itemClassesExportSchema.parse({
      patch: raw.patch ?? 'unknown',
      items: raw.items ?? {},
    });
    expect(Object.keys(parsed.items).length).toBeGreaterThan(500);
    // Invariants: quest rewards never completed; pets never completed;
    // Atlas is quest_line; boots are boots.
    for (const id of ['3869', '3870', '3871', '3876', '3877']) {
      expect(parsed.items[id]?.cls).toBe('quest_reward');
    }
    expect(parsed.items['3865']?.cls).toBe('quest_line');
    expect(parsed.items['1101']?.cls).toBe('jungle_path');
    expect(parsed.items['1001']?.cls).toBe('boots');
    // No gameplay class may be 'excluded' for known SR items.
    expect(parsed.items['3031']?.cls).toBe('completed');
  });
});

describe('loadItemClasses', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });
  function files(generated: string | null, overrides: string | null) {
    const dir = mkdtempSync(join(tmpdir(), 'draftorb-item-classes-'));
    dirs.push(dir);
    const paths = {
      generated: join(dir, 'generated.json'),
      overrides: join(dir, 'overrides.json'),
    };
    if (generated !== null) writeFileSync(paths.generated, generated);
    if (overrides !== null) writeFileSync(paths.overrides, overrides);
    return paths;
  }
  const GOOD = JSON.stringify({
    patch: '16.22',
    version: '16.22.1',
    items: { '1001': { cls: 'boots' } },
  });

  it('loads the generated file and applies overrides', () => {
    const paths = files(
      GOOD,
      JSON.stringify({ items: { '1001': { cls: 'completed' }, '2': { cls: 'starter' } } }),
    );
    const map = loadItemClasses(paths);
    expect(map.get(1001)).toEqual({ cls: 'completed' });
    expect(map.get(2)).toEqual({ cls: 'starter' });
  });

  it('accepts a missing overrides file', () => {
    const map = loadItemClasses(files(GOOD, null));
    expect(map.get(1001)).toEqual({ cls: 'boots' });
  });

  it('throws on a missing generated file', () => {
    expect(() => loadItemClasses(files(null, null))).toThrow(/Cannot load item classes from/);
  });

  it('throws on invalid JSON', () => {
    expect(() => loadItemClasses(files('{not json', null))).toThrow(
      /Cannot load item classes from/,
    );
  });

  it('throws on a wrong shape', () => {
    expect(() => loadItemClasses(files(JSON.stringify({ items: [] }), null))).toThrow(
      /Cannot load item classes from/,
    );
  });

  it('throws on an unknown cls', () => {
    const bad = JSON.stringify({ items: { '1001': { cls: 'legendary' } } });
    expect(() => loadItemClasses(files(bad, null))).toThrow(/Cannot load item classes from/);
  });

  it('throws on a broken overrides file', () => {
    expect(() => loadItemClasses(files(GOOD, '{not json'))).toThrow(
      /Cannot load item classes from/,
    );
  });
});
