import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { buildItemIndex } from '../data/items';
import { describeGameStatus } from '../game/game-status';
import { adviseItems } from '../game/item-advice';
import type { SellAdviceView } from '../game/sell-advice';
import { CHAMPIONS, CLASSES, ITEMS, PLAYERS, snapshotOf } from '../game/test-fixtures';
import type { LcdGameSnapshot } from '../live-client/live-client-map';
import { strings } from '../strings';
import { GameBoard, type GameBoardProps } from './GameBoard';

function render(snapshot: LcdGameSnapshot | null, overrides: Partial<GameBoardProps> = {}): string {
  return renderToStaticMarkup(
    createElement(GameBoard, {
      status:
        snapshot === null
          ? describeGameStatus({ kind: 'unavailable', reason: 'request-failed' })
          : describeGameStatus({ kind: 'snapshot', snapshot, transport: 'https' }),
      snapshot,
      champions: CHAMPIONS,
      items: buildItemIndex(ITEMS),
      iconVersion: null,
      advice: { kind: 'waitingForYou' },
      chosenIndex: null,
      onChoose: () => {},
      ...overrides,
    }),
  );
}

describe('GameBoard', () => {
  it('shows only the waiting status out of game', () => {
    const html = render(null);
    expect(html).toContain(strings.gameStatusWaiting);
    expect(html).not.toContain(strings.gameYourTeam);
    expect(html).not.toContain(strings.gameWhoAreYou);
  });

  it('shows the clock, both teams and the item options once you are identified', () => {
    const snapshot = snapshotOf({ localChampionId: 40 });
    const view = adviseItems(snapshot, 'SUPPORT', {
      patch: '16.22',
      items: ITEMS,
      itemClasses: CLASSES,
    });
    if (view === null) throw new Error('expected advice');
    const html = render(snapshot, { advice: { kind: 'ready', view } });
    expect(html).toContain('Reading the game client (HTTPS)');
    expect(html).toContain(strings.gameClock('10:00'));
    expect(html).toContain(strings.gameYourTeam);
    expect(html).toContain(strings.gameEnemyTeam);
    expect(html).toContain(`>${strings.gameYou}<`);
    expect(html).toContain('0/1/6');
    expect(html).toContain(strings.gameAdviceTitle);
    expect(html).toContain(strings.gameAdviceDisclaimer);
    expect(html.match(new RegExp(`>${strings.gameAdviceSuggested}<`, 'g'))).toHaveLength(1);
    expect(html).toContain(strings.gameAdviceRule);
    // Identified through the draft: no "which champion are you?" prompt.
    expect(html).not.toContain(strings.gameWhoAreYou);
  });

  it('asks which champion you are while you are unidentified', () => {
    const html = render(snapshotOf());
    expect(html).toContain(strings.gameWhoAreYou);
    expect(html).toContain('Janna · Blue team · Support');
    expect(html).toContain(strings.gameBlueTeam);
    expect(html).toContain(strings.gameAdviceWaitingForYou);
  });

  it('flags champion names that did not match the champion list', () => {
    const players = [...PLAYERS, { championName: 'Nobody', team: 'CHAOS', position: 'TOP' }];
    const html = render(snapshotOf({ localChampionId: 40 }, players));
    expect(html).toContain(strings.gameUnmappedChampions('Nobody'));
    expect(html).toContain(strings.gameChampionUnknown('Nobody'));
    expect(html).toContain('border-amber-400');
  });

  it('renders the item-data states', () => {
    const snapshot = snapshotOf({ localChampionId: 40 });
    expect(render(snapshot, { advice: { kind: 'noData' } })).toContain(strings.gameAdviceNoData);
    expect(render(snapshot, { advice: { kind: 'error', message: 'bad file' } })).toContain(
      strings.gameAdviceLoadFailed('bad file'),
    );
    expect(
      render(snapshot, { advice: { kind: 'ready', view: { kind: 'full', role: 'SUPPORT' } } }),
    ).toContain(strings.gameAdviceFull);
  });

  it('shows sell candidates with their basis and reason under the item options', () => {
    const snapshot = snapshotOf({ localChampionId: 40 });
    const sell: SellAdviceView = {
      kind: 'options',
      options: [
        {
          itemId: 3107,
          name: 'Redemption',
          icon: '3107.png',
          highlighted: true,
          source: 'rule',
          basisLine: strings.gameSellBasisRule,
          reason: strings.gameSellReasonStarter,
        },
      ],
    };
    const view = { kind: 'full', role: 'SUPPORT' } as const;
    const html = render(snapshot, { advice: { kind: 'ready', view, sell } });
    expect(html).toContain(strings.gameSellTitle);
    expect(html).toContain(strings.gameSellDisclaimer);
    expect(html).toContain(`>${strings.gameSellBasisRule}<`);
    expect(html).toContain(strings.gameSellReasonStarter);
    expect(html).toContain(`>${strings.gameSellFeatured}<`);
    expect(render(snapshot, { advice: { kind: 'ready', view } })).not.toContain(
      strings.gameSellTitle,
    );
  });

  it('shows the Settings hint when reading is off', () => {
    const html = render(null, { status: describeGameStatus({ kind: 'disabled' }) });
    expect(html).toContain(strings.gameStatusOff);
    expect(html).toContain(strings.gameStatusOffHint.replaceAll('"', '&quot;'));
  });
});
