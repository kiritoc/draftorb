/**
 * @draftorb/shared — Item shop catalog and champion profiles (D-177).
 *
 * `item-shop.json` lists every item the ranked Summoner's Rift shop sells,
 * bought or not, so the item model can score an item added by the latest patch.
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
  'mana',
  'moveSpeedFlat',
  'moveSpeedPct',
  'healShieldPower',
  'lifeSteal',
  'omnivamp',
  'tenacity',
] as const;
export type ItemStatKey = (typeof ITEM_STAT_KEYS)[number];

/** Effect categories read from passive and active texts. */
export const ITEM_TRAITS = [
  'antiHeal',
  'antiShield',
  'armorShred',
  'magicShred',
  'damageAmp',
  'allySupport',
  'damageReduction',
  'spellShield',
  'selfShield',
] as const;
export type ItemTrait = (typeof ITEM_TRAITS)[number];

export const itemShopEntrySchema = z
  .object({
    name: z.string().min(1),
    kind: z.enum(['legendary', 'boots', 'starter', 'component']),
    cost: z.number().int().nonnegative(),
    stats: z.partialRecord(z.enum(ITEM_STAT_KEYS), z.number()),
    /** Item groups: at most one item of a group can be owned. */
    groups: z.array(z.string()),
    traits: z.array(z.enum(ITEM_TRAITS)),
    /** Effect magnitudes read from the texts, as fractions (0.12 = 12 %). */
    effects: z
      .object({
        /** Extra damage enemies take from the whole team. */
        enemyMagicTaken: z.number().optional(),
        enemyPhysicalTaken: z.number().optional(),
        armorShred: z.number().optional(),
        magicShred: z.number().optional(),
        /** Emergency health and heal; ratio applies to bonus armor and MR. */
        lifeline: z
          .object({
            health: z.number(),
            healMin: z.number(),
            healMax: z.number(),
            armorRatio: z.number(),
            mrRatio: z.number(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    /** The item has effects the model cannot value at all. */
    unmodeled: z.boolean(),
  })
  .strict();
export type ItemShopEntry = z.infer<typeof itemShopEntrySchema>;

export const itemShopSchema = z
  .object({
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
  })
  .strict();
export type ChampionProfile = z.infer<typeof championProfileSchema>;

export const championProfilesSchema = z.record(z.string(), championProfileSchema);
export type ChampionProfiles = z.infer<typeof championProfilesSchema>;
