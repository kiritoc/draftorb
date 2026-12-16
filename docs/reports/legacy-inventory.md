# Legacy inventory after the web app deletion (BL-084, issue #283)

Date: 2026-12-16; corrected 2026-12-16 per the post-merge review (BL-085,
issue #285). Scope: everything that no longer serves the desktop app
(`apps/desktop`) or the data pipeline (`packages/etl`, `packages/shared`,
`packages/engine`, `scripts/`, CI). Read-only inventory: nothing listed here
was changed. Each group below can become one ticket and one pull request.

Verdicts: **delete** (safe to remove once the owner approves), **fix**
(correct a stale statement or name, keep the thing), **keep** (still serves
the product; evidence below), **owner decision** (needs the owner).

## How the search was done (repeatable)

All searches ran on `main` with plain `grep`/`git grep`/`git log`/`gh`; no
new dependency was added. Commands below are the actual patterns.

- Obsolete markers: `grep -n "OBSOLETE" docs/*.md` and `head` on each file.
- Citations: `grep -rn "<name>" docs/ .devin/ scripts/ apps/ packages/`.
- Code usage: `grep -rn "<symbol>" packages/ apps/ scripts/ --include="*.ts"
--include="*.tsx"` excluding `node_modules` and `dist/`; test files count
  as references (a name used only by tests is reported as such). For
  "used only by tests" claims, import/call sites were checked with a second
  `grep -rn "<name>"` filtered to non-`.test.` files.
- Engine exports: a Node one-liner walked `packages/engine/src/**/*.ts`,
  collected every `export const|function|class|interface|type|enum` name
  plus names inside `export { … }` / `export type { … }` lists (334 names
  total), then ran
  `grep -rln --include="*.ts" --include="*.tsx" -w "<name>" packages apps scripts`
  per name and kept names with zero referencing files outside the defining
  file → exactly 50. Barrel reachability was checked against
  `packages/engine/src/index.ts` and `items/index.ts` (`export *` chains,
  including `config.ts` line 17 `export * from './influence-config.js'`).
- Tauri commands:
  `grep -rn -A2 "#\[tauri::command\]" apps/desktop/src-tauri/src/`
  vs
  `grep -rhoE "invoke(Command)?(<[^>]*>)?\(\s*['\"][a-zA-Z_]+['\"]" apps/desktop/ui/src`
  plus the `LCU_COMMAND`/`LCD_COMMAND` constants; every hit was traced to a
  non-test call site.
- ETL commands: presence in the `docs/SETUP.md` command list
  (`grep -n "pnpm etl" docs/SETUP.md`), `grep -n "pnpm etl" .github/workflows/*.yml`,
  `packages/etl/src/cli.ts` registration, and consumers of their outputs.
- Release contents: `gh release view data-latest --repo kiritoc/draftorb`
  then `gh release download … -p aggregates.tar.gz` and `tar -tzf`/extract.
- Tracking: `docs/BUGS.md` open table and per-bug sections; `git log`/`gh`
  for merge state; `git grep -l "T-[0-9]"` for comment ids.

## Group 1 — Obsolete docs (candidate: one delete PR)

| Path                       | What it is                                  | Evidence                                                                                                                                                                                                                                                                                                                 | Verdict                                                                                         |
| -------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `docs/PROMPTS.md`          | Copy/paste prompt templates for AI sessions | Own banner: "OBSOLETE: superseded by GitHub issues and the Draftorb project board… scheduled for deletion by a cleanup ticket" (line 3). **Conflict:** `docs/AUDIT.md:255` records the opposite — "`TICKETS.md`/`PROMPTS.md`/`PROGRESS_ARCHIVE.md` are kept as OBSOLETE history". No live doc tells an agent to read it. | owner decision — banners pre-announce deletion, AUDIT records keep-as-history; owner settles it |
| `docs/TICKETS.md`          | Retired Stage-1 ticket backlog (T-xxx)      | Same OBSOLETE banner (line 3) and the same AUDIT.md:255 conflict. `docs/SPECS.md:5` and `docs/DECISIONS.md:5` already describe it as "deleted 2026-11-15" and point to git history — deleting the file makes those statements true. `.devin/agents/reviewer.md:18` says "obsolete — do not use it".                      | owner decision (same conflict)                                                                  |
| `docs/PROGRESS_ARCHIVE.md` | Pre-2026-10-29 session log                  | OBSOLETE banner (line 3), same AUDIT.md:255 conflict. Only inbound reference is `docs/PROGRESS.md:3` ("Historical session logs live in `docs/PROGRESS_ARCHIVE.md`") — update that line in the same PR if deleted.                                                                                                        | owner decision (same conflict)                                                                  |

Risk: none for the product; the files are documentation only. Proof nothing
broke: `pnpm check` green; `grep -rn "PROMPTS.md\|TICKETS.md\|PROGRESS_ARCHIVE"
docs/ .devin/ scripts/` shows only historical/git-history mentions.

## Group 2 — Stale statements in live docs (candidate: one docs PR)

| Path / statement                                                 | What is stale                                                                                                                                                                                                                                                                                                                                                  | Evidence                                                                                                                                                                                                                  | Verdict                                                                                                                      |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `docs/SPECS.md:5`, `docs/DECISIONS.md:5` (+ `DECISIONS.md:1208`) | Say `docs/TICKETS.md` was "deleted 2026-11-15"; the file still exists                                                                                                                                                                                                                                                                                          | `git ls-files docs/TICKETS.md` succeeds; banner dated later. Resolved by Group 1 deletion, or fix the wording.                                                                                                            | fix (or resolved by Group 1)                                                                                                 |
| `docs/DECISIONS_AMENDMENTS.md` vs its readers                    | File says "Merged into DECISIONS.md… kept as a record only. Do not edit or re-apply." (`docs/AUDIT.md:254`: "Correct — no action"), yet five places still mandate reading it: `AGENTS.md` (mandatory reading order), `docs/WORKFLOW.md:13` (start of session), `docs/agents/domain.md:9`, `.devin/agents/reviewer.md:16`, `scripts/hooks/session-start.mjs:12` | `grep -rln "DECISIONS_AMENDMENTS"` lists exactly those files.                                                                                                                                                             | fix — drop it from the mandatory-reading lists (keep the file as record) or keep reading it; owner picks one consistent rule |
| `docs/proposed-etl-schedule.md`                                  | Note (line 1) says the scheduled `etl.yml` "is the primary ingestion path again" (D-094); the first paragraph (line 5) still says "The GitHub Actions schedule is **disabled**… Ingestion… run locally" (D-091). "Proposed" appears in the **filename only** — the H1 reads "# Local ETL runbook — primary ingestion path (D-091…)"                            | `.github/workflows/etl.yml` has `cron: '37 */12 * * *'` (re-enabled by D-094, also `docs/AUDIT.md:252`).                                                                                                                  | fix — rewrite as the local runbook it is, or fold into SETUP.md                                                              |
| `docs/GOALS.md:54,66`, `AGENTS.md:23`                            | "Tauri shell (D-115, pending the Windows spike)"                                                                                                                                                                                                                                                                                                               | The spike concluded GO: `docs/reports/bl-002-tauri-spike.md` "Owner confirmation" section, owner GO 2026-11-21 recorded in D-116 (`docs/DECISIONS.md:1362`); thresholds confirmed. The desktop app ships (BL-083 merged). | fix — drop "pending the Windows spike"                                                                                       |
| `docs/ARCHITECTURE.md` status line                               | Lead claimed it says the pick screen is not built                                                                                                                                                                                                                                                                                                              | Rejected: line 3 lists "pick screen, setup screen, pool editor, game screen" as existing; `grep -n "not built\|pending" docs/ARCHITECTURE.md` finds nothing stale.                                                        | keep (lead rejected)                                                                                                         |
| `docs/PROGRESS.md` "Current handoff"                             | Dated 2026-12-16, branch `feat/bl-083-delete-web-app`, State: REVIEW — but PR #282 merged (`git log` shows merge `d41c1ae`). Lead's claim that the handoff was dated 2026-12-12 (BL-046) is outdated: newer handoffs exist above it.                                                                                                                           | `gh pr view 282`/`git log`; `docs/PROGRESS.md` lines ~15-23.                                                                                                                                                              | fix — mark the handoff DONE/merged; cosmetic                                                                                 |
| `docs/PROGRESS.md` as a file                                     | WORKFLOW.md puts hand-offs in the commit or PR and never mentions PROGRESS.md; earlier incarnations were called "retired" in DECISIONS.md, but `docs/AUDIT.md:253-255` restarted it as "the live handoff log"                                                                                                                                                  | `grep -n "PROGRESS" docs/WORKFLOW.md` → no hits.                                                                                                                                                                          | owner decision — keep as handoff log or retire it                                                                            |

Risk: documentation only. Proof: `pnpm check` green; reviewer agent reads
the corrected files.

## Group 3 — BL-002 spike leftovers (candidate: one PR, owner approval needed)

| Path                                                                                                                                                                                                                                                                                                                                   | What it is                                                                                                                                                       | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Verdict                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `apps/desktop/src-tauri/src/main.rs` (`report_metrics`, `spike_metrics_path`, `process_uptime_ms`, `DRAFTORB_SPIKE_METRICS` gate) + `apps/desktop/ui/src/metrics.ts` (`reportFirstPaint`, `sampleProcessUptime`) + `apps/desktop/ui/src/main.tsx` (imports `metrics.ts`, calls both on every launch) + `apps/desktop/scripts/bench.ts` | Cold-start/idle-memory instrumentation from the BL-002 spike; writes `%TEMP%/draftorb-spike-metrics.json` only when the env var is set (B-157 fix, D-171)        | Spike ended GO on 2026-11-21 (`docs/reports/bl-002-tauri-spike.md`, D-116). `grep -rn "DRAFTORB_SPIKE_METRICS\|report_metrics\|process_uptime_ms\|sampleProcessUptime\|reportFirstPaint" apps/desktop` hits only these files. **`process_uptime_ms` is spike-only too**: both UI call sites feed `jsBootMs`/`reportFirstPaint`, whose only output is the `report_metrics` payload; `main.tsx:4-16` is part of the same chain and must be edited with it. D-171 deliberately kept the sink opt-in "because `bench.ts` measures the release binary". | owner decision — the spike is over, but D-171 is an accepted decision that kept this working; deleting needs an owner OK |
| `.github/workflows/ci.yml:252` step name "Tauri spike build"                                                                                                                                                                                                                                                                           | Name only; the step itself (`pnpm --filter @draftorb/desktop tauri build --no-bundle` on windows-latest) still proves the shell compiles on Windows for every PR | `release.yml` bundles installers only on release; the PR-time compile check is still useful.                                                                                                                                                                                                                                                                                                                                                                                                                                                       | fix — rename the step (e.g. "Desktop shell build"); keep the step                                                        |
| `apps/desktop/scripts/bench-recommend.ts` (+ `bench:recommend` script)                                                                                                                                                                                                                                                                 | Engine-latency benchmark (`recommend()` < 50 ms, SPECS §10)                                                                                                      | Not a spike leftover: documented in `docs/PROGRESS.md` and tied to the SPECS §10 budget; still runnable against `data/public`.                                                                                                                                                                                                                                                                                                                                                                                                                     | keep                                                                                                                     |

Risk for the owner-decision items: `report_metrics`/`process_uptime_ms` are
invoked unconditionally by `metrics.ts` on every launch (`main.tsx`); both
commands are no-ops without `DRAFTORB_SPIKE_METRICS`/a metrics reader.
Proof after removal: `pnpm check`, `cargo test`, and a manual
`pnpm --filter @draftorb/desktop bench` if kept.

## Group 4 — Manual scripts in `scripts/` (candidate: one PR)

| Path                                          | What it is                                                                                                                                                   | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Verdict                                                                                       |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `scripts/items-smoke.ts`                      | Hand-run smoke of `recommendItems` against `data/public/16.22`                                                                                               | Not in `package.json` scripts, `pnpm check`, CI, SETUP.md or TESTING.md. **Correction:** it is NOT eslint-ignored — `eslint.config.mjs` `allowDefaultProject` (lines ~15-25) includes it in linting; it is only outside `pnpm typecheck` (scripts/ is in no tsconfig project). Hardcodes patch `16.22` (current exports are newer). Its premise is stale: BUGS.md/DECISIONS.md say "only `items-smoke.ts` and tests call `recommendItems`", but the app now calls it (`apps/desktop/ui/src/game/item-advice.ts:162`, `draft-advice.ts`, `data/game-items.ts`). | owner decision — leaning delete; it is unreferenced, untypechecked and pinned to an old patch |
| `scripts/verify-profile-matchup.ts`           | Read-only diagnostic printing which fallback level `recommendProfileRunes`/`recommendProfileSpells` resolve at on the owner's profile export (BL-056, D-142) | Same wiring status as above (linted but outside `pnpm typecheck`, no package script, not in SETUP/TESTING). The functions it checks still exist (`packages/engine/src/setup.ts`, `profile-setup.ts`). One-off verification aid.                                                                                                                                                                                                                                                                                                                                | owner decision — keep if the owner still uses it for profile checks, else delete              |
| `scripts/live-client-probe.ts` (+ `.test.ts`) | Read-only LCU/Live Client Data API probe used for the D-147 GO/NO-GO verdict                                                                                 | `docs/DECISIONS.md:1629`: owner sign-off "GO for personal, single-user use… `scripts/live-client-probe.ts` stays available"; referenced again at DECISIONS.md:1775 (HTTPS-vs-HTTP check pending a real-game run). Has a vitest file.                                                                                                                                                                                                                                                                                                                           | keep                                                                                          |

Risk: low — scripts are manual aids. Proof: `pnpm check` (the probe's test
stays green); the two candidates are not imported by anything
(`grep -rn "items-smoke\|verify-profile-matchup"` → only `eslint.config.mjs`
and historical docs).

## Group 5 — Unused code (candidate: one or two PRs)

### 5a. Legacy support-specific schemas in `packages/shared`

| Path                                                                                                                                                                     | What it is                            | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Verdict                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `packages/shared/src/schemas/tables.ts:40-68` — `supportBaselineEntrySchema`, `supportBaselineTableSchema`, `supportPairEntrySchema`, `supportPairTableSchema` (+ types) | Pre-role-generic object/tuple schemas | `grep -rn "supportBaseline\|supportPair\|SupportBaseline\|SupportPair"` outside the file and `dist/`: only `packages/shared/test/index.test.ts`, `packages/shared/test/parity.test.ts` (which assert the schemas exist) and an unrelated `supportBaselineRow` test-fixture helper in `packages/etl/src/export/export.fixtures.ts` (a DB seed, not the schema). Migration 004 (T-011.b) dropped the support-specific aggregate tables; the role-keyed schemas (`baselineEntrySchema` etc.) are the live contract. **Removal must also drop the re-exports in `packages/shared/src/index.ts:137-140`** or typecheck fails. | delete — remove the schemas, their `index.ts` re-exports and their test assertions in one PR |

### 5b. Frozen older manifest schema versions

| Path                                                                          | What it is                               | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                       | Verdict                                                                                            |
| ----------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `packages/shared/src/schemas/manifest.ts` — `manifestSchemaV4`…`V9` (+ types) | Frozen schemas for manifest versions 4-9 | Each carries a comment: "Frozen on purpose… so the ETL latest-pointer guard and the desktop offline cache can tell an intact older export from a corrupt one." Used by `packages/etl/src/export/index.ts:26-31,121-126`. **The main consumer is the desktop app**: `apps/desktop/ui/src/data/export-data.ts:25-29,203-207` parses incoming manifests as `manifestSchema.or(V9).or(V8).or(V7).or(V6).or(V5)` — older cached exports still load. | keep — deliberate compatibility surface, documented in-file and load-bearing for the desktop cache |

### 5c. ETL commands no workflow or SETUP.md line runs

| Command                        | What it does                                                                        | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Verdict                                                                           |
| ------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `pnpm etl tune-priors`         | Grid-search shrinkage priors on the validation patch (D-090)                        | Accepted decision D-090 (`docs/DECISIONS.md:1096`); manual owner tool that produced the current priors; `tune-priors.test.ts` exists. Absent from SETUP.md command list and `etl.yml` — by design (owner-run).                                                                                                                                                                                                                                                                       | keep — consider adding a SETUP.md line so the next session finds it               |
| `pnpm etl backfill-summoners`  | Fills `summoner1_id/summoner2_id` for pre-migration rows                            | Documented in `docs/SPECS.md:198` (`summoner_ctx` → `roles/<ROLE>/summoners/*.json`, consumed by the setup screen); resumable manual command.                                                                                                                                                                                                                                                                                                                                        | keep                                                                              |
| `pnpm etl backfill-timelines`  | Backfills match timelines → `item_events`/`lane_snapshots` (T-122 follow-up family) | Registered in `cli.ts:74` (`commands/backfill.ts`, usage `backfill-timelines [platform] [--limit=N] [--call-budget=N]`); **missed in the first pass**: no SETUP.md command-list line and no `etl.yml` step runs it (`grep -n "backfill" docs/SETUP.md .github/workflows/etl.yml` → only `backfill-profile-starters` in SETUP). Its outputs feed `item_build` aggregation (D-113 keeps the extraction).                                                                               | keep — manual resumable backfill; consider a SETUP.md line                        |
| `pnpm etl backfill-challenges` | Fetches match-v5 detail into `participant_challenges` (T-122 follow-up)             | `grep -rn "participant_challenges\|challenges" packages/etl/src/aggregate* packages/etl/src/export packages/engine/src apps/desktop/ui/src` → no reader outside storage/rekey/prune bookkeeping. **Correction:** D-113 (ACCEPTED, `docs/DECISIONS.md:1348`) explicitly keeps `participant_challenges` and the timeline extraction ("Do not delete the raw tables"), so the table stays regardless; the open question is only whether this API-costly backfill command keeps running. | owner decision — D-113 protects the table; the command itself is the owner's call |
| `pnpm etl classify-items`      | Classifies items from Data Dragon fields into `item_classes`                        | Output feeds `item-classes.json`/engine item advice (`packages/etl/src/item-classes.ts`, `export/index.ts`, `apps/desktop/ui/src/data/game-items.ts`); actively maintained (B-172 fixed 2026-11-30, B-186 open against it).                                                                                                                                                                                                                                                          | keep                                                                              |

### 5d. Engine exports with no reference outside their own file

Method and full evidence in "How the search was done". Re-verified after
review: 334 exported names under `packages/engine/src` (the wider net now
also parses `export { … }` lists); exactly **50** have zero referencing
files outside their defining file (tests included). A review claim of 60
was checked name by name — the ten extra names it listed (`Phase`,
`SideSchema`, `Purchase`, `effectLabel`, `Planned`, `RoleMatchupSpec`,
`makeRoleProb`, `ALL_ROLES`, `avgItemGold`, `scalingFactor`) all have
references (e.g. `Phase` in 12 files, `ALL_ROLES` in 14) and are NOT
unreferenced. Almost all of the 50 are types; the rest are internal
helpers. `InfluenceConfig` is reachable through the public barrel:
`config.ts:17` does `export * from './influence-config.js'`, and `index.ts`
does `export * from './config.js'` — so it is public API surface, not an
internal export (the "unreferenced" verdict is unchanged; only the
classification was wrong). Other names in non-barrel modules
(`roles-utils.ts`, `runes-context.ts`, `recommend-pool.ts`,
`recommend-role-conflicts.ts`, `recommend-terms.ts`,
`items/draft-field.ts`, `items/draft-loadout.ts`, `context-chain.ts`)
are internal exports nobody imports by name.

| Name                                                                                                                          | File                              |
| ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `CompNeedResult`                                                                                                              | `src/comp.ts`                     |
| `PhaseSchema`, `InfluenceOpts`                                                                                                | `src/config.ts`                   |
| `ScoredChainPick`                                                                                                             | `src/context-chain.ts`            |
| `InfluenceConfig` (public via `config.ts` `export *`)                                                                         | `src/influence-config.ts`         |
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

### 5e. Exported functions used only by tests (added after review)

Second search: exported functions whose only non-definition references are
`*.test.ts` files. Candidates — the reviewer flagged them and spot checks
confirmed each has no production caller; why they exist (kept-for-tests vs
forgotten wiring) was not investigated.

| Name                       | File                                             | Evidence                                                                                                                    |
| -------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `rolePatch`                | `apps/desktop/ui/src/pick/draft-entry.ts:149`    | Only `draft-entry.test.ts` imports it; `PickScreen.tsx` uses `rolePatchUnique` instead.                                     |
| `enemyRoleViews`           | `apps/desktop/ui/src/pick/enemy-roles.ts`        | Only `enemy-roles.test.ts` imports it; `PickScreen.tsx:349,362` uses `teamRoleViews`.                                       |
| `personalRecord`           | `apps/desktop/ui/src/profile/personal-record.ts` | Only `personal-record.test.ts` imports it; `RecordBadge.tsx:59` uses `personalStats`.                                       |
| `breakpointAppliesToPatch` | `packages/etl/src/breakpoints.ts:218`            | Only `breakpoints.test.ts` references it; no other caller in `breakpoints.ts` or the CLI.                                   |
| `combineBreakpointWeight`  | `packages/etl/src/breakpoints.ts:228`            | Same — test-only.                                                                                                           |
| `loadMatchTimeExperience`  | `packages/etl/src/match-time-experience.ts:29`   | Only `match-time-experience.test.ts`; no ETL command or aggregator imports it.                                              |
| `pickNewestStateTag`       | `packages/etl/src/state-release.ts:43`           | `commands/pull.ts` and `pull.test.ts` use `pickNewestStateTagWithAssets`; the plain variant appears only in `pull.test.ts`. |

Verdict: **owner decision** — each may be intentional test surface for a
helper kept for future use, or dead weight; a cleanup ticket can decide per
function (dropping an export is a one-line change, tests may need updating).

## Group 6 — T-xxx ticket ids in code comments

| Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Verdict                                                                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ~26 distinct `T-xxx` ids in comments across **63 files** under `packages/`, `apps/`, `scripts/` (`git grep -l "T-[0-9]" -- 'packages/**' 'apps/**' 'scripts/**'` → 63; the first pass's "~45" undercounted because it missed `.rs`/`.mjs` and some test files): e.g. `packages/engine/src/config.ts` (7 hits), `packages/etl/src/riot/schemas.ts` (6). `docs/SPECS.md:5` and `docs/DECISIONS.md:5` headers explain T-xxx refers to the retired backlog in git history. | keep — they are traceability pointers to git history, documented as such; stripping them is cosmetic churn across 63 files. Optional cleanup ticket if the owner wants them gone. |

## Group 7 — `docs/reports/` leftovers (candidate: one PR, owner approval)

| Path                                   | What it is                                                                                                                                                                  | Evidence                                                                                                                                                                                                                  | Verdict                                                                                                                  |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `docs/reports/PR_DESCRIPTION.md`       | Draft PR description for the pre-rework phased plan ("Phase 3 joint model — not started", etc.)                                                                             | Describes work itemized as pending that has since landed differently (D-082/D-088..D-092 audits exist as `model-review-baseline.md`, `d082-*.md`); no PR references this file.                                            | owner decision — delete as superseded, or keep as history                                                                |
| `docs/reports/d177-pr-description.md`  | Copy of the body for the merged D-177 pull request — **PR #277** (`feat/bl-080-draft-item-model`, merge `2d30613`); #275 is the issue it closed, not the PR                 | The file itself says "Closes #275" and cites `d177-scratch-scripts.md` six times (lines ~101-109) as the evidence behind its claims — deleting the scratch-scripts doc requires updating those citations or keeping both. | owner decision — delete or keep as record; keep-or-delete must be decided together with `d177-scratch-scripts.md`        |
| `docs/reports/d177-scratch-scripts.md` | 2,161 lines embedding ~48 fenced scratch scripts (TS/PY/CJS) used for the D-177 phase 3-4 measurements                                                                      | Largest doc in `docs/reports/`; the scripts are reproducibility evidence for `d177-phase*.md` numbers and are cited by `d177-pr-description.md`; they live inside a Markdown file, unreviewed as code.                    | owner decision — keep as evidence, or move the scripts to a `scratch/` area / delete after the measurements are accepted |
| All other `docs/reports/*.md`          | Measurement/audit records (bl-002 spike, bl-004, bl-007, bl-013, bl-040, d082, d161, d177-phase*, d178, role-quest audit, riot-product-registration, model-review-baseline) | Each records evidence behind an accepted decision or bug; `GOALS.md` open items cite `bl-040-riot-policy.md`.                                                                                                             | keep                                                                                                                     |

Risk: documentation only. Proof: `pnpm check`; `grep -rn "PR_DESCRIPTION\|
d177-pr-description\|d177-scratch-scripts" docs/ .devin/` — the only inbound
references are inside `d177-pr-description.md` itself (noted above) plus git
history.

## Group 8 — Tracking items (`docs/BUGS.md`)

| ID    | State                                          | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                       | Verdict                                                                                       |
| ----- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| B-190 | OPEN                                           | Ids D-177 and B-188 are used twice: unmerged branch `origin/docs/b-188-item-advice-coverage` (commit `9272a4e`) assigns them to a different proposal while main uses them for the draft item model / rule-advice bug. D-177 owner question (4) already asks which branch keeps the ids (`docs/DECISIONS.md:2203`).                                                                                                                             | owner decision — the owner picks which branch keeps the ids, then the losing branch renumbers |
| B-188 | **FIXED in this PR** — conditions verified met | Its entry said: "Status stays OPEN until the owner accepts D-177 **and a release ships `item-shop.json` version 2 and `roles/<ROLE>/item-priors.json`**". Verified 2026-12-16: D-177 ACCEPTED (`docs/DECISIONS.md:2153`); the `data-latest` release asset `aggregates.tar.gz` (updated 2026-12-16T12:04Z) contains `16.24/item-shop.json` with `"schemaVersion":3` (≥ the required 2) and `16.24/roles/{TOP,JUNGLE,SUPPORT}/item-priors.json`. | fix — marked FIXED in `docs/BUGS.md` with this evidence; owner can reopen                     |
| B-189 | OPEN                                           | `lane_snapshots.gold` mixes `currentGold`/`totalGold` meanings; unrelated to this cleanup but confirmed still open.                                                                                                                                                                                                                                                                                                                            | keep (not legacy; separate fix ticket)                                                        |

## Group 9 — Rust commands vs UI calls (re-checked after review)

Result: **one dead command found — the first pass's "clean" was wrong.**

- Rust `#[tauri::command]` functions (14): `process_uptime_ms`,
  `load_app_file`, `save_app_file`, `data_cache_read`, `data_cache_write`,
  `data_cache_prune`, `data_cache_clear`, `read_profile_file`,
  `check_repo_folder`, `read_repo_pool`, `write_repo_pool`,
  `report_metrics` (`main.rs`), `lcu_champ_select_snapshot` (`lcu.rs`),
  `lcd_game_state_snapshot` (`live_client.rs`).
- UI invocations: 12 literal `invokeCommand('…')` names plus
  `LCU_COMMAND`/`LCD_COMMAND` constants.
- **Dead command:** `data_cache_clear` is invoked only inside
  `clearDataCache()` (`apps/desktop/ui/src/data/aggregates.ts:423`), and
  `clearDataCache` is called only by `aggregates.test.ts:132` — no
  production caller, so the command name never reaches a real UI action.
  Verdict: **owner decision** — delete the command + wrapper + test usage,
  or keep as a debug utility (it is harmless: clears the aggregate cache).
- `process_uptime_ms` and `report_metrics` are invoked every launch but are
  spike instrumentation — see Group 3 (owner decision there covers them).
- Every other command has a live non-test UI caller; no UI call lacks a
  Rust command.

## Questions only the owner can answer

1. May the three OBSOLETE docs (PROMPTS.md, TICKETS.md, PROGRESS_ARCHIVE.md)
   be deleted — the banners say "scheduled for deletion" but AUDIT.md:255
   records "kept as OBSOLETE history"; and should the "TICKETS.md deleted"
   statements in SPECS/DECISIONS then stand as written?
2. `DECISIONS_AMENDMENTS.md`: keep it in the mandatory reading list, or
   drop it everywhere and rely on DECISIONS.md?
3. Spike instrumentation (`report_metrics`, `process_uptime_ms`,
   `DRAFTORB_SPIKE_METRICS`, `metrics.ts`, `main.tsx` usage,
   `bench.ts`): delete now that the spike is GO, or keep the opt-in sink
   per D-171?
4. `scripts/items-smoke.ts` and `scripts/verify-profile-matchup.ts`: still
   used by hand, or delete?
5. `backfill-challenges`: D-113 keeps the `participant_challenges` table —
   does the owner still want this API-costly backfill command to run?
6. The 50 unreferenced engine exports plus the 7 test-only functions in
   5e: leave as public surface, or spend a ticket minimizing it?
7. `docs/reports/PR_DESCRIPTION.md`, `d177-pr-description.md`,
   `d177-scratch-scripts.md`: delete, or keep as history? (decide together —
   the PR description cites the scratch scripts)
8. B-190: which branch keeps D-177/B-188? (B-188 itself is now FIXED — see
   Group 8.)
9. `docs/PROGRESS.md`: still the live handoff log, or retire it now that
   hand-offs live in commits/PRs?
10. `data_cache_clear` + `clearDataCache()`: delete the dead command, or
    keep as a debug utility?
