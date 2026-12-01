import { describe, expect, it } from 'vitest';

import { DEFAULT_CONFIG } from '@draftorb/engine';
import { RUNE_CONTEXT_LEVELS } from '@draftorb/shared';
import { seed, supportRuneRow, validPerksJson } from './export.fixtures.js';
import { createExportTestSuite } from './export.test-utils.js';
import { buildRuneFiles } from './runes.js';

const suite = createExportTestSuite();

describe('exportJson', () => {
  it('exports runes with computed pickShare (B4), skips invalid pages, groups by (championId, myRole) (B6)', () => {
    seed(suite.db, 'match', [{}]);
    seed(suite.db, 'runeCtx', [
      {
        championId: 412,
        myRole: 'SUPPORT',
        contextKey: 'lane:SUPPORT|ADC',
        contextLevel: 1,
        perksHash: 'a',
        perksJson: validPerksJson,
        gamesW: 15,
        gamesW2: 15,
        winsW: 6,
        players: 3,
      },
      {
        championId: 412,
        myRole: 'SUPPORT',
        contextKey: 'lane:SUPPORT|ADC',
        contextLevel: 1,
        perksHash: 'b',
        perksJson: validPerksJson,
        gamesW: 10,
        gamesW2: 10,
        winsW: 4,
        players: 3,
      },
      {
        championId: 412,
        myRole: 'TOP',
        contextKey: 'global',
        contextLevel: RUNE_CONTEXT_LEVELS.global,
        perksHash: 'c',
        perksJson: validPerksJson,
        gamesW: 10,
        gamesW2: 10,
        winsW: 6,
        players: 3,
      },
      {
        championId: 412,
        myRole: 'SUPPORT',
        contextKey: 'invalid:lane:SUPPORT|ADC',
        contextLevel: 1,
        perksHash: 'd',
        perksJson: 'not json',
        gamesW: 10,
        gamesW2: 10,
        winsW: 6,
        players: 3,
      }, // unparseable
      {
        championId: 412,
        myRole: 'SUPPORT',
        contextKey: 'global',
        contextLevel: 5,
        perksHash: 'e',
        perksJson: JSON.stringify({
          statPerks: {},
          styles: [
            { style: 0, selections: [] },
            { style: 0, selections: [] },
          ],
        }),
        gamesW: 10,
        gamesW2: 10,
        winsW: 6,
        players: 3,
      }, // primaryStyleId <= 0
    ]);
    const result = suite.exportOnce({ roles: ['SUPPORT', 'TOP'] as const });
    const runes = suite.readFile('roles/SUPPORT/runes/412.json') as {
      championId: number;
      myRole: string;
      contexts: Array<{
        contextKey: string;
        contextLevel: number;
        pages: Array<{ pickShare: number; gamesW: number }>;
      }>;
    };
    expect(runes.championId).toBe(412);
    expect(runes.myRole).toBe('SUPPORT');
    expect(runes.contexts).toHaveLength(1);
    const context = runes.contexts[0];
    if (context === undefined) throw new Error('missing context');
    const pages = context.pages;
    expect(pages).toHaveLength(2);
    // Shares use raw gamesW: 15/25 and 10/25.
    const first = pages[0];
    const second = pages[1];
    if (first === undefined || second === undefined) throw new Error('missing pages');
    expect(first.pickShare).toBe(0.6);
    expect(second.pickShare).toBe(0.4);
    expect(Math.abs(first.pickShare + second.pickShare - 1)).toBeLessThanOrEqual(1e-6);
    expect(first.pickShare).toBeLessThanOrEqual(1);
    expect(second.pickShare).toBeLessThanOrEqual(1);
    expect(first.gamesW).toBe(15);
    expect(second.gamesW).toBe(10);
    // C3: skipped count non-zero (rows d and e are unparseable/invalid).
    expect(result.skippedRunePages).toBeGreaterThan(0);
    expect(result.warnings).toContain(
      `export: skipped ${result.skippedRunePages} rune page(s) with unparseable or invalid perks_json`,
    );
    // B6: TOP role file exists under roles/TOP (separate group).
    expect(result.files.map((f) => f.relativePath)).toContain('roles/TOP/runes/412.json');
  });

  it('exports stat shards in offense, flex, defense order (B-168)', () => {
    seed(suite.db, 'match', [{}]);
    const perksJson = JSON.stringify({
      statPerks: { offense: 5005, flex: 5008, defense: 5011 },
      styles: [
        { style: 8400, selections: [{ perk: 8439 }] },
        { style: 8100, selections: [{ perk: 9111 }] },
      ],
    });
    seed(suite.db, 'runeCtx', [supportRuneRow({ perksHash: 'shards', perksJson })]);
    suite.exportOnce();
    const runes = suite.readFile('roles/SUPPORT/runes/412.json') as {
      contexts: Array<{ pages: Array<{ statShardIds: number[] }> }>;
    };
    expect(runes.contexts[0]?.pages[0]?.statShardIds).toEqual([5005, 5008, 5011]);
  });

  it('suppresses rune pages below the configured distinct-player minimum (D-102)', () => {
    seed(suite.db, 'match', [{}]);
    seed(suite.db, 'runeCtx', [
      supportRuneRow({ perksHash: 'one', players: 1 }),
      supportRuneRow({ perksHash: 'two', players: 4, winsW: 8 }),
    ]);
    suite.exportOnce({
      config: { ...DEFAULT_CONFIG, evidenceMinDistinctPlayers: 2 },
    });
    const runes = suite.readFile('roles/SUPPORT/runes/412.json') as {
      contexts: Array<{
        pages: Array<{ players?: number; gamesW: number }>;
      }>;
    };
    const pages = runes.contexts[0]?.pages ?? [];
    expect(pages).toHaveLength(1);
    expect(pages[0]?.players).toBe(4);
    expect(pages[0]?.gamesW).toBe(10);
  });

  it('gates a low-sample global context and uses the raw pre-gate context denominator (X1, X3)', () => {
    seed(suite.db, 'match', [{}]);
    seed(suite.db, 'runeCtx', [
      supportRuneRow({
        contextKey: 'global',
        contextLevel: RUNE_CONTEXT_LEVELS.global,
        perksHash: 'kept',
        gamesW: 10.1234567,
        gamesW2: 10.1234567,
      }),
      supportRuneRow({
        contextKey: 'global',
        contextLevel: RUNE_CONTEXT_LEVELS.global,
        perksHash: 'below-gate',
        gamesW: 4.8765433,
        gamesW2: 4.8765433,
      }),
      supportRuneRow({
        contextKey: 'global',
        contextLevel: RUNE_CONTEXT_LEVELS.global,
        perksHash: 'invalid-below-gate',
        perksJson: 'not json',
        gamesW: 1,
        gamesW2: 1,
      }),
      supportRuneRow({
        championId: 26,
        contextKey: 'global',
        contextLevel: RUNE_CONTEXT_LEVELS.global,
        gamesW: 5,
        gamesW2: 5,
      }),
    ]);

    const result = suite.exportOnce();
    const output = suite.readFile<{
      contexts: Array<{ pages: Array<{ pickShare: number }> }>;
    }>('roles/SUPPORT/runes/412.json');
    const pages = output.contexts[0]?.pages ?? [];
    expect(pages).toHaveLength(1);
    expect(pages[0]?.pickShare).toBe(Math.round((10.1234567 / 16) * 1e6) / 1e6);
    expect(pages[0]?.pickShare).toBeLessThanOrEqual(1);
    expect(result.files.map((file) => file.relativePath)).not.toContain(
      'roles/SUPPORT/runes/26.json',
    );
  });

  it('keeps rune contexts separate by rank bucket', () => {
    seed(suite.db, 'match', [{}]);
    seed(suite.db, 'runeCtx', [
      supportRuneRow({
        rankBucket: 'IRON',
        perksHash: 'iron-page',
        gamesW: 10,
        gamesW2: 10,
      }),
      supportRuneRow({
        rankBucket: 'DIAMOND',
        perksHash: 'diamond-page',
        gamesW: 10,
        gamesW2: 10,
      }),
    ]);

    suite.exportOnce();
    const output = suite.readFile<{
      contexts: Array<{ rankBucket: string; pages: Array<{ gamesW: number }> }>;
    }>('roles/SUPPORT/runes/412.json');

    expect(output.contexts.map((context) => context.rankBucket)).toEqual(['IRON', 'DIAMOND']);
    expect(output.contexts.map((context) => context.pages[0]?.gamesW)).toEqual([10, 10]);
  });

  it('wraps invalid role errors with the rune export path (A6)', () => {
    expect(() =>
      buildRuneFiles(
        [{ ...supportRuneRow({ myRole: 'UNKNOWN' }), rankBucket: 'IRON' }],
        ['UNKNOWN'],
        0,
      ),
    ).toThrow(/roles\/UNKNOWN\/runes\/412\.json/);
  });

  it('C3: an all-invalid champion produces no rune file and a non-zero skipped count', () => {
    seed(suite.db, 'match', [{}]);
    seed(suite.db, 'runeCtx', [
      {
        championId: 412,
        myRole: 'SUPPORT',
        contextKey: 'global',
        contextLevel: 5,
        perksHash: 'bad1',
        perksJson: 'not json',
        gamesW: 10,
        gamesW2: 10,
        winsW: 6,
        players: 3,
      },
      {
        championId: 412,
        myRole: 'SUPPORT',
        contextKey: 'global',
        contextLevel: 5,
        perksHash: 'bad2',
        perksJson: JSON.stringify({
          statPerks: {},
          styles: [
            { style: 0, selections: [] },
            { style: 0, selections: [] },
          ],
        }),
        gamesW: 10,
        gamesW2: 10,
        winsW: 6,
        players: 3,
      }, // primaryStyleId <= 0
    ]);
    const result = suite.exportOnce();
    expect(result.skippedRunePages).toBe(2);
    expect(result.files.map((f) => f.relativePath)).not.toContain('roles/SUPPORT/runes/412.json');
  });
});
