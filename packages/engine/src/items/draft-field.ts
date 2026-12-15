/**
 * @draftorb/engine — The enemy team as one weighted opponent, and what my
 * team gives me (D-177). Signals are 0..1 unless said otherwise, each with a
 * neutral value in `neutralField` so the part of the value a game adds over
 * an average game (`zc`) can be told apart. Pure.
 */

import type {
  ChampionProfile,
  EffectMagnitudes,
  ItemEffect,
  ItemShop,
  ItemShopEntry,
  ItemStatKey,
} from '@draftorb/shared';

import type { DraftItemConfig } from './draft-config.js';
import { atLevel, type Fighter, type GameContext } from './draft-context.js';
import { amountValued } from './draft-magnitudes.js';

export interface Battlefield {
  readonly physicalShare: number;
  readonly armor: number;
  readonly mr: number;
  readonly health: number;
  /** 0..1: how much the enemies heal (life steal, heal effects, healers). */
  readonly healing: number;
  /** 0..1: how much the enemies shield. */
  readonly shields: number;
  /** 0..1: weight of burst casters (assassins and mages). */
  readonly burst: number;
  /** 0..1: enemy crowd control. */
  readonly crowdControl: number;
  /** 0..1: share of the enemy damage that comes from basic attacks. */
  readonly autoReliance: number;
  /** 0..1: share of the enemy damage that comes from critical strikes. */
  readonly critShare: number;
  /** 0..1: heals my team gives (enchanters, ally-heal items), me included. */
  readonly allyHealing: number;
  /** 0..1: shields my team gives. */
  readonly allyShielding: number;
  /** Share of my team's damage that is physical. */
  readonly alliesPhysical: number;
  /** Ally health and resistances (for ally shields and heals). */
  readonly allyHealth: number;
  readonly allyResist: number;
  /** Team effects allies already bring, by family. */
  readonly alliesBring: ReadonlySet<string>;
}

export function physicalPart(p: ChampionProfile): number {
  return p.damage === 'AD' ? 1 : p.damage === 'AP' ? 0 : 0.5;
}

/** Prior: share of a champion class's damage from basic attacks, before items. */
export const AUTO_SHARE: Readonly<Record<ChampionProfile['class'], number>> = {
  tank: 0.3,
  fighter: 0.6,
  assassin: 0.25,
  mage: 0,
  marksman: 1,
  enchanter: 0.1,
};

/** Game constant: a critical strike deals 175 % damage before critical damage items. */
const CRIT_BONUS = 0.75;

/**
 * Basic-attack and critical-strike shares of a fighter's damage. The class
 * share holds at base attack speed and no critical strike; items scale the
 * basic-attack part by attack speed and the expected critical multiplier.
 */
export function attackShares(
  klass: ChampionProfile['class'],
  stat: (key: ItemStatKey) => number,
): { auto: number; crit: number } {
  const s0 = AUTO_SHARE[klass];
  const crit = Math.min(100, stat('crit')) / 100;
  const bonus = CRIT_BONUS + stat('critDamage') / 100;
  const scale = (1 + stat('attackSpeed') / 100) * (1 + crit * bonus);
  const auto = s0 === 0 ? 0 : (s0 * scale) / (s0 * scale + (1 - s0));
  return { auto, crit: auto * ((crit * (1 + bonus)) / (1 + crit * bonus)) };
}

/** Team effects counted once per team, by family. */
export const teamEffects = (e: EffectMagnitudes): string[] => [
  ...(e.damageTaken?.team === true ? [`taken:${e.damageTaken.school}`] : []),
  ...(e.armorShred !== undefined ? ['armorShred'] : []),
  ...(e.magicShred !== undefined || e.magicShredFlat !== undefined ? ['magicShred'] : []),
  // An attack-speed aura on enemies does not stack with an ally's.
  ...(e.attackSpeedSlow !== undefined ? ['attackSpeedSlow'] : []),
];

const healsSomeone = (m: EffectMagnitudes): boolean =>
  amountValued(m.selfHeal) || amountValued(m.allyHeal);
const shieldsSomeone = (m: EffectMagnitudes): boolean =>
  amountValued(m.selfShield) || amountValued(m.allyShield);

export function battlefield(ctx: GameContext, shop: ItemShop): Battlefield {
  const enemies = ctx.enemies;
  const weighted = (of: (e: Fighter) => number, fallback: number): number =>
    enemies.length === 0 ? fallback : enemies.reduce((s, e) => s + of(e) * e.weight, 0);
  const entries = (f: Fighter): ItemShopEntry[] =>
    f.items.flatMap((id) => shop.items[String(id)] ?? []);
  const statOf = (f: Fighter, key: ItemStatKey): number =>
    entries(f).reduce((s, e) => s + (e.stats[key] ?? 0), 0);
  const has = (f: Fighter, test: (m: EffectMagnitudes, e: ItemEffect) => boolean): boolean =>
    entries(f).some((entry) => entry.effects.some((e) => test(e.magnitudes, e)));
  const allies = ctx.allies;
  const allyWeight = allies.reduce((s, a) => s + a.weight, 0) || 1;
  const alliesBring = new Set(
    allies.flatMap((a) =>
      entries(a).flatMap((entry) => entry.effects.flatMap((e) => teamEffects(e.magnitudes))),
    ),
  );
  const shares = (e: Fighter) => attackShares(e.profile.class, (k) => statOf(e, k));
  // What my team gives me: the method of the enemy healing and shield
  // signals, over me (my class; my items count directly) and my allies.
  const giver = (heals: boolean) => (f: Fighter | undefined, klass: ChampionProfile['class']) =>
    Math.min(
      1,
      (f !== undefined &&
      has(f, (m) => (heals ? amountValued(m.allyHeal) : amountValued(m.allyShield)))
        ? 0.5
        : 0) + (klass === 'enchanter' ? 0.5 : 0),
    );
  const team = (heals: boolean): number =>
    (giver(heals)(undefined, ctx.me.class) +
      allies.reduce((s, a) => s + giver(heals)(a, a.profile.class), 0)) /
    (1 + allies.length);
  return {
    physicalShare: weighted((e) => physicalPart(e.profile), 0.5),
    armor: weighted((e) => atLevel(e.profile.armor, e.level) + statOf(e, 'armor'), 60),
    mr: weighted((e) => atLevel(e.profile.mr, e.level) + statOf(e, 'mr'), 40),
    health: weighted((e) => atLevel(e.profile.hp, e.level) + statOf(e, 'hp'), 1500),
    healing: weighted(
      (e) =>
        Math.min(
          1,
          (statOf(e, 'lifeSteal') + statOf(e, 'omnivamp')) / 15 +
            (has(e, healsSomeone) ? 0.5 : 0) +
            (e.profile.class === 'enchanter' ? 0.5 : 0),
        ),
      0,
    ),
    shields: weighted(
      (e) =>
        Math.min(
          1,
          (has(e, shieldsSomeone) ? 0.5 : 0) + (e.profile.class === 'enchanter' ? 0.5 : 0),
        ),
      0,
    ),
    burst: weighted(
      (e) => (e.profile.class === 'assassin' || e.profile.class === 'mage' ? 1 : 0),
      0,
    ),
    crowdControl: weighted((e) => (e.profile.class === 'tank' ? 1 : 0.4), 0),
    autoReliance: weighted((e) => shares(e).auto, 0),
    critShare: weighted((e) => shares(e).crit, 0),
    allyHealing: team(true),
    allyShielding: team(false),
    alliesPhysical:
      allies.length === 0
        ? physicalPart(ctx.me)
        : allies.reduce((s, a) => s + physicalPart(a.profile) * a.weight, 0) / allyWeight,
    allyHealth:
      allies.length === 0
        ? 1500
        : allies.reduce((s, a) => s + atLevel(a.profile.hp, a.level) * a.weight, 0) / allyWeight,
    allyResist: 40 + 3 * ctx.levelAhead,
    alliesBring,
  };
}

/**
 * The same game against an average enemy team: what this inventory is worth
 * to this champion at this slot regardless of the matchup. The difference
 * with the real field is the matchup's own contribution (D-177). The averages
 * are priors: a mixed team that heals, shields and controls a little, an
 * average share of basic attacks and critical strikes, an average support.
 */
export function neutralField(field: Battlefield, config: DraftItemConfig): Battlefield {
  return {
    ...field,
    physicalShare: 0.55,
    healing: 0.3,
    shields: 0.2,
    burst: 0.35,
    crowdControl: 0.55,
    ...config.neutralSignals,
    alliesPhysical: 0.55,
    alliesBring: new Set(),
  };
}
