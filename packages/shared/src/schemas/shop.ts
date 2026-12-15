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
 * of the first file. Version 3 adds ratio terms and damage types to heals
 * and shields, buffs with their duration, stat conversions, received
 * healing, redirected damage, attack-speed slows, basic and critical damage
 * reduction, and per effect the numbers left unread (D-177). A file of
 * another version no longer parses, so a release that ships one keeps the
 * previous item advice.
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

/**
 * What an amount scales with, as written in its ratio groups ("(+ 175% bonus
 * armor)"): my stats unless the key names someone else. Unit: amount per
 * point of the stat, a plain number (175 % bonus armor = 1.75; "1.5 per 1
 * lethality" = 1.5; 12 % of an ally's damage = 0.12).
 */
export const RATIO_KEYS = [
  'ap',
  /** Total attack damage. */
  'ad',
  'bonusAd',
  'baseAd',
  'maxHealth',
  'bonusHealth',
  'baseHealth',
  'missingHealth',
  'bonusArmor',
  'bonusMr',
  'lethality',
  /** Post-mitigation damage the ally I am tethered to deals to champions. */
  'allyDamageDealt',
  /** Post-mitigation damage this effect itself deals. */
  'effectDamage',
] as const;
export type RatioKey = (typeof RATIO_KEYS)[number];
export const ratiosSchema = z.partialRecord(z.enum(RATIO_KEYS), z.number());
export type Ratios = z.infer<typeof ratiosSchema>;

/**
 * A heal or a shield, in health points: the flat part as a level curve
 * (`min`..`max`, 0 when the amount is only a ratio), plus the ratio terms
 * read with it (see `RATIO_KEYS` for their unit).
 */
export const amountSchema = scaledSchema
  .extend({
    ratios: ratiosSchema.optional(),
    /** A shield that absorbs only this damage type ("absorbs 200 magic damage"). */
    school: z.enum(['magic', 'physical']).optional(),
  })
  .strict();
export type Amount = z.infer<typeof amountSchema>;

/**
 * Stats granted for a stated time: `seconds` (seconds) or until combat ends.
 * Values are level curves in the units of the item `stats` record (flat
 * points for health, AP, lethality...; percent points for attack speed,
 * omnivamp, tenacity, `moveSpeedPct`: 30 = 30 %). My own percent movement
 * speed stays in `moveSpeed` (a fraction); a buff's `moveSpeedPct` is for
 * allies only, so the holder never counts both.
 */
export const buffSchema = z
  .object({
    stats: z.partialRecord(z.enum(ITEM_STAT_KEYS), scaledSchema),
    seconds: z.number().positive().optional(),
    untilCombatEnd: z.literal(true).optional(),
    /** Who gains it: me, allied champions, or both. */
    to: z.enum(['self', 'allies', 'selfAndAllies']),
  })
  .strict()
  .refine((buff) => buff.seconds !== undefined || buff.untilCombatEnd === true, {
    message: 'a buff states how long it lasts',
  });
export type Buff = z.infer<typeof buffSchema>;

/** What a stat conversion is a share of (my stats). */
export const STAT_SOURCES = [
  'ap',
  'bonusAd',
  'baseAd',
  'bonusHealth',
  'bonusMana',
  'maxMana',
  'bonusArmor',
  'bonusMr',
  /** Percent of base mana regeneration (item `manaRegenPct`). */
  'manaRegenPct',
] as const;

/**
 * `stat` += `ratio` x my `of`, in the units of the item `stats` record
 * ("ability power equal to 2% bonus health": ap, 0.02, bonusHealth; "2% heal
 * and shield power for every 100% base mana regeneration": healShieldPower,
 * 0.02 percent point per percent point, manaRegenPct).
 */
export const statRatioSchema = z
  .object({
    stat: z.enum(ITEM_STAT_KEYS),
    ratio: z.number(),
    of: z.enum(STAT_SOURCES),
  })
  .strict();
export type StatRatio = z.infer<typeof statRatioSchema>;

/**
 * A number the parser found in the effect text and did not read, with its
 * phrasing family. `count`: stacks, times, charges, targets or a stack cap
 * (the mechanism of a stacking effect); `amount`: anything else (health,
 * damage, a stat, a share), a value the model is missing.
 */
export const unreadNumberSchema = z
  .object({
    token: z.string().min(1),
    family: z.string().min(1),
    kind: z.enum(['count', 'amount']),
  })
  .strict();
export type UnreadNumber = z.infer<typeof unreadNumberSchema>;

export const effectMagnitudesSchema = z
  .object({
    /** Shield on an ally (or allies, see `area`), health points. */
    allyShield: amountSchema.optional(),
    /** Heal on an ally (or allies, see `area`), health points. */
    allyHeal: amountSchema.optional(),
    /** Shield on me, health points. */
    selfShield: amountSchema.optional(),
    /** Heal on me, health points. */
    selfHeal: amountSchema.optional(),
    /** Fraction of damage I take that is removed (0.1 = 10 %). */
    damageReduction: z.number().optional(),
    /** Fraction of basic-attack damage I take that is removed (0.1 = 10 %). */
    basicDamageReduction: z.number().optional(),
    /** Fraction of critical-strike damage I take that is removed (0.3 = 30 %). */
    critDamageReduction: z.number().optional(),
    /** Healing, shielding and health regeneration I receive, increased by these fractions (0.25 = 25 %). */
    received: z
      .object({
        healing: z.number().optional(),
        shielding: z.number().optional(),
        regeneration: z.number().optional(),
      })
      .strict()
      .optional(),
    /**
     * Fraction of the damage an allied champion takes that I take instead
     * (0.14 = 14 %); `healthAbove`: only while my health is above this
     * fraction of my maximum health.
     */
    redirect: z
      .object({ value: z.number(), healthAbove: z.number().optional() })
      .strict()
      .optional(),
    /** Fraction of enemy attack speed removed (0.2 = 20 %). */
    attackSpeedSlow: z.number().optional(),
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
        /** Fraction of the target's current health (0.09 = 9 %). */
        targetCurrentHealthRatio: z.number().optional(),
        /** Ratio terms the four fields above do not hold (bonus AD, base AD, lethality...; unit as `RATIO_KEYS`). */
        ratios: ratiosSchema.optional(),
      })
      .strict()
      .optional(),
    /** Fraction of my bonus health from items added again (Warmog-like). */
    bonusHealthFromItems: z.number().optional(),
    /** Fraction of maximum health regenerated per second while active. */
    regenMaxHealthPerSecond: z.number().optional(),
    /** My movement speed for a while, a fraction (0.2 = 20 %); never in percent points. */
    moveSpeed: z.number().optional(),
    /** Slow as a fraction. */
    slow: z.number().optional(),
    /** Stats granted by the effect itself (passive stats). */
    stats: statsSchema.optional(),
    /** Stats granted for a stated time (see `buffSchema` for units). */
    buffs: z.array(buffSchema).optional(),
    /** Stats granted as a share of another of my stats (see `statRatioSchema` for units). */
    statRatios: z.array(statRatioSchema).optional(),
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
    /**
     * At least one magnitude was read. Which magnitudes the item model puts
     * a value on is the engine's call (`modelValues`); an effect it cannot
     * value is shown as "Not valued" whatever this flag says.
     */
    valued: z.boolean(),
    /**
     * Numbers of the (melee) text the parser left unread, in text order. A
     * valued effect with unread numbers is partly valued. Ranges, durations,
     * cooldowns and gold are not values and are never listed.
     */
    unread: z.array(unreadNumberSchema),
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
    /**
     * `false`: obtained by completing a quest (wiki `req`, B-195), never a
     * purchase candidate; owned, its stats and effects still count. Absent:
     * bought in the shop.
     */
    purchasable: z.literal(false).optional(),
    effects: z.array(itemEffectSchema),
  })
  .strict();
export type ItemShopEntry = z.infer<typeof itemShopEntrySchema>;

/** Bumped when `item-shop.json` changes shape; a reader of another version keeps the previous advice. */
export const ITEM_SHOP_SCHEMA_VERSION = 3;

export const itemShopSchema = z
  .object({
    schemaVersion: z.literal(ITEM_SHOP_SCHEMA_VERSION),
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
