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
