# Pull request: D-177 draft item model over the full ranked shop

Suggested title: `feat(engine): draft item model over the full ranked shop (BL-080)` (branch `feat/bl-080-draft-item-model`, base `main`). The branch `feat/draft-item-model` was split for review: this pull request carries every commit up to `3945621`; the D-178 stand-out pick commits (`64aa501`, `f025faa`) ship in the stacked BL-081 pull request.

## Summary

The Game screen gets a draft item model: every ranked-shop item is a candidate for the next finished item, scored by the observed purchase order of players (champion, class, role), observed context lifts, the item's value in this exact game (six terms, effects valued from the wiki item data, conditions checked) and its timing. It is shown beside the like-for-like observed picks and only with the role's priors; the value model is never shown alone. Each option names the effects that earned no value, only part of it, or are inactive now. Decision D-177 (amendment, PROPOSED): the decision, its measured results and the owner questions.

Closes #275. Also fixes B-191, B-192, B-193, B-194, B-195, B-196 (`docs/BUGS.md`).

## Acceptance criteria

The issue's criteria could not be read in these sessions; below are the criteria of the D-177 amendment and of the owner's phase briefs, each with its evidence.

- [x] Every cell with at least 100 decisions improves on the baseline and stays within 10 points of the popularity reference: smallest gain +7.4 (SUPPORT slot 4), largest gap 6.0 (TOP slot 2). Evidence: `pnpm etl item-model-report --per-cell=400`, table in `d177-phase4-calibration.md` §1.
- [x] Weights come from the D-177 calibration procedure and rule, copied with their provenance, never by hand: run `calibration-phase4`, `draft-config.ts` comment, `d177-phase4-calibration.md` §2-5.
- [x] The recommendation is never shown from the value model alone; without the role's priors, shop or profiles the screen keeps the previous advice: `draft-advice.test.ts`, `game-items.test.ts`.
- [x] A version 2 `item-shop.json` is treated as absent; a version 3 file loads: `game-items.test.ts`.
- [x] Effects without a value are named "Not valued", effects valued in part "Partly valued", effects whose conditions fail "Inactive now", each once: `draft-advice.test.ts`; screen text in SPECS §8 step 9.
- [x] Every number of an effect text is read, classified as not a value (range, duration, cooldown, gold, size) or listed unread, and every claim passes the mutation check: `pnpm etl item-shop-coverage`, `effect-ledger.test.ts`, `effect-mutation.test.ts`, `effect-coverage.test.ts`.
- [x] Metamorphic relations per context dimension and the situational relations pass with and without priors, at support kit x0.5, x1 and x2: `draft-items-metamorphic.test.ts`, `draft-situational-metamorphic.test.ts` (270 tests, 1 skipped by design).
- [x] Named scenarios: 11 of 12 overlap the observed top 5, none has an inactive effect in its top 3, every first item is finished before the lane ends: `pnpm etl item-model-scenarios`.
- [x] One snapshot within the 50 ms budget at the 2 s poll: 10.1-19.1 ms (median per role and slot).
- [x] `pnpm check` green: 262 files, 3080 passed, 1 skipped.

## Verified / Not verified

- Verified: `pnpm check`, `node scripts/check-secrets.mjs`, `node scripts/check-public-paths.mjs`; every report number re-run on the final commits unless marked "recorded" below.
- Verified by re-run in a worktree of `506ecd3`: the D-177 "after" column (identical cell for cell) and the phase 0 value model alone.
- Not verified: no Tauri window was run (the Game screen is checked through unit tests only); Windows 11 was not tested in these sessions (development Mac; no new shell scripts, no path or native changes in this work); the live `data-latest` asset was not downloaded; the baseline column is a recorded output, not re-run.

## Owner decision needed

Needed: yes. D-177 stays PROPOSED; accepting it is the owner's decision. Owner questions in D-177: (1) expert-only or all-player priors; (2) the context-weight rule; (3) amend D-147 to read the player's own gold; (4) B-190, which branch keeps the ids D-177 and B-188; (5) the context weights stay near zero after refitting, and with the lift grid extended to x128 the rule would choose x128 (the grid's edge again): accept, widen or bound the rule's grid, fit on context-heavy decisions, fix as priors, or pool across roles; (6) keep the support kit a fixed prior; (7) keep or drop the 0.5 minimum use share of long cooldowns; (8) whether unread counts should ever show on screen. The anti-shield guard was narrowed on the owner's follow-up (strict wherever it holds; a weaker, printed assertion only for SUPPORT with priors).

## What is done

- **Before the phases** (2026-12-14): the model over the full ranked shop, the decision harness (`item-harness`), the report (`item-model-report`), priors export, calibration (`item-model-calibrate`), scenarios, `item-model-data`, metamorphic relations on the real catalog, the draft view with reasons, and the D-177 amendment with run `calibration-final4`.
- **Phase 0**: effect ledger and coverage report on a kept copy of the wiki module; baseline numbers.
- **Phase 1**: `item-shop.json` schema 3 (heal and shield ratios and damage type, buffs, conversions, received healing, redirects, attack-speed slows, basic and critical damage reduction, unread numbers); readers and a mutation check of every claim.
- **Phase 2**: the engine values the schema 3 magnitudes (registry of modelled and not modelled paths), situational signals (burst, basic-attack reliance, critical strikes, ally healing and shielding), partly valued effects in `DraftPick`, situational relations, the probe.
- **Between phases 2 and 3**: quest rewards are never purchase candidates (B-195); a count of targets that each take the damage is an amount; valuation once per decision; support kit sensitivity.
- **Phase 3**: "Partly valued: <effects>" on the Game screen, each effect named once.
- **Phase 4**: the champion's size is not a value; recalibration (run `calibration-phase4`), acceptance bar, weights copied; fixed-prior comparison; behaviour at the new weights; cost; fixture; release path; documents.

## What is left

- D-178 (PROPOSED): the stand-out pick is measured, not shown; its threshold and three more questions are open (`d177-standout-pick.md`).

- The owner questions above, and accepting or amending D-177.
- B-189 (`lane_snapshots.gold` mixes two meanings in 16.23) and B-190 (ids used twice) stay OPEN.
- MID and ADC keep uncalibrated priors (D-097); starting items have no prior (the draft view shows only the observed column at slot 0).
- A clean holdout: 16.24 was read by every design iteration; the next patch with recorded decisions should be the first unbiased check.
- A manual run of the Tauri window on Windows 11 with a live game.

## Commits (oldest first)

| Commit    | What                                                                                                                                                                                   |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `a4e7f2a` | Draft item model over the full ranked shop (the D-177 patch as received)                                                                                                               |
| `a5aa966` | `item-harness` extracts shop decision records from stored timelines                                                                                                                    |
| `2a6e0f2` | `item-model-report` replays shop decisions per role and legendary slot                                                                                                                 |
| `589cd68` | Structured shop effects with conditions; observed-order prior and context                                                                                                              |
| `6d25a1d` | Item priors export, calibration, scenarios and `item-model-data`                                                                                                                       |
| `3cc76a8` | Metamorphic relations of the draft item model on the real 16.24 catalog                                                                                                                |
| `a81672d` | Draft view shows the reasons that drove the rank (B-185)                                                                                                                               |
| `48a3db7` | Lane value of a first item; observed-share wording counts purchases                                                                                                                    |
| `5c17360` | Review findings on the draft item model                                                                                                                                                |
| `aa0dd46` | First-item lane rule, measured income share, conditional stats; D-177 amendment (run `calibration-final4`)                                                                             |
| `506ecd3` | Phase 0: effect ledger, coverage report and baseline                                                                                                                                   |
| `dc4afb2` | A failed copy of the wiki module no longer costs the item shop (B-193)                                                                                                                 |
| `c19a451` | Phase 1: item shop schema 3, readers, mutation check (B-192, B-194)                                                                                                                    |
| `7813a55` | Phase 2: the engine values the schema 3 effects, situational signals (B-196)                                                                                                           |
| `e6ecd3e` | Quest reward items are never purchase candidates (B-195)                                                                                                                               |
| `7fe6e25` | A count of targets that each take the damage is an amount; valuation once per decision                                                                                                 |
| `87bd6e4` | Support kit prior sensitivity; fixed uptime priors noted                                                                                                                               |
| `a681aad` | Phase 3: partly valued effects named on draft options                                                                                                                                  |
| `176b04c` | The champion's size is not a value                                                                                                                                                     |
| `fb9b3b4` | Phase 3 caveat counts checked against the script output                                                                                                                                |
| `c8aec68` | Phase 4: recalibrated weights (run `calibration-phase4`); calibrate writes its arguments and fit sweep                                                                                 |
| `822cbe2` | Phase 4 documents: D-177 amendment, calibration report, metrics, scratch scripts                                                                                                       |
| `afece35` | This pull request description                                                                                                                                                          |
| `7cd31c3` | Phase 4 follow-ups: anti-shield guard narrowed, caveat test over the full real ranking, probe with priors, value model alone re-run at phase 0, lift grid to x128, JUNGLE slot 5 cause |
| `cb6fc8b` | The pull request description lists the follow-up commit                                                                                                                                |
| `3945621` | Owner decision: the lift grid of the context-weight rule ends at x32, a stated limit                                                                                                   |
| `64aa501` | D-178 stand-out pick, measurement only (engine function and tests, report); D-177 owner answers recorded                                                                               |

## How to reproduce every number

Inputs, all local and gitignored: the recorded decisions `data/raw/item-harness/decisions-16.23.jsonl` and `decisions-16.24.jsonl` (`pnpm etl item-harness --patches=16.23,16.24`, needs the database); the kept wiki module `data/raw/wiki/16.24/item-data.lua` (SHA-256 `d7aa5012...b0dd5ee`); `data/public/16.24` (`pnpm etl static 16.24` once, then the shop from the kept module).

| Number                                                                                         | Command                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shop and fixture                                                                               | `pnpm etl item-model-data 16.24 --wiki-module=data/raw/wiki/16.24/item-data.lua`, then `pnpm etl item-model-fixture --patch-dir=data/public/16.24 --out=packages/engine/test/fixtures/item-model --train=16.23` |
| Effect coverage, unread counts and amounts, mutation verdicts                                  | `pnpm etl item-shop-coverage --wiki-module=data/raw/wiki/16.24/item-data.lua --out=<file>`                                                                                                                      |
| Calibration run, fit sweep, validation                                                         | `pnpm etl item-model-calibrate --train=16.23 --test=16.24 --roles=SUPPORT,TOP,JUNGLE --per-cell=300 --steps=60 --out=data/raw/reports/calibration-phase4.json` (about 10 minutes)                               |
| Report cells, phase 4                                                                          | `pnpm etl item-model-report --per-cell=400` (and `--priors=off`); before the copy: `--config=data/raw/reports/calibration-phase4.json`                                                                          |
| Report cells, phase 2                                                                          | the same at commit `fb9b3b4`                                                                                                                                                                                    |
| Report cells, D-177 after (`data/raw/reports/final-all.txt`) and the phase 0 value model alone | the same at commit `506ecd3`, in a worktree with its version 2 shop (scratch scripts, worktrees section); `final-nopriors.txt` predates run `calibration-final4` and is not the phase 0 value model             |
| Report cells, baseline (recorded: `data/raw/reports/baseline-v2-patch.txt`)                    | `pnpm etl item-model-report --per-cell=400` on the engine as received; the commit was not recorded                                                                                                              |
| Minimum use share comparison                                                                   | `d177-scratch-scripts.md`, last section                                                                                                                                                                         |
| SUPPORT slot 4 and JUNGLE slot 5 causes                                                        | `cell-diff.ts` and `ablate.ts` in `d177-scratch-scripts.md`, in a worktree of `fb9b3b4`                                                                                                                         |
| Lift grid to x128                                                                              | `d177-scratch-scripts.md`, worktrees section                                                                                                                                                                    |
| Probe with priors (shown on screen, what holds it)                                             | `probe-priors.ts` in `d177-scratch-scripts.md`, at `506ecd3`, `fb9b3b4` and the current commit                                                                                                                  |
| Scenarios                                                                                      | `pnpm etl item-model-scenarios`                                                                                                                                                                                 |
| Metamorphic metrics                                                                            | `ITEM_MODEL_METRICS=1 npx vitest run packages/engine/test/draft-items-metamorphic.test.ts packages/engine/test/draft-situational-metamorphic.test.ts --disableConsoleIntercept` (before: at `fb9b3b4`)          |
| Probe                                                                                          | `npx tsx packages/engine/test/situational-probe.ts` at `506ecd3` (phase 0: the probe was added there, with no engine change), `fb9b3b4` (phase 2 weights) and `c8aec68` (phase 4); joined by `probe-join4.py`   |
| Snapshot cost                                                                                  | `snapshot-bench.ts` in `d177-scratch-scripts.md`                                                                                                                                                                |
| Phase 3 caveat table                                                                           | `caveats.ts` in `d177-scratch-scripts.md`                                                                                                                                                                       |
| Support kit sensitivity                                                                        | `npx tsx packages/engine/test/kit-sensitivity.ts`                                                                                                                                                               |

Reports: `d177-phase0-baseline.md`, `d177-phase1-parser.md`, `d177-phase2-engine.md`, `d177-phase3-caveats.md`, `d177-phase4-calibration.md`, `d177-phase4-metrics.md`, `d177-effect-coverage-16.24.md` (phase 0) and `d177-effect-coverage-16.24-phase1.md`.

## Tracking

- Issue #275 (BL-080), on the Draftorb project board. The D-178 stand-out pick commits ship in the stacked BL-081 pull request (#276).

## Notes for reviewers

- The weights change only by the copy of run `calibration-phase4` (4 significant figures; at 3, three TOP cells moved by one decision).
- One test guard changed with the weights: the anti-shield relation keeps its strict rank assertion wherever it holds and takes a weaker, printed assertion (counter gain and score rise, rank not worse) only where no player of the champion or its class bought an anti-shield item at that slot (today: SUPPORT with priors).
- The desktop caveat test asserts over every ranked pick of the real result with the fixture's priors untouched; a separate test, named synthetic, raises purchase counts to check the shown option.
- The scheduled ETL workflow is unchanged: the runner starts without `data/public`, so the shop it publishes is always version 3 after merge.
