import { describe, expect, it } from 'vitest';

import { mapLcuSession, mapLcuSessionJson, type LcuDraftSnapshot } from './lcu-map';
import { lcuSessionSchema } from './lcu-types';

/** Realistic champ-select fixture (field names per the LCU API, D-144). */
const SESSION = {
  status: 'CHOOSING',
  gameId: 987654,
  isSpectator: false,
  myTeam: [
    {
      id: 1,
      championId: 81,
      championPickIntent: null,
      assignedPosition: 'TOP',
      selectedPosition: 'TOP',
      position: 'TOP',
      isPlayer: true,
      isBot: false,
      summonerName: 'KiriToc#EUW',
      spell1Id: 4,
      spell2Id: 14,
    },
    {
      id: 2,
      championId: 64,
      assignedPosition: 'JUNGLE',
      selectedPosition: 'JUNGLE',
      isPlayer: false,
      isBot: false,
    },
    {
      id: 3,
      championId: 0, // not picked yet
      assignedPosition: 'MIDDLE',
      selectedPosition: 'MIDDLE',
      isPlayer: false,
      isBot: false,
    },
    {
      id: 4,
      championId: 145,
      assignedPosition: 'BOTTOM',
      selectedPosition: 'BOTTOM',
      isPlayer: false,
      isBot: false,
    },
    {
      id: 5,
      championId: 40,
      assignedPosition: 'UTILITY',
      selectedPosition: 'UTILITY',
      isPlayer: false,
      isBot: false,
    },
  ],
  enemyTeam: [
    { id: 6, championId: 91, assignedPosition: 'TOP', isPlayer: false },
    { id: 7, championId: 64, assignedPosition: 'JUNGLE', isPlayer: false },
    { id: 8, championId: 103, assignedPosition: 'MIDDLE', isPlayer: false },
    { id: 9, championId: 236, assignedPosition: 'BOTTOM', isPlayer: false },
    { id: 10, championId: 423, assignedPosition: 'UTILITY', isPlayer: false },
    { id: 11, championId: 360, assignedPosition: 'NONE', isPlayer: false }, // extra, sliced off
  ],
  actions: [
    { id: 1, type: 'ban', actorCellId: 3, championId: 777, completed: true },
    { id: 2, type: 'ban', actorCellId: 7, championId: 360, completed: true },
    { id: 3, type: 'ban', actorCellId: 8, championId: 888, completed: false }, // in progress: excluded
    { id: 4, type: 'pick', actorCellId: 1, championId: 81, completed: true }, // not a ban
    { id: 5, type: 'ban', actorCellId: 9, championId: 777, completed: true }, // duplicate
  ],
};

describe('mapLcuSessionJson', () => {
  it('maps the full session to draft fields', () => {
    const draft = mapLcuSessionJson(SESSION);
    expect(draft).not.toBeNull();
    const d = draft as LcuDraftSnapshot;
    expect(d.phase).toBe('ChampSelect');
    expect(d.sessionStatus).toBe('CHOOSING');
    expect(d.userRole).toBe('TOP');
    expect(d.userChampionId).toBe(81);
    expect(d.allies).toEqual([
      { championId: 64, role: 'JUNGLE' },
      { championId: null, role: 'MID' },
      { championId: 145, role: 'ADC' },
      { championId: 40, role: 'SUPPORT' },
    ]);
    expect(d.enemies).toEqual([
      { championId: 91, role: 'TOP' },
      { championId: 64, role: 'JUNGLE' },
      { championId: 103, role: 'MID' },
      { championId: 236, role: 'ADC' },
      { championId: 423, role: 'SUPPORT' },
    ]);
    // Completed bans only, deduplicated, picks excluded.
    expect(d.bans).toEqual([777, 360]);
  });

  it('tolerates a session without teams or actions', () => {
    const draft = mapLcuSessionJson({ status: 'FINISHED' });
    expect(draft).toMatchObject({
      sessionStatus: 'FINISHED',
      userRole: null,
      userChampionId: null,
      allies: [],
      enemies: [],
      bans: [],
    });
  });

  it('treats every myTeam member as an ally when no isPlayer flag exists', () => {
    const draft = mapLcuSessionJson({
      myTeam: [
        { championId: 1, assignedPosition: 'TOP' },
        { championId: 2, assignedPosition: 'JUNGLE' },
        { championId: 3, assignedPosition: 'MIDDLE' },
        { championId: 4, assignedPosition: 'BOTTOM' },
        { championId: 5, assignedPosition: 'UTILITY' },
      ],
    });
    expect(draft?.userRole).toBeNull();
    expect(draft?.allies).toHaveLength(4); // capped at the DraftInput limit
    expect(draft?.allies[0]).toEqual({ championId: 1, role: 'TOP' });
  });

  it('falls back through position fields and drops unknown positions', () => {
    const draft = mapLcuSessionJson({
      myTeam: [
        { championId: 10, isPlayer: true, selectedPosition: 'UTILITY' }, // no assignedPosition
        { championId: 11, position: 'MIDDLE' },
        { championId: 12, assignedPosition: 'NONE', position: 'NONE' },
      ],
    });
    expect(draft?.userRole).toBe('SUPPORT');
    expect(draft?.allies[0]).toEqual({ championId: 11, role: 'MID' });
    expect(draft?.allies[1]).toEqual({ championId: 12 }); // no role key
  });

  it('caps bans at 10 and ignores non-positive champion ids', () => {
    const actions = Array.from({ length: 14 }, (_, i) => ({
      type: 'ban',
      completed: true,
      championId: 100 + i,
    }));
    actions.push({ type: 'ban', completed: true, championId: 0 });
    const draft = mapLcuSessionJson({ actions });
    expect(draft?.bans).toHaveLength(10);
    expect(draft?.bans[0]).toBe(100);
  });

  it('returns null for payloads that are not session-shaped', () => {
    for (const bad of [null, 42, 'x', [], { myTeam: 'nope' }, { actions: {} }]) {
      expect(mapLcuSessionJson(bad)).toBeNull();
    }
  });

  it('strips unknown participant fields (summoner names never reach the draft)', () => {
    const parsed = lcuSessionSchema.parse(SESSION);
    const first = parsed.myTeam?.[0];
    expect(first).not.toHaveProperty('summonerName');
    expect(first).not.toHaveProperty('spell1Id');
  });

  it('mapLcuSession keeps the caller-provided phase', () => {
    const session = lcuSessionSchema.parse({ myTeam: [], enemyTeam: [] });
    expect(mapLcuSession(session, 'OtherPhase').phase).toBe('OtherPhase');
  });
});
