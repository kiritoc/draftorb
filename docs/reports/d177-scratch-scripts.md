# D-177 scratch scripts (phases 3 and 4)

The numbers of the phase 3 and phase 4 reports that no repository command prints come from these scripts. Save each under `data/raw/scratch/` (gitignored; the relative imports assume that directory) and run it from the repository root with `npx tsx` (TypeScript), `node` or `python3`. They read `data/public/16.24`, `data/raw/item-harness` and the engine sources; they write nothing outside their output.

## `caveats.ts`

Phase 3 caveat table of the 12 scenarios (`d177-phase3-caveats.md`).

```ts
// Scratch (D-177 phase 3): caveat lines of the top 3 options of the 12 named scenarios, before and after.
import { join } from 'node:path';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  type DraftPick,
} from '../../../packages/engine/src/index';
import type { Role } from '../../../packages/shared/src/index';
import {
  isLegendaryDecision,
  legendarySlot,
  readDecisions,
} from '../../../packages/etl/src/item-harness/report';
import { loadModelData, trainingPriors } from '../../../packages/etl/src/item-model-report';
import type { DecisionRecord } from '../../../packages/etl/src/item-harness/types';
import { SCENARIOS } from '../../../packages/etl/src/commands/item-model-scenarios';
import { draftPickCaveats } from '../../../apps/desktop/ui/src/game/draft-advice';
import { strings } from '../../../apps/desktop/ui/src/strings';

const before = (pick: DraftPick): string[] => [
  ...(pick.unvalued.length > 0 ? [strings.draftNotValued(pick.unvalued.join(', '))] : []),
  ...(pick.inactive.length > 0 ? [strings.draftInactive(pick.inactive.join(', '))] : []),
  ...(pick.afterLane ? [strings.draftAfterLane] : []),
];

const data = loadModelData('data/public/16.24', 'data/public/champion-tags.json');
const roles: Role[] = ['SUPPORT', 'TOP', 'JUNGLE'];
const dir = join('data', 'raw', 'item-harness');
const train: DecisionRecord[] = [];
for await (const r of readDecisions(dir, ['16.23'])) if (roles.includes(r.role)) train.push(r);
const test: DecisionRecord[] = [];
for await (const r of readDecisions(dir, ['16.24'])) if (roles.includes(r.role)) test.push(r);
const exclude = Object.entries(data.itemClasses.items)
  .filter(([, c]) => c.cls === 'quest_line')
  .map(([id]) => Number(id));
const priors = trainingPriors(data, train, roles, ['16.23']);
const name = (id: number): string => data.items[String(id)]?.name ?? String(id);
const cell = (lines: string[]): string => (lines.length === 0 ? '(none)' : lines.join('<br>'));

const out: string[] = ['| Scenario | # | Option | Before | After |', '|---|---|---|---|---|'];
let longest = '';
for (const spec of SCENARIOS) {
  const record = test
    .filter(
      (r) =>
        r.role === spec.role &&
        r.champ === spec.champion &&
        isLegendaryDecision(r, data.shop) &&
        Math.min(5, legendarySlot(r, data.shop)) === spec.slot &&
        (spec.enemies === undefined || spec.enemies(r, data)),
    )
    .sort((a, b) => a.m - b.m || a.decisionAt - b.decisionAt)[0];
  if (record === undefined) {
    out.push(`| ${spec.name} | | (no recorded decision) | | |`);
    continue;
  }
  const { goldDiff: _hidden, ...state } = record.state;
  const prior = priors.get(spec.role);
  const result = recommendDraftItems({
    state,
    shop: data.shop,
    profiles: data.profiles,
    items: data.items,
    role: spec.role,
    lane: record.lane,
    exclude,
    config: DEFAULT_DRAFT_ITEM_CONFIG,
    ...(prior !== undefined ? { priors: prior } : {}),
    ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
  });
  result.picks.slice(0, 3).forEach((pick, i) => {
    const b = before(pick);
    const a = draftPickCaveats(pick);
    for (const line of [...b, ...a]) if (line.length > longest.length) longest = line;
    out.push(
      `| ${i === 0 ? spec.name : ''} | ${i + 1} | ${name(pick.itemId)} | ${cell(b)} | ${cell(a)} |`,
    );
  });
}
console.log(out.join('\n'));
console.log(`\nLONGEST ${longest.length}: ${longest}`);
```

## `caveats-reasons.ts`

The same, also measuring the longest reason line.

```ts
// Scratch (D-177 phase 3): caveat lines of the top 3 options of the 12 named scenarios, before and after.
import { join } from 'node:path';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  type DraftPick,
} from '../../../packages/engine/src/index';
import type { Role } from '../../../packages/shared/src/index';
import {
  isLegendaryDecision,
  legendarySlot,
  readDecisions,
} from '../../../packages/etl/src/item-harness/report';
import { loadModelData, trainingPriors } from '../../../packages/etl/src/item-model-report';
import type { DecisionRecord } from '../../../packages/etl/src/item-harness/types';
import { SCENARIOS } from '../../../packages/etl/src/commands/item-model-scenarios';
import { draftPickCaveats, draftPickLines } from '../../../apps/desktop/ui/src/game/draft-advice';
import { strings } from '../../../apps/desktop/ui/src/strings';

const before = (pick: DraftPick): string[] => [
  ...(pick.unvalued.length > 0 ? [strings.draftNotValued(pick.unvalued.join(', '))] : []),
  ...(pick.inactive.length > 0 ? [strings.draftInactive(pick.inactive.join(', '))] : []),
  ...(pick.afterLane ? [strings.draftAfterLane] : []),
];

const data = loadModelData('data/public/16.24', 'data/public/champion-tags.json');
const roles: Role[] = ['SUPPORT', 'TOP', 'JUNGLE'];
const dir = join('data', 'raw', 'item-harness');
const train: DecisionRecord[] = [];
for await (const r of readDecisions(dir, ['16.23'])) if (roles.includes(r.role)) train.push(r);
const test: DecisionRecord[] = [];
for await (const r of readDecisions(dir, ['16.24'])) if (roles.includes(r.role)) test.push(r);
const exclude = Object.entries(data.itemClasses.items)
  .filter(([, c]) => c.cls === 'quest_line')
  .map(([id]) => Number(id));
const priors = trainingPriors(data, train, roles, ['16.23']);
const name = (id: number): string => data.items[String(id)]?.name ?? String(id);
const cell = (lines: string[]): string => (lines.length === 0 ? '(none)' : lines.join('<br>'));

const out: string[] = ['| Scenario | # | Option | Before | After |', '|---|---|---|---|---|'];
let longest = '';
let reasonLongest = '';
for (const spec of SCENARIOS) {
  const record = test
    .filter(
      (r) =>
        r.role === spec.role &&
        r.champ === spec.champion &&
        isLegendaryDecision(r, data.shop) &&
        Math.min(5, legendarySlot(r, data.shop)) === spec.slot &&
        (spec.enemies === undefined || spec.enemies(r, data)),
    )
    .sort((a, b) => a.m - b.m || a.decisionAt - b.decisionAt)[0];
  if (record === undefined) {
    out.push(`| ${spec.name} | | (no recorded decision) | | |`);
    continue;
  }
  const { goldDiff: _hidden, ...state } = record.state;
  const prior = priors.get(spec.role);
  const result = recommendDraftItems({
    state,
    shop: data.shop,
    profiles: data.profiles,
    items: data.items,
    role: spec.role,
    lane: record.lane,
    exclude,
    config: DEFAULT_DRAFT_ITEM_CONFIG,
    ...(prior !== undefined ? { priors: prior } : {}),
    ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
  });
  result.picks.slice(0, 3).forEach((pick, i) => {
    const b = before(pick);
    const a = draftPickCaveats(pick);
    for (const l of draftPickLines(pick, (id) => name(id)))
      if (l.length > reasonLongest.length) reasonLongest = l;
    for (const line of [...b, ...a]) if (line.length > longest.length) longest = line;
    out.push(
      `| ${i === 0 ? spec.name : ''} | ${i + 1} | ${name(pick.itemId)} | ${cell(b)} | ${cell(a)} |`,
    );
  });
}
console.log(out.join('\n'));
console.log(`REASON ${reasonLongest.length}: ${reasonLongest}`);
console.log(`\nLONGEST ${longest.length}: ${longest}`);
```

## `fit-count.ts`

Fit decisions per `--per-cell` value (recovers the size of `calibration-final4`).

```ts
// Scratch (D-177 phase 4): number of fit decisions per --per-cell value, to recover the calibration-final4 arguments.
import { join } from 'node:path';
import { loadDecisions, sample } from '../../../packages/etl/src/item-harness/report';
import { loadModelData } from '../../../packages/etl/src/item-model-report';

const data = loadModelData('data/public/16.24', 'data/public/champion-tags.json');
const roles = ['SUPPORT', 'TOP', 'JUNGLE'];
const cells = await loadDecisions(
  join('data', 'raw', 'item-harness'),
  ['16.23'],
  data.shop,
  5,
  () => {},
);
for (const perCell of [200, 250, 300, 350, 400, 500]) {
  const n = roles.flatMap((role) =>
    [1, 2, 3, 4, 5].flatMap((slot) =>
      sample(
        (cells.get(`${role}|${String(slot)}`) ?? []).filter((r) => r.m % 2 === 1),
        perCell,
      ),
    ),
  ).length;
  console.log(perCell, n);
}
for (const role of roles)
  console.log(
    role,
    [1, 2, 3, 4, 5]
      .map((s) => (cells.get(`${role}|${String(s)}`) ?? []).filter((r) => r.m % 2 === 1).length)
      .join(' '),
  );
```

## `copy-weights.cjs`

Copies a calibration run into `draft-config.ts` (`node copy-weights.cjs data/raw/reports/calibration-phase4.json 4`).

```js
// Scratch (D-177 phase 4): copies the calibrated weights of a run into draft-config.ts (3 significant
// figures, the convention of calibration-final4). SUPPORT, TOP and JUNGLE only; MID and ADC keep their priors.
// Usage: node copy-weights.cjs data/raw/reports/calibration-phase4.json
const fs = require('node:fs');
const run = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const file = 'packages/engine/src/items/draft-config.ts';
let src = fs.readFileSync(file, 'utf8');
const r = (v) => String(Number(Number(v).toPrecision(Number(process.argv[3] ?? 3))));
const ROLES = ['TOP', 'JUNGLE', 'SUPPORT'];
const TERMS = ['durability', 'damage', 'allyProtect', 'teamAmp', 'counter', 'utility'];
let count = 0;
const sub = (pattern, replacement) => {
  const next = src.replace(pattern, replacement);
  if (next === src && !pattern.test(src)) throw new Error(`no match: ${pattern}`);
  src = next;
  count += 1;
};
// termWeights blocks: `    ROLE: {\n      durability: x,\n ...}`
for (const role of ROLES) {
  const block = new RegExp(
    `(termWeights: \\{[\\s\\S]*?\\n    ${role}: \\{\\n)([\\s\\S]*?)(\\n    \\},)`,
  );
  const m = block.exec(src);
  if (m === null) throw new Error(`termWeights.${role} not found`);
  const body = TERMS.map((t) => `      ${t}: ${r(run.termWeights[role][t])},`).join('\n');
  src = src.replace(block, `$1${body}$3`);
  count += 1;
}
const perRole = (key) => {
  const line = new RegExp(
    `(  ${key}: \\{ )TOP: [^,]+, JUNGLE: [^,]+, (MID: [^,]+, ADC: [^,]+, )SUPPORT: [^ ]+( \\},)`,
  );
  sub(
    line,
    `$1TOP: ${r(run[key].TOP)}, JUNGLE: ${r(run[key].JUNGLE)}, $2SUPPORT: ${r(run[key].SUPPORT)}$3`,
  );
};
for (const key of ['analyticWeight', 'contextWeight', 'affordWeight', 'laneValueWeight'])
  perRole(key);
const l = run.liftWeight;
sub(
  /(  liftWeight: \{ )profile: [^,]+, team: [^,]+, me: [^ ]+( \},)/,
  `$1profile: ${r(l.profile)}, team: ${r(l.team)}, me: ${r(l.me)}$2`,
);
const p = run.priorStrength;
sub(
  /(  priorStrength: \{ )role: [^,]+, klass: [^,]+, champion: [^ ]+( \},)/,
  `$1role: ${r(p.role)}, klass: ${r(p.klass)}, champion: ${r(p.champion)}$2`,
);
sub(/(  analyticTemperature: )[^,]+,/, `$1${r(run.analyticTemperature)},`);
fs.writeFileSync(file, src);
console.log(`${count} blocks replaced`);
```

## `cell-diff.ts`

Decisions of one report cell whose top-3 hit changes between two configs. The phase 4 report ran it at commit `fb9b3b4` (shipped weights of `calibration-final4`): `npx tsx data/raw/scratch/cell-diff.ts SUPPORT 4 - data/raw/reports/calibration-phase4.json` (`-` = the shipped weights).

```ts
// Scratch (D-177 phase 4): decisions of one report cell whose top-3 hit changes between two configs.
// Usage: npx tsx cell-diff.ts ROLE SLOT [configA.json|-] [configB.json]
import { readFileSync } from 'node:fs';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  type DraftItemConfig,
  type DraftPick,
} from '../../../packages/engine/src/index';
import type { Role } from '../../../packages/shared/src/index';
import { loadDecisions, sample } from '../../../packages/etl/src/item-harness/report';
import { loadModelData, trainingPriors } from '../../../packages/etl/src/item-model-report';
import type { DecisionRecord } from '../../../packages/etl/src/item-harness/types';

const [roleArg, slotArg, aPath, bPath] = process.argv.slice(2);
const role = roleArg as Role;
const slot = Number(slotArg);
const load = (p: string | undefined): DraftItemConfig =>
  p === undefined || p === '-'
    ? DEFAULT_DRAFT_ITEM_CONFIG
    : { ...DEFAULT_DRAFT_ITEM_CONFIG, ...JSON.parse(readFileSync(p, 'utf8')) };
const A = load(aPath);
const B = load(bPath);
const data = loadModelData('data/public/16.24', 'data/public/champion-tags.json');
const train: DecisionRecord[] = [];
await loadDecisions('data/raw/item-harness', ['16.23'], data.shop, 5, (r) => {
  if (r.role === role) train.push(r);
});
const test = await loadDecisions('data/raw/item-harness', ['16.24'], data.shop, 5);
const priors = trainingPriors(data, train, [role], ['16.23']).get(role);
const quest = Object.entries(data.itemClasses.items)
  .filter(([, c]) => c.cls === 'quest_line')
  .map(([id]) => Number(id));
const name = (id: number): string => data.items[String(id)]?.name ?? String(id);
const run = (r: DecisionRecord, config: DraftItemConfig): readonly DraftPick[] => {
  const { goldDiff: _h, ...state } = r.state;
  return recommendDraftItems({
    state,
    shop: data.shop,
    profiles: data.profiles,
    items: data.items,
    role,
    lane: r.lane,
    exclude: quest,
    stage: 'finished',
    config: { ...config, topItems: 1000 },
    ...(priors !== undefined ? { priors } : {}),
    ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
  }).picks;
};
const records = sample(test.get(`${role}|${slot}`) ?? [], 400);
let hitsA = 0;
let hitsB = 0;
const fmt = (p: DraftPick | undefined): string =>
  p === undefined
    ? '-'
    : `${name(p.itemId)} ${p.score.toFixed(3)} [${Object.entries(p.gains)
        .filter(([, v]) => Math.abs(v) > 0.0005)
        .map(([k, v]) => `${k} ${v.toFixed(3)}`)
        .join(', ')}]`;
for (const r of records) {
  const a = run(r, A);
  const b = run(r, B);
  const inA = a.slice(0, 3).some((p) => p.itemId === r.bought);
  const inB = b.slice(0, 3).some((p) => p.itemId === r.bought);
  if (inA) hitsA += 1;
  if (inB) hitsB += 1;
  if (inA === inB) continue;
  const rankOf = (ps: readonly DraftPick[]) => ps.findIndex((p) => p.itemId === r.bought) + 1;
  console.log(
    `${inA ? 'LOST' : 'GAINED'} bought ${name(r.bought)} (champ ${r.champ}): rank ${rankOf(a)} -> ${rankOf(b)}`,
  );
  console.log(
    `  A top3: ${a
      .slice(0, 3)
      .map((p) => name(p.itemId))
      .join(', ')}`,
  );
  console.log(
    `  B top3: ${b
      .slice(0, 3)
      .map((p) => name(p.itemId))
      .join(', ')}`,
  );
  console.log(`  bought in B: ${fmt(b.find((p) => p.itemId === r.bought))}`);
  console.log(`  B #3: ${fmt(b[2])}`);
}
console.log(
  `${role} slot ${slot}: n ${records.length}, top3 A ${((100 * hitsA) / records.length).toFixed(1)}%, B ${((100 * hitsB) / records.length).toFixed(1)}%`,
);
```

## `snapshot-bench.ts`

Cost of one Game-screen snapshot on the fixture inputs (`npx tsx snapshot-bench.ts [config.json]`).

```ts
// Scratch (D-177 phase 4): cost of one Game-screen snapshot (finished items, boots, both scenarios)
// on the committed fixture inputs, per role and slot. Usage: npx tsx snapshot-bench.ts [config.json]
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  type DraftItemConfig,
} from '../../../packages/engine/src/index';
import {
  FIXTURE_ROLES,
  PRIORS,
  baseLineup,
  followedItems,
  gameAt,
  inputOf,
} from '../../../packages/engine/test/item-model-fixture';

const path = process.argv[2];
const config: DraftItemConfig =
  path === undefined
    ? DEFAULT_DRAFT_ITEM_CONFIG
    : { ...DEFAULT_DRAFT_ITEM_CONFIG, ...JSON.parse(readFileSync(path, 'utf8')) };
const REPS = 30;
const rows: string[] = [];
const all: number[] = [];
for (const role of FIXTURE_ROLES) {
  const lineup = baseLineup(role);
  for (const slot of [1, 2, 3, 4, 5]) {
    const game = gameAt(role, lineup, slot, followedItems(role, lineup, slot - 1));
    const base = inputOf(game, { priors: PRIORS[role], config });
    // The screen's call: default list length, both scenarios.
    const input = { ...base, config, scenarios: true, stage: 'finished' as const };
    for (let i = 0; i < 5; i += 1) recommendDraftItems(input);
    const times: number[] = [];
    for (let i = 0; i < REPS; i += 1) {
      const t = performance.now();
      recommendDraftItems(input);
      times.push(performance.now() - t);
    }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(REPS / 2)] ?? 0;
    all.push(median);
    rows.push(
      `${role} slot ${slot}: median ${median.toFixed(1)} ms (min ${times[0]?.toFixed(1)}, max ${times[REPS - 1]?.toFixed(1)})`,
    );
  }
}
console.log(rows.join('\n'));
console.log(`range of medians: ${Math.min(...all).toFixed(1)}-${Math.max(...all).toFixed(1)} ms`);
```

## `probe-join4.py`

Probe rows of phase 0, phase 2 and phase 4 side by side (reads `probe-before.md`, `probe-size.md`, `probe-phase4.md`, each the output of `npx tsx packages/engine/test/situational-probe.ts` at that commit).

```python
# Scratch (D-177 phase 4): probe rows of phase 0, phase 2 (old weights) and phase 4 (new weights) side by side.
def load(p, has_score):
    rows, order, section = {}, [], None
    for l in open(p):
        if l.startswith('### '): section = l[4:].strip()
        if not l.startswith('| ') or l.startswith('| Role'): continue
        c = [x.strip() for x in l.strip().strip('|').split('|')]
        if c[0].startswith('---'): continue
        key = (section, c[0], c[1], c[2], c[4])
        t0 = 8 if has_score else 6
        rows[key] = {'rank': c[5], 'score': c[6] if has_score else '', 'gap': c[7] if has_score else '',
                     'terms': c[t0:t0 + 6]}
        order.append(key)
    return rows, order

p0, _ = load('data/raw/scratch/probe-before.md', False)
p2, order = load('data/raw/scratch/probe-size.md', True)
p4, _ = load('data/raw/scratch/probe-phase4.md', True)
TERMS = ['durability', 'damage', 'allyProtect', 'teamAmp', 'counter', 'utility']
CHANNEL = {
    'SUPPORT': 'value channel analyticWeight 0.169 x z + contextWeight 0.989 x zc',
    'TOP': 'analyticWeight 0.464 x z (contextWeight 0.00026)',
    'JUNGLE': 'analyticWeight 0.521 x z (contextWeight 0.0003)',
}
out = {}
for k in order:
    s, role, pri, game, item = k
    a, b, c = p0.get(k), p2[k], p4[k]
    terms = []
    for i, t in enumerate(TERMS):
        v0 = a['terms'][i] if a else '-'
        if not (v0 == b['terms'][i] == c['terms'][i]):
            terms.append(f"{t} {v0} / {b['terms'][i]} / {c['terms'][i]}")
    hold = ''
    if b['rank'] == c['rank'] and not b['rank'].startswith('not best'):
        try:
            ds = float(c['score']) - float(b['score'])
        except ValueError:
            ds = 0.0
        hold = (f"held (score {ds:+.3f}; gap to the item above {b['gap']} / {c['gap']}): "
                + ('log prior of the observed order; ' if pri == 'on' else '') + CHANNEL[role])
    out.setdefault(s, []).append(
        f"| {role} | {pri} | {game} | {item} | {a['rank'] if a else '-'} / {b['rank']} / {c['rank']} | {'; '.join(terms) or 'unchanged'} | {hold} |")
for s, rows in out.items():
    print(f'### {s}\n')
    print('| Role | Priors | Game | Item | Rank P0 / P2 / P4 | Term gains P0 / P2 / P4 (changed only) | Where the rank holds (P2 -> P4) |')
    print('| --- | --- | --- | --- | --- | --- | --- |')
    print('\n'.join(rows))
    print()
```

## Minimum use share without the floor (phase 4 §7)

A temporary edit of `packages/engine/src/items/draft-value.ts`, reverted after the run:

```
sed -i '' 's|: Math.min(2, Math.max(0.5, config.fightIntervalSeconds / Math.max(e.cooldown, 1)));|: Math.min(2, config.fightIntervalSeconds / Math.max(e.cooldown, 1));|' packages/engine/src/items/draft-value.ts
pnpm etl item-model-report --per-cell=400 > data/raw/reports/phase4-nofloor.txt
git checkout packages/engine/src/items/draft-value.ts
```

## `probe-priors.ts`

The probe games with the role's priors: rank, score, whether the item is shown (first `topItems` picks) and the score parts of the item and of the last shown pick (each weight set to zero in turn). Copy into `packages/engine/test/` of the tree to measure and run `npx tsx packages/engine/test/probe-priors.ts > out.json` from that tree's root; the phase 4 follow-up ran it at `506ecd3`, `fb9b3b4` and the current commit.

```ts
// Scratch (D-177 phase 4 follow-up): the probe games with the role's priors, rank, score, whether the
// item is among the options the Game screen shows (the first `topItems` picks), and the score parts
// of the item and of the last shown pick. Copy into packages/engine/test/ of the tree to measure, run
// `npx tsx packages/engine/test/probe-priors.ts > out.json` there. Items fixed by id (a report script):
// the probe items of every phase.
import type { ChampionId, ChampionProfile, ItemId } from '@draftorb/shared';
import {
  FIXTURE_ROLES,
  MIXED_DAMAGE,
  PRIORS,
  allyTeam,
  baseLineup,
  enemyTeam,
  entryOf,
  followedItems,
  gameAt,
  inputOf,
  profile,
  type FixtureRole,
  type Lineup,
} from './item-model-fixture.js';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  type DraftItemConfig,
  type DraftPick,
} from '../src/index.js';

const SLOT = 2;
type Classes = readonly ChampionProfile['class'][];
const ofClass =
  (classes: Classes) =>
  (id: ChampionId): boolean =>
    classes.includes(profile(id).class);
const notOfClass =
  (classes: Classes) =>
  (id: ChampionId): boolean =>
    !classes.includes(profile(id).class);
function enemiesWhere(role: FixtureRole, test: (id: ChampionId) => boolean): Lineup {
  const base = baseLineup(role);
  const used = new Set<ChampionId>([base.me, ...base.allies.map((a) => a.championId)]);
  return {
    ...base,
    enemies: enemyTeam(
      (r) => MIXED_DAMAGE[r],
      used,
      (id) => test(id),
    ),
  };
}
function alliesWhere(role: FixtureRole, test: (id: ChampionId) => boolean): Lineup {
  const base = baseLineup(role);
  const used = new Set<ChampionId>([base.me, ...base.enemies.map((e) => e.championId)]);
  return { ...base, allies: allyTeam(role, used, (id) => test(id)) };
}
const BURST: Classes = ['assassin', 'mage'];
const CASES = [
  {
    name: 'Low-health heal or shield',
    items: [2525, 3053, 3156, 6673],
    games: [
      { label: 'burst enemies', lineup: (r: FixtureRole) => enemiesWhere(r, ofClass(BURST)) },
      { label: 'no burst enemy', lineup: (r: FixtureRole) => enemiesWhere(r, notOfClass(BURST)) },
    ],
  },
  {
    name: 'Attack-speed reduction',
    items: [3110],
    games: [
      {
        label: 'basic-attack enemies',
        lineup: (r: FixtureRole) => enemiesWhere(r, ofClass(['marksman', 'fighter'])),
      },
      {
        label: 'caster enemies',
        lineup: (r: FixtureRole) => enemiesWhere(r, ofClass(['mage', 'enchanter'])),
      },
    ],
  },
  {
    name: 'Healing and shielding received',
    items: [3065],
    games: [
      {
        label: 'enchanter allies',
        lineup: (r: FixtureRole) => alliesWhere(r, ofClass(['enchanter'])),
      },
      {
        label: 'no enchanter ally',
        lineup: (r: FixtureRole) => alliesWhere(r, notOfClass(['enchanter'])),
      },
    ],
  },
];

const C = DEFAULT_DRAFT_ITEM_CONFIG;
const shownCount = C.topItems;
const out: unknown[] = [];
for (const c of CASES) {
  for (const role of FIXTURE_ROLES) {
    const zero = <K extends 'analyticWeight' | 'contextWeight'>(key: K): DraftItemConfig => ({
      ...C,
      [key]: { ...C[key], [role]: 0 },
    });
    const variants = {
      base: C,
      noValue: zero('analyticWeight'),
      noContext: zero('contextWeight'),
      noLift: { ...C, liftWeight: { profile: 0, team: 0, me: 0 } },
    };
    for (const game of c.games) {
      const lineup = game.lineup(role);
      const owned = followedItems(role, baseLineup(role), SLOT - 1);
      const g = gameAt(role, lineup, SLOT, owned);
      const runs = Object.fromEntries(
        Object.entries(variants).map(([k, config]) => [
          k,
          recommendDraftItems({
            ...inputOf(g, { priors: PRIORS[role] }),
            config: { ...config, topItems: 1000 },
          }).picks,
        ]),
      ) as Record<keyof typeof variants, readonly DraftPick[]>;
      const parts = (id: ItemId) => {
        const of = (k: keyof typeof variants) => runs[k].find((p) => p.itemId === id);
        const p = of('base');
        if (p === undefined) return null;
        const value = p.score - (of('noValue')?.score ?? 0);
        const context = p.score - (of('noContext')?.score ?? 0);
        const lift = p.score - (of('noLift')?.score ?? 0);
        const logPrior = Math.log(Math.max(p.prior?.p ?? 1e-9, 1e-9));
        return {
          score: p.score,
          logPrior,
          lift,
          value,
          context,
          timing: p.score - logPrior - lift - value - context,
        };
      };
      const lastShown = runs.base[shownCount - 1];
      for (const id of c.items) {
        const rank = runs.base.findIndex((p) => p.itemId === id) + 1;
        out.push({
          case: c.name,
          role,
          game: game.label,
          item: entryOf(id)?.name ?? String(id),
          rank,
          n: runs.base.length,
          shown: rank > 0 && rank <= shownCount,
          parts: parts(id),
          lastShown:
            lastShown === undefined
              ? null
              : { item: entryOf(lastShown.itemId)?.name, ...parts(lastShown.itemId) },
        });
      }
    }
  }
}
console.log(JSON.stringify(out));
```

## `ablate.ts`

Which weight group moves a report cell between the weights of the tree it runs in and a calibration run. The follow-up ran it in a worktree of `fb9b3b4`: `npx tsx data/raw/scratch/ablate.ts JUNGLE 5 <repo>/data/raw/reports/calibration-phase4.json` (and `SUPPORT 4`).

```ts
// Scratch (D-177 phase 4 follow-up): which weight group moves a report cell between two weight sets.
// From weights A (the shipped ones of the tree it runs in), each group is set to its value in B alone
// ("A + group"), and from B each group is set back to A ("B - group"). Top-3 agreement of the cell.
// Usage (from the tree root): npx tsx data/raw/scratch/ablate.ts ROLE SLOT B.json
import { readFileSync } from 'node:fs';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  type DraftItemConfig,
} from '../../../packages/engine/src/index';
import type { Role } from '../../../packages/shared/src/index';
import { loadDecisions, sample } from '../../../packages/etl/src/item-harness/report';
import { loadModelData, trainingPriors } from '../../../packages/etl/src/item-model-report';
import type { DecisionRecord } from '../../../packages/etl/src/item-harness/types';

const [roleArg, slotArg, bPath] = process.argv.slice(2);
const role = roleArg as Role;
const slot = Number(slotArg);
const A: DraftItemConfig = DEFAULT_DRAFT_ITEM_CONFIG;
const B: DraftItemConfig = { ...A, ...JSON.parse(readFileSync(bPath ?? '', 'utf8')) };
const data = loadModelData('data/public/16.24', 'data/public/champion-tags.json');
const train: DecisionRecord[] = [];
await loadDecisions('data/raw/item-harness', ['16.23'], data.shop, 5, (r) => {
  if (r.role === role) train.push(r);
});
const test = await loadDecisions('data/raw/item-harness', ['16.24'], data.shop, 5);
const priors = trainingPriors(data, train, [role], ['16.23']).get(role);
const quest = Object.entries(data.itemClasses.items)
  .filter(([, c]) => c.cls === 'quest_line')
  .map(([id]) => Number(id));
const records = sample(test.get(`${role}|${slot}`) ?? [], 400);
const top3 = (config: DraftItemConfig): number => {
  let hits = 0;
  for (const r of records) {
    const { goldDiff: _h, ...state } = r.state;
    const picks = recommendDraftItems({
      state,
      shop: data.shop,
      profiles: data.profiles,
      items: data.items,
      role,
      lane: r.lane,
      exclude: quest,
      stage: 'finished',
      config: { ...config, topItems: 3 },
      ...(priors !== undefined ? { priors } : {}),
      ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
    }).picks;
    if (picks.some((p) => p.itemId === r.bought)) hits += 1;
  }
  return (100 * hits) / records.length;
};
// Role-keyed groups take only this role's value; the others are shared.
type Key = keyof DraftItemConfig;
const ROLE_KEYED: Key[] = [
  'termWeights',
  'analyticWeight',
  'contextWeight',
  'affordWeight',
  'laneValueWeight',
];
const SHARED: Key[] = ['liftWeight', 'priorStrength', 'analyticTemperature'];
const swap = (from: DraftItemConfig, to: DraftItemConfig, key: Key): DraftItemConfig =>
  ROLE_KEYED.includes(key)
    ? {
        ...from,
        [key]: { ...(from[key] as object), [role]: (to[key] as Record<string, unknown>)[role] },
      }
    : { ...from, [key]: to[key] };
console.log(
  `${role} slot ${slot}, n ${records.length}: A ${top3(A).toFixed(1)}, B ${top3(B).toFixed(1)}`,
);
for (const key of [...ROLE_KEYED, ...SHARED]) {
  console.log(
    `${key}: A + group ${top3(swap(A, B, key)).toFixed(1)} | B - group ${top3(swap(B, A, key)).toFixed(1)}`,
  );
}
```

## Worktrees used by the follow-up

```
git worktree add --detach data/raw/scratch/wt0 506ecd3   # phase 0
git worktree add --detach data/raw/scratch/wt2 fb9b3b4   # phase 2 weights
(cd data/raw/scratch/wt0 && pnpm install --offline --frozen-lockfile)
(cd data/raw/scratch/wt2 && pnpm install --offline --frozen-lockfile)
# data: wt2 links data/public and data/raw/item-harness to the main tree (same 16.24 shop);
# wt0 gets its own data/public/16.24 with the version 2 shop of 506ecd3
# (git show 506ecd3:packages/engine/test/fixtures/item-model/item-shop.json), and copies of
# items.json, item-classes.json, champion-profiles.json and champion-tags.json (identical content).
(cd data/raw/scratch/wt0 && pnpm etl item-model-report --per-cell=400 --priors=off)   # phase 0 value model alone
(cd data/raw/scratch/wt0 && pnpm etl item-model-report --per-cell=400)                # reproduces final-all.txt
# lift grid 0..128: copy the current item-model-calibrate.ts into wt2, set
# const grid = [0, 1, 2, 4, 8, 16, 32, 64, 128], then in wt2:
pnpm etl item-model-calibrate --train=16.23 --test=16.24 --roles=SUPPORT,TOP,JUNGLE --per-cell=300 --steps=60 --out=<repo>/data/raw/reports/calibration-phase4-grid128.json
git worktree remove --force data/raw/scratch/wt0; git worktree remove --force data/raw/scratch/wt2
```

## Stand-out pick (D-178)

Run from the repository root with `npx tsx`. `standout-measure.ts` writes `data/raw/scratch/standout-decisions.jsonl` (one line per recorded decision, about 40 minutes); the tables of `d177-standout-pick.md` aggregate it per cell and threshold.

### `standout-measure.ts`

Recorded 16.24 decisions: shown options, pick, neutral game, item ranked fourth, poll 5 s later and two more minions.

```ts
// Scratch (D-177 stand-out pick): per recorded 16.24 decision (up to 400 per cell, the report's sample),
// the screen's options, the stand-out candidate (no threshold), the same in a neutral game, the item
// ranked fourth, and the candidate after a poll 5 s later and after two more minions. JSON lines.
import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  standoutPick,
  type DraftItemInput,
} from '../../../packages/engine/src/index';
import type { Role } from '../../../packages/shared/src/index';
import { loadDecisions, sample } from '../../../packages/etl/src/item-harness/report';
import { loadModelData, trainingPriors } from '../../../packages/etl/src/item-model-report';
import type { DecisionRecord } from '../../../packages/etl/src/item-harness/types';

const data = loadModelData('data/public/16.24', 'data/public/champion-tags.json');
const roles: Role[] = ['SUPPORT', 'TOP', 'JUNGLE'];
const train: DecisionRecord[] = [];
const test = await loadDecisions('data/raw/item-harness', ['16.24'], data.shop, 5);
await loadDecisions('data/raw/item-harness', ['16.23'], data.shop, 5, (r) => {
  if (roles.includes(r.role)) train.push(r);
});
const priors = trainingPriors(data, train, roles, ['16.23']);
const quest = Object.entries(data.itemClasses.items)
  .filter(([, c]) => c.cls === 'quest_line')
  .map(([id]) => Number(id));

const inputOf = (r: DecisionRecord, state = r.state): DraftItemInput => {
  const { goldDiff: _h, ...live } = state;
  const prior = priors.get(r.role);
  return {
    state: live,
    shop: data.shop,
    profiles: data.profiles,
    items: data.items,
    role: r.role,
    lane: r.lane,
    exclude: quest,
    stage: 'finished',
    config: DEFAULT_DRAFT_ITEM_CONFIG,
    ...(prior !== undefined ? { priors: prior } : {}),
    ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
  };
};
const shownOf = (input: DraftItemInput): number[] => {
  const res = recommendDraftItems(input);
  return [...res.picks.map((p) => p.itemId), ...(res.boots === null ? [] : [res.boots.itemId])];
};
const lines: string[] = [];
let msStandout = 0;
let calls = 0;
for (const role of roles) {
  for (const slot of [1, 2, 3, 4, 5]) {
    for (const r of sample(test.get(`${role}|${slot}`) ?? [], 400)) {
      const input = inputOf(r);
      const shown = shownOf(input);
      const t = performance.now();
      const pick = standoutPick(input, { shown, threshold: -Infinity });
      msStandout += performance.now() - t;
      calls += 1;
      const neutral = standoutPick(input, { shown, threshold: -Infinity, neutralGame: true });
      const fourth = recommendDraftItems({
        ...input,
        config: { ...DEFAULT_DRAFT_ITEM_CONFIG, topItems: 4 },
      }).picks[3]?.itemId;
      const later = inputOf(r, { ...r.state, time: r.state.time + 5 });
      const minions = inputOf(r, {
        ...r.state,
        me: { ...r.state.me, cs: (r.state.me.cs ?? 0) + 2 },
      });
      const p5 = standoutPick(later, { shown: shownOf(later), threshold: -Infinity });
      const pcs = standoutPick(minions, { shown: shownOf(minions), threshold: -Infinity });
      lines.push(
        JSON.stringify({
          role,
          slot,
          bought: r.bought,
          shown,
          fourth,
          pick: pick && { id: pick.itemId, c: pick.context, term: pick.term, signal: pick.signal },
          neutral: neutral && { id: neutral.itemId, c: neutral.context, signal: neutral.signal },
          later: p5 && { id: p5.itemId, c: p5.context },
          minions: pcs && { id: pcs.itemId, c: pcs.context },
        }),
      );
    }
    console.error(`${role} ${slot} done`);
  }
}
writeFileSync('data/raw/scratch/standout-decisions.jsonl', lines.join('\n') + '\n');
console.log(`${calls} decisions, standout ${(msStandout / calls).toFixed(1)} ms per call`);
```

### `standout-probe.ts`

Probe games with priors: the pick, its reason, and the rank of each case's best item by context part.

```ts
// Scratch (D-177 stand-out pick): the probe games (slot 2, the role's priors), the stand-out
// candidate in each context, its context part, term and signal, and whether it is one of the
// property-selected probe items. Games and property selections as in situational-probe.ts.
import type {
  ChampionId,
  ChampionProfile,
  ItemEffect,
  ItemId,
} from '../../../packages/shared/src/index';
import {
  FIXTURE_ROLES,
  MIXED_DAMAGE,
  PRIORS,
  SHOP,
  allyTeam,
  baseLineup,
  enemyTeam,
  entryOf,
  followedItems,
  gameAt,
  inputOf,
  profile,
  type FixtureRole,
  type Lineup,
} from '../../../packages/engine/test/item-model-fixture';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  prepareDraft,
  recommendDraftItems,
  standoutPick,
} from '../../../packages/engine/src/index';

const LOW_HEALTH: ItemId[] = Object.entries(SHOP.items)
  .filter(
    ([, e]) =>
      (e.kind === 'legendary' || e.kind === 'boots') &&
      e.effects.some(
        (f) =>
          f.conditions.healthBelow !== undefined &&
          (f.kinds.includes('selfHeal') || f.kinds.includes('selfShield')),
      ),
  )
  .map(([id]) => Number(id));
const withMagnitude = (test: (m: ItemEffect['magnitudes']) => boolean): ItemId[] =>
  Object.entries(SHOP.items)
    .filter(
      ([, e]) =>
        (e.kind === 'legendary' || e.kind === 'boots') && e.effects.some((f) => test(f.magnitudes)),
    )
    .map(([id]) => Number(id));
const ATTACK_SPEED_REDUCTION = withMagnitude((m) => m.attackSpeedSlow !== undefined);
const HEALING_RECEIVED = withMagnitude((m) => m.received !== undefined);
type Classes = readonly ChampionProfile['class'][];
const ofClass = (c: Classes) => (id: ChampionId) => c.includes(profile(id).class);
const notOfClass = (c: Classes) => (id: ChampionId) => !c.includes(profile(id).class);
function enemiesWhere(role: FixtureRole, test: (id: ChampionId) => boolean): Lineup {
  const base = baseLineup(role);
  const used = new Set<ChampionId>([base.me, ...base.allies.map((a) => a.championId)]);
  return {
    ...base,
    enemies: enemyTeam(
      (r) => MIXED_DAMAGE[r],
      used,
      (id) => test(id),
    ),
  };
}
function alliesWhere(role: FixtureRole, test: (id: ChampionId) => boolean): Lineup {
  const base = baseLineup(role);
  const used = new Set<ChampionId>([base.me, ...base.enemies.map((e) => e.championId)]);
  return { ...base, allies: allyTeam(role, used, (id) => test(id)) };
}
const CASES = [
  {
    name: 'Low-health heal or shield',
    items: LOW_HEALTH,
    games: [
      {
        label: 'burst enemies',
        lineup: (r: FixtureRole) => enemiesWhere(r, ofClass(['assassin', 'mage'])),
      },
      {
        label: 'no burst enemy',
        lineup: (r: FixtureRole) => enemiesWhere(r, notOfClass(['assassin', 'mage'])),
      },
    ],
  },
  {
    name: 'Attack-speed reduction',
    items: ATTACK_SPEED_REDUCTION,
    games: [
      {
        label: 'basic-attack enemies',
        lineup: (r: FixtureRole) => enemiesWhere(r, ofClass(['marksman', 'fighter'])),
      },
      {
        label: 'caster enemies',
        lineup: (r: FixtureRole) => enemiesWhere(r, ofClass(['mage', 'enchanter'])),
      },
    ],
  },
  {
    name: 'Healing and shielding received',
    items: HEALING_RECEIVED,
    games: [
      {
        label: 'enchanter allies',
        lineup: (r: FixtureRole) => alliesWhere(r, ofClass(['enchanter'])),
      },
      {
        label: 'no enchanter ally',
        lineup: (r: FixtureRole) => alliesWhere(r, notOfClass(['enchanter'])),
      },
    ],
  },
];
const ALL = new Set([...LOW_HEALTH, ...ATTACK_SPEED_REDUCTION, ...HEALING_RECEIVED]);
const name = (id: ItemId) => entryOf(id)?.name ?? String(id);
console.log(
  `Property-selected items: low-health ${LOW_HEALTH.map(name).join(', ')}; attack-speed reduction ${ATTACK_SPEED_REDUCTION.map(name).join(', ')}; healing received ${HEALING_RECEIVED.map(name).join(', ')}.`,
);
const rows: string[] = [];
for (const c of CASES) {
  for (const role of FIXTURE_ROLES) {
    for (const g of c.games) {
      const game = gameAt(role, g.lineup(role), 2, followedItems(role, baseLineup(role), 1));
      const input = {
        ...inputOf(game, { priors: PRIORS[role] }),
        config: DEFAULT_DRAFT_ITEM_CONFIG,
      };
      const res = recommendDraftItems(input);
      const shown = [...res.picks.map((p) => p.itemId), ...(res.boots ? [res.boots.itemId] : [])];
      const pick = standoutPick(input, { shown, threshold: -Infinity });
      // Where the case's own items stand among the not-shown candidates, by context part: take the
      // pick, add it to the excluded options, repeat (the standard deviation is over all candidates,
      // so every context part is on the same scale).
      let bestOwn: { id: ItemId; c: number; rank: number } | null = null;
      const seen = [...shown];
      for (let k = 1; k <= 120 && bestOwn === null; k += 1) {
        const next = standoutPick(input, { shown: seen, threshold: -Infinity });
        if (next === null) break;
        if (c.items.includes(next.itemId)) bestOwn = { id: next.itemId, c: next.context, rank: k };
        seen.push(next.itemId);
      }
      const f = prepareDraft(input).field;
      rows.push(
        `| ${c.name} | ${role} | ${g.label} | ${f.physicalShare.toFixed(2)} / ${f.burst.toFixed(2)} | ${res.picks.map((p) => name(p.itemId)).join(', ')} | ${pick ? `${name(pick.itemId)} | ${pick.context.toFixed(2)} | ${pick.term} | ${pick.signal} (${pick.signals[pick.signal].toFixed(2)})` : '- | - | - | -'} | ${pick && c.items.includes(pick.itemId) ? 'yes, this case' : pick && ALL.has(pick.itemId) ? 'yes, another case' : 'no'} | ${bestOwn ? `${name(bestOwn.id)}: ${bestOwn.c.toFixed(2)}, ${bestOwn.rank}` : '-'} |`,
      );
    }
  }
}
console.log(
  '| Case | Role | Game | Enemy physical share / burst | Shown (top 3) | Stand-out candidate | Context (sd) | Term | Signal (part, sd) | Property-selected | Best item of the case: context (sd), rank by context |',
);
console.log('| --- | --- | --- | --- | --- | --- | ---: | --- | --- | --- | --- |');
console.log(rows.join('\n'));
```

### `standout-scenarios.ts`

The 12 named scenarios: shown options, pick and reason.

```ts
// Scratch (D-177 stand-out pick): the 12 named scenarios, the shown options and the stand-out candidate with its reason.
import { join } from 'node:path';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  standoutPick,
} from '../../../packages/engine/src/index';
import type { Role } from '../../../packages/shared/src/index';
import {
  isLegendaryDecision,
  legendarySlot,
  readDecisions,
} from '../../../packages/etl/src/item-harness/report';
import { loadModelData, trainingPriors } from '../../../packages/etl/src/item-model-report';
import type { DecisionRecord } from '../../../packages/etl/src/item-harness/types';
import { SCENARIOS } from '../../../packages/etl/src/commands/item-model-scenarios';

const data = loadModelData('data/public/16.24', 'data/public/champion-tags.json');
const roles: Role[] = ['SUPPORT', 'TOP', 'JUNGLE'];
const dir = join('data', 'raw', 'item-harness');
const train: DecisionRecord[] = [];
for await (const r of readDecisions(dir, ['16.23'])) if (roles.includes(r.role)) train.push(r);
const test: DecisionRecord[] = [];
for await (const r of readDecisions(dir, ['16.24'])) if (roles.includes(r.role)) test.push(r);
const exclude = Object.entries(data.itemClasses.items)
  .filter(([, c]) => c.cls === 'quest_line')
  .map(([id]) => Number(id));
const priors = trainingPriors(data, train, roles, ['16.23']);
const name = (id: number): string => data.items[String(id)]?.name ?? String(id);
const out: string[] = [
  '| Scenario | Shown (top 3) | Stand-out candidate | Context (sd) | Term | Signal (part, sd) | Bought |',
  '| --- | --- | --- | ---: | --- | --- | --- |',
];
for (const spec of SCENARIOS) {
  const record = test
    .filter(
      (r) =>
        r.role === spec.role &&
        r.champ === spec.champion &&
        isLegendaryDecision(r, data.shop) &&
        Math.min(5, legendarySlot(r, data.shop)) === spec.slot &&
        (spec.enemies === undefined || spec.enemies(r, data)),
    )
    .sort((a, b) => a.m - b.m || a.decisionAt - b.decisionAt)[0];
  if (record === undefined) {
    out.push(`| ${spec.name} | (no recorded decision) | | | | | |`);
    continue;
  }
  const { goldDiff: _hidden, ...state } = record.state;
  const prior = priors.get(spec.role);
  const input = {
    state,
    shop: data.shop,
    profiles: data.profiles,
    items: data.items,
    role: spec.role,
    lane: record.lane,
    exclude,
    config: DEFAULT_DRAFT_ITEM_CONFIG,
    stage: 'finished' as const,
    ...(prior !== undefined ? { priors: prior } : {}),
    ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
  };
  const res = recommendDraftItems(input);
  const shown = [...res.picks.map((p) => p.itemId), ...(res.boots ? [res.boots.itemId] : [])];
  const p = standoutPick(input, { shown, threshold: -Infinity });
  out.push(
    `| ${spec.name} | ${res.picks.map((x) => name(x.itemId)).join(', ')} | ${p ? `${name(p.itemId)} | ${p.context.toFixed(2)} | ${p.term} | ${p.signal} (${p.signals[p.signal].toFixed(2)})` : '- | - | - | -'} | ${name(record.bought)} |`,
  );
}
console.log(out.join('\n'));
```

### `standout-bench.ts`

Cost of one snapshot plus the pick on the fixture inputs.

```ts
// Scratch (D-177 stand-out pick): cost of one Game-screen snapshot plus the stand-out pick (finished items, boots, both scenarios)
// on the committed fixture inputs, per role and slot. Usage: npx tsx snapshot-bench.ts [config.json]
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  standoutPick,
  type DraftItemConfig,
} from '../../../packages/engine/src/index';
import {
  FIXTURE_ROLES,
  PRIORS,
  baseLineup,
  followedItems,
  gameAt,
  inputOf,
} from '../../../packages/engine/test/item-model-fixture';

const path = process.argv[2];
const config: DraftItemConfig =
  path === undefined
    ? DEFAULT_DRAFT_ITEM_CONFIG
    : { ...DEFAULT_DRAFT_ITEM_CONFIG, ...JSON.parse(readFileSync(path, 'utf8')) };
const REPS = 30;
const rows: string[] = [];
const all: number[] = [];
for (const role of FIXTURE_ROLES) {
  const lineup = baseLineup(role);
  for (const slot of [1, 2, 3, 4, 5]) {
    const game = gameAt(role, lineup, slot, followedItems(role, lineup, slot - 1));
    const base = inputOf(game, { priors: PRIORS[role], config });
    // The screen's call: default list length, both scenarios.
    const input = { ...base, config, scenarios: true, stage: 'finished' as const };
    const snapshot = (): void => {
      const r = recommendDraftItems(input);
      const shown = [...r.picks.map((p) => p.itemId), ...(r.boots ? [r.boots.itemId] : [])];
      standoutPick(input, { shown, threshold: 0.5 });
    };
    for (let i = 0; i < 5; i += 1) snapshot();
    const times: number[] = [];
    for (let i = 0; i < REPS; i += 1) {
      const t = performance.now();
      snapshot();
      times.push(performance.now() - t);
    }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(REPS / 2)] ?? 0;
    all.push(median);
    rows.push(
      `${role} slot ${slot}: median ${median.toFixed(1)} ms (min ${times[0]?.toFixed(1)}, max ${times[REPS - 1]?.toFixed(1)})`,
    );
  }
}
console.log(rows.join('\n'));
console.log(`range of medians: ${Math.min(...all).toFixed(1)}-${Math.max(...all).toFixed(1)} ms`);
```

## Stand-out pick, second round (D-178, BL-082)

Run from the repository root with `npx tsx`. `reference-field.ts` writes `data/raw/scratch/reference-field.json`; `standout2-measure.ts` writes `data/raw/scratch/standout2-decisions.jsonl` (one line per recorded decision, about 40 minutes) and prints the per-call cost; `standout2-tables.ts` aggregates it; `standout2-owner.ts` prints the owner sample. Outputs kept for the report: `standout2-probe.out.txt`, `standout2-scenarios.out.txt`, `standout2-bench.out.txt`, `standout2-tables.out.txt`, `standout2-owner.out.txt`.

### `bench-field.ts`

Cost check before the reference-field measurement: buildContext + battlefield per recorded 16.23 decision.

```ts
import { performance } from 'node:perf_hooks';
import {
  buildContext,
  battlefield,
  DEFAULT_DRAFT_ITEM_CONFIG,
} from '../../../packages/engine/src/index';
import { loadModelData } from '../../../packages/etl/src/item-model-report';
import { readDecisions } from '../../../packages/etl/src/item-harness/report';
import type { DraftItemInput } from '../../../packages/engine/src/index';

const data = loadModelData('data/public/16.24', 'data/manual/champion-tags.json');
let n = 0,
  ms = 0;
for await (const r of readDecisions('data/raw/item-harness', ['16.23'])) {
  if (n >= 300) break;
  if (!['SUPPORT', 'TOP', 'JUNGLE'].includes(r.role)) continue;
  const { goldDiff: _h, ...live } = r.state;
  const input = {
    state: live,
    shop: data.shop,
    profiles: data.profiles,
    items: data.items,
    role: r.role,
    lane: r.lane,
    stage: 'finished' as const,
  } as DraftItemInput;
  const t = performance.now();
  const ctx = buildContext(input, DEFAULT_DRAFT_ITEM_CONFIG);
  battlefield(ctx, data.shop);
  ms += performance.now() - t;
  n += 1;
}
console.log(`${n} records, ${(ms / n).toFixed(3)} ms each`);
```

### `reference-field.ts`

The measured average enemy field per role on the 16.23 decisions (mean and spread of every signal neutralField replaces), printed beside the neutral values and written to reference-field.json.

```ts
// Scratch (D-178 round 2, BL-082): the measured average enemy field per role
// on the recorded 16.23 decisions — every signal `neutralField` replaces,
// mean and spread — printed beside the neutral values, and written to
// data/raw/scratch/reference-field.json for the other stand-out scripts.
import { writeFileSync } from 'node:fs';
import {
  buildContext,
  battlefield,
  DEFAULT_DRAFT_ITEM_CONFIG,
  neutralField,
  type Battlefield,
  type DraftItemInput,
} from '../../../packages/engine/src/index';
import type { Role } from '../../../packages/shared/src/index';
import { loadModelData } from '../../../packages/etl/src/item-model-report';
import { readDecisions } from '../../../packages/etl/src/item-harness/report';

const data = loadModelData('data/public/16.24', 'data/manual/champion-tags.json');
const SIGNALS = [
  'physicalShare',
  'healing',
  'shields',
  'burst',
  'crowdControl',
  'autoReliance',
  'critShare',
  'allyHealing',
  'allyShielding',
  'alliesPhysical',
] as const;

interface Acc {
  n: number;
  sum: Record<string, number>;
  sq: Record<string, number>;
  bring: Map<string, number>;
}
const byRole = new Map<Role, Acc>();
for await (const r of readDecisions('data/raw/item-harness', ['16.23'])) {
  const { goldDiff: _h, ...live } = r.state;
  const input = {
    state: live,
    shop: data.shop,
    profiles: data.profiles,
    items: data.items,
    role: r.role,
    lane: r.lane,
    stage: 'finished' as const,
  } as DraftItemInput;
  const ctx = buildContext(input, DEFAULT_DRAFT_ITEM_CONFIG);
  const f = battlefield(ctx, data.shop);
  const acc = byRole.get(r.role) ?? { n: 0, sum: {}, sq: {}, bring: new Map() };
  acc.n += 1;
  for (const s of SIGNALS) {
    const v = f[s];
    acc.sum[s] = (acc.sum[s] ?? 0) + v;
    acc.sq[s] = (acc.sq[s] ?? 0) + v * v;
  }
  for (const family of f.alliesBring) acc.bring.set(family, (acc.bring.get(family) ?? 0) + 1);
  byRole.set(r.role, acc);
}

const neutral = neutralField({} as Battlefield, DEFAULT_DRAFT_ITEM_CONFIG);
const out: Record<string, unknown> = {};
const lines: string[] = [
  '| Role | n | Signal | Reference mean | Spread (sd) | Neutral value |',
  '| --- | ---: | --- | ---: | ---: | ---: |',
];
for (const [role, acc] of [...byRole.entries()].sort()) {
  const entry: Record<string, unknown> = { n: acc.n, signals: {}, alliesBring: {} };
  for (const s of SIGNALS) {
    const mean = (acc.sum[s] ?? 0) / acc.n;
    const variance = Math.max(0, (acc.sq[s] ?? 0) / acc.n - mean * mean);
    const neutralValue = neutral[s];
    entry.signals[s] = { mean, sd: Math.sqrt(variance) };
    lines.push(
      `| ${role} | ${acc.n} | ${s} | ${mean.toFixed(3)} | ${Math.sqrt(variance).toFixed(3)} | ${neutralValue.toFixed(3)} |`,
    );
  }
  const bring: Record<string, number> = {};
  for (const [family, count] of [...acc.bring.entries()].sort((a, b) => b[1] - a[1])) {
    const share = count / acc.n;
    bring[family] = share;
    lines.push(
      `| ${role} | ${acc.n} | alliesBring:${family} | ${share >= 0.5 ? 'yes' : 'no'} (${share.toFixed(3)}) | - | no |`,
    );
  }
  entry.alliesBring = bring;
  out[role] = entry;
}
console.log(lines.join('\n'));
writeFileSync('data/raw/scratch/reference-field.json', JSON.stringify(out, null, 2) + '\n');
console.log('wrote data/raw/scratch/reference-field.json');
```

### `standout2-probe.ts`

The probe games (slot 2, the role's priors): the stand-out candidate in each context, its context part and reason signal, whether it is one of the property-selected probe items, and the rank by context part of the case's best item. Writes the stop-rule counts.

```ts
// Scratch (D-178 round 2, BL-082): the probe games (slot 2, the role's
// priors), the stand-out candidate in each context, its context part and
// reason signal, whether it is one of the property-selected probe items,
// and the rank by context part of the case's best item. Games and property
// selections as in situational-probe.ts / d177 standout-probe.ts.
import { readFileSync } from 'node:fs';
import type {
  ChampionId,
  ChampionProfile,
  ItemEffect,
  ItemId,
} from '../../../packages/shared/src/index';
import {
  FIXTURE_ROLES,
  MIXED_DAMAGE,
  PRIORS,
  SHOP,
  allyTeam,
  baseLineup,
  enemyTeam,
  entryOf,
  followedItems,
  gameAt,
  inputOf,
  profile,
  type FixtureRole,
  type Lineup,
} from '../../../packages/engine/test/item-model-fixture';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  standoutPick,
  type DraftItemInput,
  type StandoutReference,
} from '../../../packages/engine/src/index';

// The role's measured average field (16.23 decisions, reference-field.ts).
const measured = JSON.parse(
  readFileSync('data/raw/scratch/reference-field.json', 'utf8'),
) as Record<
  string,
  { signals: Record<string, { mean: number }>; alliesBring: Record<string, number> }
>;
const referenceOf = (role: string): StandoutReference => {
  const m = measured[role];
  if (m === undefined) throw new Error(`no reference for ${role}`);
  const s = m.signals;
  return {
    physicalShare: s.physicalShare?.mean ?? 0.55,
    healing: s.healing?.mean ?? 0.3,
    shields: s.shields?.mean ?? 0.2,
    burst: s.burst?.mean ?? 0.35,
    crowdControl: s.crowdControl?.mean ?? 0.55,
    autoReliance: s.autoReliance?.mean ?? 0.4,
    critShare: s.critShare?.mean ?? 0.05,
    allyHealing: s.allyHealing?.mean ?? 0.3,
    allyShielding: s.allyShielding?.mean ?? 0.2,
    alliesPhysical: s.alliesPhysical?.mean ?? 0.55,
    alliesBring: Object.entries(m.alliesBring)
      .filter(([, share]) => share >= 0.5)
      .map(([family]) => family),
  };
};

const LOW_HEALTH: ItemId[] = Object.entries(SHOP.items)
  .filter(
    ([, e]) =>
      (e.kind === 'legendary' || e.kind === 'boots') &&
      e.effects.some(
        (f) =>
          f.conditions.healthBelow !== undefined &&
          (f.kinds.includes('selfHeal') || f.kinds.includes('selfShield')),
      ),
  )
  .map(([id]) => Number(id));
const withMagnitude = (test: (m: ItemEffect['magnitudes']) => boolean): ItemId[] =>
  Object.entries(SHOP.items)
    .filter(
      ([, e]) =>
        (e.kind === 'legendary' || e.kind === 'boots') && e.effects.some((f) => test(f.magnitudes)),
    )
    .map(([id]) => Number(id));
const ATTACK_SPEED_REDUCTION = withMagnitude((m) => m.attackSpeedSlow !== undefined);
const HEALING_RECEIVED = withMagnitude((m) => m.received !== undefined);
type Classes = readonly ChampionProfile['class'][];
const ofClass = (c: Classes) => (id: ChampionId) => c.includes(profile(id).class);
const notOfClass = (c: Classes) => (id: ChampionId) => !c.includes(profile(id).class);
function enemiesWhere(role: FixtureRole, test: (id: ChampionId) => boolean): Lineup {
  const base = baseLineup(role);
  const used = new Set<ChampionId>([base.me, ...base.allies.map((a) => a.championId)]);
  return {
    ...base,
    enemies: enemyTeam(
      (r) => MIXED_DAMAGE[r],
      used,
      (id) => test(id),
    ),
  };
}
function alliesWhere(role: FixtureRole, test: (id: ChampionId) => boolean): Lineup {
  const base = baseLineup(role);
  const used = new Set<ChampionId>([base.me, ...base.enemies.map((e) => e.championId)]);
  return { ...base, allies: allyTeam(role, used, (id) => test(id)) };
}
const CASES = [
  {
    name: 'Low-health heal or shield',
    items: LOW_HEALTH,
    games: [
      {
        label: 'burst enemies',
        lineup: (r: FixtureRole) => enemiesWhere(r, ofClass(['assassin', 'mage'])),
      },
      {
        label: 'no burst enemy',
        lineup: (r: FixtureRole) => enemiesWhere(r, notOfClass(['assassin', 'mage'])),
      },
    ],
  },
  {
    name: 'Attack-speed reduction',
    items: ATTACK_SPEED_REDUCTION,
    games: [
      {
        label: 'basic-attack enemies',
        lineup: (r: FixtureRole) => enemiesWhere(r, ofClass(['marksman', 'fighter'])),
      },
      {
        label: 'caster enemies',
        lineup: (r: FixtureRole) => enemiesWhere(r, ofClass(['mage', 'enchanter'])),
      },
    ],
  },
  {
    name: 'Healing and shielding received',
    items: HEALING_RECEIVED,
    games: [
      {
        label: 'enchanter allies',
        lineup: (r: FixtureRole) => alliesWhere(r, ofClass(['enchanter'])),
      },
      {
        label: 'no enchanter ally',
        lineup: (r: FixtureRole) => alliesWhere(r, notOfClass(['enchanter'])),
      },
    ],
  },
];
const ALL = new Set([...LOW_HEALTH, ...ATTACK_SPEED_REDUCTION, ...HEALING_RECEIVED]);
const name = (id: ItemId) => entryOf(id)?.name ?? String(id);
console.log(
  `Property-selected items: low-health ${LOW_HEALTH.map(name).join(', ')}; attack-speed reduction ${ATTACK_SPEED_REDUCTION.map(name).join(', ')}; healing received ${HEALING_RECEIVED.map(name).join(', ')}.`,
);
const THRESHOLDS = [0.5, 1.0, 1.5, 2.0];
const rows: string[] = [];
// Stop-rule counts: [threshold][for|contrast] -> picks that are property-selected of that case.
const counts: Record<number, { for: number; contrast: number; forN: number; contrastN: number }> =
  Object.fromEntries(THRESHOLDS.map((t) => [t, { for: 0, contrast: 0, forN: 0, contrastN: 0 }]));
for (const c of CASES) {
  for (const role of FIXTURE_ROLES) {
    for (const [gi, g] of c.games.entries()) {
      const forGame = gi === 0;
      const game = gameAt(role, g.lineup(role), 2, followedItems(role, baseLineup(role), 1));
      const input: DraftItemInput = {
        ...inputOf(game, { priors: PRIORS[role] }),
        config: DEFAULT_DRAFT_ITEM_CONFIG,
      };
      const res = recommendDraftItems(input);
      const shown = [...res.picks.map((p) => p.itemId), ...(res.boots ? [res.boots.itemId] : [])];
      const reference = referenceOf(role);
      const pick = standoutPick(input, { shown, threshold: -Infinity, reference });
      // Where the case's own items stand among the not-shown candidates, by context part.
      let bestOwn: { id: ItemId; c: number; rank: number } | null = null;
      const seen = [...shown];
      for (let k = 1; k <= 120 && bestOwn === null; k += 1) {
        const next = standoutPick(input, { shown: seen, threshold: -Infinity, reference });
        if (next === null) break;
        if (c.items.includes(next.itemId)) bestOwn = { id: next.itemId, c: next.context, rank: k };
        seen.push(next.itemId);
      }
      const own = pick !== null && c.items.includes(pick.itemId);
      const other = pick !== null && !own && ALL.has(pick.itemId);
      for (const t of THRESHOLDS) {
        if (pick !== null && pick.context >= t) {
          if (forGame) counts[t].forN += 1;
          else counts[t].contrastN += 1;
          if (own) {
            if (forGame) counts[t].for += 1;
            else counts[t].contrast += 1;
          }
        }
      }
      rows.push(
        `| ${c.name} | ${role} | ${g.label} | ${res.picks.map((p) => name(p.itemId)).join(', ')} | ${pick ? `${name(pick.itemId)} | ${pick.context.toFixed(2)} | ${pick.signal} (${pick.signalPart.toFixed(2)})` : '- | - | - | -'} | ${own ? 'yes, this case' : other ? 'yes, another case' : 'no'} | ${bestOwn ? `${name(bestOwn.id)}: ${bestOwn.c.toFixed(2)}, ${bestOwn.rank}` : '-'} |`,
      );
    }
  }
}
console.log(
  '| Case | Role | Game | Shown (top 3) | Stand-out candidate | Context (sd) | Signal (part, sd) | Property-selected | Best item of the case: context (sd), rank by context |',
);
console.log('| --- | --- | --- | --- | --- | ---: | --- | --- | --- |');
console.log(rows.join('\n'));
console.log('\nStop-rule counts (property-selected of the case, pick exists at threshold):');
for (const t of THRESHOLDS) {
  const c = counts[t];
  console.log(
    `- ${t} sd: for games ${c.for}/9 (picks in ${c.forN}/9), contrasting ${c.contrast}/9 (picks in ${c.contrastN}/9)`,
  );
}
```

### `standout2-scenarios.ts`

The 12 named scenarios: shown options, stand-out candidate, context part, reason signal and the item bought.

```ts
// Scratch (D-178 round 2, BL-082): the 12 named scenarios, the shown options
// and the stand-out candidate with its reason.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  standoutPick,
  type StandoutReference,
} from '../../../packages/engine/src/index';
import type { Role } from '../../../packages/shared/src/index';
import {
  isLegendaryDecision,
  legendarySlot,
  readDecisions,
} from '../../../packages/etl/src/item-harness/report';
import { loadModelData, trainingPriors } from '../../../packages/etl/src/item-model-report';
import type { DecisionRecord } from '../../../packages/etl/src/item-harness/types';
import { SCENARIOS } from '../../../packages/etl/src/commands/item-model-scenarios';

const measured = JSON.parse(
  readFileSync('data/raw/scratch/reference-field.json', 'utf8'),
) as Record<
  string,
  { signals: Record<string, { mean: number }>; alliesBring: Record<string, number> }
>;
const referenceOf = (role: string): StandoutReference => {
  const m = measured[role];
  if (m === undefined) throw new Error(`no reference for ${role}`);
  const s = m.signals;
  return {
    physicalShare: s.physicalShare?.mean ?? 0.55,
    healing: s.healing?.mean ?? 0.3,
    shields: s.shields?.mean ?? 0.2,
    burst: s.burst?.mean ?? 0.35,
    crowdControl: s.crowdControl?.mean ?? 0.55,
    autoReliance: s.autoReliance?.mean ?? 0.4,
    critShare: s.critShare?.mean ?? 0.05,
    allyHealing: s.allyHealing?.mean ?? 0.3,
    allyShielding: s.allyShielding?.mean ?? 0.2,
    alliesPhysical: s.alliesPhysical?.mean ?? 0.55,
    alliesBring: Object.entries(m.alliesBring)
      .filter(([, share]) => share >= 0.5)
      .map(([family]) => family),
  };
};

const data = loadModelData('data/public/16.24', 'data/manual/champion-tags.json');
const roles: Role[] = ['SUPPORT', 'TOP', 'JUNGLE'];
const dir = join('data', 'raw', 'item-harness');
const train: DecisionRecord[] = [];
for await (const r of readDecisions(dir, ['16.23'])) if (roles.includes(r.role)) train.push(r);
const test: DecisionRecord[] = [];
for await (const r of readDecisions(dir, ['16.24'])) if (roles.includes(r.role)) test.push(r);
const exclude = Object.entries(data.itemClasses.items)
  .filter(([, c]) => c.cls === 'quest_line')
  .map(([id]) => Number(id));
const priors = trainingPriors(data, train, roles, ['16.23']);
const name = (id: number): string => data.items[String(id)]?.name ?? String(id);
const out: string[] = [
  '| Scenario | Shown (top 3) | Stand-out candidate | Context (sd) | Signal (part, sd) | Bought |',
  '| --- | --- | --- | ---: | --- | --- |',
];
for (const spec of SCENARIOS) {
  const record = test
    .filter(
      (r) =>
        r.role === spec.role &&
        r.champ === spec.champion &&
        isLegendaryDecision(r, data.shop) &&
        Math.min(5, legendarySlot(r, data.shop)) === spec.slot &&
        (spec.enemies === undefined || spec.enemies(r, data)),
    )
    .sort((a, b) => a.m - b.m || a.decisionAt - b.decisionAt)[0];
  if (record === undefined) {
    out.push(`| ${spec.name} | (no recorded decision) | | | | |`);
    continue;
  }
  const { goldDiff: _hidden, ...state } = record.state;
  const prior = priors.get(spec.role);
  const input = {
    state,
    shop: data.shop,
    profiles: data.profiles,
    items: data.items,
    role: spec.role,
    lane: record.lane,
    exclude,
    config: DEFAULT_DRAFT_ITEM_CONFIG,
    stage: 'finished' as const,
    ...(prior !== undefined ? { priors: prior } : {}),
    ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
  };
  const res = recommendDraftItems(input);
  const shown = [...res.picks.map((p) => p.itemId), ...(res.boots ? [res.boots.itemId] : [])];
  const p = standoutPick(input, {
    shown,
    threshold: -Infinity,
    reference: referenceOf(spec.role),
  });
  out.push(
    `| ${spec.name} | ${res.picks.map((x) => name(x.itemId)).join(', ')} | ${p ? `${name(p.itemId)} | ${p.context.toFixed(2)} | ${p.signal} (${p.signalPart.toFixed(2)})` : '- | - | -'} | ${name(record.bought)} |`,
  );
}
console.log(out.join('\n'));
```

### `bench2.ts`

Quick cost check of the round-2 standoutPick on fixture inputs before the recorded-decisions run.

```ts
import { performance } from 'node:perf_hooks';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  standoutPick,
  type StandoutReference,
} from '../../../packages/engine/src/index';
import {
  FIXTURE_ROLES,
  PRIORS,
  baseLineup,
  followedItems,
  gameAt,
  inputOf,
} from '../../../packages/engine/test/item-model-fixture';

const measured = JSON.parse(readFileSync('data/raw/scratch/reference-field.json', 'utf8'));
const referenceOf = (role: string): StandoutReference => {
  const s = measured[role].signals;
  return {
    physicalShare: s.physicalShare.mean,
    healing: s.healing.mean,
    shields: s.shields.mean,
    burst: s.burst.mean,
    crowdControl: s.crowdControl.mean,
    autoReliance: s.autoReliance.mean,
    critShare: s.critShare.mean,
    allyHealing: s.allyHealing.mean,
    allyShielding: s.allyShielding.mean,
    alliesPhysical: s.alliesPhysical.mean,
    alliesBring: [],
  };
};
for (const role of FIXTURE_ROLES) {
  const lineup = baseLineup(role);
  for (const slot of [1, 3, 5]) {
    const game = gameAt(role, lineup, slot, followedItems(role, lineup, slot - 1));
    const input = { ...inputOf(game, { priors: PRIORS[role] }), config: DEFAULT_DRAFT_ITEM_CONFIG };
    const times: number[] = [];
    for (let i = 0; i < 10; i += 1) {
      const t = performance.now();
      const r = recommendDraftItems(input);
      const shown = [...r.picks.map((p) => p.itemId), ...(r.boots ? [r.boots.itemId] : [])];
      standoutPick(input, { shown, threshold: 0.5, reference: referenceOf(role) });
      times.push(performance.now() - t);
    }
    times.sort((a, b) => a - b);
    console.log(
      `${role} slot ${slot}: median ${(times[5] ?? 0).toFixed(1)} ms, max ${(times[9] ?? 0).toFixed(1)} ms`,
    );
  }
}
```

### `standout2-measure.ts`

Recorded 16.24 decisions (up to 400 per cell, the report's sample): shown options, the stand-out candidate (no threshold), the same after a poll 5 s later and after two more minions, and every 50th decision the same game at the reference team. JSON lines to standout2-decisions.jsonl (about 40 minutes).

```ts
// Scratch (D-178 round 2, BL-082): per recorded 16.24 decision (up to 400
// per cell, the report's sample), the screen's options, the stand-out
// candidate (no threshold), the item ranked fourth is not needed this
// round; the candidate after a poll 5 s later and after two more minions;
// and, on a subset, the same game at the reference team. JSON lines to
// data/raw/scratch/standout2-decisions.jsonl.
import { readFileSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  standoutPick,
  type DraftItemInput,
  type StandoutReference,
} from '../../../packages/engine/src/index';
import type { Role } from '../../../packages/shared/src/index';
import { loadDecisions, sample } from '../../../packages/etl/src/item-harness/report';
import { loadModelData, trainingPriors } from '../../../packages/etl/src/item-model-report';
import type { DecisionRecord } from '../../../packages/etl/src/item-harness/types';

const measured = JSON.parse(
  readFileSync('data/raw/scratch/reference-field.json', 'utf8'),
) as Record<
  string,
  { signals: Record<string, { mean: number }>; alliesBring: Record<string, number> }
>;
const referenceOf = (role: string): StandoutReference => {
  const m = measured[role];
  if (m === undefined) throw new Error(`no reference for ${role}`);
  const s = m.signals;
  return {
    physicalShare: s.physicalShare?.mean ?? 0.55,
    healing: s.healing?.mean ?? 0.3,
    shields: s.shields?.mean ?? 0.2,
    burst: s.burst?.mean ?? 0.35,
    crowdControl: s.crowdControl?.mean ?? 0.55,
    autoReliance: s.autoReliance?.mean ?? 0.4,
    critShare: s.critShare?.mean ?? 0.05,
    allyHealing: s.allyHealing?.mean ?? 0.3,
    allyShielding: s.allyShielding?.mean ?? 0.2,
    alliesPhysical: s.alliesPhysical?.mean ?? 0.55,
    alliesBring: Object.entries(m.alliesBring)
      .filter(([, share]) => share >= 0.5)
      .map(([family]) => family),
  };
};

const data = loadModelData('data/public/16.24', 'data/manual/champion-tags.json');
const roles: Role[] = ['SUPPORT', 'TOP', 'JUNGLE'];
const train: DecisionRecord[] = [];
const test = await loadDecisions('data/raw/item-harness', ['16.24'], data.shop, 5);
await loadDecisions('data/raw/item-harness', ['16.23'], data.shop, 5, (r) => {
  if (roles.includes(r.role)) train.push(r);
});
const priors = trainingPriors(data, train, roles, ['16.23']);
const quest = Object.entries(data.itemClasses.items)
  .filter(([, c]) => c.cls === 'quest_line')
  .map(([id]) => Number(id));

const inputOf = (r: DecisionRecord, state = r.state): DraftItemInput => {
  const { goldDiff: _h, ...live } = state;
  const prior = priors.get(r.role);
  return {
    state: live,
    shop: data.shop,
    profiles: data.profiles,
    items: data.items,
    role: r.role,
    lane: r.lane,
    exclude: quest,
    stage: 'finished',
    config: DEFAULT_DRAFT_ITEM_CONFIG,
    ...(prior !== undefined ? { priors: prior } : {}),
    ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
  };
};
const shownOf = (input: DraftItemInput): number[] => {
  const res = recommendDraftItems(input);
  return [...res.picks.map((p) => p.itemId), ...(res.boots === null ? [] : [res.boots.itemId])];
};
const lines: string[] = [];
let msStandout = 0;
let calls = 0;
let refChecked = 0;
let refNonZero = 0;
for (const role of roles) {
  for (const slot of [1, 2, 3, 4, 5]) {
    for (const r of sample(test.get(`${role}|${slot}`) ?? [], 400)) {
      const input = inputOf(r);
      const shown = shownOf(input);
      const reference = referenceOf(role);
      const t = performance.now();
      const pick = standoutPick(input, { shown, threshold: -Infinity, reference });
      msStandout += performance.now() - t;
      calls += 1;
      const later = inputOf(r, { ...r.state, time: r.state.time + 5 });
      const minions = inputOf(r, {
        ...r.state,
        me: { ...r.state.me, cs: (r.state.me.cs ?? 0) + 2 },
      });
      const p5 = standoutPick(later, {
        shown: shownOf(later),
        threshold: -Infinity,
        reference,
      });
      const pcs = standoutPick(minions, {
        shown: shownOf(minions),
        threshold: -Infinity,
        reference,
      });
      // Every 50th decision: the same game at the reference team.
      let refGame: { c: number } | null = null;
      if (calls % 50 === 0) {
        const rp = standoutPick(input, {
          shown,
          threshold: -Infinity,
          reference,
          referenceGame: true,
        });
        refChecked += 1;
        if (rp !== null && rp.context !== 0) refNonZero += 1;
        refGame = rp === null ? null : { c: rp.context };
      }
      lines.push(
        JSON.stringify({
          role,
          slot,
          m: r.m,
          player: r.player,
          champ: r.champ,
          decisionAt: r.decisionAt,
          bought: r.bought,
          shown,
          pick: pick && {
            id: pick.itemId,
            c: pick.context,
            signal: pick.signal,
            part: pick.signalPart,
          },
          later: p5 && { id: p5.itemId, c: p5.context },
          minions: pcs && { id: pcs.itemId, c: pcs.context },
          refGame,
        }),
      );
    }
    console.error(`${role} ${slot} done`);
  }
}
writeFileSync('data/raw/scratch/standout2-decisions.jsonl', lines.join('\n') + '\n');
console.log(
  `${calls} decisions, standout ${(msStandout / calls).toFixed(1)} ms per call; ` +
    `reference game: ${refNonZero}/${refChecked} non-zero contexts`,
);
```

### `standout2-tables.ts`

Aggregates standout2-decisions.jsonl into the per-threshold tables of d178-standout-round2.md (pick exists, pick = bought for continuity only, bought not shown, reference-team game, stability, reason signals).

```ts
// Scratch (D-178 round 2, BL-082): aggregates data/raw/scratch/standout2-decisions.jsonl
// into the per-threshold tables of the report (pick exists, pick = bought for
// continuity only, bought not shown, reference-team game, stability, reason
// signals). Usage: npx tsx standout2-tables.ts
import { readFileSync } from 'node:fs';

interface Row {
  role: string;
  slot: number;
  bought: number;
  shown: number[];
  pick: { id: number; c: number; signal: string; part: number } | null;
  later: { id: number; c: number } | null;
  minions: { id: number; c: number } | null;
  refGame: { c: number } | null;
}
const rows: Row[] = readFileSync('data/raw/scratch/standout2-decisions.jsonl', 'utf8')
  .split('\n')
  .filter((l) => l.trim() !== '')
  .map((l) => JSON.parse(l) as Row);

const THRESHOLDS = [0.5, 1.0, 1.5, 2.0];
const pct = (v: number, d: number): string =>
  d === 0 ? '   -' : `${((100 * v) / d).toFixed(1).padStart(5)}`;
/** The pick at threshold t: its id, or null below it / when there is none. */
const at = (c: { id: number; c: number } | null, t: number): number | null =>
  c !== null && c.c >= t ? c.id : null;

for (const t of THRESHOLDS) {
  const lines: string[] = [
    `#### Threshold ${t} sd`,
    '',
    '| Cell | n | Pick exists | Pick = bought (of all) | Pick = bought (of picks) | Bought not shown | Reference game has a pick | Stable (5 s, +2 cs) |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];
  const cells = [...new Set(rows.map((r) => `${r.role} ${r.slot}`))].sort();
  const agg = {
    n: 0,
    has: 0,
    bought: 0,
    notShownHas: 0,
    notShownMatch: 0,
    refN: 0,
    refHas: 0,
    stableN: 0,
    stable: 0,
  };
  for (const cell of [...cells, 'All']) {
    const cellRows = cell === 'All' ? rows : rows.filter((r) => `${r.role} ${r.slot}` === cell);
    const hasRows = cellRows.filter((r) => at(r.pick, t) !== null);
    const bought = hasRows.filter((r) => r.pick?.id === r.bought).length;
    const notShownHasRows = cellRows.filter(
      (r) => !r.shown.includes(r.bought) && at(r.pick, t) !== null,
    );
    const notShownMatch = notShownHasRows.filter((r) => r.pick?.id === r.bought).length;
    const refRows = cellRows.filter((r) => r.refGame !== null);
    const refHas = refRows.filter((r) => (r.refGame?.c ?? 0) >= t).length;
    // Stability among the decisions where any of the three has a pick.
    let stableN = 0;
    let stable = 0;
    for (const r of cellRows) {
      const ids = [at(r.pick, t), at(r.later, t), at(r.minions, t)];
      if (ids.every((x) => x === null)) continue;
      stableN += 1;
      if (ids[0] === ids[1] && ids[0] === ids[2]) stable += 1;
    }
    lines.push(
      `| ${cell} | ${cellRows.length} | ${pct(hasRows.length, cellRows.length)} | ${pct(bought, cellRows.length)} | ${pct(bought, hasRows.length)} | ${pct(notShownMatch, notShownHasRows.length)} | ${pct(refHas, refRows.length)} | ${pct(stable, stableN)} (${stableN}) |`,
    );
    if (cell === 'All') {
      agg.n = cellRows.length;
      agg.has = hasRows.length;
      agg.bought = bought;
      agg.notShownHas = notShownHasRows.length;
      agg.notShownMatch = notShownMatch;
      agg.refN = refRows.length;
      agg.refHas = refHas;
      agg.stableN = stableN;
      agg.stable = stable;
    }
  }
  lines.push('', 'Reason signals (share of picks):');
  const signals = new Map<string, number>();
  for (const r of rows) {
    if (at(r.pick, t) === null) continue;
    const s = r.pick?.signal ?? '?';
    signals.set(s, (signals.get(s) ?? 0) + 1);
  }
  const total = [...signals.values()].reduce((s, v) => s + v, 0);
  lines.push(
    '| Signal | Picks | Share |',
    '| --- | ---: | ---: |',
    ...[...signals.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([s, v]) => `| ${s} | ${v} | ${pct(v, total)} |`),
    '',
  );
  console.log(lines.join('\n'));
}
```

### `standout2-bench.ts`

Cost per snapshot plus pick on fixture inputs, per role and slot: medians of 30 calls and the slowest call.

```ts
// Scratch (D-178 round 2, BL-082): cost of one Game-screen snapshot plus the
// stand-out pick (finished items, boots, both scenarios) on the committed
// fixture inputs, per role and slot; medians of 30 calls and the slowest
// single call, against the 50 ms budget. Usage: npx tsx standout2-bench.ts
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  standoutPick,
  type StandoutReference,
} from '../../../packages/engine/src/index';
import {
  FIXTURE_ROLES,
  PRIORS,
  baseLineup,
  followedItems,
  gameAt,
  inputOf,
} from '../../../packages/engine/test/item-model-fixture';

const measured = JSON.parse(readFileSync('data/raw/scratch/reference-field.json', 'utf8'));
const referenceOf = (role: string): StandoutReference => {
  const s = measured[role].signals;
  return {
    physicalShare: s.physicalShare.mean,
    healing: s.healing.mean,
    shields: s.shields.mean,
    burst: s.burst.mean,
    crowdControl: s.crowdControl.mean,
    autoReliance: s.autoReliance.mean,
    critShare: s.critShare.mean,
    allyHealing: s.allyHealing.mean,
    allyShielding: s.allyShielding.mean,
    alliesPhysical: s.alliesPhysical.mean,
    alliesBring: [],
  };
};
const REPS = 30;
const rows: string[] = [];
const medians: number[] = [];
let slowest = 0;
for (const role of FIXTURE_ROLES) {
  const lineup = baseLineup(role);
  for (const slot of [1, 2, 3, 4, 5]) {
    const game = gameAt(role, lineup, slot, followedItems(role, lineup, slot - 1));
    const base = inputOf(game, { priors: PRIORS[role] });
    const input = {
      ...base,
      config: DEFAULT_DRAFT_ITEM_CONFIG,
      scenarios: true,
      stage: 'finished' as const,
    };
    const reference = referenceOf(role);
    const snapshot = (): void => {
      const r = recommendDraftItems(input);
      const shown = [...r.picks.map((p) => p.itemId), ...(r.boots ? [r.boots.itemId] : [])];
      standoutPick(input, { shown, threshold: 0.5, reference });
    };
    for (let i = 0; i < 5; i += 1) snapshot();
    const times: number[] = [];
    for (let i = 0; i < REPS; i += 1) {
      const t = performance.now();
      snapshot();
      const ms = performance.now() - t;
      times.push(ms);
      if (ms > slowest) slowest = ms;
    }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(REPS / 2)] ?? 0;
    medians.push(median);
    rows.push(
      `${role} slot ${slot}: median ${median.toFixed(1)} ms (min ${times[0]?.toFixed(1)}, max ${times[REPS - 1]?.toFixed(1)})`,
    );
  }
}
console.log(rows.join('\n'));
console.log(
  `range of medians: ${Math.min(...medians).toFixed(1)}-${Math.max(...medians).toFixed(1)} ms; slowest single call ${slowest.toFixed(1)} ms`,
);
```

### `standout2-owner.ts`

30 decisions drawn with a fixed seed among those with a pick at 1.5 sd, 10 per role (only 11 exist), for the owner: both teams by class, enemy items, the three shown options, the pick, its reason and the item bought.

```ts
// Scratch (D-178 round 2, BL-082): 30 recorded 16.24 decisions drawn with a
// fixed seed among those with a pick at 1.5 sd, 10 per role, for the owner:
// both teams by class, enemy items, the three shown options, the pick, its
// reason and the item bought. Reads standout2-decisions.jsonl.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadModelData } from '../../../packages/etl/src/item-model-report';
import { readDecisions } from '../../../packages/etl/src/item-harness/report';
import type { DecisionRecord } from '../../../packages/etl/src/item-harness/types';
import type { Role } from '../../../packages/shared/src/index';

interface Row {
  role: Role;
  slot: number;
  m: number;
  player: number;
  champ: number;
  decisionAt: number;
  bought: number;
  shown: number[];
  pick: { id: number; c: number; signal: string; part: number } | null;
}
const rows: Row[] = readFileSync('data/raw/scratch/standout2-decisions.jsonl', 'utf8')
  .split('\n')
  .filter((l) => l.trim() !== '')
  .map((l) => JSON.parse(l) as Row);

// Fixed-seed draw (mulberry32): reproducible, no Math.random.
const SEED = 0xd1782;
const rand = (): number => {
  SEED_STATE = (SEED_STATE + 0x6d2b79f5) >>> 0;
  let t = SEED_STATE;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
let SEED_STATE = SEED;

const data = loadModelData('data/public/16.24', 'data/manual/champion-tags.json');
const name = (id: number): string => data.items[String(id)]?.name ?? String(id);
const classOf = (id: number): string => {
  const p = data.profiles[String(id)];
  return p?.class ?? '?';
};
const dir = join('data', 'raw', 'item-harness');
const wanted = new Map<string, Row>();
for (const role of ['SUPPORT', 'TOP', 'JUNGLE'] as const) {
  const pool = rows.filter((r) => r.role === role && r.pick !== null && r.pick.c >= 1.5);
  // Deterministic shuffle, then 10.
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = shuffled[i] as Row;
    shuffled[i] = shuffled[j] as Row;
    shuffled[j] = tmp;
  }
  for (const r of shuffled.slice(0, 10)) wanted.set(`${r.m}|${r.player}|${r.decisionAt}`, r);
}
console.log(
  `${wanted.size} decisions drawn (seed ${SEED}), of ${rows.filter((r) => r.pick !== null && r.pick.c >= 1.5).length} with a pick at 1.5 sd`,
);

const found = new Map<string, DecisionRecord>();
for await (const r of readDecisions(dir, ['16.24'])) {
  const key = `${r.m}|${r.player}|${r.decisionAt}`;
  if (wanted.has(key)) found.set(key, r);
}
const out: string[] = [];
for (const [key, row] of [...wanted.entries()].sort()) {
  const record = found.get(key);
  if (record === undefined) {
    out.push(`| ${row.role} slot ${row.slot} | (record not found) |`);
    continue;
  }
  const st = record.state;
  const team = (players: readonly { championId: number; items: readonly number[] }[]): string =>
    players.map((p) => `${classOf(p.championId)}[${p.items.map(name).join(', ')}]`).join(' ; ');
  const pick = row.pick;
  out.push(
    `### ${record.role} slot ${row.slot} — ${record.champ} (pick ${pick === null ? '-' : `${name(pick.id)} (${pick.c.toFixed(2)} sd, ${pick.signal})`}, bought ${name(record.bought)})`,
    '',
    `- Me + allies: ${team([st.me, ...st.allies])}`,
    `- Enemies: ${team(st.enemies)}`,
    `- Shown: ${row.shown.map(name).join(', ')}`,
    '',
  );
}
console.log(out.join('\n'));
```
