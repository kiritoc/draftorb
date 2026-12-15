/**
 * One structured `ItemEffect` per wiki effect slot (`pass`, `pass2`, `act`...).
 * The markup is rendered twice, for a melee and a ranged holder; magnitudes
 * that differ between the two go into `ranged`.
 */

import type { EffectMagnitudes, ItemEffect } from '@draftorb/shared';

import { familyOf, isCount } from './effect-family';
import { Ledger, type EffectLedger } from './effect-ledger';
import { readMagnitudes } from './effect-magnitudes';
import { sentencesOf } from './effect-patterns';
import { readConditions, readKinds } from './effect-traits';
import { renderMarkup, type Rendered, type WikiVars } from './wiki-markup';

export interface RawEffect {
  readonly slot: string;
  readonly name?: string;
  readonly unique: boolean;
  /** `description`, then `description2` when present. */
  readonly markup: string;
  readonly cd?: string | number;
}

function rangedOverride(
  melee: EffectMagnitudes,
  ranged: EffectMagnitudes,
): EffectMagnitudes | undefined {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(ranged)) {
    if (JSON.stringify(value) !== JSON.stringify(melee[key as keyof EffectMagnitudes]))
      out[key] = value;
  }
  return Object.keys(out).length > 0 ? (out as EffectMagnitudes) : undefined;
}

/** `cd` field (melee value when it differs), else "(40 second cooldown" in the text. */
function cooldownOf(cd: RawEffect['cd'], text: string, vars: WikiVars): number | undefined {
  if (typeof cd === 'number') return cd;
  if (typeof cd === 'string') {
    const value = /^(\d+(?:\.\d+)?)(?: seconds?)?$/.exec(renderMarkup(cd, 'melee', vars).text);
    return value === null ? undefined : Number(value[1]);
  }
  // A per-target cooldown does not bound how often the effect works overall.
  const stated = /\((\d+(?:\.\d+)?) second cooldown\b(?! per target)/i.exec(text);
  return stated === null ? undefined : Number(stated[1]);
}

/** "Grants ''Warmog's Heart'' if ...": the gate's conditions apply to the named effect. */
const GATE = /^\s*grants? ''(.+?)''\s+(?:if|while|when|once)\b/i;

export interface AuditedEffect {
  readonly effect: ItemEffect;
  /** What happened to each number of the melee text (`effect-ledger.ts`). */
  readonly ledger: EffectLedger;
  /** The rendered melee text the ledger was built on, with its tables. */
  readonly melee: Rendered;
}

/** The structured effects with the ledger of their numbers. */
export function auditItemEffects(raw: readonly RawEffect[]): AuditedEffect[] {
  // Variables defined in one slot (`{{#vardefineecho}}`) are read by later ones.
  const vars: WikiVars = new Map();
  const audited = raw.map((effect): AuditedEffect => {
    const melee = renderMarkup(effect.markup, 'melee', vars);
    const ranged = renderMarkup(effect.markup, 'ranged', vars);
    // The readers' offsets refer to the joined lower-cased sentences.
    const ledger = new Ledger(
      sentencesOf(melee.text).join(' '),
      melee.tables.map((table) => table !== undefined),
    );
    const magnitudes = readMagnitudes(melee, ledger);
    const override = rangedOverride(magnitudes, readMagnitudes(ranged));
    const kinds = readKinds(melee.text, magnitudes);
    const cooldown = cooldownOf(effect.cd, melee.text, vars);
    const conditions = readConditions(
      melee.text,
      kinds,
      ledger.text === melee.text.toLowerCase() ? ledger : undefined,
    );
    const finished = ledger.finish();
    const unread = finished.tokens
      .filter((token) => token.status === 'unread')
      .map((token) => ({
        token: token.raw,
        family: familyOf(finished.text, token),
        kind: isCount(finished.text, token) ? ('count' as const) : ('amount' as const),
      }));
    return {
      effect: {
        slot: effect.slot,
        ...(effect.name !== undefined ? { name: effect.name } : {}),
        unique: effect.unique,
        active: effect.slot.startsWith('act'),
        kinds,
        magnitudes,
        ...(override !== undefined ? { ranged: override } : {}),
        conditions,
        ...(cooldown !== undefined ? { cooldown } : {}),
        valued: Object.keys(magnitudes).length > 0,
        unread,
      },
      ledger: finished,
      melee,
    };
  });
  const effects = audited.map((entry) => entry.effect);
  raw.forEach((effect, index) => {
    const gated = GATE.exec(effect.markup)?.[1];
    const source = effects[index];
    const target = effects.find((other, k) => k !== index && other.name === gated);
    if (gated === undefined || source === undefined || target === undefined) return;
    target.conditions = { ...source.conditions, ...target.conditions };
  });
  return audited;
}

export function parseItemEffects(raw: readonly RawEffect[]): ItemEffect[] {
  return auditItemEffects(raw).map((entry) => entry.effect);
}
