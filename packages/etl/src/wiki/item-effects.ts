/**
 * One structured `ItemEffect` per wiki effect slot (`pass`, `pass2`, `act`...).
 * The markup is rendered twice, for a melee and a ranged holder; magnitudes
 * that differ between the two go into `ranged`.
 */

import type { EffectMagnitudes, ItemEffect } from '@draftorb/shared';

import { readMagnitudes } from './effect-magnitudes';
import { readConditions, readKinds } from './effect-traits';
import { renderMarkup, type WikiVars } from './wiki-markup';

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

export function parseItemEffects(raw: readonly RawEffect[]): ItemEffect[] {
  // Variables defined in one slot (`{{#vardefineecho}}`) are read by later ones.
  const vars: WikiVars = new Map();
  const effects = raw.map((effect): ItemEffect => {
    const melee = renderMarkup(effect.markup, 'melee', vars);
    const ranged = renderMarkup(effect.markup, 'ranged', vars);
    const magnitudes = readMagnitudes(melee);
    const override = rangedOverride(magnitudes, readMagnitudes(ranged));
    const kinds = readKinds(melee.text, magnitudes);
    const cooldown = cooldownOf(effect.cd, melee.text, vars);
    return {
      slot: effect.slot,
      ...(effect.name !== undefined ? { name: effect.name } : {}),
      unique: effect.unique,
      active: effect.slot.startsWith('act'),
      kinds,
      magnitudes,
      ...(override !== undefined ? { ranged: override } : {}),
      conditions: readConditions(melee.text, kinds),
      ...(cooldown !== undefined ? { cooldown } : {}),
      valued: Object.keys(magnitudes).length > 0,
    };
  });
  raw.forEach((effect, index) => {
    const gated = GATE.exec(effect.markup)?.[1];
    const source = effects[index];
    const target = effects.find((other, k) => k !== index && other.name === gated);
    if (gated === undefined || source === undefined || target === undefined) return;
    target.conditions = { ...source.conditions, ...target.conditions };
  });
  return effects;
}
