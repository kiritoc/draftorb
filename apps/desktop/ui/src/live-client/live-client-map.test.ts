import { describe, expect, it } from 'vitest';

import { gameStateSchema } from '@draftorb/shared';

import { lcdChampionKey, lcdGameTimeSeconds, mapLcdGame } from './live-client-map';

/** Unwraps a nullable test value; fails the test loudly when absent. */
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('expected a value');
  return value;
}

/** championIdByKey fixture: normalized LCD/catalog name -> id. */
const CHAMPION_IDS = new Map(
  ['Annie', 'Olaf', 'Galio', 'Twisted Fate', "Kha'Zix", 'MonkeyKing'].map((name, i) => [
    lcdChampionKey(name),
    i + 1,
  ]),
);

const OPTS = { championIdByKey: CHAMPION_IDS, localChampionId: 2, localRole: 'JUNGLE' as const };

function player(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    championName: 'Annie',
    team: 'ORDER',
    position: 'MIDDLE',
    level: 9,
    isBot: false,
    scores: { kills: 3, deaths: 1, assists: 5, creepScore: 42, wardScore: 1 },
    items: [
      { itemID: 3020, count: 1, slot: 0 },
      { itemID: 0, count: 0, slot: 1 },
      { itemID: 3047, count: 1, slot: 2 },
    ],
    ...over,
  };
}

/** 5v5 roster: me (Olaf, JUNGLE, ORDER) + 4 allies vs 5 enemies. */
function roster(): Record<string, unknown>[] {
  return [
    player({
      championName: 'Olaf',
      position: 'JUNGLE',
      level: 11,
      scores: { kills: 5, deaths: 2, assists: 7, creepScore: 80 },
    }),
    player({ championName: 'Annie', position: 'MIDDLE' }),
    player({ championName: 'Galio', position: 'UTILITY', team: 'ORDER' }),
    player({ championName: 'Twisted Fate', position: 'BOTTOM', team: 'ORDER' }),
    player({ championName: 'MonkeyKing', position: 'TOP', team: 'ORDER' }),
    player({
      championName: "Kha'Zix",
      position: 'JUNGLE',
      team: 'CHAOS',
      scores: { kills: 8, deaths: 3, assists: 2, creepScore: 95 },
    }),
    player({ championName: 'Annie', position: 'MIDDLE', team: 'CHAOS' }),
    player({ championName: 'Galio', position: 'UTILITY', team: 'CHAOS' }),
    player({ championName: 'Twisted Fate', position: 'BOTTOM', team: 'CHAOS' }),
    player({ championName: 'MonkeyKing', position: 'TOP', team: 'CHAOS' }),
  ];
}

const GAMESTATS = { gameTime: 754, mapName: 'Summoners Rift' };

describe('lcdChampionKey', () => {
  it('normalizes case, spaces and punctuation', () => {
    expect(lcdChampionKey("Kha'Zix")).toBe('khazix');
    expect(lcdChampionKey('Twisted Fate')).toBe('twistedfate');
    expect(lcdChampionKey('MonkeyKing')).toBe('monkeyking');
  });
});

describe('lcdGameTimeSeconds', () => {
  it('prefers gameTime and falls back to gameLength', () => {
    expect(lcdGameTimeSeconds({ gameTime: 65 })).toBe(65);
    expect(lcdGameTimeSeconds({ gameLength: { hours: 0, minutes: 12, seconds: 34 } })).toBe(754);
    expect(lcdGameTimeSeconds({})).toBeNull();
    expect(lcdGameTimeSeconds({ gameLength: { hours: 0, minutes: 0, seconds: 0 } })).toBeNull();
  });
});

describe('mapLcdGame', () => {
  it('maps a full roster into GameState', () => {
    const snapshot = mapLcdGame(GAMESTATS, roster(), OPTS);
    expect(snapshot).not.toBeNull();
    const state = must(must(snapshot).gameState);
    expect(state).not.toBeNull();
    expect(must(state).time).toBe(754);
    // me = Olaf (id 2), JUNGLE on ORDER.
    expect(must(state).me).toMatchObject({
      championId: 2,
      kills: 5,
      deaths: 2,
      assists: 7,
      cs: 80,
      level: 11,
    });
    expect(must(state).me.items).toEqual([3020, 3047]); // itemID 0 filtered out
    // allies: the other 4 ORDER players; enemies: the 5 CHAOS players.
    expect(must(state).allies).toHaveLength(4);
    expect(must(state).enemies).toHaveLength(5);
    expect(must(state).enemies[0]).toMatchObject({ championId: 5, kills: 8 });
    // Team kill diff: ORDER (5+3+3+3+3=17... wait per-fixture scores) minus CHAOS.
    // ORDER kills: Olaf 5 + four players with default kills 3 = 17; CHAOS: 8 + 4*3 = 20.
    expect(must(state).kills).toBe(-3);
    // The emitted GameState must satisfy the shared schema — `kills` is a
    // signed team diff (SPECS §8.2), so a negative value is valid.
    expect(() => gameStateSchema.parse(must(state))).not.toThrow();
    // D-147: fields the narrow endpoints do not expose stay absent.
    expect(must(state).goldDiff).toBeUndefined();
    expect(must(state).towers).toBeUndefined();
    expect(must(state).dragons).toBeUndefined();
    expect(must(snapshot).localPlayerIdentified).toBe(true);
    expect(must(snapshot).localPlayerIndex).toBe(0);
    expect(must(snapshot).unmappedChampionNames).toEqual([]);
  });

  it('identifies the local player by champion + role tiebreak', () => {
    // Mirror match: two Olafs (ORDER jungle + CHAOS jungle). localRole picks
    // only when exactly one candidate survives — both are JUNGLE, so this
    // stays unidentified unless position differs. Make the enemy Olaf TOP.
    const players = roster();
    players[5] = player({ championName: 'Olaf', position: 'TOP', team: 'CHAOS' });
    const snapshot = mapLcdGame(GAMESTATS, players, OPTS);
    expect(must(snapshot).localPlayerIdentified).toBe(true);
    expect(must(must(snapshot).gameState).me.championId).toBe(2);
    expect(must(must(snapshot).gameState).me.kills).toBe(5); // ORDER Olaf, not the CHAOS one
  });

  it('reports unidentified when the champion hint is absent or ambiguous', () => {
    const noHint = mapLcdGame(GAMESTATS, roster(), { championIdByKey: CHAMPION_IDS });
    expect(must(noHint).localPlayerIdentified).toBe(false);
    expect(must(noHint).gameState).toBeNull();
    expect(must(noHint).players).toHaveLength(10); // raw list still populated

    const mirror = roster();
    mirror[5] = player({ championName: 'Olaf', position: 'JUNGLE', team: 'CHAOS' });
    const ambiguous = mapLcdGame(GAMESTATS, mirror, OPTS);
    expect(must(ambiguous).localPlayerIdentified).toBe(false);
    expect(must(ambiguous).gameState).toBeNull();
  });

  it('keeps gameState null without a clock but still maps players', () => {
    const snapshot = mapLcdGame({}, roster(), OPTS);
    expect(must(snapshot).gameTimeSeconds).toBeNull();
    expect(must(snapshot).gameState).toBeNull();
    expect(must(snapshot).players).toHaveLength(10);
    expect(must(snapshot).localPlayerIdentified).toBe(true);
  });

  it('excludes unmapped champions from GameState and reports their names', () => {
    const players = roster();
    players[1] = player({ championName: 'UnmappedChamp', position: 'MIDDLE' }); // ally
    const snapshot = mapLcdGame(GAMESTATS, players, OPTS);
    const state = must(must(snapshot).gameState);
    expect(must(snapshot).unmappedChampionNames).toEqual(['UnmappedChamp']);
    // The unmapped ally drops out of allies but still counts in the kill diff.
    expect(must(state).allies).toHaveLength(3);
    expect(must(state).kills).toBe(17 - 20); // ORDER kills still include the 3 kills of UnmappedChamp
  });

  it('caps allies at 4 and enemies at 5', () => {
    // Six identical CHAOS enemies would make `me` ambiguous only if they
    // shared the picked champion — they are Galio, so Olaf stays unique.
    const enemies = Array.from({ length: 6 }, () =>
      player({ championName: 'Galio', position: 'TOP', team: 'CHAOS' }),
    );
    const snapshot = mapLcdGame(
      GAMESTATS,
      [player({ championName: 'Olaf', position: 'JUNGLE' }), ...enemies],
      { championIdByKey: CHAMPION_IDS, localChampionId: 2 },
    );
    expect(must(must(snapshot).gameState).enemies).toHaveLength(5);
    expect(must(must(snapshot).gameState).allies).toHaveLength(0);
  });

  it('returns null on schema-mismatched payloads', () => {
    expect(mapLcdGame(GAMESTATS, 'nope', OPTS)).toBeNull();
    // A non-object gamestats payload fails its (lenient but typed) schema.
    expect(mapLcdGame('nope', roster(), OPTS)).toBeNull();
    expect(mapLcdGame(GAMESTATS, [{ championName: 42 }], OPTS)).toBeNull();
  });

  it('tolerates missing optional fields inside entries', () => {
    const snapshot = mapLcdGame(GAMESTATS, [{ championName: 'Annie' }], {
      championIdByKey: CHAMPION_IDS,
      localChampionId: 1,
    });
    expect(snapshot).not.toBeNull();
    const me = must(must(snapshot).players[0]);
    expect(me.championId).toBe(1);
    expect(me.kills).toBe(0);
    expect(me.items).toEqual([]);
    expect(me.team).toBeNull();
    // No team -> no GameState even though the champion matched.
    expect(must(snapshot).gameState).toBeNull();
  });
});
