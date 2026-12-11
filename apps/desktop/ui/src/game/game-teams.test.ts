import { describe, expect, it } from 'vitest';

import { strings } from '../strings';
import {
  championLookup,
  formatGameClock,
  gameTeams,
  localChoiceOptions,
  localHint,
} from './game-teams';
import { CHAMPIONS, LOOKUP, PLAYERS, snapshotOf } from './test-fixtures';

describe('championLookup', () => {
  it('keys champions by normalized display name and icon base name', () => {
    expect(LOOKUP.get('janna')).toBe(40);
    expect(LOOKUP.get('wukong')).toBe(62);
    expect(LOOKUP.get('monkeyking')).toBe(62);
  });

  it('never lets an icon alias override a display name', () => {
    const lookup = championLookup([
      { id: 1, name: 'Alpha', icon: 'Beta.png', roles: ['TOP'] },
      { id: 2, name: 'Beta', icon: 'Beta2.png', roles: ['TOP'] },
    ]);
    expect(lookup.get('beta')).toBe(2);
    expect(lookup.get('alpha')).toBe(1);
  });
});

describe('localHint', () => {
  it("prefers the player's own choice over the draft handoff", () => {
    expect(localHint({ championId: 412, role: 'SUPPORT' }, 40, 'SUPPORT')).toEqual({
      localChampionId: 412,
      localRole: 'SUPPORT',
    });
  });

  it('falls back to the drafted champion and role', () => {
    expect(localHint(null, 40, 'SUPPORT')).toEqual({ localChampionId: 40, localRole: 'SUPPORT' });
    expect(localHint(null, 40, null)).toEqual({ localChampionId: 40 });
    expect(localHint({ championId: 51, role: null }, null, null)).toEqual({ localChampionId: 51 });
  });

  it('gives no hint without a choice or a drafted champion', () => {
    expect(localHint(null, null, 'SUPPORT')).toEqual({});
  });
});

describe('gameTeams', () => {
  it('lists your team first once you are identified', () => {
    const teams = gameTeams(snapshotOf({ localChampionId: 412 }));
    expect(teams.map((team) => team.label)).toEqual([strings.gameYourTeam, strings.gameEnemyTeam]);
    expect(teams[0]?.rows.map((row) => row.championName)).toEqual(['Thresh', 'Caitlyn']);
    expect(teams[0]?.rows[0]?.isMe).toBe(true);
    expect(teams[1]?.rows.some((row) => row.isMe)).toBe(false);
  });

  it('uses blue and red sides while you are unidentified', () => {
    const teams = gameTeams(snapshotOf());
    expect(teams.map((team) => team.label)).toEqual([strings.gameBlueTeam, strings.gameRedTeam]);
    expect(teams.flatMap((team) => team.rows).some((row) => row.isMe)).toBe(false);
  });

  it('keeps unmatched champions visible without an id', () => {
    const players = [...PLAYERS, { championName: 'Nobody', team: 'CHAOS', position: 'TOP' }];
    const red = gameTeams(snapshotOf({}, players))[1];
    const row = red?.rows.find((r) => r.championName === 'Nobody');
    expect(row?.championId).toBeNull();
    expect(row?.role).toBe('TOP');
  });
});

describe('localChoiceOptions', () => {
  it('offers every matched player with team and role', () => {
    const players = [...PLAYERS, { championName: 'Nobody', team: 'CHAOS' }];
    const options = localChoiceOptions(snapshotOf({}, players));
    expect(options).toHaveLength(4);
    expect(options[0]).toEqual({
      index: 0,
      championId: 40,
      role: 'SUPPORT',
      label: 'Janna · Blue team · Support',
    });
    expect(options.map((o) => o.championId)).toEqual(CHAMPIONS.slice(0, 4).map((c) => c.id));
  });
});

describe('formatGameClock', () => {
  it('formats m:ss and h:mm:ss', () => {
    expect(formatGameClock(0)).toBe('0:00');
    expect(formatGameClock(754.6)).toBe('12:34');
    expect(formatGameClock(3725)).toBe('1:02:05');
    expect(formatGameClock(-3)).toBe('0:00');
  });
});
