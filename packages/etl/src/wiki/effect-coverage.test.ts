import { describe, expect, it } from 'vitest';

import { coverageReport, familyOf } from './effect-coverage';
import { Ledger } from './effect-ledger';
import { auditItemEffects } from './item-effects';
import type { AuditedShopItem } from './item-shop';

/** The family of the unread token `raw` (its n-th occurrence) in a lower-cased text. */
const family = (text: string, raw: string, nth = 0, levelTables: boolean[] = []) => {
  const { tokens } = new Ledger(text, levelTables).finish();
  const token = tokens.filter((t) => t.raw === raw)[nth];
  if (token === undefined) throw new Error(`no ${raw}`);
  return familyOf(text, token);
};

describe('familyOf', () => {
  it('groups a number inside a ratio group by the whole group', () => {
    const text =
      'heal yourself for ⟦1⟧ (+ 175% bonus armor) (+ 175% bonus magic resistance) over 3s.';
    expect(family(text, '175%', 0)).toBe('ratio (+ N% bonus armor)');
    expect(family(text, '175%', 1)).toBe('ratio (+ N% bonus magic resistance)');
    expect(family('you gain 15% (+ 0.5% per 100 bonus mana) increased damage.', '100')).toBe(
      'ratio (+ N% per N bonus mana)',
    );
  });

  it('groups counts of times, stacks and charges', () => {
    expect(family('a stack for 6 seconds, stacking up to 5 times.', '5')).toBe('count: N times');
    expect(family('grants a charge every 8 seconds, up to 4 charges.', '4')).toBe(
      'count: N charges',
    );
  });

  it('groups a share of something by what it is a share of', () => {
    expect(
      family(
        'a shield that absorbs magic damage equal to 15% of maximum health until destroyed.',
        '15%',
      ),
    ).toBe('N% of maximum health');
    expect(family("deal damage equal to 8% of the target's current health, capped.", '8%')).toBe(
      "N% of the target's current health",
    );
  });

  it('groups "equal to N% X" by X', () => {
    expect(family('grants bonus attack damage equal to 2% maximum mana.', '2%')).toBe(
      'equal to N% maximum mana',
    );
  });

  it('groups any other number by the unit that follows it', () => {
    expect(
      family(
        'during which you also gain 15% increased size, 10% bonus movement speed, and 25% tenacity.',
        '25%',
      ),
    ).toBe('N% tenacity');
    expect(family('you first gain ⟦0⟧ bonus health for 5 seconds.', '⟦0⟧', 0, [true])).toBe(
      'N bonus health',
    );
  });

  it('names a number with no unit after it by the words before it', () => {
    expect(family('grant 5 bonus mana, increased to 10 if they are a champion.', '10')).toBe(
      'increased to N',
    );
    expect(family('reduces all incoming basic damage by 10% (excluding turrets).', '10%')).toBe(
      'incoming basic damage by N%',
    );
  });

  it('marks a table keyed by something other than a level', () => {
    expect(family('basic attacks deal ⟦0⟧ bonus physical damage.', '⟦0⟧', 0, [false])).toBe(
      '[non-level table] N bonus physical damage',
    );
  });
});

// Verbatim `description` fields of `Module:ItemData/data` (16.24).
const LIFELINE =
  "If you would take damage that would reduce you below {{as|30% of your '''maximum''' health}}, you first gain {{as|{{pplevel|100 to 300|extendtolevel=20}} '''bonus''' health}} for 5 seconds and {{tip|heal}} yourself for {{pplevel|100 to 400|extendtolevel=20|color=heal}} {{as|(+ 175% '''bonus''' armor)}} {{as|(+ 175% '''bonus''' magic resistance)}} over the same duration, during which you also gain 15% increased [[size]], {{as|10% '''bonus''' movement speed}}, and 25% {{tip|tenacity}}.";
const CURSE =
  'Enemy champions within {{tt|700 units|center to edge}} of you become cursed, causing them to receive {{as|12% increased magic damage|magic damage}} post-mitigation from all sources.';
const SPELL_SHIELD =
  'Grants a {{tip|spell shield}} that blocks the next hostile ability (40 second cooldown, timer restarts upon taking damage from champions).';
const SAFEGUARD =
  "Become ''Safeguarded'' to reduce incoming champion damage by 90%, lingering for {{fd|1.25}} seconds after taking damage from a champion (30 second cooldown, timer restarts upon taking damage from champions).";

const item = (
  id: number,
  kind: AuditedShopItem['kind'],
  markups: readonly string[],
): AuditedShopItem => ({
  id,
  name: `Item ${String(id)}`,
  kind,
  effects: auditItemEffects(
    markups.map((markup, k) => ({ slot: `pass${String(k)}`, unique: false, markup })),
  ),
});

describe('coverageReport', () => {
  const report = coverageReport([
    item(1, 'legendary', [LIFELINE, CURSE]),
    item(2, 'boots', [SPELL_SHIELD, SAFEGUARD]),
    item(3, 'component', [SAFEGUARD]),
  ]);

  // The spell shield has no number but a counter kind the engine values with a constant.
  // Lifeline's only number without a reader is its size grant: a size, so the effect is full.
  it('counts legendary and boots effects by coverage', () => {
    expect(report.counts).toEqual({
      total: 4,
      none: 2,
      noneWithUnread: 1,
      noneCounter: 1,
      partial: 0,
      partialAmount: 0,
      full: 2,
      unreadCounts: 0,
      unreadAmounts: report.tokens.unread,
    });
    expect(report.tokens.size).toBe(1);
  });

  it('ranks unread families by tokens, then lists their effects', () => {
    expect(report.families.reduce((sum, f) => sum + f.tokens, 0)).toBe(report.tokens.unread);
    // Only the safeguard's reduction is unread.
    expect(report.families).toEqual([
      {
        family: 'incoming champion damage by N%',
        tokens: 1,
        effects: 1,
        examples: ['Item 2 / pass1'],
      },
    ]);
  });

  it('runs the mutation check on every number and finds no broken claim', () => {
    const { verdicts, issues } = report.mutation;
    expect(issues).toEqual([]);
    expect(verdicts.ok).toBe(Object.values(report.tokens).reduce((sum, n) => sum + n, 0));
  });
});
