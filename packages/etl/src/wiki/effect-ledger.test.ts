import { describe, expect, it } from 'vitest';

import { coverageOf } from './effect-ledger';
import { auditItemEffects, parseItemEffects, type RawEffect } from './item-effects';

// Verbatim `description` fields of `Module:ItemData/data` (16.24).
const LIFELINE =
  "If you would take damage that would reduce you below {{as|30% of your '''maximum''' health}}, you first gain {{as|{{pplevel|100 to 300|extendtolevel=20}} '''bonus''' health}} for 5 seconds and {{tip|heal}} yourself for {{pplevel|100 to 400|extendtolevel=20|color=heal}} {{as|(+ 175% '''bonus''' armor)}} {{as|(+ 175% '''bonus''' magic resistance)}} over the same duration, during which you also gain 15% increased [[size]], {{as|10% '''bonus''' movement speed}}, and 25% {{tip|tenacity}}.";
const CURSE =
  'Enemy champions within {{tt|700 units|center to edge}} of you become cursed, causing them to receive {{as|12% increased magic damage|magic damage}} post-mitigation from all sources.';
const SPELL_SHIELD =
  'Grants a {{tip|spell shield}} that blocks the next hostile ability (40 second cooldown, timer restarts upon taking damage from champions).';
const MINION_GOLD =
  "Killing a [[minion]] grants an additional {{g|1}}, up to a '''maximum''' of {{g|100}}.";
const SAFEGUARD =
  "Become ''Safeguarded'' to reduce incoming champion damage by 90%, lingering for {{fd|1.25}} seconds after taking damage from a champion (30 second cooldown, timer restarts upon taking damage from champions).";
const FROST_FIELD =
  "After using an [[champion ability|ability]], your next basic attack within 10 seconds deals {{as|150% '''base''' AD}} {{as|'''bonus''' physical damage}} [[on-hit]] and creates a 300 radius frost field for 2 seconds. Enemies within the field are slowed by {{rd|25%|{{ap|25*0.5}}%}} ({{fd|1.5}} second cooldown, starts after using the empowered attack).";
const BEAM =
  "Call upon a 550-radius beam of light to strike upon the target location after {{fd|2.5}} seconds, granting {{tip|sight}} of the area for the duration. Allies within the area are {{tip|heal|healed}} for {{pp|150 to 350|type=target's level|color=heal}}, while enemy champions within take {{as|10% of target's '''maximum''' health}} as {{as|true damage}}. '''Can be used while [[death|dead]].'''";
const IMMOLATE =
  "Taking or dealing damage activates this passive for 3 seconds. Deal {{as|15 magic damage}} every second to enemies within {{tip|cr|icononly = true}} 325 (+ 100% '''bonus''' [[size]]) units, with the damage being increased to 150% against {{tip|minions}} and 200% against {{tip|monsters}}. This executes minions that would be killed by one more tick of damage.";
const GROWTH =
  "[[Basic attack]]s and [[Champion ability|basic ability]] casts generate 1 and 2 stacks of ''Anticipation'' for the rest of the round, respectively, stacking up to 40 times.";
const COMET =
  "{{tip|Immobilize|Immobilizing}} or {{tip|ground|grounding}} an enemy champion summons a comet above them that lands at their current location after 1 second, dealing {{as|{{pp|50 to 150}}|magic damage}} {{as|(+ 40% AP)}} {{as|(+ 4% of your '''maximum''' health)}} {{as|magic damage}} to enemies within the area (6 second cooldown per target per {{tip|cast instance}}).";
const OMNIVAMP =
  'Scoring a {{tip|takedown}} against an enemy champion grants you {{as|{{fd|0.6}}% omnivamp}}, stacking up to 10 times for a total of {{as|6%|omnivamp}}.';
const RAMP =
  'For each second in combat with enemy champions, deal 2% increased damage, stacking up to 3 times for a total of 6%.';
const SHRED_STACKS =
  "Dealing damage reduces the target's {{as|armor}} and {{as|magic resistance}} by 3 for 5 seconds, stacking up to 10 times for a total resistances reduction of 30.";
const EMINENCE =
  "Scoring a {{tip|takedown}} against an enemy champion within 3 seconds of damaging them generates a permanent stack and grants you {{as|{{rd|15|10}}|ad}} (+ {{rd|3|2}} per stack) {{as|'''bonus''' attack damage}} for 90 seconds.";
const GOLIATH =
  "Gain {{as|{{pp|key=%|0 to 30 for 11|0 to 10000|type='''maximum''' health}}|hp}} increased size.";
const BOARDING_PARTY =
  "Allied {{ui|Blue Siege Minion|link=Siege minion|siege minions}} and {{ui|Blue Super Minion|link=Super minion|super minions}} within {{tip|er|icononly=true}} {{tt|1050|Estimated}} units gain {{rd|70 to 130 for 11|70*0.5 to 130*0.5 for 11|levels=1;9 to 18|pp=true}} {{as|'''bonus''' armor}} and {{as|'''bonus''' magic resistance}}, as well as 10% increased size.";
const FOCUSED_WILL =
  "Dealing {{tip|ability damage}} or {{tip|pet damage}} from a non-innate {{tip|ability}} {{tip|cast instance}}, generates a stack of ''Focused Will'' for 6 seconds, stacking up to 4 times. For each stack, your {{tip|ability damage|ability}}, {{tip|proc damage|proc}} and {{tip|pet damage}} originating from your ability {{tip|cast instance|cast instances}} deals 3% increased damage, for a total increase of 12% at '''maximum''' stacks.";
// Look-alike phrasings: a threshold and a speed after an "of your ... movement speed" clause.
const GATE = "Grants ''Warmog's Heart'' if you have at least {{as|2000 '''bonus''' health}}.";
const SPEED =
  'Heal for 10% of your movement speed. Gain {{as|20% bonus movement speed}} for 2 seconds.';
const MANA_HEAL =
  'Restore {{as|mana}} equal to 10% of {{tt|pre-mitigation damage|Damage calculated before modifiers}} taken from champions, and {{tip|heal}} for {{pp|0 to 20|0 to 80 by 5|type=mana spent|label=healing|color=heal|formula=25% of mana spent, up to 20 healing}} per cast. Toggled abilities can only heal for up to 20 per second.';

const audit = (markup: string) => {
  const raw: RawEffect = { slot: 'pass', unique: false, markup };
  const [entry] = auditItemEffects([raw]);
  if (entry === undefined) throw new Error('no effect');
  return entry;
};
const statuses = (markup: string) =>
  audit(markup).ledger.tokens.map((token) => [token.raw, token.status]);

describe('effect ledger', () => {
  it('claims the numbers a reader stored and leaves the others unread', () => {
    // The size grant is the only number with no reader: a size, not a value.
    expect(statuses(LIFELINE)).toEqual([
      ['30%', 'read'],
      ['⟦0⟧', 'read'],
      ['5', 'read'],
      ['⟦1⟧', 'read'],
      ['175%', 'read'],
      ['175%', 'read'],
      ['15%', 'size'],
      ['10%', 'read'],
      ['25%', 'read'],
    ]);
  });

  it('names the reader that claimed a number', () => {
    const readers = audit(LIFELINE).ledger.tokens.map((token) => token.reader);
    expect(readers).toEqual([
      'healthBelow',
      'buffs',
      // A buff stores the duration it lasts.
      'buffs',
      'selfHeal',
      'selfHeal',
      'selfHeal',
      undefined,
      'moveSpeed',
      'buffs',
    ]);
  });

  it('classifies ranges, cooldowns, durations and gold as not a value', () => {
    expect(statuses(CURSE)).toEqual([
      ['700', 'range'],
      ['12%', 'read'],
    ]);
    expect(statuses(SPELL_SHIELD)).toEqual([['40', 'cooldown']]);
    expect(statuses(FROST_FIELD)).toEqual([
      ['10', 'duration'],
      ['150%', 'read'],
      ['300', 'range'],
      ['2', 'duration'],
      ['25%', 'read'],
      ['1.5', 'cooldown'],
    ]);
    // A size ratio between the number and its unit: still a range; the ratio is a size.
    expect(statuses(IMMOLATE)).toEqual([
      ['3', 'duration'],
      ['15', 'read'],
      ['325', 'range'],
      ['100%', 'size'],
      ['150%', 'unread'],
      ['200%', 'unread'],
    ]);
    expect(statuses(BEAM)).toEqual([
      ['550', 'range'],
      ['2.5', 'duration'],
      ['⟦0⟧', 'read'],
      ['10%', 'read'],
    ]);
    expect(statuses(MINION_GOLD)).toEqual([
      ['1', 'gold'],
      ['100', 'gold'],
    ]);
    expect(statuses(SAFEGUARD)).toEqual([
      ['90%', 'unread'],
      ['1.25', 'duration'],
      ['30', 'cooldown'],
    ]);
  });

  it('classifies a size grant by its phrasing, never a look-alike amount', () => {
    // "N increased size" and "N bonus size": the champion's size, not a value.
    expect(statuses(GOLIATH)).toEqual([['⟦0⟧%', 'size']]);
    // Same sentence: the armor grant after "bonus" stays an amount.
    expect(statuses(BOARDING_PARTY)).toEqual([
      ['1050', 'range'],
      ['⟦0⟧', 'unread'],
      ['10%', 'size'],
    ]);
    // "N% increased damage" is an amount.
    expect(statuses(FOCUSED_WILL)).toEqual([
      ['6', 'duration'],
      ['4', 'unread'],
      ['3%', 'unread'],
      ['12%', 'unread'],
    ]);
  });

  it('leaves counts unread: they are not one of the five non-value kinds', () => {
    expect(statuses(GROWTH)).toEqual([
      ['1', 'unread'],
      ['2', 'unread'],
      ['40', 'unread'],
    ]);
  });

  it('derives no, partial and full coverage from the value and the unread numbers', () => {
    const coverage = (markup: string) => {
      const { effect, ledger } = audit(markup);
      return coverageOf(effect.valued, ledger);
    };
    expect(coverage(LIFELINE)).toBe('full');
    expect(coverage(FOCUSED_WILL)).toBe('none');
    expect(coverage(CURSE)).toBe('full');
    expect(coverage(SPELL_SHIELD)).toBe('none');
    expect(coverage(SAFEGUARD)).toBe('none');
  });

  it('claims damage ratios it adds and leaves the ones it drops', () => {
    expect(statuses(COMET)).toEqual([
      ['1', 'duration'],
      ['⟦0⟧', 'read'],
      ['40%', 'read'],
      ['4%', 'read'],
      ['6', 'cooldown'],
    ]);
    // A ratio on an unknown quantity ("per stack") is dropped and stays unread.
    expect(statuses(EMINENCE)).toEqual([
      ['3', 'duration'],
      ['15', 'read'],
      ['3', 'unread'],
      ['90', 'read'],
    ]);
  });

  it('marks the per-stack value and the count a stored total restates', () => {
    const tokens = audit(OMNIVAMP).ledger.tokens.map((t) => [t.raw, t.restated === true]);
    expect(tokens).toEqual([
      ['0.6%', true],
      ['10', true],
      ['6%', false],
    ]);
  });

  it('claims a stacked total with its per-stack value and stack count', () => {
    expect(statuses(OMNIVAMP)).toEqual([
      ['0.6%', 'read'],
      ['10', 'read'],
      ['6%', 'read'],
    ]);
    expect(statuses(RAMP)).toEqual([
      ['2%', 'read'],
      ['3', 'read'],
      ['6%', 'read'],
    ]);
  });

  it('leaves a stacked value unread when no reader stores it', () => {
    expect(statuses(SHRED_STACKS)).toEqual([
      ['3', 'unread'],
      ['5', 'duration'],
      ['10', 'unread'],
      ['30', 'unread'],
    ]);
  });

  it('claims a stat threshold and a movement speed found after a removed clause', () => {
    expect(statuses(GATE).map(([, status]) => status)).toEqual(['read']);
    expect(statuses(SPEED)).toEqual([
      ['10%', 'unread'],
      ['20%', 'read'],
      ['2', 'duration'],
    ]);
  });

  it('marks a table token keyed by something other than a level', () => {
    const tables = (markup: string) =>
      audit(markup)
        .ledger.tokens.filter((token) => token.raw.startsWith('⟦'))
        .map((token) => token.table);
    expect(tables(LIFELINE)).toEqual(['level', 'level']);
    expect(tables(MANA_HEAL)).toEqual(['other']);
  });

  it('does not change the parsed effects', () => {
    const raw: RawEffect[] = [LIFELINE, CURSE, SAFEGUARD].map((markup, k) => ({
      slot: `pass${String(k)}`,
      unique: false,
      markup,
    }));
    expect(auditItemEffects(raw).map((entry) => entry.effect)).toEqual(parseItemEffects(raw));
  });
});
