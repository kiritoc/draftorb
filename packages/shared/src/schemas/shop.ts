/**
 * @draftorb/shared — Item shop catalog and champion profiles (D-177).
 *
 * `item-shop.json` lists every item the ranked Summoner's Rift shop sells,
 * bought or not, so the item model can score an item added by the latest
 * patch. Each wiki effect (passive or active) is kept as a structured record:
 * what it does (`kinds`), the magnitudes the parser could read, and the
 * conditions under which it works. An effect with no readable magnitude is
 * `valued: false`: the model gives it no value and the UI says so.
 *
 * `schemaVersion` 2 replaced the flat `traits`/`effects`/`unmodeled` fields
 * of the first file; a version-1 file no longer parses, so a release that
 * ships one keeps the previous item advice.
 */

import { z } from 'zod';

export const ITEM_STAT_KEYS = [
  'ad',
  'ap',
  'hp',
  'armor',
  'mr',
  'abilityHaste',
  'lethality',
  'armorPenPct',
  'magicPenFlat',
  'magicPenPct',
  'attackSpeed',
  'crit',
  'critDamage',
  'mana',
  'moveSpeedFlat',
  'moveSpeedPct',
  'healShieldPower',
  'lifeSteal',
  'omnivamp',
  'tenacity',
  /** Percent of base health regeneration (wiki `hp5`). */
  'hpRegenPct',
  /** Percent of base mana regeneration (wiki `mp5`). */
  'manaRegenPct',
  /** Flat health regeneration per 5 s (wiki `hp5flat`). */
  'hpRegenFlat',
  'ultimateHaste',
  'slowResist',
] as const;
export type ItemStatKey = (typeof ITEM_STAT_KEYS)[number];

const statsSchema = z.partialRecord(z.enum(ITEM_STAT_KEYS), z.number());

/** What an effect does, read from its text (several per effect allowed). */
export const ITEM_EFFECT_KINDS = [
  /** Applies Grievous Wounds. */
  'antiHeal',
  /** Reduces or breaks enemy shields. */
  'antiShield',
  /** Reduces enemy armor. */
  'armorShred',
  /** Reduces enemy magic resistance. */
  'magicShred',
  /** Enemies take more damage (from me or from the team). */
  'damageAmp',
  /** Shields, heals or protects an allied champion. */
  'allyProtect',
  /** Grants allies stats, speed or haste. */
  'allyBuff',
  /** Reduces damage I take. */
  'damageReduction',
  /** Blocks the next ability. */
  'spellShield',
  /** Shields me. */
  'selfShield',
  /** Heals me (not life steal from stats). */
  'selfHeal',
  /** Deals extra damage (on-hit, on ability, proc, aura, active). */
  'bonusDamage',
  /** Slows or immobilises enemies. */
  'crowdControl',
  /** Grants me movement speed. */
  'mobility',
  /** Grants me stats (`magnitudes.stats`). */
  'stats',
  /** Restores or grants mana. */
  'mana',
  /** Makes me untargetable, invulnerable or removes crowd control. */
  'survival',
] as const;
export type ItemEffectKind = (typeof ITEM_EFFECT_KINDS)[number];

/** A value that grows with a level: `min` at level 1, `max` at level 18. */
export const scaledSchema = z
  .object({
    min: z.number(),
    max: z.number(),
    /** Whose level: mine, the target's, or none (constant). */
    by: z.enum(['level', 'targetLevel', 'none']),
  })
  .strict();
export type Scaled = z.infer<typeof scaledSchema>;

export const effectMagnitudesSchema = z
  .object({
    /** Shield on an ally (or allies, see `area`). */
    allyShield: scaledSchema.optional(),
    /** Heal on an ally (or allies, see `area`). */
    allyHeal: scaledSchema.optional(),
    selfShield: scaledSchema.optional(),
    selfHeal: scaledSchema.optional(),
    /** Fraction of damage I take that is removed (0.1 = 10 %). */
    damageReduction: z.number().optional(),
    /** Fraction of extra damage enemies take; `school` says from which damage. */
    damageTaken: z
      .object({
        value: z.number(),
        school: z.enum(['magic', 'physical', 'all']),
        /** From the whole team (aura, mark) or only from me. */
        team: z.boolean(),
      })
      .strict()
      .optional(),
    /** Fraction of enemy armor / magic resistance removed. */
    armorShred: z.number().optional(),
    magicShred: z.number().optional(),
    /** Flat magic resistance removed. */
    magicShredFlat: z.number().optional(),
    /** Grievous Wounds strength as a fraction (0.4 = 40 % reduced healing). */
    antiHeal: z.number().optional(),
    /** Extra flat damage per proc, with its main ratios. */
    damage: z
      .object({
        flat: scaledSchema,
        apRatio: z.number(),
        adRatio: z.number(),
        /** Ratio of the target's maximum health. */
        targetMaxHealthRatio: z.number(),
        /** Ratio of my maximum (or bonus) health. */
        healthRatio: z.number(),
      })
      .strict()
      .optional(),
    /** Fraction of my bonus health from items added again (Warmog-like). */
    bonusHealthFromItems: z.number().optional(),
    /** Fraction of maximum health regenerated per second while active. */
    regenMaxHealthPerSecond: z.number().optional(),
    /** Movement speed as a fraction (0.2 = 20 %). */
    moveSpeed: z.number().optional(),
    /** Slow as a fraction. */
    slow: z.number().optional(),
    /** Stats granted by the effect itself (passive stats). */
    stats: statsSchema.optional(),
  })
  .strict();
export type EffectMagnitudes = z.infer<typeof effectMagnitudesSchema>;

export const effectConditionsSchema = z
  .object({
    /** Minimum total of a stat I must own for the effect to work. */
    minStat: z
      .array(
        z
          .object({
            stat: z.enum(['bonusHealth', 'ap', 'ad', 'armor', 'mr', 'mana', 'abilityHaste']),
            value: z.number(),
          })
          .strict(),
      )
      .optional(),
    /** Works only when my health is below this fraction. */
    healthBelow: z.number().optional(),
    /** Needs an allied champion (target, tether or nearby). */
    requiresAlly: z.boolean().optional(),
    /** Affects several allies (aura or area), not one target. */
    area: z.boolean().optional(),
    /** Builds up with stacks or time before reaching its value. */
    stacks: z.boolean().optional(),
    outOfCombat: z.boolean().optional(),
    /** Triggered by casting an ability or the ultimate. */
    onAbility: z.boolean().optional(),
    onTakedown: z.boolean().optional(),
    onDamageTaken: z.boolean().optional(),
  })
  .strict();
export type EffectConditions = z.infer<typeof effectConditionsSchema>;

export const itemEffectSchema = z
  .object({
    /** Wiki effect slot (`pass`, `pass2`, `act`, ...). */
    slot: z.string().min(1),
    name: z.string().optional(),
    unique: z.boolean(),
    active: z.boolean(),
    kinds: z.array(z.enum(ITEM_EFFECT_KINDS)),
    magnitudes: effectMagnitudesSchema,
    /** Values that differ for ranged holders (the base values are melee). */
    ranged: effectMagnitudesSchema.optional(),
    conditions: effectConditionsSchema,
    /** Cooldown in seconds (the melee value when it differs). */
    cooldown: z.number().optional(),
    /** At least one magnitude was read: the model can put a value on it. */
    valued: z.boolean(),
  })
  .strict();
export type ItemEffect = z.infer<typeof itemEffectSchema>;

export const itemShopEntrySchema = z
  .object({
    name: z.string().min(1),
    kind: z.enum(['legendary', 'boots', 'starter', 'component']),
    cost: z.number().int().nonnegative(),
    stats: statsSchema,
    /** Stats that differ for ranged holders (the base values are melee). */
    rangedStats: statsSchema.optional(),
    /** Item groups: at most one item of a group can be owned. */
    groups: z.array(z.string()),
    effects: z.array(itemEffectSchema),
  })
  .strict();
export type ItemShopEntry = z.infer<typeof itemShopEntrySchema>;

export const itemShopSchema = z
  .object({
    schemaVersion: z.literal(2),
    patch: z.string().min(1),
    source: z.object({ url: z.string(), license: z.string() }).strict(),
    items: z.record(z.string(), itemShopEntrySchema),
  })
  .strict();
export type ItemShop = z.infer<typeof itemShopSchema>;

export const championClassSchema = z.enum([
  'tank',
  'fighter',
  'assassin',
  'mage',
  'marksman',
  'enchanter',
]);
export type ChampionClass = z.infer<typeof championClassSchema>;

const growthSchema = z.object({ base: z.number(), perLevel: z.number() }).strict();

export const championProfileSchema = z
  .object({
    class: championClassSchema,
    damage: z.enum(['AD', 'AP', 'MIXED']),
    hp: growthSchema,
    armor: growthSchema,
    mr: growthSchema,
    ad: growthSchema,
    /** Data Dragon `partype`: mana items are worth nothing without mana. */
    resource: z.enum(['mana', 'energy', 'none', 'other']),
    mana: growthSchema,
    /** Basic attack range; melee at 350 or less. */
    attackRange: z.number().nonnegative(),
    attackSpeed: z.number().nonnegative(),
  })
  .strict();
export type ChampionProfile = z.infer<typeof championProfileSchema>;

export const championProfilesSchema = z.record(z.string(), championProfileSchema);
export type ChampionProfiles = z.infer<typeof championProfilesSchema>;
