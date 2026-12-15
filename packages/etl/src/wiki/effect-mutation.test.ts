import { describe, expect, it } from 'vitest';

import type { EffectLedger, LedgerToken } from './effect-ledger';
import { mutationCheck } from './effect-mutation';
import { auditItemEffects, type AuditedEffect } from './item-effects';

// Verbatim `description` fields of `Module:ItemData/data` (16.24): the heal and
// shield readers extended for shop schema v3 (D-177 phase 1).
const HEALS_AND_SHIELDS = {
  'Protoplasm Harness / Lifeline':
    "If you would take damage that would reduce you below {{as|30% of your '''maximum''' health}}, you first gain {{as|{{pplevel|100 to 300|extendtolevel=20}} '''bonus''' health}} for 5 seconds and {{tip|heal}} yourself for {{pplevel|100 to 400|extendtolevel=20|color=heal}} {{as|(+ 175% '''bonus''' armor)}} {{as|(+ 175% '''bonus''' magic resistance)}} over the same duration, during which you also gain 15% increased [[size]], {{as|10% '''bonus''' movement speed}}, and 25% {{tip|tenacity}}.",
  'Immortal Shieldbow / Lifeline':
    "If you would take damage that would reduce you below {{as|30% of your '''maximum''' health}}, you first gain a {{tip|shield}} that absorbs {{rd|400 to 700 for 11|400*0.8 to 700*0.8 for 11|levels=1;9 to 18|pp=true}} damage for 3 seconds.",
  'Maw of Malmortius / Lifeline':
    "If you would take {{as|magic damage}} that would reduce you below {{as|30% of your '''maximum''' health}}, you first gain a {{tip|shield}} that absorbs {{as|{{rd|200|150}}|magic damage}} {{as|(+ {{rd|150%|{{fd|112.5}}%}} '''bonus''' AD)}} {{as|magic damage}} for 3 seconds. Additionally, triggering this effect grants you {{as|10% omnivamp}} until the end of [[combat status|combat]].",
  "Sterak's Gage / Lifeline":
    "If you would take damage that would reduce you below {{as|30% of your '''maximum''' health}}, you first gain a {{tip|shield}} that absorbs damage equal to {{as|60% of '''bonus''' health}} which decays over {{fd|4.5}} seconds.",
  'Armored Advance / Noxian Endurance':
    "Taking {{as|physical damage}} from champions grants you a {{tip|shield}} that absorbs {{pp|100 to 200|color=pd}} {{as|(+ 8% '''bonus''' health)}} {{as|physical damage}} for 5 seconds.",
  'Locket of the Iron Solari / Devotion':
    "Grants you and allied champions within {{tip|cr|icononly=true}} 850 units a {{tip|shield}} for {{pp|290 to 360 for 11|1;9 to 18|type=target's level}} that decays over {{fd|2.5}} seconds.",
  'Cryptbloom / Life From Death':
    'Scoring a {{tip|takedown}} against an enemy champion while alive and within 3 seconds of damaging them summons a nova that radiates from the location of their death over {{fd|1.75}} seconds, {{tip|heal|healing}} you and allied champions hit for 100 {{as|(+ 20% AP)}}.',
  "Knight's Vow / Sacrifice":
    "While your ''Worthy'' ally is {{tt|tethered to you|1250 units, center to edge}} and you are above {{as|30% of your '''maximum''' health}}, redirect 14% of the {{tt|pre-mitigation|Damage calculated before the Worthy ally's modifiers}} {{as|physical|physical damage}} and {{as|magic|magic damage}} damage they take to you as the respective damage type. Additionally, you {{tip|heal}} for 12% of the {{tt|post-mitigation damage|Damage calculated after modifiers}} dealt by your ''Worthy'' ally to champions.",
  'Sundered Sky / Lightshield Strike':
    "Your next basic attack against a champion is empowered to {{tip|critical strike|critically strike}} for{{ft|{{as|{{critical damage|60|80}}|critical damage}} '''bonus''' damage|{{sti|{{as|80% '''total''' critical damage}}}}}}and {{tip|heal}} you for {{as|{{rd|90%|45%}} '''base''' AD}} {{as|(+ 4% of your '''missing''' health)}} (10 second cooldown per target). Excess healing beyond {{as|'''maximum''' health}} is converted to {{as|'''bonus''' health}} for 8 seconds.",
} as const;

const audit = (markup: string): AuditedEffect => {
  const [entry] = auditItemEffects([{ slot: 'pass', unique: true, markup }]);
  if (entry === undefined) throw new Error('no effect');
  return entry;
};

const verdicts = (entry: AuditedEffect, ledger: EffectLedger = entry.ledger) =>
  mutationCheck(entry.melee, ledger).map((f) => [f.token.raw, f.verdict]);

/** The ledger with token `index` replaced. */
const tampered = (
  ledger: EffectLedger,
  index: number,
  patch: Partial<LedgerToken>,
): EffectLedger => ({
  text: ledger.text,
  tokens: ledger.tokens.map((token, k) => (k === index ? { ...token, ...patch } : { ...token })),
});

describe('mutation check of the heal and shield claims', () => {
  it.each(Object.entries(HEALS_AND_SHIELDS))(
    '%s: every claim moves its own value only',
    (_, markup) => {
      const failed = verdicts(audit(markup)).filter(
        ([, verdict]) => verdict !== 'ok' && verdict !== 'skipped',
      );
      expect(failed).toEqual([]);
    },
  );

  it('checks a claimed heal ratio against the heal it moves', () => {
    const lifeline = audit(HEALS_AND_SHIELDS['Protoplasm Harness / Lifeline']);
    const ratio = mutationCheck(lifeline.melee, lifeline.ledger).find(
      (f) => f.token.raw === '175%',
    );
    expect(ratio?.verdict).toBe('ok');
    expect(ratio?.changed).toEqual(['magnitudes.selfHeal.ratios.bonusArmor']);
  });
});

describe('mutation check catches broken claims', () => {
  const lifeline = audit(HEALS_AND_SHIELDS['Protoplasm Harness / Lifeline']);
  const at = (raw: string): number => lifeline.ledger.tokens.findIndex((t) => t.raw === raw);

  it('flags a number claimed by a reader that does not use it (inert)', () => {
    const ledger = tampered(lifeline.ledger, at('15%'), { status: 'read', reader: 'buffs' });
    expect(verdicts(lifeline, ledger)).toContainEqual(['15%', 'inert']);
  });

  it('flags a number a reader uses without claiming it (unclaimed)', () => {
    const ledger = tampered(lifeline.ledger, at('⟦1⟧'), { status: 'unread' });
    expect(verdicts(lifeline, ledger)).toContainEqual(['⟦1⟧', 'unclaimed']);
  });

  it("flags a claimed number that moves another reader's value (leak)", () => {
    const ledger = tampered(lifeline.ledger, at('⟦1⟧'), { reader: 'buffs' });
    expect(verdicts(lifeline, ledger)).toContainEqual(['⟦1⟧', 'leak']);
  });
});
