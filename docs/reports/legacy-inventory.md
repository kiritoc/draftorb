# Legacy inventory after the web app deletion (BL-084, issue #283)

Date: 2026-12-16. Scope: everything that no longer serves the desktop app
(`apps/desktop`) or the data pipeline (`packages/etl`, `packages/shared`,
`packages/engine`, `scripts/`, CI). Read-only inventory: nothing listed here
was changed. Each group below can become one ticket and one pull request.

Verdicts: **delete** (safe to remove once the owner approves), **fix**
(correct a stale statement or name, keep the thing), **keep** (still serves
the product; evidence below), **owner decision** (needs the owner).

## How the search was done (repeatable)

All searches ran on `main` at `d41c1ae` with plain `grep`/`git log`; no new
dependency was added.

- Obsolete markers: `head`/`grep -n "OBSOLETE"` on `docs/*.md`.
- Citations: `grep -rn "<name>" docs/ .devin/ scripts/ apps/ packages/`.
- Code usage: `grep -rn "<symbol>" packages/ apps/ scripts/ --include="*.ts"
--include="*.tsx"` excluding `node_modules` and `dist/`; test files count
  as references (a name used only by tests is reported as such).
- Engine exports: a Node one-liner extracted every
  `export const|function|class|interface|type|enum` name under
  `packages/engine/src` (330 names) and counted referencing files outside
  the defining file; names with zero were checked against the `export *`
  barrels in `packages/engine/src/index.ts` and `items/index.ts`.
- Tauri commands: `grep -rn -A2 "#\[tauri::command\]" apps/desktop/src-tauri/src/`
  vs `grep -rhoE "invoke(Command)?\(...['\"]name" apps/desktop/ui/src`.
- ETL commands: presence in `docs/SETUP.md` command list,
  `.github/workflows/*.yml`, `packages/etl/src/cli.ts`, and consumers of
  their outputs (`grep` on the produced tables/exports).
- Tracking: `docs/BUGS.md` open table and per-bug sections; `git log`/`gh`
  for merge state.

## Group 1 — Obsolete docs (candidate: one delete PR)

| Path                       | What it is                                  | Evidence                                                                                                                                                                                                                                                         | Verdict                                   |
| -------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `docs/PROMPTS.md`          | Copy/paste prompt templates for AI sessions | Own banner: "OBSOLETE: superseded by GitHub issues and the Draftorb project board… scheduled for deletion by a cleanup ticket" (line 3). `docs/AUDIT.md:255` records the same decision. No live doc tells an agent to read it.                                   | delete                                    |
| `docs/TICKETS.md`          | Retired Stage-1 ticket backlog (T-xxx)      | Same OBSOLETE banner (line 3). `docs/SPECS.md:5` and `docs/DECISIONS.md:5` already describe it as "deleted 2026-11-15" and point to git history — deleting the file makes those statements true. `.devin/agents/reviewer.md:18` says "obsolete — do not use it". | delete                                    |
| `docs/PROGRESS_ARCHIVE.md` | Pre-2026-10-29 session log                  | OBSOLETE banner (line 3). Only inbound reference is `docs/PROGRESS.md:3` ("Historical session logs live in `docs/PROGRESS_ARCHIVE.md`") — update that line in the same PR. `docs/AUDIT.md:255` keeps it as history.                                              | delete (with the PROGRESS.md pointer fix) |

Risk: none for the product; the files are documentation only. Proof nothing
broke: `pnpm check` green; `grep -rn "PROMPTS.md\|TICKETS.md\|PROGRESS_ARCHIVE"
docs/ .devin/ scripts/` shows only historical/git-history mentions.

## Group 2 — Stale statements in live docs (candidate: one docs PR)

| Path / statement                                                 | What is stale                                                                                                                                                                                                                                                                                                                                                  | Evidence                                                                                                                                                                                                                  | Verdict                                                                                                                      |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `docs/SPECS.md:5`, `docs/DECISIONS.md:5` (+ `DECISIONS.md:1208`) | Say `docs/TICKETS.md` was "deleted 2026-11-15"; the file still exists                                                                                                                                                                                                                                                                                          | `ls docs/TICKETS.md` succeeds; banner dated later. Resolved by Group 1 deletion, or fix the wording.                                                                                                                      | fix (or resolved by Group 1)                                                                                                 |
| `docs/DECISIONS_AMENDMENTS.md` vs its readers                    | File says "Merged into DECISIONS.md… kept as a record only. Do not edit or re-apply." (`docs/AUDIT.md:254`: "Correct — no action"), yet five places still mandate reading it: `AGENTS.md` (mandatory reading order), `docs/WORKFLOW.md:13` (start of session), `docs/agents/domain.md:9`, `.devin/agents/reviewer.md:16`, `scripts/hooks/session-start.mjs:12` | `grep -rln "DECISIONS_AMENDMENTS"` lists exactly those files.                                                                                                                                                             | fix — drop it from the mandatory-reading lists (keep the file as record) or keep reading it; owner picks one consistent rule |
| `docs/proposed-etl-schedule.md`                                  | Note (line 1) says the scheduled `etl.yml` "is the primary ingestion path again" (D-094); the first paragraph (line 5) still says "The GitHub Actions schedule is **disabled**… Ingestion… run locally" (D-091)                                                                                                                                                | `.github/workflows/etl.yml` has `cron: '37 */12 * * *'` (re-enabled by D-094, also `docs/AUDIT.md:252`). Title still says "proposed".                                                                                     | fix — rewrite as the local runbook it is, or fold into SETUP.md                                                              |
| `docs/GOALS.md:54,66`, `AGENTS.md:23`                            | "Tauri shell (D-115, pending the Windows spike)"                                                                                                                                                                                                                                                                                                               | The spike concluded GO: `docs/reports/bl-002-tauri-spike.md` "Owner confirmation" section, owner GO 2026-11-21 recorded in D-116 (`docs/DECISIONS.md:1362`); thresholds confirmed. The desktop app ships (BL-083 merged). | fix — drop "pending the Windows spike"                                                                                       |
| `docs/ARCHITECTURE.md` status line                               | Lead claimed it says the pick screen is not built                                                                                                                                                                                                                                                                                                              | Rejected: line 3 lists "pick screen, setup screen, pool editor, game screen" as existing; `grep -n "not built\|pending" docs/ARCHITECTURE.md` finds nothing stale.                                                        | keep (lead rejected)                                                                                                         |
| `docs/PROGRESS.md` "Current handoff"                             | Dated 2026-12-16, branch `feat/bl-083-delete-web-app`, State: REVIEW — but PR #282 merged (`git log` shows merge `d41c1ae`). Lead's claim that the handoff was dated 2026-12-12 (BL-046) is outdated: newer handoffs exist above it.                                                                                                                           | `gh pr view 282`/`git log`; `docs/PROGRESS.md` lines ~15-23.                                                                                                                                                              | fix — mark the handoff DONE/merged; cosmetic                                                                                 |
| `docs/PROGRESS.md` as a file                                     | WORKFLOW.md puts hand-offs in the commit or PR and never mentions PROGRESS.md; earlier incarnations were called "retired" in DECISIONS.md, but `docs/AUDIT.md:253-255` restarted it as "the live handoff log"                                                                                                                                                  | `grep -n "PROGRESS" docs/WORKFLOW.md` → no hits.                                                                                                                                                                          | owner decision — keep as handoff log or retire it                                                                            |

Risk: documentation only. Proof: `pnpm check` green; reviewer agent reads
the corrected files.

## Group 3 — BL-002 spike leftovers (candidate: one PR, owner approval needed)

| Path                                                                                                                                                                                                   | What it is                                                                                                                                                       | Evidence                                                                                                                                                                                                                                                                                           | Verdict                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `apps/desktop/src-tauri/src/main.rs` (`report_metrics`, `spike_metrics_path`, `DRAFTORB_SPIKE_METRICS` gate) + `apps/desktop/ui/src/metrics.ts` (`reportFirstPaint`) + `apps/desktop/scripts/bench.ts` | Cold-start/idle-memory instrumentation from the BL-002 spike; writes `%TEMP%/draftorb-spike-metrics.json` only when the env var is set (B-157 fix, D-171)        | Spike ended GO on 2026-11-21 (`docs/reports/bl-002-tauri-spike.md`, D-116). `grep -rn "DRAFTORB_SPIKE_METRICS\|report_metrics"` hits only these files. D-171 deliberately kept the sink opt-in "because `bench.ts` measures the release binary" — removing it removes the benchmark's data source. | owner decision — the spike is over, but D-171 is an accepted decision that kept this working; deleting needs an owner OK |
| `.github/workflows/ci.yml:252` step name "Tauri spike build"                                                                                                                                           | Name only; the step itself (`pnpm --filter @draftorb/desktop tauri build --no-bundle` on windows-latest) still proves the shell compiles on Windows for every PR | `release.yml` bundles installers only on release; the PR-time compile check is still useful.                                                                                                                                                                                                       | fix — rename the step (e.g. "Desktop shell build"); keep the step                                                        |
| `apps/desktop/scripts/bench-recommend.ts` (+ `bench:recommend` script)                                                                                                                                 | Engine-latency benchmark (`recommend()` < 50 ms, SPECS §10)                                                                                                      | Not a spike leftover: documented in `docs/PROGRESS.md` and tied to the SPECS §10 budget; still runnable against `data/public`.                                                                                                                                                                     | keep                                                                                                                     |

Risk for the owner-decision items: `report_metrics`/`process_uptime_ms` are
invoked unconditionally by `metrics.ts`; `process_uptime_ms` also feeds
`sampleProcessUptime` (used outside the spike path — check callers before
removing). Proof after removal: `pnpm check`, `cargo test`, and a manual
`pnpm --filter @draftorb/desktop bench` if kept.

## Group 4 — Manual scripts in `scripts/` (candidate: one PR)

| Path                                          | What it is                                                                                                                                                   | Evidence                                                                                                                                                                                                                                                                                                                                                                                          | Verdict                                                                                                                      |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `scripts/items-smoke.ts`                      | Hand-run smoke of `recommendItems` against `data/public/16.22`                                                                                               | Not in `package.json` scripts, `pnpm check`, CI, SETUP.md or TESTING.md; eslint-ignored (`eslint.config.mjs:20`). Hardcodes patch `16.22` (current exports are newer). Its premise is stale: BUGS.md/DECISIONS.md say "only `items-smoke.ts` and tests call `recommendItems`", but the app now calls it (`apps/desktop/ui/src/game/item-advice.ts:162`, `draft-advice.ts`, `data/game-items.ts`). | owner decision — leaning delete; it is unreferenced, untyped (scripts/ is outside every tsconfig) and pinned to an old patch |
| `scripts/verify-profile-matchup.ts`           | Read-only diagnostic printing which fallback level `recommendProfileRunes`/`recommendProfileSpells` resolve at on the owner's profile export (BL-056, D-142) | Same wiring status as above (eslint-ignored, no package script, not in SETUP/TESTING). The functions it checks still exist (`packages/engine/src/setup.ts`, `profile-setup.ts`). One-off verification aid.                                                                                                                                                                                        | owner decision — keep if the owner still uses it for profile checks, else delete                                             |
| `scripts/live-client-probe.ts` (+ `.test.ts`) | Read-only LCU/Live Client Data API probe used for the D-147 GO/NO-GO verdict                                                                                 | `docs/DECISIONS.md:1629`: owner sign-off "GO for personal, single-user use… `scripts/live-client-probe.ts` stays available"; referenced again at DECISIONS.md:1775 (HTTPS-vs-HTTP check pending a real-game run). Has a vitest file.                                                                                                                                                              | keep                                                                                                                         |

Risk: low — scripts are manual aids. Proof: `pnpm check` (the probe's test
stays green); the two candidates are not imported by anything
(`grep -rn "items-smoke\|verify-profile-matchup"` → only `eslint.config.mjs`
and historical docs).

## Group 5 — Unused code (candidate: one or two PRs)

### 5a. Legacy support-specific schemas in `packages/shared`

| Path                                                                                                                                                                     | What it is                            | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Verdict                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `packages/shared/src/schemas/tables.ts:40-68` — `supportBaselineEntrySchema`, `supportBaselineTableSchema`, `supportPairEntrySchema`, `supportPairTableSchema` (+ types) | Pre-role-generic object/tuple schemas | `grep -rn "supportBaseline\|supportPair\|SupportBaseline\|SupportPair"` outside the file and `dist/`: only `packages/shared/test/index.test.ts`, `packages/shared/test/parity.test.ts` (which assert the schemas exist) and an unrelated `supportBaselineRow` test-fixture helper in `packages/etl/src/export/export.fixtures.ts` (a DB seed, not the schema). Migration 004 (T-011.b) dropped the support-specific aggregate tables; the role-keyed schemas (`baselineEntrySchema` etc.) are the live contract. | delete — remove the schemas and their test assertions in one PR |

### 5b. Frozen older manifest schema versions

| Path                                                                          | What it is                               | Evidence                                                                                                                                                                                                                           | Verdict                                                     |
| ----------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `packages/shared/src/schemas/manifest.ts` — `manifestSchemaV4`…`V9` (+ types) | Frozen schemas for manifest versions 4-9 | Each carries a comment: "Frozen on purpose… so the ETL latest-pointer guard and the desktop offline cache can tell an intact older export from a corrupt one." Used by `packages/etl/src/export/index.ts:26-31,121-126` and tests. | keep — deliberate compatibility surface, documented in-file |

### 5c. ETL commands no workflow or SETUP.md line runs

| Command                        | What it does                                                            | Evidence                                                                                                                                                                                                                                            | Verdict                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `pnpm etl tune-priors`         | Grid-search shrinkage priors on the validation patch (D-090)            | Accepted decision D-090 (`docs/DECISIONS.md:1096`); manual owner tool that produced the current priors; `tune-priors.test.ts` exists. Absent from SETUP.md command list and `etl.yml` — by design (owner-run).                                      | keep — consider adding a SETUP.md line so the next session finds it                             |
| `pnpm etl backfill-summoners`  | Fills `summoner1_id/summoner2_id` for pre-migration rows                | Documented in `docs/SPECS.md:198` (`summoner_ctx` → `roles/<ROLE>/summoners/*.json`, consumed by the setup screen); resumable manual command.                                                                                                       | keep                                                                                            |
| `pnpm etl backfill-challenges` | Fetches match-v5 detail into `participant_challenges` (T-122 follow-up) | `grep -rn "participant_challenges\|challenges" packages/etl/src/aggregate* packages/etl/src/export packages/engine/src apps/desktop/ui/src` → no reader outside storage/rekey/prune bookkeeping. The data is collected but nothing consumes it yet. | owner decision — keep collecting for a future feature, or stop the command and the table writes |
| `pnpm etl classify-items`      | Classifies items from Data Dragon fields into `item_classes`            | Output feeds `item-classes.json`/engine item advice (`packages/etl/src/item-classes.ts`, `export/index.ts`, `apps/desktop/ui/src/data/game-items.ts`); actively maintained (B-172 fixed 2026-11-30, B-186 open against it).                         | keep                                                                                            |

### 5d. Engine exports with no reference outside their own file

Method and full evidence in "How the search was done". 330 exported names
under `packages/engine/src`; exactly 50 have zero referencing files outside
their defining file (tests included). Almost all are types; the rest are
internal helpers. Names in modules reachable through the `export *` barrels
(`index.ts`, `items/index.ts`) are technically public API surface; names in
non-barrel modules (`roles-utils.ts`, `runes-context.ts`,
`recommend-pool.ts`, `recommend-role-conflicts.ts`, `recommend-terms.ts`,
`influence-config.ts`, `context-chain.ts`, `items/draft-field.ts`,
`items/draft-loadout.ts`) are internal exports nobody imports by name.

| Name                                                                                                                          | File                              |
| ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `CompNeedResult`                                                                                                              | `src/comp.ts`                     |
| `PhaseSchema`, `InfluenceOpts`                                                                                                | `src/config.ts`                   |
| `ScoredChainPick`                                                                                                             | `src/context-chain.ts`            |
| `InfluenceConfig`                                                                                                             | `src/influence-config.ts`         |
| `ItemPhase`, `ItemProfileKey`                                                                                                 | `src/item-context.ts`             |
| `ItemPowerComponents`                                                                                                         | `src/items/analytic.ts`           |
| `PurchaseInput`                                                                                                               | `src/items/build-path.ts`         |
| `ContextLevelSpec`                                                                                                            | `src/items/context.ts`            |
| `FALLBACK_PROFILE`, `ContextInput`                                                                                            | `src/items/draft-context.ts`      |
| `attackShares`, `teamEffects`                                                                                                 | `src/items/draft-field.ts`        |
| `ActiveEffect`, `Loadout`, `buffUptime`, `Valuation`                                                                          | `src/items/draft-loadout.ts`      |
| `damageProfileKey`                                                                                                            | `src/items/draft-prior.ts`        |
| `Valuer`                                                                                                                      | `src/items/draft-value.ts`        |
| `Kind`, `DraftPreparation`                                                                                                    | `src/items/draft.ts`              |
| `PopularItem`, `mostBoughtItems`                                                                                              | `src/items/popular.ts`            |
| `RecommendItemsInput`                                                                                                         | `src/items/recommend.ts`          |
| `SlotComparison`                                                                                                              | `src/items/sell-data.ts`          |
| `SellDataReason`                                                                                                              | `src/items/sell-types.ts`         |
| `ItemPickSource`                                                                                                              | `src/items/types.ts`              |
| `LayerTermResult`                                                                                                             | `src/levels.ts`                   |
| `MatchupSide`, `MatchupSlotRef`                                                                                               | `src/matchup-context.ts`          |
| `PERSONALIZE_IN_SCOPE_ROLES`, `PersonalizeContextData`                                                                        | `src/personalize.ts`              |
| `DEFAULT_SETUP_PICKS`, `ProfileSetupData`, `ProfileRunePick`, `ProfileStarterPick`, `ProfileSpellPick`, `ProfileChampionStat` | `src/profile-setup.ts`            |
| `CandidateSet`, `PoolOutput`                                                                                                  | `src/recommend-pool.ts`           |
| `ViableSubset`                                                                                                                | `src/recommend-role-conflicts.ts` |
| `pairSlotKey`                                                                                                                 | `src/recommend-terms.ts`          |
| `roleProbability`                                                                                                             | `src/roles-utils.ts`              |
| `LaneContextSlot`, `pageKey`                                                                                                  | `src/runes-context.ts`            |
| `RecommendSetupRunesOptions`, `RecommendSetupSpellsOptions`, `RecommendSetupStartersOptions`                                  | `src/setup.ts`                    |
| `ThreatResult`                                                                                                                | `src/threat.ts`                   |

Verdict: **owner decision** — they cost nothing at runtime (mostly types),
several document internal structures on purpose, and the `export *` barrels
make "unused" names part of the de-facto API. If the owner wants a minimal
surface, a dedicated ticket can drop the `export` keyword on the
non-barrel-module names first (zero behavior change) and revisit the rest.

Proof for any subset: `pnpm typecheck && pnpm test` — unused exports are
compile-time only.

## Group 6 — T-xxx ticket ids in code comments

| Evidence                                                                                                                                                                                                                                                                                                                   | Verdict                                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ~26 distinct `T-xxx` ids in comments across ~45 files (`grep -rln "T-[0-9]" packages/ apps/ scripts/`): e.g. `packages/engine/src/config.ts` (7 hits), `packages/etl/src/riot/schemas.ts` (6), plus tests. `docs/SPECS.md:5` and `docs/DECISIONS.md:5` headers explain T-xxx refers to the retired backlog in git history. | keep — they are traceability pointers to git history, documented as such; stripping them is cosmetic churn across ~45 files. Optional cleanup ticket if the owner wants them gone. |

## Group 7 — `docs/reports/` leftovers (candidate: one PR, owner approval)

| Path                                   | What it is                                                                                                                                                                  | Evidence                                                                                                                                                                       | Verdict                                                                                                                  |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `docs/reports/PR_DESCRIPTION.md`       | Draft PR description for the pre-rework phased plan ("Phase 3 joint model — not started", etc.)                                                                             | Describes work itemized as pending that has since landed differently (D-082/D-088..D-092 audits exist as `model-review-baseline.md`, `d082-*.md`); no PR references this file. | owner decision — delete as superseded, or keep as history                                                                |
| `docs/reports/d177-pr-description.md`  | Copy of the PR #275 body (D-177 draft item model)                                                                                                                           | PR #275/`feat/bl-080-draft-item-model` merged (`git log` merge `2d30613`). The report duplicates the merged PR description.                                                    | owner decision — delete or keep as record                                                                                |
| `docs/reports/d177-scratch-scripts.md` | 2,161 lines embedding ~48 fenced scratch scripts (TS/PY/CJS) used for the D-177 phase 3-4 measurements                                                                      | Largest doc in `docs/reports/`; the scripts are reproducibility evidence for `d177-phase*.md` numbers but live inside a Markdown file, unreviewed as code.                     | owner decision — keep as evidence, or move the scripts to a `scratch/` area / delete after the measurements are accepted |
| All other `docs/reports/*.md`          | Measurement/audit records (bl-002 spike, bl-004, bl-007, bl-013, bl-040, d082, d161, d177-phase*, d178, role-quest audit, riot-product-registration, model-review-baseline) | Each records evidence behind an accepted decision or bug; `GOALS.md` open items cite `bl-040-riot-policy.md`.                                                                  | keep                                                                                                                     |

Risk: documentation only. Proof: `pnpm check`; `grep -rn "PR_DESCRIPTION\|
d177-pr-description\|d177-scratch-scripts" docs/ .devin/` shows no inbound
references besides git history.

## Group 8 — Tracking items (`docs/BUGS.md`)

| ID    | State                                        | Evidence                                                                                                                                                                                                                                                                                                                                                | Verdict                                                                                                                                      |
| ----- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| B-190 | OPEN                                         | Ids D-177 and B-188 are used twice: unmerged branch `origin/docs/b-188-item-advice-coverage` (commit `9272a4e`) assigns them to a different proposal while main uses them for the draft item model / rule-advice bug. D-177 owner question (4) already asks which branch keeps the ids (`docs/DECISIONS.md:2203`).                                      | owner decision — the owner picks which branch keeps the ids, then the losing branch renumbers                                                |
| B-188 | OPEN although D-177 is ACCEPTED (2026-12-15) | Its own entry says: "Status stays OPEN until the owner accepts D-177 **and a release ships `item-shop.json` version 2 and `roles/<ROLE>/item-priors.json`**". D-177 is accepted and merged (PR #277), but whether the scheduled `etl.yml` run has shipped those files in `data-latest` is an ops fact not visible in git (`data/public` is gitignored). | owner decision — close once the owner confirms the release asset carries the v2 files; the entry's own criteria say it stays open until then |
| B-189 | OPEN                                         | `lane_snapshots.gold` mixes `currentGold`/`totalGold` meanings; unrelated to this cleanup but confirmed still open.                                                                                                                                                                                                                                     | keep (not legacy; separate fix ticket)                                                                                                       |

## Group 9 — Rust commands vs UI calls (checked with no lead)

Result: **clean, nothing to report.**

- Rust `#[tauri::command]` functions (14): `process_uptime_ms`,
  `load_app_file`, `save_app_file`, `data_cache_read`, `data_cache_write`,
  `data_cache_prune`, `data_cache_clear`, `read_profile_file`,
  `check_repo_folder`, `read_repo_pool`, `write_repo_pool`,
  `report_metrics` (`main.rs`), `lcu_champ_select_snapshot` (`lcu.rs`),
  `lcd_game_state_snapshot` (`live_client.rs`).
- UI invocations cover all 14: 12 literal `invokeCommand('…')` names plus
  `LCU_COMMAND`/`LCD_COMMAND` constants, each with a non-test call site
  (`settings.ts`, `metrics.ts`, `data/aggregates.ts`, `pool/repo-pool.ts`,
  `pool/pool-store.ts`, `profile/profile-export.ts`, `lcu/lcu-client.ts`,
  `live-client/live-client-client.ts`).
- No UI call lacks a Rust command; no Rust command lacks a UI caller.
  (`report_metrics` is invoked every launch but is a no-op without
  `DRAFTORB_SPIKE_METRICS` — see Group 3.)

## Questions only the owner can answer

1. May the three OBSOLETE docs (PROMPTS.md, TICKETS.md, PROGRESS_ARCHIVE.md)
   be deleted, and should the "TICKETS.md deleted" statements in SPECS/DECISIONS
   then stand as written?
2. `DECISIONS_AMENDMENTS.md`: keep it in the mandatory reading list, or
   drop it everywhere and rely on DECISIONS.md?
3. Spike instrumentation (`report_metrics`, `DRAFTORB_SPIKE_METRICS`,
   `metrics.ts`, `bench.ts`): delete now that the spike is GO, or keep the
   opt-in sink per D-171?
4. `scripts/items-smoke.ts` and `scripts/verify-profile-matchup.ts`: still
   used by hand, or delete?
5. `backfill-challenges`: keep collecting `participant_challenges` for a
   future feature, or retire the command?
6. The ~50 unreferenced engine exports: leave as public surface, or spend a
   ticket minimizing it?
7. `docs/reports/PR_DESCRIPTION.md`, `d177-pr-description.md`,
   `d177-scratch-scripts.md`: delete, or keep as history?
8. B-190: which branch keeps D-177/B-188? And has a release shipped
   `item-shop.json` v2 + `item-priors.json` so B-188 can close?
9. `docs/PROGRESS.md`: still the live handoff log, or retire it now that
   hand-offs live in commits/PRs?
