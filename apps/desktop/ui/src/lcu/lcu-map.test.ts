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
    expect(d.userIdentified).toBe(true);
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
      userIdentified: false,
      userRole: null,
      userChampionId: null,
      allies: [],
      enemies: [],
      bans: [],
    });
  });

  it('flags the snapshot as degraded when no strategy identifies the local player', () => {
    const draft = mapLcuSessionJson({
      myTeam: [
        { championId: 1, assignedPosition: 'TOP' },
        { championId: 2, assignedPosition: 'JUNGLE' },
        { championId: 3, assignedPosition: 'MIDDLE' },
        { championId: 4, assignedPosition: 'BOTTOM' },
        { championId: 5, assignedPosition: 'UTILITY' },
      ],
    });
    // Nothing is silently treated as the user: the flag is explicit and
    // every myTeam member stays a candidate ally (capped at 4).
    expect(draft?.userIdentified).toBe(false);
    expect(draft?.userRole).toBeNull();
    expect(draft?.userChampionId).toBeNull();
    expect(draft?.allies).toHaveLength(4); // capped at the DraftInput limit
    expect(draft?.allies[0]).toEqual({ championId: 1, role: 'TOP' });
  });

  it('identifies the local player via localPlayerCellId -> cellId', () => {
    const draft = mapLcuSessionJson({
      localPlayerCellId: 42,
      myTeam: [
        { championId: 81, cellId: 7, assignedPosition: 'TOP' },
        { championId: 64, cellId: 42, assignedPosition: 'JUNGLE' }, // the local player
        { championId: 103, cellId: 9, assignedPosition: 'MIDDLE' },
      ],
      enemyTeam: [{ championId: 91, cellId: 1, assignedPosition: 'TOP' }],
    });
    expect(draft?.userIdentified).toBe(true);
    expect(draft?.userRole).toBe('JUNGLE');
    expect(draft?.userChampionId).toBe(64);
    // The identified player is excluded from allies.
    expect(draft?.allies).toEqual([
      { championId: 81, role: 'TOP' },
      { championId: 103, role: 'MID' },
    ]);
  });

  it('prefers the cell-id match over the isPlayer flag', () => {
    const draft = mapLcuSessionJson({
      localPlayerCellId: 42,
      myTeam: [
        { championId: 81, cellId: 7, assignedPosition: 'TOP', isPlayer: true },
        { championId: 64, cellId: 42, assignedPosition: 'JUNGLE' },
      ],
    });
    expect(draft?.userIdentified).toBe(true);
    expect(draft?.userRole).toBe('JUNGLE');
    expect(draft?.userChampionId).toBe(64);
    expect(draft?.allies).toEqual([{ championId: 81, role: 'TOP' }]);
  });

  it('falls back to isPlayer when localPlayerCellId matches nobody', () => {
    const draft = mapLcuSessionJson({
      localPlayerCellId: 999, // no participant has this cellId
      myTeam: [
        { championId: 81, cellId: 7, assignedPosition: 'TOP' },
        { championId: 64, cellId: 8, assignedPosition: 'JUNGLE', isPlayer: true },
      ],
    });
    expect(draft?.userIdentified).toBe(true);
    expect(draft?.userRole).toBe('JUNGLE');
    expect(draft?.allies).toEqual([{ championId: 81, role: 'TOP' }]);
  });

  it('keeps cellId and localPlayerCellId through schema validation', () => {
    const parsed = lcuSessionSchema.parse({
      localPlayerCellId: 42,
      myTeam: [{ championId: 81, cellId: 42 }],
    });
    expect(parsed.localPlayerCellId).toBe(42);
    expect(parsed.myTeam?.[0]?.cellId).toBe(42);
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

  it('maps a session in the captured client shape (B-115)', () => {
    // Hand-built after public captures: nested action groups, `theirTeam`,
    // lower-case or upper-case positions. No identifiers from a real capture.
    const snapshot = mapLcuSessionJson({
      localPlayerCellId: 0,
      myTeam: [
        { cellId: 0, championId: 412, assignedPosition: 'utility' },
        { cellId: 1, championId: 64, assignedPosition: 'JUNGLE' },
      ],
      theirTeam: [
        { cellId: 5, championId: 91 },
        { cellId: 6, championId: 202 },
      ],
      actions: [
        [{ type: 'ban', completed: true, championId: 777 }],
        [
          { type: 'ban', completed: true, championId: 888 },
          { type: 'ban', completed: false, championId: 999 },
        ],
        [{ type: 'pick', completed: true, championId: 412 }],
      ],
    });
    expect(snapshot).not.toBeNull();
    expect(snapshot?.bans).toEqual([777, 888]);
    expect(snapshot?.enemies).toHaveLength(2);
    expect(snapshot?.userRole).toBe('SUPPORT');
    expect(snapshot?.allies[0]?.role).toBe('JUNGLE');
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
