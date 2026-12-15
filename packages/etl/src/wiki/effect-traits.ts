/**
 * What an item effect does (`kinds`) and when it works (`conditions`), read
 * from its rendered text. Each rule is a general phrasing of the wiki; a
 * condition is set only when the text states it.
 */

import {
  ITEM_EFFECT_KINDS,
  type EffectConditions,
  type EffectMagnitudes,
  type ItemEffectKind,
} from '@draftorb/shared';

import type { Ledger } from './effect-ledger';
import {
  NUM,
  buffsAlly,
  healsSelf,
  needsAlly,
  protectsAlly,
  sentencesOf,
  shieldsSelf,
} from './effect-patterns';

const DAMAGE_TYPE = /\b(?:bonus |total )?(?:physical|magic|true) damage\b/g;
const NON_CHAMPION_TARGET =
  /^\s*(?:on-hit\s*)?(?:against|to) (?:minions|monsters|wards|turrets?|structures|non-champions)\b/;
/** A target list naming only turrets, structures, monsters, minions or wards. */
const NON_CHAMPION_ONLY =
  /^(?:an? )?(?:(?:epic |large )?monsters?|turrets?|structures?|minions?|wards?)(?:,? (?:or |and )?(?:an? )?(?:(?:epic |large )?monsters?|turrets?|structures?|minions?|wards?))*\b(?![^,.;]*\bchampions?\b)/;

/**
 * The sentence deals typed damage to enemies: a damage phrase introduced by
 * a deal verb ("deals", "dealing" after the start), an enemy taking damage, or
 * a "bonus ... damage" proc, and not only against minions or wards.
 */
export function dealsDamage(sentence: string): boolean {
  if (/^against (?:minions|monsters)\b/.test(sentence)) return false;
  for (const match of sentence.matchAll(DAMAGE_TYPE)) {
    const at = match.index;
    if (NON_CHAMPION_TARGET.test(sentence.slice(at + match[0].length))) continue;
    const before = sentence.slice(0, at);
    // "your next basic attack against a turret or epic monster ... to deal":
    // the last target named before the damage is not a champion (B-194).
    const target = /\bagainst ([^,.;]*)$/.exec(before)?.[1];
    if (target !== undefined && NON_CHAMPION_ONLY.test(target)) continue;
    // A leading "Dealing magic damage to ..." is the trigger, not a proc.
    const verbs = [...before.matchAll(/\b(?:deals?|dealt|dealing)\b/g)].filter(
      (verb) => !(verb.index === 0 && verb[0] === 'dealing'),
    );
    if (verbs.length > 0 || match[0].startsWith('bonus ')) return true;
    if (/\bcausing (?:them|enemies) to take\b|\benem(?:y|ies)\b[^.]{0,40}\btake\b/.test(before)) {
      return true;
    }
  }
  return false;
}

const STAT_WORDS = String.raw`(?:ability power|attack damage|health|mana|armor|magic resistance|ability haste|ultimate haste|heal and shield power|adaptive force|attack speed|lethality|omnivamp|critical strike chance|slow resist|tenacity)`;
// "cannot gain mana" is a condition; "health regeneration" is not health; a
// gap mentioning a shield, heal or damage belongs to another clause.
const GRANTS_STAT = new RegExp(
  String.raw`(?<!cannot )\b(?:gain|gains|grants?|granting|increase your)\b((?:(?!shield|heal|damage)[^.]){0,25}?)\b(?:bonus )?${STAT_WORDS}\b(?! regeneration)`,
);

/** I gain stats (allied minions gaining armor is not me). */
function grantsStats(sentence: string): boolean {
  return GRANTS_STAT.test(sentence) && !/\bminions\b[^.]*\bgain\b/.test(sentence);
}

const KIND_TESTS: Readonly<Record<ItemEffectKind, (sentence: string) => boolean>> = {
  antiHeal: (s) => /\b(?:inflicts?|appl(?:y|ies))\b[^.]{0,40}\bgrievous wounds\b/.test(s),
  antiShield: (s) => /\b(?:reduc\w*|break\w*|destroy\w*)\b[^.]{0,30}\bshields?\b(?! power)/.test(s),
  armorShred: (s) =>
    /\barmor reduction\b|\breduc\w* (?:their|the target's|its|enemies'?) (?:bonus )?armor\b/.test(
      s,
    ),
  magicShred: (s) =>
    /\bmagic resistance reduction\b|\breduc\w* (?:their|the target's|its|enemies'?) (?:bonus )?magic resistance\b/.test(
      s,
    ),
  damageAmp: (s) =>
    /(?:\d|⟧)%\s*(?:\([^)]*\)\s*)?increased (?:[a-z-]+ (?:and [a-z-]+ )?)?damage\b|\bincreas\w* (?:the |your )?damage (?:they take|dealt)\b/.test(
      s,
    ),
  allyProtect: protectsAlly,
  allyBuff: buffsAlly,
  damageReduction: (s) =>
    /\breduc\w* (?:all )?(?:incoming )?[^.]{0,60}?damage (?:received|taken)\b|\breduces? (?:all )?incoming\b|\bdamage (?:received|taken|you take) (?:is )?reduced\b|\btake \S+ (?:less|reduced) damage\b/.test(
      s,
    ),
  spellShield: (s) => /\bspell shield\b/.test(s),
  selfShield: shieldsSelf,
  selfHeal: healsSelf,
  bonusDamage: dealsDamage,
  crowdControl: (s) =>
    /\bslow(?:s|ing)? (?:them|the target|it|(?:all |nearby )?enem(?:y|ies))\b|\b(?:are|is) slowed\b|\b(?:stuns?|stunning|roots?|rooting|knock(?:s|ing)? (?:up|back|aside))\b/.test(
      s,
    ),
  mobility: (s) =>
    new RegExp(
      String.raw`${NUM}%? (?:bonus )?(?:total )?movement speed\b|\bdash\b|\bghost(?:ed|ing)\b`,
    ).test(s.replace(/\bof your (?:total )?movement speed\b/g, '')),
  stats: grantsStats,
  mana: (s) => /\brestor\w*\b[^.]{0,30}?\bmana\b|\bgrant\w*\s+\S+\s+(?:bonus )?mana\b/.test(s),
  survival: (s) =>
    /\b(?:stasis|untargetable|invulnerable|resurrection|removes? all crowd control)\b/.test(s),
};

/** Effect kinds, in the schema's order; magnitudes read elsewhere add theirs. */
export function readKinds(text: string, magnitudes: EffectMagnitudes): ItemEffectKind[] {
  const sentences = sentencesOf(text);
  const found = new Set<ItemEffectKind>(
    ITEM_EFFECT_KINDS.filter((kind) => sentences.some((s) => KIND_TESTS[kind](s))),
  );
  if (magnitudes.stats !== undefined || magnitudes.bonusHealthFromItems !== undefined) {
    found.add('stats');
  }
  if (magnitudes.moveSpeed !== undefined) found.add('mobility');
  if (magnitudes.regenMaxHealthPerSecond !== undefined) found.add('selfHeal');
  return ITEM_EFFECT_KINDS.filter((kind) => found.has(kind));
}

const MIN_STAT: readonly (readonly [
  RegExp,
  NonNullable<EffectConditions['minStat']>[number]['stat'],
])[] = [
  [/^bonus health$/, 'bonusHealth'],
  [/^(?:total )?(?:ability power|ap)$/, 'ap'],
  [/^(?:total |bonus )?(?:attack damage|ad)$/, 'ad'],
  [/^(?:total |bonus )?armor$/, 'armor'],
  [/^(?:total |bonus )?magic resistance$/, 'mr'],
  [/^(?:total |bonus |maximum )?mana$/, 'mana'],
  [/^ability haste$/, 'abilityHaste'],
];

function minStats(text: string, ledger: Ledger | undefined): EffectConditions['minStat'] {
  const out: NonNullable<EffectConditions['minStat']> = [];
  const re =
    /\b(?:if|while|once) you have at least (\d+(?:\.\d+)?) ((?:bonus |total |maximum )?(?:health|ability power|ap|attack damage|ad|armor|magic resistance|mana|ability haste))\b/dg;
  for (const match of text.matchAll(re)) {
    const stat = MIN_STAT.find(([pattern]) => pattern.test(match[2] ?? ''))?.[1];
    if (stat !== undefined) {
      out.push({ stat, value: Number(match[1]) });
      ledger?.claimGroup(0, match, 1, 'minStat');
    }
  }
  return out.length > 0 ? out : undefined;
}

/**
 * Conditions stated by the text; absent keys mean the text does not say.
 * A ledger on the lower-cased text records the thresholds read.
 */
export function readConditions(
  text: string,
  kinds: readonly ItemEffectKind[],
  ledger?: Ledger,
): EffectConditions {
  const lower = text.toLowerCase();
  const sentences = sentencesOf(text);
  const conditions: EffectConditions = {};
  const minStat = minStats(lower, ledger);
  if (minStat !== undefined) conditions.minStat = minStat;
  const below = new RegExp(String.raw`\bbelow ${NUM}% of your (?:maximum )?health\b`, 'd').exec(
    lower,
  );
  // A text with both an "above" and a "below" branch has no single threshold.
  if (
    below?.[1] !== undefined &&
    /^\d/.test(below[1]) &&
    !/\babove \S+% of your (?:maximum )?health\b/.test(lower)
  ) {
    conditions.healthBelow = Number(below[1]) / 100;
    ledger?.claimGroup(0, below, 1, 'healthBelow');
  }
  if (kinds.includes('allyProtect') || kinds.includes('allyBuff') || sentences.some(needsAlly)) {
    conditions.requiresAlly = true;
  }
  if (
    /\byou and (?:all )?(?:nearby )?(?:allied champions|allies)\b|\b(?:nearby|all) (?:allied champions|allies)\b|\b(?:allied champions|allies) (?:within|hit|in the)\b/.test(
      lower,
    )
  ) {
    conditions.area = true;
  }
  if (
    /\bstack(?:s|ing|ed)?\b|\bcharges?\b|\bpermanent(?:ly)? (?:gain|grant|bonus|stack)|\bgrants? you permanent\b|\bfor each second\b|\bevery minute\b|\bramps?\b/.test(
      lower,
    )
  ) {
    conditions.stacks = true;
  }
  if (
    /\bout[- ]of[- ]combat\b|\bhas not been taken\b|\bafter not taking\b|\bnot (?:having )?(?:taken|dealt) damage\b/.test(
      lower,
    )
  ) {
    conditions.outOfCombat = true;
  }
  if (
    /\b(?:after|upon) (?:using|casting) (?:an? |your )?(?:\w+ )?abilit|\bupon casting\b|\bafter casting your\b|\bdealing (?:[\w-]+ )?(?:ability|pet) damage\b|\bwith (?:a |an |your )?(?:non-innate )?(?:champion )?(?:ultimate )?abilit(?:y|ies)\b|\binstance of ability damage\b/.test(
      lower,
    )
  ) {
    conditions.onAbility = true;
  }
  if (
    /\btakedown\b|\bkill(?:ing|s)? (?:a |an )?(?:enemy )?champion\b|\b(?:each|a|per) champion kill\b|\benemy champion dies\b/.test(
      lower,
    )
  ) {
    conditions.onTakedown = true;
  }
  const taken = lower.replace(/\bnot taking\b|\brestarts upon taking\b/g, '');
  if (
    /\btaking (?:\w+ )?damage\b|\btaking or dealing damage\b|\bwhen struck\b|\bupon taking\b|\bwould take\b|\bdamage taken from\b/.test(
      taken,
    )
  ) {
    conditions.onDamageTaken = true;
  }
  return conditions;
}
