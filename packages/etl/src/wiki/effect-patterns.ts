/**
 * Sentence-level patterns shared by the effect kind, condition and magnitude
 * readers. They run on rendered, lower-cased text (see `wiki-markup.ts`),
 * where a progression table is a `⟦n⟧` token.
 *
 * Every pattern is about how the text is written ("grants you and allied
 * champions ... a shield"), never about which item it is.
 */

/** A plain number or a progression-table token. */
export const NUM = String.raw`(\d+(?:\.\d+)?|⟦\d+⟧)`;

/** Lower-cased sentences of a rendered text. */
export function sentencesOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(/(?<=[.!?])\s+(?=[a-z(⟦\d])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence !== '');
}

/** Offset of each sentence in `sentences.join(' ')`. */
export function sentenceOffsets(sentences: readonly string[]): number[] {
  let at = 0;
  return sentences.map((sentence) => {
    const offset = at;
    at += sentence.length + 1;
    return offset;
  });
}

const ALLY_TRIGGER =
  /^(?:(?:heal|shield|buff)\w*,? (?:or )?)+(?:an |the )?(?:allied champions?|allies|ally)\b(?: \([^)]*\))?/;

export interface AllyTrigger {
  /** The sentence starts with "Healing or shielding an allied champion ...". */
  readonly trigger: boolean;
  /** The ally is one of several alternative triggers ("..., damaging abilities, and ..."). */
  readonly alternative: boolean;
  /** The sentence without its trigger clause. */
  readonly rest: string;
}

/**
 * A sentence opened by a gerund about allies ("Healing or shielding allied
 * champions enhances you and them") describes what triggers the effect, not
 * what the item does to the ally.
 */
export function allyTrigger(sentence: string): AllyTrigger {
  const match = ALLY_TRIGGER.exec(sentence);
  if (match === null) return { trigger: false, alternative: false, rest: sentence };
  const rest = sentence.slice(match[0].length);
  return { trigger: true, alternative: /^,\s*(?:and\s+)?\w+ing\b/.test(rest), rest };
}

const ALLY_GROUP = String.raw`(?:you and )?(?:all |nearby |the target )?(?:allied champions?|allies)`;

const ALLY_PROTECT = [
  // "Grants you and allied champions within 850 units a shield"
  new RegExp(String.raw`\b(?:grants?|gives?|granting)\b ${ALLY_GROUP}\b[^.]*?\b(?:shield|heal)`),
  // "healing you and allied champions hit for 100"
  new RegExp(String.raw`\b(?:heal|shield)(?:s|ing|ed)? ${ALLY_GROUP}\b`),
  // "Allies within the area are healed for ..."
  /\b(?:allied champions?|allies)\b[^.]{0,40}?\bare (?:healed|shielded)\b/,
];

/** The sentence shields, heals or protects an allied champion. */
export function protectsAlly(sentence: string): boolean {
  const { trigger, rest } = allyTrigger(sentence);
  if (ALLY_PROTECT.some((re) => re.test(rest))) return true;
  // After "Healing or shielding an allied champion": "... to heal them",
  // "... granting them 30% of the heal".
  if (trigger && /\b(?:heal|shield)s? them\b|\bgranting them\b[^.]*\b(?:heal|shield)/.test(rest)) {
    return true;
  }
  // "redirect 14% of the damage they take to you" about an ally.
  if (
    /\bally\b|\ballied\b/.test(sentence) &&
    /\bredirect\w*\b[^.]{0,100}?\bdamage (?:they|allies) takes?\b/.test(sentence)
  ) {
    return true;
  }
  // "... the target allied champion and heal the target for ..."
  return (
    /\btarget allied champion\b/.test(sentence) && /\b(?:heal|shield)s? the target\b/.test(sentence)
  );
}

const BUFF_STATS = String.raw`(?:movement speed|attack speed|ability power|ability haste|attack damage|armor|magic resistance|tenacity)`;

/** Allies gain stats, speed or haste. */
export function buffsAlly(sentence: string): boolean {
  const { trigger, rest } = allyTrigger(sentence);
  if (/\b(?:allied champions?|allies)\b(?: within [^,.]*?)? (?:also )?gains?\b/.test(rest)) {
    return true;
  }
  if (new RegExp(String.raw`\bgrants? ${ALLY_GROUP}\b[^.]*?\b${BUFF_STATS}\b`).test(rest)) {
    return true;
  }
  return trigger && /\b(?:grants?|enhances?) you and them\b/.test(rest);
}

/** I gain a damage shield (a spell shield is not one). */
export function shieldsSelf(sentence: string): boolean {
  return /\b(?:grants? you|you (?:first )?gain|gain|grants? you and [^.]*?) a shield\b|\binto a shield\b/.test(
    sentence,
  );
}

/** I am healed or regenerate. */
export function healsSelf(sentence: string): boolean {
  return /\bheal(?:s|ing)? (?:you|yourself)\b|\byou heal\b|\bheal for\b|(?:^|[,;] |\band |\bthen )heal\b(?! (?:the target|them|allies|allied))|\bregenerate\b|\bgain (?:bonus )?health regeneration\b/.test(
    sentence,
  );
}

/** A reference to an allied champion that the effect depends on. */
export function needsAlly(sentence: string): boolean {
  const { trigger, alternative } = allyTrigger(sentence);
  if (trigger) return !alternative;
  return /\b(?:allied champions?|allies|(?:your|an|the|target|nearby) (?:worthy )?ally|ally's)\b|\btether/.test(
    sentence,
  );
}
