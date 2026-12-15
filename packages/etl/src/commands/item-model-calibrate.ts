/**
 * `item-model-calibrate`: fits the draft item model's weights on recorded
 * shop decisions of the training patches (D-177). Priors come from the even
 * matches, the fit from the odd ones; `item-model-report --config=<out>`
 * then checks the result on the test patches. Writes the fitted parameters
 * as JSON (to copy into `draft-config.ts` with their provenance).
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { performance } from 'node:perf_hooks';

import { DEFAULT_DRAFT_ITEM_CONFIG, type DraftItemConfig } from '@draftorb/engine';
import { roleSchema, type ItemPriorsExport, type Role } from '@draftorb/shared';

import { UsageError } from '../cli-args';
import { defaultPublicDataDir, resolveRepoRoot } from '../config/paths';
import {
  extractFeatures,
  fit,
  scaleContext,
  sweepContext,
  meanLikelihood,
  startParams,
  withParams,
  type DecisionFeatures,
} from '../item-harness/calibrate';
import { loadDecisions, sample } from '../item-harness/report';
import type { DecisionRecord } from '../item-harness/types';
import { loadModelData, trainingPriors } from '../item-model-report';
import { log, type Command } from './shared';

/**
 * Lift multipliers the context-weight rule chooses from. The upper bound x32
 * is a stated limit (owner decision, D-177, 2026-12-15), not a fitted one:
 * with the grid extended to x64 and x128, run `calibration-phase4` stayed
 * admissible at every step and the rule chose x128, the new edge (fit top-3
 * 53.0 % against 53.6 %, log-likelihood -2.7616 against -2.7504). The choice
 * follows where the grid ends, so the grid ends at a stated value.
 */
const LIFT_MULTIPLIERS = [0, 1, 2, 4, 8, 16, 32] as const;

const USAGE =
  'item-model-calibrate [--train=16.23] [--roles=SUPPORT,TOP,JUNGLE] [--per-cell=250] [--steps=60] [--out=data/raw/reports/calibration.json]';

async function runCalibrate(args: string[]): Promise<void> {
  const values = new Map<string, string>();
  for (const arg of args) {
    const match = /^--(train|test|roles|per-cell|steps|out|patch-dir)=(.+)$/.exec(arg);
    if (match?.[1] === undefined || match[2] === undefined) {
      throw new UsageError(`Unknown argument "${arg}".\nUsage: ${USAGE}`);
    }
    values.set(match[1], match[2]);
  }
  const train = (values.get('train') ?? '16.23').split(',');
  const roles: Role[] = (values.get('roles') ?? 'SUPPORT,TOP,JUNGLE')
    .split(',')
    .map((r) => roleSchema.parse(r));
  const perCell = Number(values.get('per-cell') ?? 250);
  const steps = Number(values.get('steps') ?? 60);
  const out =
    values.get('out') ?? join(resolveRepoRoot(), 'data', 'raw', 'reports', 'calibration.json');
  const data = loadModelData(
    values.get('patch-dir') ?? join(defaultPublicDataDir(), '16.24'),
    join(defaultPublicDataDir(), 'champion-tags.json'),
  );
  const exclude = Object.entries(data.itemClasses.items)
    .filter(([, c]) => c.cls === 'quest_line')
    .map(([id]) => Number(id));

  const priorRecords: DecisionRecord[] = [];
  const cells = await loadDecisions(
    join(resolveRepoRoot(), 'data', 'raw', 'item-harness'),
    train,
    data.shop,
    5,
    (r) => {
      if (roles.includes(r.role) && r.m % 2 === 0) priorRecords.push(r);
    },
  );
  const priors: Map<Role, ItemPriorsExport> = trainingPriors(data, priorRecords, roles, train);
  const fitRecords = roles.flatMap((role) =>
    [1, 2, 3, 4, 5].flatMap((slot) =>
      sample(
        (cells.get(`${role}|${String(slot)}`) ?? []).filter((r) => r.m % 2 === 1),
        perCell,
      ),
    ),
  );
  log.info(`${fitRecords.length} decisions to fit, priors from ${priorRecords.length} records`);

  let config: DraftItemConfig = DEFAULT_DRAFT_ITEM_CONFIG;
  let params = startParams(config);
  let fitFeatures: DecisionFeatures[] = [];
  for (let round = 1; round <= 2; round += 1) {
    const started = performance.now();
    const features = fitRecords.flatMap((r): DecisionFeatures[] => {
      const f = extractFeatures(r, data, priors.get(r.role), config, exclude);
      return f === null ? [] : [f];
    });
    log.info(
      `round ${round}: ${features.length} feature rows in ${((performance.now() - started) / 1000).toFixed(1)}s`,
    );
    const before = meanLikelihood(features, params, config);
    params = fit(features, params, config, {
      steps,
      lr: 0.08,
      onStep: (step, ll) => {
        if (step % 10 === 0) log.detail(`step ${step}: mean log-likelihood ${ll.toFixed(4)}`);
      },
    });
    const after = meanLikelihood(features, params, config);
    log.info(
      `round ${round}: ll ${before.ll.toFixed(4)} -> ${after.ll.toFixed(4)}, top3 ${(before.top3 * 100).toFixed(1)}% -> ${(after.top3 * 100).toFixed(1)}%`,
    );
    for (const role of roles) {
      const own = features.filter((f) => f.role === role);
      const r = meanLikelihood(own, params, config);
      log.detail(
        `${role}: ll ${r.ll.toFixed(4)} top3 ${(r.top3 * 100).toFixed(1)}% (n=${own.length})`,
      );
    }
    config = withParams(config, params);
    fitFeatures = features;
  }
  // Validation: later patches, priors from every training match.
  const test = (values.get('test') ?? '16.24').split(',');
  const allTrain: DecisionRecord[] = [];
  await loadDecisions(
    join(resolveRepoRoot(), 'data', 'raw', 'item-harness'),
    train,
    data.shop,
    5,
    (r) => {
      if (roles.includes(r.role)) allTrain.push(r);
    },
  );
  const fullPriors = trainingPriors(data, allTrain, roles, train);
  const testCells = await loadDecisions(
    join(resolveRepoRoot(), 'data', 'raw', 'item-harness'),
    test,
    data.shop,
    5,
  );
  const validation = roles.flatMap((role) =>
    [1, 2, 3, 4, 5].flatMap((slot) =>
      sample(testCells.get(`${role}|${String(slot)}`) ?? [], perCell).flatMap((r) => {
        const f = extractFeatures(r, data, fullPriors.get(r.role), config, exclude);
        return f === null ? [] : [f];
      }),
    ),
  );
  log.info(`Validation on ${test.join(',')}: ${validation.length} decisions`);
  const grid = LIFT_MULTIPLIERS.flatMap((lift) =>
    [0, 1, 4, 16, 64].map((value) => ({ lift, value })),
  );
  // Context weight rule (D-177): purchases are mostly habit, so the likelihood
  // alone drives the context weights to almost nothing. Keep the largest
  // context multipliers whose top-3 agreement on the FIT decisions stays
  // within 1 point, and log-likelihood within 0.1, of the fitted optimum;
  // then report them on the validation patches, never chosen there.
  const fitSweep = sweepContext(fitFeatures, params, config, grid);
  log.info('fit context multiplier sweep (lift x, value x): ll, top3, top pick changed by context');
  for (const row of fitSweep) {
    log.detail(
      `fit lift x${String(row.lift).padStart(2)} value x${String(row.value).padStart(2)}: ll ${row.ll.toFixed(4)} top3 ${(row.top3 * 100).toFixed(1)}% changed ${(row.changed * 100).toFixed(1)}%`,
    );
  }
  const best = fitSweep.find((r) => r.lift === 1 && r.value === 1) ?? fitSweep[0];
  const admissible = fitSweep.filter(
    (r) => best !== undefined && r.top3 >= best.top3 - 0.01 && r.ll >= best.ll - 0.1,
  );
  const chosen = [...admissible].sort((a, b) => b.changed - a.changed)[0] ?? best;
  log.info(
    `chosen context multipliers: lift x${String(chosen?.lift)} value x${String(chosen?.value)} (fit top3 ${((chosen?.top3 ?? 0) * 100).toFixed(1)}%, changed ${((chosen?.changed ?? 0) * 100).toFixed(1)}%)`,
  );
  const contextParams = scaleContext(params, {
    lift: chosen?.lift ?? 1,
    value: chosen?.value ?? 1,
  });
  // Same rule for the lane value of a first item (affordable in lane).
  const laneSweep = sweepContext(
    fitFeatures,
    contextParams,
    config,
    // Reported only: the lane value keeps its fitted weight (a larger one
    // promotes cheap items that are affordable now over what players buy).
    [1, 2, 4].map((lane) => ({ lift: 1, value: 1, lane })),
  );
  const laneBase = laneSweep[0];
  const laneChosen =
    laneSweep
      .filter(
        (r) =>
          laneBase !== undefined && r.top3 >= laneBase.top3 - 0.01 && r.ll >= laneBase.ll - 0.1,
      )
      .sort((a, b) => (b.lane ?? 1) - (a.lane ?? 1))[0] ?? laneBase;
  for (const r of laneSweep) {
    log.detail(
      `lane x${String(r.lane)}: fit ll ${r.ll.toFixed(4)} top3 ${(r.top3 * 100).toFixed(1)}%`,
    );
  }
  log.info(
    `lane multiplier admissible up to x${String(laneChosen?.lane ?? 1)}; kept at x1 (fitted)`,
  );
  const chosenParams = contextParams;
  const chosenValidation = meanLikelihood(validation, chosenParams, config);
  log.info(
    `validation with the chosen weights: ll ${chosenValidation.ll.toFixed(4)} top3 ${(chosenValidation.top3 * 100).toFixed(1)}%`,
  );
  const sweep = sweepContext(validation, params, config, grid);
  for (const role of roles) {
    const own = validation.filter((f) => f.role === role);
    const r = meanLikelihood(own, params, config);
    log.detail(`validation ${role}: ll ${r.ll.toFixed(4)} top3 ${(r.top3 * 100).toFixed(1)}%`);
  }
  log.info('context multiplier sweep (lift x, value x): ll, top3, top pick changed by context');
  for (const row of sweep) {
    log.detail(
      `lift x${String(row.lift).padStart(2)} value x${String(row.value).padStart(2)}: ll ${row.ll.toFixed(4)} top3 ${(row.top3 * 100).toFixed(1)}% changed ${(row.changed * 100).toFixed(1)}%`,
    );
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(
    out.replace(/\.json$/, '.sweep.json'),
    `${JSON.stringify(sweep, null, 2)}\n`,
    'utf8',
  );
  // The sweep the rule chose from (fit decisions) and the run's provenance.
  writeFileSync(
    out.replace(/\.json$/, '.fit-sweep.json'),
    `${JSON.stringify(fitSweep, null, 2)}\n`,
    'utf8',
  );
  writeFileSync(
    out.replace(/\.json$/, '.run.json'),
    `${JSON.stringify(
      {
        date: new Date().toISOString(),
        args: { train, test, roles, perCell, steps, lr: 0.08, rounds: 2 },
        fitDecisions: fitFeatures.length,
        priorRecords: priorRecords.length,
        validationDecisions: validation.length,
        chosen: { lift: chosen?.lift ?? 1, value: chosen?.value ?? 1 },
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  writeFileSync(out, `${JSON.stringify(chosenParams, null, 2)}\n`, 'utf8');
  writeFileSync(
    out.replace(/\.json$/, '.fitted.json'),
    `${JSON.stringify(params, null, 2)}\n`,
    'utf8',
  );
  log.info(`Fitted parameters -> ${out}`);
}

export const itemModelCalibrateCommand: Command = {
  name: 'item-model-calibrate',
  usage: USAGE,
  description: 'Fit the draft item model weights on recorded shop decisions (D-177)',
  run: runCalibrate,
};
