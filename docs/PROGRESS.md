# PROGRESS

Live handoff log for DraftOrb. Newest entries first. Historical session logs live in `docs/PROGRESS_ARCHIVE.md`; task tracking lives in GitHub issues and the Draftorb project board.

## Handoff template

- Date:
- Branch/PR:
- State: TODO | DOING | REVIEW | DONE | BLOCKED
- Done:
- Files touched:
- Tests:
- Blockers / next step:
- Pitfalls:

## Current handoff

- Date: 2026-12-16
- Branch/PR: `feat/bl-083-delete-web-app`, title carries `BL-083`, body `Closes #281`.
- State: REVIEW
- Done: legacy `apps/web` deleted (D-121, BL-083); `apps/desktop` is the only app. Wiring removed (root `dev` now `tauri dev`, tsconfig/vitest/eslint entries, CI build gate now `build:ui`, check-secrets scans `apps/desktop/ui/dist`, lockfile regenerated). Dead exports removed: `championPoolSchema`/`ChampionPool`, engine `PersonalizeResult`/`PersonalizedEntry` re-exports. Kept: `recommendRunes` + `RunePagePick`/`RuneRecommendationResult` (live via `recommendSetupRunes`, SPECS §18.5). Docs updated to one app; D-121 deletion line added.
- Files touched: `apps/web/**` (deleted), `package.json`, `tsconfig.json`, `vitest.config.ts`, `eslint.config.mjs`, `pnpm-lock.yaml`, `.github/workflows/ci.yml`, `scripts/check-secrets.{mjs,test.ts}`, `packages/shared/src/{index,schemas/draft}.ts` + tests, `packages/engine/src/personalize.ts`, `apps/desktop/ui/src/{pick/pagination.ts,data/backtest-report.ts}`, `docs/{AGENTS,ARCHITECTURE,CONVENTIONS,SPECS,DATA_MODEL,SETUP,TESTING,WORKFLOW,DECISIONS,GLOSSARY,RIOT_API,PROGRESS}.md`.
- Tests: `pnpm check` green — 240 files / 2,972 tests (was 262 / 3,081; −22 files = deleted web test files, −109 tests incl. the removed shared pool-schema test). `pnpm --filter @draftorb/desktop build:ui` green; `node scripts/check-secrets.mjs` passes on the real tree + desktop UI dist.
- Blockers / next step: owner reviews and merges; the `windows` CI job and `tauri build` were not run locally (macOS) — CI covers them. PROMPTS.md/TICKETS.md keep historical `apps/web` mentions (obsolete docs, next ticket).
- Pitfalls: `recommendRunes` is NOT dead — `setup.ts` calls it for the top-players mode; only its direct web-app import was removed. SPECS §8.1/§18.5 still describe it as live.

### Previous handoff (BL-046 sell advice)

- Date: 2026-12-12
- Branch/PR: `feat/bl-046-sell-advice`, title `feat(engine): sell candidates from owned items (BL-046)`, body `Closes #106`.
- State: REVIEW
- Done: sell advice on the game screen (rule + data hybrid, D-175). Engine `recommendSells` with a fail-closed quest/boots/consumable filter; "Items you could sell" section under the item options.
- Files touched: `packages/engine/src/items/{sell,sell-data,sell-eligibility,sell-types,config,index}.ts`, `packages/engine/test/{sell.test,sell-fixtures}.ts`, `apps/desktop/ui/src/{strings.ts,game/{sell-advice,sell-advice.test,item-advice}.ts,components/{SellAdvice,GameBoard}.tsx,components/game-board.test.ts,screens/GameScreen.tsx}`, `docs/{DECISIONS,BUGS,PROGRESS}.md`.
- Tests: `pnpm check` green (245 files, 2,571 tests, 31 new); quest filter mutation-checked. Not run: the desktop app or a live game.
- Blockers / next step: owner accepted D-175 and D-143 on 2026-12-12 while reviewing PR #270; SPECS §8.2 updated. Ready to merge pending owner.
- Pitfalls: the data half compares purchases, not sales; thresholds are uncalibrated.

### Previous handoff (B-184 backtest indexes)

- Branch/PR: `fix/b-184-backtest-indexes` (B-184), cut from `main` at `cbf6da2`.
- State: REVIEW
- Done: `backtest draft` no longer rebuilds the five lookup-table indexes inside every `recommend()` call. `createRecommendIndexes(data)` in `packages/engine/src/recommend-indexes.ts` builds and caches them per `RecommendData` per rank bucket; `recommend()` takes an optional shared cache (existing call sites unchanged, output identical — regression test). `runBacktestDraft`/`evaluatePlayer`/`runMatchupExperiment` reuse one cache per data variant, and `championBaseline` resolves through the baseline index instead of a linear scan. `BACKTEST_TIME_LIMIT` raised 30m -> 45m (measured ~30 min on the current database). Found by the two real BL-078 runs that logged `backtest exceeded 30m` (48887869498, 48939817803); profile script `packages/etl/profile-backtest.ts` (uncommitted).
- Files touched: `packages/engine/src/{recommend.ts,recommend-indexes.ts,index.ts}`, `packages/engine/test/recommend-indexes.test.ts`, `packages/etl/src/backtest/draft.ts`, `.github/workflows/etl.yml`, `docs/{BUGS,PROGRESS}.md`.
- Tests: `pnpm check` green; new cases assert `createRecommendIndexes` buckets match the individual builders and `recommend` output is identical with the shared cache. Measured on the local ~10 GB DB: holdout eval 66 -> 3.2 ms/match, validation eval 39 -> 2.0 ms/match, matchup experiment ~493 min -> ~25 min estimated.
- Blockers / next step: owner merges, then re-runs `etl.yml` (`workflow_dispatch`) — expect "Backtest report refreshed in Ns" (target < 45m), `backtest-draft.json` inside `aggregates.tar.gz`, and `data-latest` updated. Then BL-078 AC1/AC5 can be ticked. Another AI works on `engine/src/items/*` concurrently — no file overlap, but `docs/PROGRESS.md` handoffs collide.
- Pitfalls: `packages/etl/profile-backtest.ts` is a profiling script left uncommitted on purpose (needs the local DB); delete or keep locally.

### Previous handoff (B-183 publish scan cap)

- Date: 2026-12-11
- Branch/PR: `fix/b-183-publish-scan-cap` (B-183), cut from `main` at `423a828`.
- State: REVIEW
- Done: `publish-public` no longer refuses publishable files above a fixed size cap. The content scan streams each file in 8 MiB pieces cut after a non-secret-alphabet char (the B-177 `check-secrets` pattern), so files of any realistic size are fully scanned; a 1 GiB sanity ceiling is still reported as `exceeds scan cap`. Found by the first real BL-078 `workflow_dispatch` run: `16.24/roles/TOP/enemy-pairs.json` passed 8 MiB and the archive build failed, so `data-latest` was not updated (the private `state-*` release was fine).
- Files touched: `packages/etl/src/commands/publish-public.ts`, `packages/etl/src/commands/publish-public.test.ts`, `docs/BUGS.md` (B-183), `docs/PROGRESS.md`.
- Tests: `pnpm check` green (236 files, 2,465 tests); new cases cover a clean >8 MiB file, a PUUID planted past the first chunk, tiny streamed pieces over multi-byte text, and the >1 GiB ceiling; `pnpm etl publish-public --dry-run` on the local `data/public` packs 755 files / 17.3 MiB with the 7.94 MiB TOP enemy-pairs file scanned clean.
- Blockers / next step: owner merges, then re-runs `etl.yml` (`workflow_dispatch`) — expect "Build public aggregates archive" to succeed and the `publish-public` job to update `data-latest`. Still open from BL-078: the backtest timed out at the 30 min bound on the real database (run 48825845191, `::warning::` at 1801 s) — owner must pick a larger `BACKTEST_TIME_LIMIT`, a separate cadence, or a faster backtest before `backtest-draft.json` ships again. Bug id note: B-181/B-182 were taken by `feat/d161-rolling-harness` (merged as PR #268 while this fix was in review), so this fix took B-183.
- Pitfalls: `feat/bl-042b-game-screen` also edits `docs/PROGRESS.md`; expect a handoff-section conflict.

### Previous handoff (BL-079 rolling evaluation harness)

- Branch/PR: `feat/d161-rolling-harness` (BL-079, issue #267), stacked on `feat/bl-042b-game-screen` (owner instruction: the game screen is in Windows testing and merges later). PR base is `feat/bl-042b-game-screen`; retarget to `main` after it merges.
- State: REVIEW
- Done:
  - `pnpm etl backtest rolling` (D-161 items 1-4 and 6-8; choices in D-174, PROPOSED). Pure core `packages/etl/src/backtest/rolling.ts`: masked drafts, seven variants (baseline, full, one ablation per layer), candidate-centered predictions, rank-kernel weights, weighted log-loss/Brier/calibration slope, pooled match-unit bootstrap with the item 4 status, size rule, agreement and difference consistency. Command `packages/etl/src/commands/backtest-rolling.ts`: window of closed patches, training in memory on earlier patches only, hash-capped sample, `--sealed` mode. Report `data/public/backtest-rolling.json` (or `backtest-sealed.json`); nothing in the app reads it yet.
  - `buildEngineDataForPatches` moved to `packages/etl/src/backtest/engine-data.ts` and now excludes sealed matches; the frozen `backtest draft` also drops sealed rows (B-182, FIXED).
  - `HASH_SALT` gains `rollingSample` and `rollingMask`.
  - First real-data run (2026-12-11, `pnpm etl pull --db` then `pnpm etl backtest rolling --resamples=1000`): window 16.21-16.23, 8,000 of 12,884 / 34,905 / 106,392 matches evaluated per patch, 144,000 picks, size rule met (24,000 matches per role). Wall 1,843 s (~31 min), peak RSS ~2.9 GiB; per-patch 100 s / 536 s / 1,205 s (grows with the training window). Sample cap kept at 8,000. Full numbers in `docs/reports/d161-rolling-first-run.md`: centered model Δlog-loss -0.000095 [-0.000245, +0.000054] `negative`; all five layers `negative` at |Δ| ≤ 0.00004; constant reference 0.69315, side-only 0.69231, baseline 0.69309.
- Files touched: `packages/etl/src/backtest/{rolling.ts,rolling.test.ts,engine-data.ts,draft.ts}`, `packages/etl/src/commands/{backtest.ts,backtest-rolling.ts,backtest-rolling.test.ts}`, `packages/etl/src/match-hash.ts`, `docs/{DECISIONS,BUGS,TESTING,SETUP,PROGRESS}.md`, `docs/reports/d161-rolling-first-run.md`.
- Tests: 31 harness tests (21 core, 10 command on a seeded database); sealed exclusion and centering mutation-checked. `pnpm check` green. Real run done on the owner's database; `--sealed` not run (once per model version, none here).
- Blockers / next step: owner reviews D-174 (PROPOSED, 12 implementation choices) and the 8,000 sample cap, then merges; retarget the PR to `main` once `feat/bl-042b-game-screen` merges. Watch per-patch runtime growth: it scales with the training window, so a future window may need a lower cap or a faster training path.
- Pitfalls: the branch carries the whole game screen diff until `feat/bl-042b-game-screen` merges; its PR is based on that branch, not `main`. `data/public/backtest-rolling.json` is gitignored — do not commit it.

### Previous handoff (BL-078 auto-publish)

- Date: 2026-12-11
- Branch/PR: `feat/bl-078-auto-publish` (BL-078), cut from `main` at `a28e07a`.
- State: REVIEW
- Done: the scheduled `etl.yml` now keeps the app's data fresh (D-160 item 7, update in DECISIONS):
  - after the state snapshot of a successful run, `backtest draft --roles=SUPPORT,TOP,JUNGLE` refreshes `data/public/backtest-draft.json`, bounded by `BACKTEST_TIME_LIMIT` (30 min) and non-fatal (`::warning::`, report written to a temp path and moved into place only on success);
  - `publish-public --dry-run --out=…` builds and scans the archive as the last step of `refresh`, then a new `publish-public` job (only job with `contents: write`, no repository code) replaces `aggregates.tar.gz` on `data-latest`;
  - `docs/SETUP.md` describes the automatic refresh.
- Files touched: `.github/workflows/etl.yml`, `docs/SETUP.md`, `docs/DECISIONS.md` (D-160 update), `docs/PROGRESS.md`.
- Tests: workflow parsed with PyYAML (jobs, `needs`, permissions, step order checked); the backtest step's shell block was run against stub `timeout`/`pnpm` commands for success, failure, timeout and no-report cases (each case ends with exit 0, a warning when expected, no partial or stale report left). Prettier on the touched files. Not run: the workflow itself, `publish-public --dry-run` on real exports, the backtest on the real database (no local data, B-090).
- Blockers / next step: owner runs `etl.yml` by `workflow_dispatch` once the PR is merged and reads: the backtest step duration (logged as "Backtest report refreshed in Ns"), the "Packed … MiB" line of the archive build, and the `data-latest` asset timestamp. If the backtest needs more than 30 min, either raise `BACKTEST_TIME_LIMIT` within the job budget or move it to its own cadence. If one export file passes the 8 MiB scan cap of `publish-public`, the build fails visibly; raising that cap is out of BL-078's scope.
- Pitfalls: `feat/bl-042b-game-screen` also edits this file; expect a conflict in this section.

### Previous handoff (BL-042b game screen, first v3 ticket)

- Date: 2026-12-11
- Branch/PR: split into two PRs on 2026-12-11 (owner decision, D-120 deviation accepted): `fix/b-125-lcd-https-transport` (transport only, `Fixes B-125`) and `feat/bl-042b-game-screen` (stacked on the fix, `Closes #100` — BL-042b is the closest ticket; the first v3 ticket has no issue of its own). The original combined branch `feat/v3-live-client-game-screen` (commit `744b827`) is kept for reference; its content equals the union of the two PR branches.
- State: REVIEW
- Done (first v3 ticket, owner scope in chat):
  - D-150 option (b) in `live_client.rs`: HTTPS first with the self-signed certificate accepted, HTTP fallback only when HTTPS got no HTTP answer, scheme reported as `transport`. B-125 FIXED (not verified in a real game).
  - `liveClientEnabled` on by default in Rust and TS (only `false` disables); Settings toggle "In-game reading and item advice" (D-147 update).
  - Game tab enabled. `screens/GameScreen.tsx` runs the Live Client poller from launch (mounted hidden like Pick) and renders `components/GameBoard.tsx`: status with the scheme, clock, both teams, "Which champion are you?" when the draft does not identify you, next-item options from `recommendItems` with one highlighted among several. Pure logic in `ui/src/game/` (`game-status`, `game-teams`, `item-advice`), item data loader `data/game-items.ts`. Scope and interpretations recorded as D-173 (ACCEPTED 2026-12-11).
  - `ItemIcon` extracted from `SetupStarters` for reuse (no behavior change).
- Files touched: `apps/desktop/src-tauri/src/live_client.rs`; `apps/desktop/ui/src/{App.tsx,settings.ts,settings.test.ts,strings.ts}`; `ui/src/components/{AppShell.tsx,AppShell.test.ts,Nav.tsx,SettingsScreen.tsx,SetupStarters.tsx,ItemIcon.tsx,GameBoard.tsx,GameStatusLine.tsx,GameTeams.tsx,ItemAdvice.tsx,LocalChampionChoice.tsx,game-board.test.ts}`; `ui/src/game/*`; `ui/src/data/{game-items.ts,game-items.test.ts}`; `ui/src/live-client/{live-client-types.ts,live-client-client.ts,live-client-client.test.ts}`; `ui/src/screens/GameScreen.tsx`; `docs/{DECISIONS,SPECS,BUGS,PROGRESS}.md`, `docs/reports/riot-product-registration.md`.
- Tests: `pnpm check` green (241 files, 2,504 tests); `cargo test` 51/51 (macOS arm64); `pnpm --filter @draftorb/desktop build:ui` ok. Not run: a Tauri window, a real game, a real TLS server, the Windows CI job.
- Blockers / next step: owner plays one game with the app open: the Game screen status line shows which scheme answered; record it in D-150 (then ACCEPTED or amended). Check that champion names match in the client's language, that the drafted champion identifies you, and the item options. Next v3 tickets: the "fed" option, manual entry of missing fields, win/lose/even display, B-181; sell advice waits for D-143.
- Pitfalls: the session did not use `gh` (owner instruction): the issue text, its acceptance criteria and the board were not read or updated. The Game screen polls from launch, also while another tab is open; out of game that is two refused loopback connections per poll on the 2 s to 15 s backoff.

### Previous handoff (BL-040a Riot GO)

- Date: 2026-12-10
- Branch/PR: `docs/bl-040a-riot-go`, docs only, pushed; PR to open (title with `BL-040a`, body `Closes #180`).
- State: REVIEW
- Done:
  - BL-040a (#180) owner sign-off recorded: **GO for personal, single-user use** of the LCU, the Live Client Data API (read-only) and the in-game advice feature (D-140 ACCEPTED, personal use only). The passage-review and probe conditions are waived by the owner; the probe stays available. The pre-sign-off record in D-140 is kept and marked as superseded.
  - Owner requirement: advice proposes several options with one highlighted recommendation, never a single prescription (D-140; D-143 guardrail 3).
  - Residual risk recorded in D-140: the sign-off does not change Riot's policies, which apply to the account using the tool; the owner accepts the risk of action on the player's account.
  - Defaults for personal use: Live Client reading and in-game advice on by default, with a Settings toggle as the off switch (D-140, D-147 update). Off by default is required only before public distribution. Code change deferred to the first v3 ticket.
  - D-166 update: "released" means public distribution; the "no v3 before the D-168 core" sequencing is removed (the item engine does not depend on the draft model); the first v3 ticket implements the D-150 transport, HTTPS first with HTTP fallback (D-150 update, still PROPOSED). Roadmap step 9 of the previous handoff is superseded by this.
  - D-143 stays PROPOSED; its #180 gate is resolved. D-147 header fixed (ACCEPTED, as its status line already said).
  - Riot's written answer is still required before any public distribution. The draft question is stored verbatim in `docs/reports/bl-040-riot-policy.md` ("Draft question for Riot"). #180 is closed (PR #260); #259 tracks the answer.
  - `docs/SPECS.md` §8.2 and §9 (endpoint list, no `allgamedata`), `docs/GOALS.md` open items, `docs/RIOT_API.md` and the registration text `docs/reports/riot-product-registration.md` (planned in-game suggestions disclosed) updated to match.
- Files touched: `docs/DECISIONS.md`, `docs/reports/bl-040-riot-policy.md`, `docs/reports/riot-product-registration.md`, `docs/SPECS.md`, `docs/GOALS.md`, `docs/RIOT_API.md`, `docs/PROGRESS.md`.
- Tests: docs only; Prettier run on the touched files. No code changed.
- Blockers / next step: #259 tracks Riot's written answer (send the stored question when going public). The first v3 ticket can start: D-150 option (b) transport, `liveClientEnabled` on by default with a Settings toggle, then the game screen. D-143 needs owner acceptance before sell advice. Owner: paste the updated registration text on the Developer Portal; send the stored question when going public.
- Pitfalls: this session did not use `gh` (owner instruction); issue and PR status were not checked. #259 and #260 were added by a later session with `gh`.

### Previous handoff (2026-12-09 roadmap decisions)

- Date: 2026-12-09
- Branch/PR: `docs/roadmap-decisions-2026-12`, cut from `main` at `deae053`. Docs only; merged as #230.
- State: REVIEW
- Done:
  - Status check of the BL-066 handoff (2026-12-06). BL-066 (#222), B-177 (#227) and B-176 (#226) are merged on `main`. The handoff zip `draftorb-bl066-fixed.zip` differed from `main` only in three files where `main` is newer (D-157 status, this file, two test timeouts), so it was deleted. The BL-066 entry below is kept as the previous handoff; its "blocker" (D-156) is now accepted.
  - Owner answers to the handoff's 22 questions ("ok + defaults", 2026-12-09) recorded as D-158 to D-166, with the corrections the owner accepted (all in D-160):
    - Q7: stay on EUW1. The pipeline uses less than half of the EUW1 call budget, so volume is limited by the pipeline, not the region. Multi-region (NA1 + KR, never EUN1, which shares the `europe` budget) is reconsidered only if EUW1 still yields fewer than about 80,000 matches per patch after the data work.
    - Q8: the 25% timeline cap is kept but changes nothing today, since timelines use about 1-2% of calls.
    - Q20: a cadence that uses the daily budget continuously instead of runs every 3 h. Runs last 3-5 h and queue.
  - D-156 ACCEPTED. `AGENTS.md` and `CONVENTIONS.md` carry the French UI exception (D-159). D-023 and D-133 are marked amended by D-161.
  - D-167 (owner direction): ETL state stored as self-contained chunks. Derived tables leave the state, each run uploads only its new chunk plus a small core, and closed patches are compacted into sealed per-patch chunks.
  - Draft model work split in three after two reviews (2026-12-09):
    - D-168 ACCEPTED: estimation core (empirical Bayes priors, hierarchy, rank trend, patch drift), side as calibration, a ranking that never disappears, personal-score structure, evaluation rules.
    - D-169 ACCEPTED: data plumbing to start now (collection source per match, match-time experience, timelines by hash, sealed holdout rule, calls per match).
    - D-170 PROPOSED: experiments judged by the harness (skill and experience correction, personal residual, team features, lane and jungle, counter-pick risk, pool-driven matches).
  - Owner-approved reviews of these docs (2026-12-09), folded in:
    - D-157 update: the default ranking view becomes General.
    - D-160: call efficiency first (about ×3.5), timelines by hash up to 25% of the budget.
    - D-161: rolling evaluation for scheduled runs, a hash-based sealed holdout for matches created after adoption, champ-select information only with masked drafts, gain measured on candidate-varying terms, one pooled-window test, deactivation only on a negative estimate, badge built last, rank-weighted metrics.
    - D-162: current personalization constants confirmed but labelled "indicative", empirical Bayes later.
    - D-163: ban fallback without matchup layers.
    - D-164: configurable global shortcut, no Ctrl+Alt default (AltGr).
    - D-166: no v3 work before the D-168 core is active.
  - New bugs from code review: B-178 (reasons hidden below 800 px at the 760 px default window) and B-179 (lane opponent counted twice in the Matchup ranking shown by default). B-092 closed: `fable-instructions/` is in no commit of this repository.
- Facts to re-check before the data and model work:
  - Volume (measured 2026-12-10, see D-160 update): 157,810 matches stored on 2026-12-09, about 5,500 a day at steady state (about 75,000-85,000 per saturated patch); about 90% of the recent growth was catch-up on patch 16.23. Ingestion is incremental over 4,624 tracked players, so volume follows the tracked-player set, not the schedule. Calls per match and run stop reasons are still unmeasured (D-169 item 5). The model-review figures (24k matches, median pair n_eff 2.3) date from 2026-11-12.
  - Backtest of 2026-12-10 (owner's local `main`): holdout 16.24 has 1,044 matches (floor: 5,000 per role); engine 0.6942 against baseline 0.6925 and constant 0.6931, interval includes 0; calibration slope about 0.35 (D-161 update).
  - Priors are far too weak. The measured spread of champion win rates is 1.1-1.9 points, so `k0` should be about 700-1,900 per role, not 20; with `k0` = 20 the champion ranking is mostly sampling noise (D-168 update). The `tune-priors` grid (k0 10-40, k 20-160) is far too narrow.
  - `personalize()` is wired into the desktop pick screen as the "<gameName>'s picks" list on branch `feat/personalize-wiring` (D-162 item 1, pending merge).
  - `data-latest` is still published by hand (D-160 item 7).
- Roadmap (PR order; each PR is one ticket):
  - Step 0, hygiene: B-178 interim fix, B-179 engine fix (test-first), default ranking view General (D-157 update), About page and legal notice (D-165), B-157, B-095 (`cargo test` in CI).
  - Step 1: wire `personalize()` into the desktop app (D-162 item 1), then i18n English and French (D-159).
  - Step 2, data on EUW1: first the D-169 plumbing (collection source, match-time experience, timelines by hash, calls per match); then call efficiency (D-160 item 2), chunked state (D-167), a cadence that uses the daily budget, patch mode, delta exports, automatic rolling evaluation and `publish-public`.
  - Step 3: evaluation harness (D-161), before any model change.
  - Step 4, model core (D-168): empirical Bayes priors, hierarchy, rank trend, patch drift, side as calibration, reliability levels. Measured with the harness.
  - Step 4b, experiments (D-170, PROPOSED, each accepted separately): skill and experience correction, personal residual, team features, counter-pick risk, then lane and jungle (needs the B-120 extractor reset and a timeline refetch) and pool-driven matches.
  - Step 5, UX: display levels, focus mode, compact window, keyboard, freshness and confidence (D-164); fuzzy search with aliases.
  - Step 6, sequential draft: bans, learned comp tags (D-163); live position and lock detection (D-156).
  - Step 7: v2 (D-166).
  - Step 8: draft history (D-164 item 4).
  - Step 9: v3 behind an off-by-default flag, not before the D-168 core is active (D-166, D-140).
- Tests: docs only; Prettier run on the touched files. No code changed.
- Step 0 (2026-12-09), merged by the owner on `main` as PRs #230 to #235 (checked with `git fetch` on 2026-12-10; `main` is green: 221 files, 2,382 tests). Branches, in stacking order:
  1. `docs/roadmap-decisions-2026-12`: this handoff and D-158 to D-170.
  2. `fix/b-178-reasons-hidden`: reasons and warnings no longer hidden by window height.
  3. `fix/b-179-lane-double-count`: 1v1 lane opponent scored once; SPECS §5 updated.
  4. `feat/default-ranking-view-general`: the pick screen opens on the General ranking (D-157 update).
  5. `feat/about-legal-notice`: Riot notice on every screen, About section, registration text in `docs/reports/riot-product-registration.md` (D-165).
  6. `ci/b-095-cargo-test`: `cargo test` step in the `windows` CI job.

  `cargo test` 45 passed locally. Not checked: a running Tauri window, any CI run.
  - Step 0 follow-up: B-157 fixed on branch `fix/b-157-spike-metrics` (owner decision D-171: opt-in `DRAFTORB_SPIKE_METRICS` env var gates `report_metrics`; `bench.ts` sets it on the spawned exe).

- D-169 data plumbing (2026-12-10), local stacked branches on top of `docs/measured-volume-and-spread`, not pushed. Each branch starts from the previous one and is one commit:
  1. `feat/d169-collection-source`: migration 024 `matches.collection_source` ('seed', 'pool', NULL = unknown), written at ingestion.
  2. `feat/d169-timeline-sampling`: pending timelines by current patch first, then a salted SHA-256 of the match id (`match-hash.ts`). The workflow `--limit 200` is unchanged.
  3. `feat/d169-sealed-holdout-rule`: `isSealedHoldout` (10% of matches created from 2026-12-11T00:00:00Z). The adoption date is an assumption for the owner to confirm. Membership only; excluding sealed matches from aggregates belongs to the harness.
  4. `feat/d169-run-measurements`: per-endpoint call counting and a `Run report:` line at the end of every `matches` run.
  5. `feat/d169-match-time-experience`: `loadMatchTimeExperience`, no consumer yet.

  `pnpm check` is green on the last branch (227 files, 2,409 tests). No CI run, no real ETL run.

- Per-role baseline prior (2026-12-10, branch `feat/per-role-baseline-k0`, D-168 item 1): the owner's persistence run rejects `k0` = 20 for every role and gives 2000 (TOP, JUNGLE), 700 (MID, SUPPORT), 1000 (ADC). They are constants in `BASELINE_K0_BY_ROLE` (engine config), used by the score, the setup statistic, personalization and the record badge. Effect on the app: win probabilities sit closer to 50% and thin high win rates no longer top the list. Two golden fixtures and a few tests pinned the old prior and were updated; one reason level changed (lane, L2 to L1 in `full_draft_support`). The JUNGLE value was checked on the full MSE curve (flat between 1500 and 3000, 1000 costs +1.1%): it stays at 2000. Follow-ups: the matchup priors `k` and `kLane` are still 40 and have no persistence-style evidence yet.
- Persistence test (2026-12-10): `pnpm etl backtest persistence` is implemented (branch `feat/persistence-test`, D-161 item 10, merged in #250). It was only run on simulated data by the implementer; the owner ran it on the real database and the per-role `k0` above comes from that run. Next for me, once that output exists: the per-role `k0` (D-168 item 1): ETL export of the chosen values, engine support for a per-role prior, app loading, all behind the D-161 activation rule.
- Matchup persistence test (2026-12-10, branch `feat/matchup-persistence`, D-172 ACCEPTED): `pnpm etl backtest matchup-persistence` extends the D-161 item 10 protocol to matchup cells (pairAlly/pairEnemy per champion pair, laneVs/laneFull per lane context; pooled `pair`/`lane` groups for the two config values). Run by me on the real database (157,868 matches, TOP/JUNGLE/SUPPORT): `k` = 640 is best for every role (slopes 0.74-0.94, MSE flat 640-10240, the former 40 gives 0.14-0.21, and 640 cuts the MSE by 22-26% against it); `kLane` = 160 on SUPPORT lane cells only (slope 0.70 [0.46,0.92], thin: 1,104 points — laneFull has 56). The former 40 costs 12.6% more lane MSE than 160. Accepted by the owner and implemented on branch `feat/matchup-priors` (stacked on `feat/matchup-persistence`): `MATCHUP_PAIR_K` = 640 and `MATCHUP_LANE_K` = 160 in the engine config; pair and lane reasons shrink, two golden fixtures and one pair test updated, ranking unchanged; the matchup ranking stays not validated. Lane cells use `p0` as prior (documented approximation of the engine's running prediction).
- Blockers / next step: D-169 is merged. Owner: read the `Run report:` lines of the first scheduled runs to settle D-160 items 2 and 4 and the timeline limit, and confirm the sealed holdout adoption date (2026-12-11). Each D-170 experiment needs its own acceptance. Owner actions still open from earlier handoffs: real champ-select captures (D-158 item 4), the Live Client probe (D-140, D-150).
- Pitfalls: the owner forbade `gh` for this session. One read-only `gh run list` / `gh pr list` ran before that instruction; nothing here relies on its output. Issue status, CI and ETL run results were not checked.

### Previous handoff (BL-066 pick layout)

- Date: 2026-12-04
- Branch/PR: BL-066 pick layout (zip of `main`; the `feat/bl-066-pick-layout` branch and PR #222 were not in the upload, no git history). The 2026-12-05 follow-ups and rankings view were applied on `feat/bl-066-pick-followup`, stacked on PR #222 head `ccf6102`.
- State: REVIEW
- Done: draft-order model (`pick/draft-order.ts`), live-draft read model (`pick/live-draft.ts`), pick-only formatter (`pick/format.ts`), new `SlotBanner` (bans row, ten avatars, pick-number badges, You block with suggestion, Position pill, avatar popover), `PickScreen` wiring (order state, ref-based filled keys, first-pick inference, display-only suggestion and roles), compact `DraftEntryBar` with draft-order `1-0` keys, `RecommendationCard` mini-grid, `.reco-grid` CSS and density rules, list layout.
- Files touched: `apps/desktop/ui/src/{strings.ts,index.css,screens/PickScreen.tsx,components/{SlotBanner,ChampionPortrait,DraftEntryBar,RecordBadge,RecommendationCard,RecommendationsList,PickRecommendations}.tsx,components/{slot-banner,recommendation-card,recommendations-list}.test.ts,pick/{draft-order,live-draft,format}.ts,pick/{draft-order,live-draft}.test.ts}`, `docs/{DECISIONS,PROGRESS}.md`.
- Mockup A check (2026-12-04): rendered the real components next to the mockup file in headless Chromium. Matches: row 1, You column (124px, 52px avatar, blue pick badge while suggesting), 44px avatars on 62px columns, pick numbers, short role names (Jgl/Supp), grey search bar with "1-0 to jump to pick N", card header, "★ Pre-filled in “You”" note, chips ("Diamond average 52% win"), 2×2 mini-grid. Deliberate differences: mini-grid labels name the real fields (D-156); accent is the app's indigo, not the mockup's blue.
- Follow-up (2026-12-05): ally role inference ("likely X") via the engine resolver with the user's role reserved; forcing a role moves it off the teammate that held it (unique per team, an ally cannot take the user's role); notice when the ranking ignores allies/enemies (D-157, ACCEPTED).
- Rankings view (2026-12-05): `pick/matchup-mode.ts` + `RankingViewSelector`; General and Matchup blocks (each with all-champions and pool lists), selector default Both, session-only, locked to General for Mid/ADC, matchup block labelled experimental until the backtest validates it (D-157, ACCEPTED). Replaces the earlier experimental switch.
- Tests: desktop typecheck green; desktop and workspace tests green except `check-public-paths` (needs git history, absent in the zip); lint and Prettier clean. `tauri dev` not run.
- Blockers / next step: owner answers D-156 (expose cell ids in `lcu-map.ts`); manual smoke checklist in the PR description.
- Pitfalls: position and first-pick are manual until the snapshot exposes cell ids; a hovered champion counts as picked.

### Previous handoff (review batch 2026-11-30)

- Date: 2026-11-30 (batch finished 2026-12-01)
- Branch/PR: local branch `review/2026-11-30-fixes`, cut from `main` at baseline `4db978ff7b1c297440ef14cdddded1d1bfe737f5` ("init from zip"). No pull request, no push, no `gh`: local git only. Instructions: `fable-instructions/draftorb-opus-start-here.md`, `draftorb-rust-review-handoff.md`, `draftorb-typescript-review-handoff.md`.
- State: REVIEW
- Done: every finding of both reviews, one commit per work item with a `Review-Item:` trailer (list: `git log --format='%h %s%n%b' 4db978f..HEAD | grep -E 'Review-Item:|^[0-9a-f]{7,} '`). Bug ids B-092 to B-175: B-092 is the red baseline (format check on the three `fable-instructions` files, OPEN). Rust F-01, F-02, F-04, F-05 (with F-09 tests and the F-10 user agent), F-06 (F-07 comments rode with F-04 and F-06), F-08, F-10 (temp-dir cleanup); TypeScript TS-01 to TS-65 (TS-64 as six commits, B-169 to B-174); refactors R1 (with TS-05), R2 (with TS-17), R3 (with TS-40), R4 (B-154).
- Docs only / skipped: F-03 skipped (B-095 OPEN: this checkout's `.github/` predates the reviewed `windows` CI job, so the Rust test step must be added by hand); F-11 and F-12 recorded only, as their findings say (B-157, B-125 OPEN; D-150 PROPOSED); B-098 (F-02 output encoding) OPEN by decision.
- Validation (macOS 26 arm64, Node 26.12.1, rustc 1.100.0): `pnpm install --frozen-lockfile` ok; `pnpm typecheck`, `pnpm lint`, `pnpm test` (213 files, 2264 tests) green; `pnpm format:check` red only on the three `fable-instructions/*.md` files (B-092), so `pnpm check` stops at that step; `pnpm --filter @draftorb/web build` and `pnpm --filter @draftorb/desktop build:ui` ok; `check-secrets`, `check-public-paths` ok; `cargo test` 45/45; `cargo check --target x86_64-pc-windows-gnu --tests` ok (type-check only); `git diff --exit-code 4db978f..HEAD` on every `package.json`, `pnpm-lock.yaml`, `Cargo.toml` and `Cargo.lock`: no change. Not run: the Windows release build, CI workflows, anything needing the Riot API or a League client.
- Final review: one fresh code-review pass over the whole branch; its two findings (both in B-175) were fixed test-first in `fix(desktop): tie the pool save guard to the editor read and reset undecodable files (B-175)`.
- Rulings made (owner to review): (1) detailed entries of OPEN bugs go in `## Open (details)` of `docs/BUGS.md`; (2) B-092 was used for the red baseline, so ids are one higher than the handoffs predicted; (3) F-03 skipped (stale `.github/`); workflow halves were applied only where the cited step exists (TS-08, TS-10, TS-31: yes); (4) TS-07's reader fallback is its own item (B-106); (5) TS-58 and TS-51 were done before the items that depend on them; (6) the F-09 Basic-auth test compares the Base64 value exactly; (7) a bug split over two commits stays OPEN after the first; (8) TS-31 moved `resolvePatchVersions` to `patches.ts` (import cycle) and its workflow commit was reworded locally from `ci(etl)` to `chore(ci)`; (9) R3 is TS-40's `createSettingsStore`, not a module-level `updateSettings(patch)`; (10) R4 uses bug id B-154 (a backlog id needs an owner issue); (11) TS-48 has no automated test (no DOM test environment); (12) TS-54: the handoff's example `compareCodeUnits('1:14','11:4') < 0` is wrong in code-unit order, the test asserts `> 0`; (13) TS-56: two plain schema fixtures with score 12.5 became 0.625; (14) TS-64 item 1 counts `playerResults.length - playersSkipped` (the array also holds skipped players); (15) the B-109 4 MiB scan cap stays (largest recorded export 2.13 MiB).
- Decisions written: class A (owner-named, ACCEPTED): D-059 Updates (B-114, B-118), D-144 item 6 Update (B-115), D-146 Update (B-117, plus a PROPOSED open point), D-148 (B-119), D-149 (B-104), D-085 Update (B-120); class B (full-scope reading, ACCEPTED, wording not reviewed by the owner): D-122 Update (B-107), D-151 (B-130), D-152 (B-158), D-153 (B-166, new badge wording), D-154 (B-168); PROPOSED: D-150 (B-125), D-155 (B-175), clarifications under D-085 (B-131) and D-093 (B-138); plain Updates: D-060, D-084, D-088, D-091, D-124, D-144 loopback.
- Next step (owner): push the branch for the first CI run and add the Rust test step to the `windows` job by hand (B-095); Windows checks listed in the commit bodies; data operations (reset item-events and lane-snapshot extractor runs, timeline refetch, re-aggregate, export, `profile-sync`, `prune`); F-12 probe; a redacted champ-select capture for TS-18; `workflow_dispatch` of `etl.yml`; remove or format the `fable-instructions` files (B-092). GitHub issues and the project board were not updated by this run.
- Pitfalls: the Rust crate was not rustfmt-clean before this batch (`cargo fmt` is not a gate; new code follows the surrounding style). Hashes after the TS-31 workflow commit changed once by the local reword; use `git log`. This batch was made in one local session without pull requests by the owner's decision of 2026-11-30 (deviation from D-120 and `AGENTS.md` rule 6 for this batch only).

### Previous handoff (BL-065 app icon)

- Date: 2026-11-29
- Branch/PR: `feat/bl-065-app-icon` / BL-065 (#219)
- State: REVIEW
- Done: owner artwork (`draftorb.jpg`, 1024x1024) is now the app branding. `pnpm exec tauri icon <jpg>` regenerated the full `src-tauri/icons/` set (icon.ico used by `bundle.icon`, icon.png, Square*Logo, ios/android folders). `ui/public/icon.png` (the 512px icon.png) serves as favicon (`<link rel="icon">`) and splash logo. New `components/SplashScreen.tsx` replaces the blank `return null` while settings/theme resolve; `index.html` paints the same splash statically (inline styles + `prefers-color-scheme` media query) so the logo shows before the JS bundle loads, and React replaces it on mount. Obsolete placeholder generator `scripts/gen-icon.ts` + `gen:icon` script removed so it cannot clobber the real icons.
- Files touched: `apps/desktop/src-tauri/icons/**`, `apps/desktop/ui/{index.html,public/icon.png,src/App.tsx,src/components/SplashScreen.tsx}`, `apps/desktop/{package.json,scripts/gen-icon.ts (deleted)}`, `docs/PROGRESS.md`.
- Tests: `pnpm --filter @draftorb/desktop typecheck` green; eslint clean on touched files; `vitest run apps/desktop` 440/440 green; `vite build` emits `dist/icon.png` + splash markup in `dist/index.html`.
- Blockers / next step: owner review; the window/taskbar icon only changes in a packaged build (`tauri build` / CI artifact), dev runs keep the old exe icon until rebuild.
- Pitfalls: `tauri icon` accepts jpg input directly (image crate); generated ios/android icon folders are committed for future targets even though only NSIS ships today. React `createRoot` clears the static splash on mount.

### Previous handoff (BL-042a live-client)

- Date: 2026-11-29
- Branch/PR: `feat/bl-042a-live-client` (worktree `draftorb-lcd`), issue #99 / BL-042a — no PR opened yet (owner review first)
- State: REVIEW
- Done: Live Client Data polling module → `GameState` mapping, measurement plumbing only. Rust command `lcd_game_state_snapshot` (`src-tauri/src/live_client.rs`) does GET-only plain-HTTP reads of the narrow endpoints `/liveclientdata/gamestats` + `/liveclientdata/playerlist` (`/allgamedata` and `/activeplayer` excluded per the owner ruling; `/eventdata` allowed but unused). `ui/src/live-client/` mirrors the `lcu/` module shape: lenient zod schemas (privacy by construction — summoner/RiotID/rune fields never declared), pure `mapLcdGame` → shared `GameState`, never-throw client, and a poller with exponential backoff (2 s → 15 s cap) for the out-of-game dead port. Kill switch `liveClientEnabled` defaults DISABLED (explicit `true` required), enforced in Rust before any I/O and in the TS poller; settings helpers `isLiveClientEnabled`/`setLiveClientEnabled` added, no UI yet. `goldDiff`/`towers`/`dragons` deliberately unpopulated (not exposed by allowed endpoints); local player resolves via `localChampionId`/`localRole` hint only — ambiguous mirrors stay unidentified with the raw player list still returned. D-147 PROPOSED; SPECS §9 updated.
- Files touched: `apps/desktop/src-tauri/src/{live_client.rs,main.rs}`, `apps/desktop/ui/src/live-client/*` (4 modules + 4 test files), `apps/desktop/ui/src/{settings.ts,settings.test.ts}`, `docs/{DECISIONS,SPECS,PROGRESS}.md`.
- Tests: `cargo test live_client` 4/4 green; vitest 38/38 green on the new/changed UI files; full `pnpm check` run before commit.
- Blockers / next step: owner reviews D-147 (PROPOSED) and the #99 PR; real-game validation still pending — fixtures only, first live run should confirm `championName`↔catalog matching (locale drift), `gameTime` semantics and the local-player hint. BL-043+ wires `LcdPollState`/`LcdGameSnapshot` into the game screen; a Settings toggle for `liveClientEnabled` can ride that ticket.
- Pitfalls: `apps/web`/`packages/engine`/`packages/shared` untouched (GameState already existed in shared); LCD `championName` is the localized display name — the `lcdChampionKey` normalization (lowercase alnum) absorbs apostrophes/spaces but not locale swaps, hence `unmappedChampionNames`.

### Previous handoff (orchestrator wave + BL-060 in flight)

- Date: 2026-11-29
- Branch/PR: orchestrator wave merged to `main` — PRs #191–#203; BL-060 in flight as PR #204 (`feat/bl-060-backfill-starters`, worktree `draftorb-wt-bl060`)
- State: REVIEW
- Done: full autonomous orchestration pass over the post-M2 backlog. Merged: #183 BL-040b (API terms doc), #191 B-077 (SETUP.md), #192 B-078 (aggregate test timeout), #193 B-083 (streaming gunzip for `etl pull --db`), #194 B-080 (backtest report in aggregate archive), #195 B-075 (full zod validation of pick-data manifest), #196 BL-055 (new-game reset), #197 BL-057 (per-role favorites, export schema v2), #198 BL-056 (per-role matchup contexts, D-142 PROPOSED), #199 BL-058 (draft handoff pick→setup), #200 BL-059 (profile starter bundles, migration 023, export schema v3), #202 B-077 BUGS status, #203 B-089 (baseline pill driven by matchup state). Issues #184–#187 renumbered to BL-056..BL-059 and closed; board updated. New issue #201 (BL-060) filed for starter-bundle backfill of historical `profile_games`.
- Files touched: see the merged PRs; orchestration artifacts only in `docs/BUGS.md`, `docs/PROGRESS.md`, GitHub issues/board.
- Tests: every PR ran `pnpm check` green in CI (lint + format + typecheck + ~1900–1989 tests, Windows job included) plus a reviewer sub-agent per PR.
- Blockers / next step: owner decisions still gate M3 — #180 BL-040a GO/NO-GO (read `docs/reports/bl-040-riot-policy.md` section A + run `scripts/live-client-probe.ts` in a live game, paste output on the issue), then #97–#107 unblock. B-079 (ETL on real Windows hardware) and the Tauri release stay owner-blocked. PROPOSED decisions awaiting owner batch review: D-081–D-088, D-090, D-092/D-092a, D-093, D-095 (items phase), D-125–D-132 (merged features, retroactive acceptance), D-139/D-142 assumptions, D-140/D-141 (resolve with #180).
- Pitfalls: BUGS.md merge conflicts are constant — resolve by keeping both sides' newest rows and flipping statuses per branch intent. `pnpm lint` fails locally on the untracked `scenario-runner.ts` at repo root (allowDefaultProject) — not a code issue; CI is authoritative. Profile starter bundles only exist for games synced after migration 023 — historical rows stay NULL until `backfill-profile-starters` runs (PR #204).

### Previous handoff (BL-040a)

- Date: 2026-11-28
- Branch/PR: `feat/bl-040a-riot-policy` / BL-040a (#180); stacked child `feat/bl-040b-api-terms` (PR #183, base this branch)
- State: REVIEW
- Done: M0 cleanup + Riot policy research. #109 (BL-006) closed after a full git-history secret scan (3,812 unique blobs across all refs: `RGAPI-`, 78-char PUUID-like and `name#TAG` patterns — clean; only synthetic test fixtures and the owner's documented `KiriToc#Toc` in `profiles.config.json`). #112 (BL-009) closed by the owner after Windows verification — M1 complete. #96 (BL-040) split into #180 (BL-040a, M3 blocker) + #181 (BL-040b, non-blocking) per the 2026-11-16 owner decision; both on the Draftorb board (M0). Policy research against primary sources with verbatim dated citations + Wayback anchors: `docs/reports/bl-040-riot-policy.md`; findings recorded as D-140 PROPOSED (LCU "not officially supported" + registration requirement, Live Client disclaimer coverage unstated, LoL-vs-TFT real-time-advice ambiguity, ToS §7.1 items 11/12, kill switch + per-major-patch re-verification, NO-GO default) and D-141 PROPOSED (personal/production key terms, aggregate-stat rules, Data Dragon vs CommunityDragon, sharing boundary). `scripts/live-client-probe.ts` implements the required real-game field check. SPECS §9 updated.
- Files touched: `docs/reports/bl-040-riot-policy.md`, `docs/{DECISIONS,SPECS,PROGRESS}.md`, `scripts/live-client-probe.ts`.
- Tests: docs/scripts-only change; probe smoke-tested (`node --check`, graceful no-client path verified on macOS). Prettier applied.
- Blockers / next step: owner must read the cited policy passages (AI summary is not sign-off), run `pnpm exec tsx scripts/live-client-probe.ts` during a real game on Windows and attach the output to #180, then record the per-source GO/NO-GO in D-140. M3 tickets #97-#100 stay gated until then.
- Pitfalls: Wayback-cited support-developer.riotgames.com quotes should be eyeballed in a browser (live site 403s bots); probe dumps can contain the summoner name — never commit `live-probe-output/`; D-139 was already taken by BL-031b so this work uses D-140/D-141.

### Previous handoff (BL-031b)

- Date: 2026-11-29
- Branch/PR: `feat/bl-031b-setup-ui` (worktree `draftorb-bl031b`) / BL-031b (#93), rebased onto `main` after BL-030b (#91) merged (worktree `draftorb-bl031b`) / BL-031b (#93), rebased onto `main` after BL-030b (#91) merged
- State: REVIEW
- Done: summoner-spell + starter-item sections for the setup screen (SPECS §18.5, D-134). Shared: `SETUP_SPELLS_RESULT_SCHEMA_VERSION`/`SETUP_STARTERS_RESULT_SCHEMA_VERSION` (= 1) plus `setupSpellPickSchema`/`setupSpellsResultSchema` and `setupStarterPickSchema`/`setupStartersResultSchema` in `schemas/setup.ts` — same normalized pick shape as runes (winRate|null, `nEff`, `games`, `players`, `pickShare`, `insufficientData`, source labels), reusing `setupEvidenceSchema`/`setupBroaderStatisticSchema`; `setupStarterSourceSchema` has its own back-off labels (`laneContext`/`championContext`/`roleContext`/`global`). `schemas/starters.ts` gains `starterRecommendDataSchema` (roleProb only), `starterPickSchema` and `starterRecommendationResultSchema` (`STARTER_RESULT_SCHEMA_VERSION` = 1). Engine: new `starters.ts` `recommendStarters` (lane -> champion -> role -> global back-off over `starter_ctx` bundles, D-102 fields, Master+ toggle); `setup.ts` gains mode-switched `recommendSetupSpells` (expert `recommendSummoners` / profile `recommendProfileSpells`) and `recommendSetupStarters` (expert `recommendStarters`; myData always insufficient-data — profile export records no starter-window purchases, **D-139 PROPOSED**). Desktop: `data/setup-spells.ts`/`setup-starters.ts` lazy loaders mirroring `setup-runes.ts`; `data/items.ts` item-name catalog for bundle labels; `setup/summoner-spells.ts` static spell-name map with labeled `Spell <id>` fallback (**D-139**); `components/SetupEvidence.tsx` extracted shared evidence/broader-stat blocks; `SetupSpells`/`SetupStarters` presentational sections wired into `SetupScreen` via the same `Promise.allSettled` pattern; all user text in `strings.ts`. Docs: **D-139 PROPOSED** (no profile starter source; static spell-name map), SPECS §18.5 starter bullet notes the myData gap.
- Files touched: `packages/shared/src/index.ts`, `packages/shared/src/schemas/{core,setup,starters}.ts`, `packages/engine/src/{starters,setup,config,index,runes-context}.ts`, `packages/engine/test/{starters,setup-spells,setup-starters}.test.ts`, `apps/desktop/ui/src/strings.ts`, `apps/desktop/ui/src/setup/{format,summoner-spells}.ts` + `format.test.ts`/`summoner-spells.test.ts`, `apps/desktop/ui/src/components/{SetupEvidence,SetupSpells,SetupStarters}.tsx` + `setup-spells.test.ts`/`setup-starters.test.ts`, `SetupRunePages.tsx` (refactored onto `SetupEvidence`), `apps/desktop/ui/src/data/{items,setup-spells,setup-starters,export-data}.ts` + `items.test.ts`/`setup-spells.test.ts`/`setup-starters.test.ts`, `apps/desktop/ui/src/screens/SetupScreen.tsx`, `docs/{DECISIONS,SPECS,PROGRESS}.md`.
- Tests: `pnpm check` green (1899 tests, 181 files; new: starters engine 288-line suite, setup-spells/setup-starters engine tests, setup-spells/setup-starters loaders, items catalog, summoner-spells map, format helpers, SetupSpells/SetupStarters render tests).
- Blockers / next step: owner review; PR targets `main` (BL-030b merged via PR #178).
- Pitfalls: myData starters never produce picks — the profile schema has no starter-window data (D-139); if the owner wants profile starters the ETL must first store per-game starter bundles. Spell names are a hand-maintained static map until a spell catalog is published. `SetupStarters` needs the items catalog (`data/items.ts`) only for display names — icon-less labels degrade gracefully.

### Previous handoff (BL-030b)

- Date: 2026-11-28
- Branch/PR: `feat/bl-030b-runes-ui` (worktree `draftorb-bl030b`) / BL-030b (#91), stacked on `feat/bl-030a-runes-data-path` (PR #173)
- State: REVIEW
- Done: runes UI for the setup screen (SPECS §18.5, D-134). New `SetupScreen` (role via `manifest.roles` minus `minimalRoles` — new `data/setup-roles.ts`, independent of the D-126 pick coverage verdict; champion picker; rank selector; "top players"/"my data" mode switch that re-queries `loadSetupRunes` without restart; optional Master+ toggle mapped to `evidenceMasterPlusOnly`, off by default). New presentational `SetupRunePages` renders `SetupRuneResult`: data source + applied evidence rule on every result, top pages as cards with rune names/icons from the cached `<patch>/runes.json` catalog (new `data/runes.ts`, display-only degradation), every number carrying `n≈` + players (expert) or games (profile), pick share separate, insufficient pages labeled "Not enough data" without a bare rate, per-page "Based on" source labels as the adaptation hint, and the labeled D-103 broader-statistic fallback. Setup nav entry enabled; game stays disabled (v3). No draft-slot entry: `DraftInput.allies`/`enemies` stay empty so pages resolve at broader labeled contexts — logged as D-138 PROPOSED. Screen shell is additive for BL-031b summoners/starters sections.
- Files touched: `apps/desktop/ui/src/{strings,components/{AppShell,Nav,AppShell.test,SetupRunePages,setup-rune-pages.test},data/{setup-roles,runes}{,.test},screens/SetupScreen,setup/format{,.test}}.ts(x)`, `docs/{DECISIONS,PROGRESS}.md`.
- Tests: `pnpm check` green (1761 tests, 167 files; new: setup-roles 5, runes catalog 5, format 9, SetupRunePages 4).
- Blockers / next step: owner review; PR targets `feat/bl-030a-runes-data-path`, not main. BL-031b (#93) adds summoners + starters sections to the same screen shell.
- Pitfalls: `SetupRuneResult` carries no `adaptationHints` field — the per-page "Based on" labels are the adaptation hint for now; the `statShardsVsDamageMix` hint exists only inside `recommendRunes` and would need a schema addition to surface. The D-103 `broaderStatistic` has no distinct-player count (baseline rows don't track players) — it shows `n≈` + games only.

### Previous handoff (BL-030a)

- Date: 2026-11-28
- Branch/PR: `feat/bl-030a-runes-data-path` (worktree `draftorb-bl030a`) / BL-030a (#90)
- State: REVIEW
- Done: runes data path for the setup screen — mode-switched (`topPlayers` / `myData`) rune recommendations with the D-102 evidence rule exposed as display data and the D-103 labeled broader-statistic fallback. Shared: new `schemas/setup.ts` (`setupRuneResultSchema`, `SETUP_RESULT_SCHEMA_VERSION` = 1) — normalized `SetupRunePage` (winRate|null, `nEff`, `games`, `players`, `pickShare`, `insufficientData`, `source`/`sourceLevel` labels) + `evidence` block (expert: `playerWeightCap`, `minDistinctPlayers`, `masterPlusOnly` off by default + `masterPlusOptional`; profile: `minSetupGames`) + `broaderStatistic` (`championRoleWinRate` / `profileChampionWinRate`). Engine: new `setup.ts` `recommendSetupRunes` (pure re-query per mode, both modes show `dataSource`); `profile-setup.ts` now takes an explicit `role` (was hardcoded SUPPORT — D-097 scope) and a minimal `{ tags }` data type; `personalizeContext` accepts `Pick<RecommendData,'roleProb'|'tags'>`; new `profileChampionWinRate` for the profile fallback. Desktop: `data/setup-runes.ts` lazily loads `roles/<ROLE>/runes/<championId>.json` from the aggregate cache (missing file = no data, corrupt = fail-closed) and `loadSetupRunes` runs the mode query (`myData` never touches the rune file). Docs: **D-134 ACCEPTED** (owner, 2026-11-27 — D-086 starter-bundles-only clause, lane-archetype superseded by D-095, setup backoff chain, mode switch amends §18.5, M2 role scope, insufficient-data normal state); SPECS §18.5 rewritten for the mode switch + summoners/starters sections. Summoners/starters data path itself is BL-031a (#92), UI is BL-030b (#91).
- Files touched: `packages/shared/src/{index,schemas/{core,setup}}.ts`, `packages/engine/src/{setup,profile-setup,personalize,index}.ts` + `test/{setup,profile-setup}.test.ts`, `apps/desktop/ui/src/data/{setup-runes.ts,setup-runes.test.ts}`, `docs/{DECISIONS,SPECS,PROGRESS}.md`.
- Tests: `pnpm check` green (engine `setup.test.ts` 12 tests, desktop `setup-runes.test.ts` 7 tests).
- Blockers / next step: owner review; BL-030b (#91) builds the runes UI on `SetupRuneResult`; BL-031a (#92) covers summoners + starters exports and the D-134 backoff chain.
- Pitfalls: `recommendProfileRunes`/`recommendProfileSpells` signatures gained a `role` param — update callers; profile fallback levels L1..L3 reuse the support-shaped matchup context (ally ADC / enemy support) for every role, so TOP/JUNGLE mostly resolve at L4/L5 champion level until per-role contexts exist (assumption logged as D-135 PROPOSED). `broaderStatistic` shows a rate whenever weighted evidence exists and flags `insufficientData` below `minGames` (D-129 convention), while page `winRate` is null only when a profile setup is insufficient (D-075).

### Previous handoff (BL-031a)

- Date: 2026-11-28
- Branch/PR: `feat/bl-031a-summoners-data-path` (worktree `draftorb-bl031a`) / BL-031a (#92)
- State: REVIEW
- Done: summoner-spell + starter-bundle data path for SUPPORT/TOP/JUNGLE (BL-031a, #92). Migration `022_summoners_starters.sql`: `participants.summoner1_id/summoner2_id` (match-v5 `spell1Id`/`spell2Id`) plus `summoner_ctx` (mirrors `rune_ctx`) and `starter_ctx` (net `participant_starters` bundles, `starterBundleKey`). Resumable `pnpm etl backfill-summoners [--limit=N] [--call-budget=N]` fills NULL spell ids on pre-migration rows. Aggregators wired into `etl aggregate`; exports `roles/<ROLE>/summoners/<championId>.json` + `roles/<ROLE>/starters/<championId>.json` + `roles/<ROLE>/starters.json` for the full roles with the same `exportMinGames`/`evidenceMinDistinctPlayers` gates and raw-denominator pick shares as runes. `MANIFEST_SCHEMA_VERSION` 7 -> 8 with frozen `manifestSchemaV7`; desktop cache accepts v5/v6/v7. Engine `recommendSummoners` mirrors `recommendRunes` (lane slots -> damage mix -> global shrinkage, D-102 fields, Master+ toggle). D-106 Top Teleport check recorded as D-137: TOP Teleport ~27–40% post-quest (31.0% on 16.23), Flash+Ignite stays modal, no advice change; SPECS §8.3 documents the data path.
- Files touched: `packages/etl/{migrations/022_summoners_starters.sql,src/{participants,matches-persist,summoners-backfill,aggregate-summoners,aggregate-starters}.ts,src/commands/{aggregate,backfill-summoners}.ts,src/export/{index,summoners,starters,export.seed}.ts,src/cli.ts}`, `packages/shared/src/{index.ts,schemas/{core,manifest,summoners,starters}.ts}`, `packages/engine/src/{summoners,config,index}.ts` + `test/summoners.test.ts`, `apps/desktop/ui/src/data/export-data.ts`, fixtures in `apps/{web,desktop}` + `packages/shared/test`, `docs/{DATA_MODEL,SPECS,DECISIONS,PROGRESS}.md`.
- Tests: `pnpm check` green.
- Blockers / next step: owner review; D-134 references in code comments resolve once PR #173 (BL-030a) merges — expected order #173 first. After merge run `pnpm etl migrate && pnpm etl backfill-summoners` on the real DB (resumable, `--call-budget` bounds calls), then `pnpm etl aggregate && pnpm etl export` to publish v8 files. BL-031b (#93) builds the UI on these exports.
- Pitfalls: `participants` had NO summoner columns before migration 022 — spell ids only exist in match-v5 detail payloads, so historical rows need the backfill (NULL pairs are skipped by aggregation). `starter_ctx` uses a COALESCE expression unique index because SQLite treats NULLs as distinct in PRIMARY KEYs. Teleport = spell id 12 (`_Jade` variant 712 unused in observed data); Smite = 11.

### Previous handoff (BL-033)

- Date: 2026-11-28
- Branch/PR: `feat/bl-033-logit-blend` (worktree `draftorb-bl033`) / BL-033 (#95), merged via PR #174
- State: DONE (merged)
- Done: `blendMode: 'logit'` is now the DEFAULT personalization blend (D-089 APPROVED by the owner 2026-11-27, recorded in DECISIONS.md with the five amendments). `personalizedScore = sigmoid((1 - trust) * logit(metaScore) + trust * logit(p))` with log-odds clamped at `BLEND_EPS = 1e-4` (documented, same scale as engine `eps`); insufficient-data entries keep `metaScore` directly so all entries share probability units; `blendMode: 'rankNorm'` still selectable and preserves the legacy `(1 - trust) * metaNorm + trust * p`. D-073 amended in place (header + Update note); D-109's "Version 2: D-089" line annotated as approved. UI unchanged — the profile-labeled list (D-072, never "For you") already renders `profileWinRate`/`nEff`/fallback level and the insufficient-data state with sample size; apps/desktop does not consume `personalize()` yet. All shrinkage/blend constants documented as PRIORS.
- Files touched: `packages/engine/src/personalize.ts`, `packages/engine/test/personalize.test.ts`, `packages/shared/src/schemas/personalized.ts` (doc comment), `docs/{DECISIONS,PROGRESS}.md`.
- Tests: `pnpm check` green (1716 tests, 161 files). New cases: default-is-logit equivalence, exact spec formula `sigmoid((1-trust)*logit(meta)+trust*logit(p))`, p = 0/1 clamp (finite score in (0,1)), logit trust-vs-n_eff monotonicity, insufficient-data metaScore (logit) vs metaNorm (rankNorm); legacy-mode tests pinned to `blendMode: 'rankNorm'`.
- Blockers / next step: owner review; PR description must quote the owner's 2026-11-27 D-089 approval (issue #95 acceptance criterion). Note: issue #95's 2026-11-16 comment kept activation PROPOSED pending v2 and the flag off by default — the 2026-11-27 approval (logit as default) supersedes it; flag to owner if the v2 gating was still intended.
- Pitfalls: `personalizedScore` semantics changed under the default — insufficient entries now carry `metaScore` (probability units), not `metaNorm` (rank position); any consumer assuming [0,1] rank-normalized scores must be re-checked (apps/web only displays it as a %). `metaNorm` is still computed for the legacy mode.

### Previous handoff (BL-032)

- Date: 2026-11-28
- Branch/PR: `feat/bl-032-personalization-roles` (worktree `draftorb-bl032`) / BL-032 (#94), merged via PR #172
- State: DONE (merged)
- Done: personalization is role-generic for SUPPORT/TOP/JUNGLE (D-097, D-136 PROPOSED). `PersonalizeContext` gains a required `role` field filled from `DraftInput.userRole` by `personalizeContext`; new `PERSONALIZE_IN_SCOPE_ROLES` + `personalizeScopeRole()` scope the weighted game pool to games played in the drafted role — ADC/MID drafts (and any out-of-scope role) get an empty pool and every entry reports insufficient data. `personalize()` drops the `role !== 'SUPPORT'` filters (pool filter + `matchesLevel` champion check); `profile-setup.ts` `buildWeightedGames` takes the context and applies the same scope, `aggregateSetup` relies on the pre-filtered pool. `p_profile`, L1..L5 and rune/spell setups all draw from the drafted-role pool; L4/L5 stay identical until a later phase widens L5 across roles. SPECS §18.2/§18.5 clarified (drafted-role scope, ADC/MID insufficient data). Stale profile export (`gameCount: 0` vs 278 stored games, AUDIT §4.3) is ops-handled outside this PR — verified the code path: `buildProfileExport` sets `gameCount = games.length` over `profile_games` rows after the 180-day/`profileMaxGames` caps, so a refresh produces `gameCount` == exported row count.
- Files touched: `packages/engine/src/{personalize,profile-setup}.ts`, `packages/engine/test/{personalize,profile-setup}.test.ts`, `docs/{SPECS,DECISIONS,PROGRESS}.md`.
- Tests: `pnpm check` green (1712 tests, 161 files); new TOP/JUNGLE personalization + rune/spell cases, cross-role isolation, ADC/MID insufficient-data, `p_profile` drafted-role scoping; SUPPORT regression tests unchanged and passing.
- Blockers / next step: owner review; D-136 PROPOSED needs confirmation. Open gap flagged in D-136 (not implemented): export-time `favorites` are still a single SUPPORT-only recency list while SPECS §18.4/GLOSSARY describe per-role favorites — needs a schema decision first. BL-033 (#95) implements `blendMode: 'logit'` on top of this.
- Pitfalls: `PersonalizeContext` is a required-field breaking change for hand-built contexts (tests updated; `apps/web` builds it via `personalizeContext` so it is unaffected). Do not widen the pool to all in-scope roles without revisiting D-136 — cross-role champion stats were deliberately rejected.

### Previous handoff (BL-052)

- Date: 2026-11-28
- Branch/PR: `feat/bl-052-pick-share-denominator` (worktree `draftorb-bl052`) / BL-052 (#163), merged via PR #168
- State: DONE (merged)
- Done: pick share with its sample denominator on champion cards, all roles (D-131 PROPOSED, owner-approved scope). ETL: new `pick-rate-samples.json` export (`{ [role]: { [championId]: n_eff } }`, `n_eff = games_w^2 / games_w2`) built from the same `exportMinGames`-gated `role_prob` rows as `pick-rate.json` via a shared `gatedRowsByRole` pass, so share and `n` can never diverge; `MANIFEST_SCHEMA_VERSION` 5 -> 7 (BL-013a merged first claiming v6 for `players`; this branch's bump became v7 carrying both features) with frozen `manifestSchemaV5`/`manifestSchemaV6` kept in `PUBLISHED_MANIFEST_SCHEMAS` for the latest-pointer guard and in the desktop cache union. Shared: `pickRateSamplesSchema` (fail-closed, positive finite `n_eff`). Desktop UI only: `PickData.pickRateSamples` sits next to `RecommendData` (never inside it, so it cannot reach `score(c)`); `pick/pick-share.ts` shows the rate only when share + `n_eff >= DEFAULT_CONFIG.minGames` (25), else "not enough data"; legacy exports without the file show no pick-share figure. `RecommendationCard` renders `Pick share P% · n≈N · all ranks` for every role including minimal ADC/MID. `apps/web` untouched except one manifest fixture bump (frozen app, D-121).
- Files touched: `packages/etl/src/export/{pick-rate,index}.ts` + tests, `packages/shared/src/{index,schemas/{champions,core,manifest}}.ts` + tests, `apps/desktop/ui/src/{pick/pick-share.ts(+test),components/{RecommendationCard,RecommendationsList,PickRecommendations}.tsx(+test),data/{export-data.ts(+test),export-data-recovery.test.ts,role-coverage.test.ts},screens/PickScreen.tsx,strings.ts}`, `apps/web/src/data/loader.test.ts` (fixture only), `docs/{DATA_MODEL,SPECS,DECISIONS,PROGRESS}.md`.
- Tests: `pnpm check` green.
- Blockers / next step: owner review; pick share appears only after the next `pnpm etl publish-public` republish (v7 manifest + `pick-rate-samples.json`).
- Pitfalls: decision id is **D-131**, not D-129 — D-129 is taken by in-flight PRs #162/#164 and D-130 by PR #165; renumber on merge if those land first. The samples file is optional for consumers: `loadPickData` treats a missing `pick-rate-samples.json` as "no pick-share figure", but a corrupt one fails closed like every manifest file.

### Previous handoff (BL-024)

- Date: 2026-11-27
- Branch/PR: `feat/bl-024-adc-mid-minimal` (worktree `draftorb-bl-024`) / BL-024 (#89), merged via PR #161
- State: DONE
- Done: ADC/MID are now selectable minimal roles (D-097, D-128 PROPOSED). Engine: `RecommendConfig.minimalRoles` (default `['ADC','MID']`, `MINIMAL_ROLES`) makes `recommend()` skip role inference and all matchup layers (pairs, lane, comp, blind) — score is the shrunk baseline win rate; pool join, roleProb/pickRate candidate selection and `n_eff` gating unchanged. Shared: `manifest.minimalRoles` added, `MANIFEST_SCHEMA_VERSION` 4 -> 5. ETL: export writes `roles/ADC|MID/baseline.json` only; `manifest.roles` lists all five roles; `checkPublishedExport` validates minimal roles from baseline alone. UI: `createRecommendData` takes a `minimal` flag (empty pair/lane tables), `PickData.minimal` shows a "champion-level stats only" note, `roleAvailability` no longer hardcodes ADC/MID — D-126 coverage decides like every role. Backtest `RecommendData` mirrors the baseline-only export for minimal roles. Review fixes: `readPublishedPointer` accepts manifests validating against the current schema or the frozen `manifestSchemaV4` (malformed manifests no longer keep a newer pointer — recovery tests for malformed v5/v4 added); pick-share card display dropped — `pick-rate.json` has no exported sample denominator and SPECS §7 forbids a bare % (D-128); `validate-export` now warns per role when baseline coverage fails the D-126 gate (< 50 champions at `n_eff >= minGames` in DIAMOND), so thin ADC/MID exports are visible before publish.
- Files touched: `packages/engine/src/{config,recommend}.ts` + tests (`recommend-minimal.test.ts` new, golden ADC/MID fixtures re-pinned, layer-mechanics tests opt out via `minimalRoles: []`), `packages/shared/src/schemas/{core,manifest,index}.ts`, `packages/etl/src/export/{index,manifest,sample-check}.ts` + tests, `apps/desktop/ui/src/{roles,strings}.ts`, `data/{export-data,role-coverage}.ts` + tests, `screens/PickScreen.tsx`, `apps/web` + shared/desktop manifest fixtures (schema v5), `docs/{DATA_MODEL,DECISIONS,PROGRESS}.md`.
- Tests: `pnpm check` green (1643 tests, 158 files).
- Blockers / next step: owner review; ADC/MID become selectable only after the next `pnpm etl publish-public` republish (v5 manifest) with sufficient baseline coverage.
- Pitfalls: golden fixtures for ADC/MID now pin minimal (baseline-only) output — do not "fix" them back to full layers; layer-mechanics unit tests must pass `minimalRoles: []` to keep exercising pairs/lanes for ADC/MID. `manifest.minimalRoles` is required (strict schema) — every hand-written manifest fixture needs it.

### Previous handoff (BL-009)

- Date: 2026-11-27
- Branch/PR: `main` @ `80cce4a` / BL-009 (#112) — docs-only verification PR `docs/bl-009-m1-verification`
- State: REVIEW (v1a code verification complete; #112 stays OPEN for the owner-side Windows checks)
- Done: final BL-009 verification against current `main`. Every dependency ticket is merged: BL-010a/b, BL-011, BL-012, BL-015, BL-016a/b, BL-017 (PR #164), BL-018..BL-023, BL-050 role enablement (PR #154), BL-024 ADC/MID minimal (PR #161), BL-014 backtest gate (PR #162 — D-133: baseline-only ranking), BL-025 unsigned NSIS installer (PR #165; `release.yml` dispatch run 46019354631 produced artifact `draftorb-windows-x64-setup-main`, ~3.6 MB, no GitHub release yet), BL-052 pick share + denominator (PR #168), BL-053 lint cleanup (PR #170, 0 warnings). `pnpm check` green on `main` including the `windows` job (CI run 46018407901). Code-verified on `main`: SUPPORT pick screen end-to-end (locked allies, role-less enemies with inferred confidence + manual override, bans, "From your pool" above "Best overall" with D-024 invariants, thin-data unavailable cards, personal-record badge, public patch label, theme toggle, portraits); role enablement is data-driven per D-126 (`role-coverage.ts`: >= 50 champions at `n_eff >= minGames` in DIAMOND); ADC/MID minimal via `MINIMAL_ROLES`/`manifest.minimalRoles` (BL-024); matchup layers pinned off with the "Baseline ranking" pill (D-133, B-080 open until `backtest-draft.json` ships in the aggregate archive); BL-022 keyboard-first entry bar present (engine p50 ~2 ms, far under 50 ms). SPECS §2/§7.1 verified; one wording fix (desktop page-size config path).
- Files touched: `docs/PROGRESS.md`, `docs/SPECS.md` (one line).
- Tests: docs-only; CI `pnpm check` green on `main` (run 46018407901, windows job included).
- Blockers / next step: owner-side only — install the NSIS artifact on Windows 11 and run the timed manual draft+bans entry (protocol in PR #159); export `data/pool.config.json` via "Export to repo file"; republish `data-latest` (`pnpm etl aggregate && pnpm etl export` to produce manifest v7 + `pick-rate-samples.json`, then `pnpm etl publish-public` — it only packages the export the pointer selects) so the app picks up the newest export. Then close #112.
- Pitfalls: `matchupEnabled` stays pinned `false` in `PickScreen` until the backtest report is part of the aggregate archive (B-080); TOP/JUNGLE/ADC/MID selectability depends on the republished export's baseline coverage (D-126), not on code.

### Previous handoff (BL-050)

- Date: 2026-11-26
- Branch/PR: `feat/bl-014-backtest-gate` / BL-014 (#78)
- State: REVIEW
- Done: first real `pnpm etl backtest draft --roles=SUPPORT,TOP,JUNGLE` on the private DB (holdout 16.22, 13 946 games) failed the new D-023 paired-bootstrap gate (engine log-loss 0.6972 vs baseline 0.6950, Δ −0.0023, 95% CI excludes 0 on match and player units). Per the owner's Option 3 directive, D-133 puts matchup layers behind a report-driven flag: engine `matchupEnabled`/`matchupShrinkK`, ETL train-only k CV + single holdout eval (`matchup` block in `backtest-draft.json`), web `matchupConfigFromReport` fail-safe + reworded banner, desktop pinned off (B-080). Shrinkage CV picked variant `off` — the app now ranks by champion win rates only.
- Files touched: `packages/engine/src/{config,levels,recommend,recommend-terms}.ts` + `test/recommend-matchup-flag.test.ts`, `packages/etl/src/{backtest/draft.ts,backtest/draft.test.ts,commands/backtest.ts,commands/backtest.test.ts,config/etl-config.ts}`, `apps/web/src/{data/backtest-report.ts,data/backtest-validation.ts,data/backtest-validation.test.ts,components/{DraftScreen,UnvalidatedModelBanner}.tsx,strings.ts}`, `apps/desktop/ui/src/{screens/PickScreen.tsx,strings.ts,components/{Header,AppShell.test}.tsx/ts}`, `docs/{DECISIONS,SPECS,SETUP,BUGS,PROGRESS}.md`.
- Tests: `pnpm check` green. Engine: flag off ⇒ score = baseline prior exactly, empty reasons, no matchup warnings; shrinkage monotonic. ETL: gate/bootstrap, `--roles`, matchup experiment on seeded DBs. Web: `matchupConfigFromReport` fail-safe cases.
- Blockers / next step: PR pending. Gate thresholds in `ETL_CONFIG.backtest` are provisional (`thresholdsPendingOwnerConfirmation` in the report). Desktop needs the report shipped in the aggregate archive before `matchupEnabled` can be report-driven there (B-080). Re-run `pnpm etl backtest draft` after each data refresh (SETUP.md); revisit at ×3/×10 match volume.
- Pitfalls: `data/public/` is gitignored — the report is generated, not committed; the PR body carries the numbers. `matchupEnabled` engine default stays `true` for backward compat; apps must pass the report-derived value. If `runMatchupExperiment` returns null (too few training patches) `validationStatus` falls back to the shadow gate — apps still stay off via `matchup.enabled`.

### Previous handoff (BL-023)

- Date: 2026-11-26
- Branch/PR: `feat/bl-023-pool-collection` / PR #157 / BL-023 (#88)
- State: REVIEW
- Done: pool-driven collection for match ingestion (D-102, D-114). New `pool-config.ts` loads/validates `data/pool.config.json` via the shared `poolConfigSchema` (missing file → `null`, invalid → throws; `DRAFTORB_POOL_CONFIG_PATH` env override mirrors `DRAFTORB_DB_PATH`). New `matches-select.ts` extracts player selection from `ingestMatches`: pending-first ordering unchanged, and when pool pairs exist, players with `participants` rows matching a pool champion×role pair (joined to `matches` for platform) move to the front of their pending/done group; `rank_score` remains the fallback. `ingestMatches` takes `poolConfig` and logs a pool-priority summary. `etl matches` loads the repo pool file (warn + rank-order fallback on invalid), passes it through, and gains `--dry-run`: prints every selected player with `[pool]`/`[rank]` reason, pending/done status and rank_score, with zero Riot calls (read-only DB, refuses pending migrations). SETUP.md updated.
- Files touched: `packages/etl/src/{pool-config.ts,pool-config.test.ts,matches-select.ts,matches-select.test.ts,matches.ts,matches.test.ts,matches.test-helpers.ts,commands/matches.ts,commands/matches.test.ts,db/migrate.ts,db/index.ts,status.ts}`, `docs/{SETUP,PROGRESS}.md`.
- Tests: new `matches-select.test.ts` (5: pool priority, rank fallback/empty pool, pending-vs-done groups, platform scoping, refresh cursor scope), `pool-config.test.ts` (4), `commands/matches.test.ts` (dry-run incl. sidecar cleanup + pre-checksum ledger), one `ingestMatches` end-to-end order test; `pnpm check` green.
- Blockers / next step: PR #157 open, CI green, Devin Review findings addressed. `data/pool.config.json` does not exist yet — the owner commits it via the program's "Export to repo file" (BL-016a/BL-006 hand-off); until then behavior is identical to before.
- Pitfalls: pool priority keys on `(champion_id, role)` pairs — a pool champion seen in another role does not count; `participants` rows come from already-ingested matches, so a never-seen player cannot match (cold-start limitation, inherent to the design). A read-only SQLite connection on a WAL database creates `-shm`/`-wal` sidecars it cannot checkpoint on close; `matches --dry-run` removes only the ones it created.

### Previous handoff (BL-050)

- Date: 2026-11-26
- Branch/PR: `feat/bl-050-role-enablement` / PR #154 / BL-050 (#153)
- State: REVIEW
- Done: role enablement is now data-driven (D-126). New `apps/desktop/ui/src/data/role-coverage.ts`: pure `enabledRolesFromFiles` (distinct champions with a `baseline.json` row at `n_eff >= minGames` in the DIAMOND bucket, >= 50 to enable) plus `loadEnabledRoles` reading only the baseline files through the shared `loadCachedRelease` helper extracted from `export-data.ts`. `App` recomputes on `dataReadyNonce` and feeds `enabledRoles` to `AppShell`/`RoleSelector`; `DEFAULT_ENABLED_ROLES` remains the no-data fallback. `roleNeedsData` string updated ("Not enough champion data for this role"); ADC/MID keep the minimal-roles reason. Review follow-ups (Devin Review + bot commits): active-role fallback to first eligible role, per-role JSON parse in `loadEnabledRoles`, `loadPickData` skips other roles' corrupt files, `loadChampionCatalog` keeps the pool editor's champion picker usable with no eligible role, dropped-champion notice in the fallback editor.
- Files touched: `apps/desktop/ui/src/{App.tsx,config.ts,roles.ts,roles.test.ts,strings.ts,screens/PickScreen.tsx,components/{AppShell,RoleSelector}.tsx,data/{role-coverage.ts,role-coverage.test.ts,export-data.ts,export-data.test.ts,export-data-recovery.test.ts}}`, `docs/PROGRESS.md`.
- Tests: `pnpm check` green (1592 tests); `role-coverage.test.ts` covers the 49/50 boundary, empty/missing baseline, DIAMOND bucket filtering, non-baseline files ignored and the cache loader; verified live in the Tauri app (TOP/JUNGLE selectable on patch 16.22 after `pnpm etl publish-public`).
- Blockers / next step: PR #154 open, CI green, Devin Review findings addressed. Verify TOP/JUNGLE selectable in the Tauri app on Windows.
- Pitfalls: enablement reads `manifest.roles`, not `manifest.files`; a role exported without a baseline file counts as zero coverage. `nEff`/`DEFAULT_CONFIG` come from `@draftorb/engine` (pure, already a UI dependency). The `data-latest` release asset must be republished (`pnpm etl publish-public`) for new roles to reach the app.

### Previous handoff (BL-022)

- Date: 2026-11-26
- Branch/PR: `feat/bl-022-fast-draft-entry` / BL-022 (#87), merged via PR #159
- State: DONE
- Done: keyboard-first draft entry on the pick screen. New pure module `ui/src/pick/draft-entry.ts` (10 pick targets in entry order, digit-key map, next-empty advance, ban list rules) + `ui/src/components/DraftEntryBar.tsx` (persistent champion combobox that stays open after each pick, slot chips, role chips for the active slot, ban pseudo-target) + `ui/src/components/BanList.tsx`. `PickScreen` gained `bans` state wired into `DraftInput.bans`, a shared `blockedChampionIds` set (picked ∪ banned) for slot pickers and the entry search, and auto-advance to the next empty slot after each entry-bar pick. SPECS §10 documents the keyboard contract; `scripts/bench-recommend.ts` (`pnpm --filter @draftorb/desktop bench:recommend`) measures engine latency.
- Files touched: `apps/desktop/ui/src/{pick/draft-entry.ts,pick/draft-entry.test.ts,components/DraftEntryBar.tsx,components/draft-entry-bar.test.ts,components/BanList.tsx,screens/PickScreen.tsx,strings.ts}`, `apps/desktop/scripts/bench-recommend.ts`, `apps/desktop/package.json`, `docs/SPECS.md`, `docs/PROGRESS.md`.
- Tests: `pnpm check` green (1587 tests). Engine latency on the real 16.22 export: SUPPORT p50 1.75 ms / p95 2.44 ms, TOP p50 1.90 ms, JUNGLE p50 2.22 ms (n=300 each, well under the 50 ms budget). Timed mouse-free draft entry still needs the owner's manual run (protocol in the PR).
- Blockers / next step: merged. BL-016b ban-list UI note in PROGRESS is now covered by `BanList`.
- Pitfalls: the entry-bar dropdown stays open after Enter picks (rapid entry); it closes on Escape, outside pointerdown, or Tab away from the search (options keep it open so clicks land). Digit jumps only work with an empty query — champion names contain no digits.

### Previous handoff (BL-003)

- Date: 2026-11-26
- Branch/PR: `feat/bl-003-windows-ci` / PR #155 / BL-003 (#69)
- State: REVIEW
- Done: new `windows` job in `.github/workflows/ci.yml` (`windows-latest`, Node 22, same format-bot gating as `lint`/`test`): `pnpm install --frozen-lockfile`, a named `better-sqlite3 prebuilt check` step, `pnpm check`, and the Tauri spike build `pnpm --filter @draftorb/desktop tauri build --no-bundle` (BL-002 landed, D-115 Rust exception scoped to `apps/desktop`); `windows-latest` was dropped from the `test` matrix to avoid a duplicate Windows suite run. New test `packages/etl/src/db/native-prebuild.test.ts` asserts `binding.js`'s `getPrebuildPath()` resolves a shipped `prebuilds/<platform>-<arch>.node` (no node-gyp fallback) and that an in-memory database opens and round-trips a row. CI on PR #155: every step green (windows job ~6-9 min). ETL-on-Windows end-to-end logged as B-079 (renumbered after a B-077 collision on main).
- Files touched: `.github/workflows/ci.yml`, `packages/etl/src/db/native-prebuild.test.ts`, `docs/{BUGS,PROGRESS}.md`.
- Tests: `pnpm check` green locally (149 files / 1573 tests, macOS arm64) and on `windows-latest` in CI; actionlint clean on `ci.yml`.
- Blockers / next step: PR #155 open, all checks green; owner review/merge, then close #69.
- Pitfalls: `pnpm vitest run <file>` targets a single test from the repo root (vitest is a root devDependency, not an etl one); `getPrebuildPath()` is exported by `better-sqlite3/lib/binding.js` and is the same lookup the loader uses, so the test proves the prebuilt — not a `build/` node-gyp artifact — is what gets required.

### Previous handoff (BL-011)

- Date: 2026-11-26
- Branch/PR: `feat/bl-017-thin-data-fallback` / BL-017 (#82), worktree `../draftorb-bl017`, PR pending
- State: REVIEW
- Done: thin-data fallback (D-103) for champion picks in the desktop app. Every `DraftResult.insufficientData` entry now renders as an unavailable card appended after the ranked "Best overall" entries (same card/pagination pattern as §7.1 pool unavailable cards) via new `pick/insufficient-items.ts` (`buildInsufficientItems`); "Hide my pool" filters pool members there too, and the user's own pick is excluded like in `buildPoolUnavailableItems` (review fix `d6ab6db`: the user slot is not in `DraftInput`, so a locked thin pick would otherwise render as "not recommended"). The baseline win rate is labeled "Broader win rate" (`strings.broaderWinRate`, replaces `poolBaselineWinRate`) and still appears only when weighted evidence exists; zero-evidence champions show "insufficient data" with `Sample 0.0` and no percentage. Engine output unchanged (already emitted `nEff`/`rawGames`/`winRate` per SPECS §7). SPECS §7 thin-data paragraph updated; DECISIONS.md D-129 (PROPOSED) records the Best-overall placement assumption.
- Files touched: `apps/desktop/ui/src/pick/insufficient-items.ts` (new), `components/{PickRecommendations,UnavailableChampionCard}.tsx`, `components/{unavailable-champion-card.test.ts (new),pick-recommendations.test.ts,recommendations-list.test.ts}`, `strings.ts`, `docs/{SPECS,DECISIONS,PROGRESS}.md`.
- Tests: `pnpm check` green (1648 tests); new card tests cover the broader label, sample size, omitted win rate, n=0 and the user-pick exclusion; `PickRecommendations` test covers thin cards after ranked entries.
- Blockers / next step: owner review of D-129; PR title must be `feat(desktop): thin-data fallback for picks (BL-017)` shape per check-pr-title.
- Pitfalls: pool champions below the gate now appear as unavailable cards in BOTH lists (mirrors scored pool champions appearing in both); intentional per D-129.

### Previous handoff (BL-011)

- Date: 2026-11-26
- Branch/PR: `feat/bl-011-top-jungle-export` / PR #152 / BL-011 (#74)
- State: REVIEW
- Done: `EXPORT_ROLES` extended to `['SUPPORT', 'TOP', 'JUNGLE']` (D-097); TOP/JUNGLE get the full `roles/<ROLE>/` layout (their `lane-full.json` stays empty — 1v1 lane groups). New `pnpm etl sample-report [patch]` (`export/sample-report.ts` + `commands/sample-report.ts`) prints per-file row counts and min/median/max `n_eff` for every `roles/<ROLE>/` file in the published manifest, pooled per role. DATA_MODEL.md documents the role enablement rule; DECISIONS.md D-126 (PROPOSED) records the ADC/MID assumption and the pending owner threshold question.
- Files touched: `packages/etl/src/export/{index.ts,sample-report.ts,sample-report.test.ts,manifest.test.ts,atomic.test.ts}`, `packages/etl/src/commands/{sample-report.ts,sample-report.test.ts,export.test.ts,cli.ts}`, `docs/{DATA_MODEL,SETUP,DECISIONS,PROGRESS}.md`.
- Tests: `pnpm vitest run packages/etl` green (582 tests); real `pnpm etl export` on the local DB wrote 294 files incl. `roles/TOP/` + `roles/JUNGLE/`; `pnpm etl validate-export` PASSED (SUPPORT 54, TOP 91, JUNGLE 70 recommendations at Diamond); `pnpm etl sample-report` shows TOP 95 903 rows / median n_eff 19.3, JUNGLE 94 934 / 20.6.
- Blockers / next step: PR #152 open. D-126 direction confirmed by owner (baseline coverage >= 50 champions in DIAMOND bucket, UI-computed at load time); recorded in DECISIONS.md, implementation ticket #153 (BL-050).
- Pitfalls: TOP/JUNGLE `lane-full.json` is `[]` by design; `validate-export` now requires non-empty recommendations for TOP and JUNGLE, so a thin database can fail the pipeline where SUPPORT alone used to pass.

### Previous handoff (BL-016b)

- Date: 2026-11-26
- Branch/PR: `feat/bl-016b-pool-lists` / PR #151 / BL-016b (#81)
- State: REVIEW
- Done: recommendation-lists UI completed per SPECS §7.1 — empty-pool one-line CTA per role ("No <Role> champions in your pool." + "Edit your pool"), UI-only "Hide my pool" toggle (default off, `hidePoolChampions` keeps global ranks/gaps, score(c) untouched), pool cards show both ranks (`In your pool · #n` badge + global `#rank`), unavailable pool cards now show n_eff, raw games and baseline win rate. New `PoolEditor` modal: champion x roles (pick once, tick roles, same champion under several roles) on the program-stored `PoolConfig`, per-role sections with `n/40` counts, remove/clear, JSON backup (schema-validated import, export to read-only textarea), manual repo-file import/export per §19.3 (export refused while the working copy is dirty — dirtiness derived from canonical serialization). `PickRecommendations` component owns all list shaping (pick exclusion, rank-gap closing, pool filtering, editor open state is lifted to the screen for the top "Edit pool" button). `onPoolChanged` refreshes the pool-sync banner after save/repo export (D-118). SPECS unchanged.
- Files touched: `apps/desktop/ui/src/{App.tsx,strings.ts}`, `components/{AppShell,PickRecommendations,PoolEditor,PoolAddForm,PoolRoleSection,PoolTransferSection,RecommendationsList,UnavailableChampionCard}.tsx`, `components/{pick-recommendations,recommendations-list,pool-editor}.test.ts`, `pick/{hide-my-pool.ts,pick.test.ts}`, `pool/{pool-model.ts,pool-model.test.ts}`, `screens/PickScreen.tsx`.
- Tests: `pnpm check` green (1544 tests); new tests cover `hidePoolChampions`, `championPoolRoles`, list rendering (tags/ranks/pagination/unavailable), `PickRecommendations` CTA/both-lists, `PoolEditor` static render.
- Blockers / next step: PR #151 open; Windows check pending. Engine `poolRecommendations` contract verified, not rewritten. Review fixes: editor logic moved to the pure `pool/pool-editor-state.ts` reducer (stale checkboxes, apply-with-no-role removes, export guard, all unit-tested); working copy resets only on open; native `<dialog>` + `showModal()` for focus and inert background (manual keyboard check pending in Tauri). Follow-up (out of scope): the pool editor is unreachable when aggregate loading fails — move it out of the pick screen in a separate issue.
- Pitfalls: `dirty` in the editor is `serializePoolConfig(working) !== serializePoolConfig(pool)` — canonical order makes it exact; the repo-export guard therefore also clears when edits are reverted.

### Previous handoff (BL-015)

- Date: 2026-11-26
- Branch/PR: `feat/bl-009-pick-screen` / PR #148 / BL-015 (#79)
- State: REVIEW

### Previous handoff (BL-018)

- Date: 2026-11-17
- Branch/PR: `feat/bl-018-record-badge` (local only, not pushed, stacked on `feat/bl-016a-pool-ui`) / BL-018 (#83)
- State: REVIEW
- Done: D-119 rule implemented. Rust `read_profile_file` (validated plain `.json` names, reads `<repo>/data/public/profiles/<file>`, missing = `None`). Frontend `loadProfileExport` (index.json, first entry per D-118, validated with the shared schemas, never throws), pure `personalRecord` (champion + role, raw win rate from `RECORD_MIN_GAMES` = 5), `RecordBadge` component (`N games · X%`, `Not enough data (N game(s))`, `No data`, tooltip with label, synced date and export game count). The app loads the export after settings load and when `repoFolder` changes; Settings shows a "Personal record" status line. `syncedAt` is unix SECONDS (`Math.floor(ms / 1000)` in `packages/etl/src/profile-export.ts`), formatted as `YYYY-MM-DD` (UTC).
- Files touched: `apps/desktop/src-tauri/src/{main.rs,repo_pool.rs,profile_file.rs}`, `apps/desktop/ui/src/{App.tsx,config.ts,strings.ts,components/*,profile/*}`, tests, `docs/{SPECS,PROGRESS}.md`.
- Tests: `pnpm check`; `cargo test`; `build:ui`.
- Blockers / next step: the badge is not rendered on any screen yet (no cards): wiring onto recommendation cards comes with BL-016b, including the test that the badge does not alter `recommendations` order. Windows check pending.
- Pitfalls: the profile export covers at most 180 days and `profileMaxGames` games (D-069), so the badge counts only those.

### Previous handoff (BL-016a UI)

- Date: 2026-11-17
- Branch/PR: `feat/bl-016a-pool-ui` (local only, not pushed, stacked on `feat/bl-016a-pool-backend`) / BL-016a (#80), limited UI part
- State: REVIEW
- Done: Settings screen "Repo folder" text field with Save/Clear and help text (SPECS §19.1); the folder is validated by the new Rust command `check_repo_folder` (`<repo>/data` must be a directory) before `repoFolder` is stored, the old value is kept on error, an empty value clears it; plain browser shows "available in the desktop program only". Pure `poolSyncStatus` (noFolder / missingFile / invalid / inSync / differs) computed after settings load and whenever `repoFolder` changes; `PoolSyncBanner` warns only for `differs` and shows a small notice for `invalid` (warning only, no import/export, D-118). The pool load notice is shown when there is no settings notice.
- Files touched: `apps/desktop/src-tauri/src/{main.rs,repo_pool.rs}`, `apps/desktop/ui/src/{App.tsx,settings.ts,strings.ts,components/{AppShell,SettingsScreen,PoolSyncBanner}.tsx,pool/pool-sync.ts}`, tests, `docs/PROGRESS.md`.
- Tests: `pnpm check`; `cargo test`; `build:ui`.
- Blockers / next step: remaining for BL-016a: champion x roles editor and import/export buttons, both waiting for the exported catalog from BL-010b (owner choice); folder picker deferred by owner; drop-unknown notice wiring. SPECS needed no change.
- Pitfalls: `check_repo_folder` only proves `data/` exists, not that it is a DraftOrb clone.

### Previous handoff (BL-016a backend)

- Date: 2026-11-17
- Branch/PR: `feat/bl-016a-pool-backend` (local only, not pushed, stacked on `docs/bl-006-data-handoff`) / BL-016a (#80), backend half
- State: REVIEW
- Done: shared `poolConfigSchema` (SPECS §19.3; `.strict()`, unique ids per role, max 40, optional `name`) with tests and a DATA_MODEL entry. Desktop pure pool model (`ui/src/pool/pool-model.ts`: `setChampionRoles`, `poolDiffers`, `serializePoolConfig`, `parsePoolConfig`, `dropUnknownChampions`) using the same shape as the file, so export is serialization and import is parsing. Rust: `load_settings`/`save_settings` replaced by `load_app_file`/`save_app_file` with an allowlist (`settings.json`, `pool.json`), plus `read_repo_pool`/`write_repo_pool` for `<repoFolder>/data/pool.config.json` (never creates folders, atomic write). Frontend `pool-store.ts`, `repo-pool.ts`; `settingsSchema` gains optional `repoFolder`; `persistThemeChoice` now keeps other settings fields (it would have dropped `repoFolder`).
- Files touched: `packages/shared/src/{index.ts,schemas/pool-config.ts}`, `packages/shared/test/pool-config.test.ts`, `apps/desktop/src-tauri/src/{main.rs,app_files.rs,repo_pool.rs}`, `apps/desktop/ui/src/{settings.ts,App.tsx,strings.ts,pool/*}`, tests, `docs/{DATA_MODEL,PROGRESS}.md`.
- Tests: `pnpm check`; `cargo test` in `apps/desktop/src-tauri` (9 tests); `build:ui`.
- Blockers / next step: remaining for BL-016a: pool editor UI (champion x roles), difference banner UI, folder picker (needs a dialog dependency decision), drop-unknown notice wiring once the catalog arrives with BL-010b, UI tests. SPECS §19 needed no change.
- Pitfalls: `pool.json` (program pool) and `data/pool.config.json` (repo copy) are different files; `load_app_file` returns `""` for a missing file, which `loadPool` maps to a silent empty pool.

### Previous handoff

- Date: 2026-11-17
- Branch/PR: `docs/bl-006-data-handoff` (local only, not pushed, stacked on `feat/bl-019-patch-labels`) / BL-006 (#109)
- State: REVIEW
- Done: SPECS §19 data hand-off contract (repo folder setting, private profile export read-only, public `data/pool.config.json` format/write/read/difference warning, privacy checklist) and a §2.1 pointer; D-118 records the owner's three design choices (one repo-folder setting, first profile of `index.json`, warning-only on pool difference); SETUP.md "Desktop app data folders" section.
- Files touched: `docs/{SPECS,DECISIONS,SETUP,PROGRESS}.md`.
- Tests: docs-only; `pnpm format:check`.
- Blockers / next step: owner signed off SPECS §19 on 2026-11-17 (recorded in D-118); next BL-016a implements the pool storage + repo-file actions and BL-018 the badge loader. The `pool.config.json` zod schema is specified here but not yet written (BL-016a).
- Pitfalls: the program never runs git and never reads the SQLite DB; `profiles/` must never reach a public artifact (`scripts/check-public-paths.mjs`).

### Previous handoff (BL-019)

- Date: 2026-11-17
- Branch/PR: `feat/bl-019-patch-labels` (local only, not pushed, stacked on `feat/bl-021-champion-portraits`) / BL-019 (#84)
- State: REVIEW
- Done: D-117 appended verbatim to `docs/DECISIONS.md`. New pure `patch-labels.ts` (`16.N` -> `26.N`, a one-line table for future verified majors; full versions and anything else give no public name). `DataStatus.loaded` now carries the internal `patch` label (renamed from `patchPublic`); the header shows `Patch 26.22 · data 16.22`, `Patch 17.3 (data label; public name unknown)` or the unchanged `Patch —` / `No data loaded yet`. GOALS open item moved to Resolved; SPECS §12 sentence added.
- Files touched: `apps/desktop/ui/src/{patch-labels.ts,patch-labels.test.ts,data-status.ts,data-status.test.ts,strings.ts,components/Header.tsx}`, `docs/{DECISIONS,GOALS,SPECS,PROGRESS}.md`.
- Tests: `pnpm check`; `pnpm --filter @draftorb/desktop build:ui`.
- Blockers / next step: BL-019 UI is complete; the app still produces only `none` until real data arrives with BL-010b.
- Pitfalls: `patchLabels` accepts only `major.minor`; pass the export patch label, never a full Data Dragon version.

### Previous handoff (BL-021)

- Date: 2026-11-17
- Branch/PR: `feat/bl-021-champion-portraits` (local only, not pushed, stacked on `feat/bl-020-theme-toggle`) / BL-021 (#86)
- State: REVIEW
- Done: `ui/src/data/champion-icons.ts` (copied and adapted from `apps/web`: `resolveIconVersion`, `championIconUrl`, once-per-session `loadDDragonVersions`, `loadChampionIconVersion`, all degrading to null) and `ui/src/components/ChampionPortrait.tsx` (`<img alt>` with a switch to an initials fallback on `onError`, `championInitials`, sm/md/lg, dark-mode classes). `connect-src` in `csp` and `devCsp` now includes `https://ddragon.leagueoflegends.com`. Tests for version resolution, URL encoding, initials and both render paths.
- Files touched: `apps/desktop/ui/src/{data/champion-icons.ts,data/champion-icons.test.ts,components/ChampionPortrait.tsx,components/ChampionPortrait.test.ts}`, `apps/desktop/src-tauri/tauri.conf.json`, `docs/PROGRESS.md`.
- Tests: `pnpm check`; `pnpm --filter @draftorb/desktop build:ui`.
- Blockers / next step: not wired into any screen: no champion catalog exists in the desktop app until BL-010b, and no fake list was added. Recommendation cards, draft slots, pool editor and ban list (BL-016b/BL-022) use the component.
- Pitfalls: offline behavior is the `onError` fallback; icon caching relies on the webview HTTP cache (not verified). The `onError` fallback state sticks for the component instance (a reused instance with a new `iconUrl` would keep the fallback; key the component by URL when wiring lists).

### Previous handoff (BL-020)

- Date: 2026-11-17
- Branch/PR: `feat/bl-020-theme-toggle` (local only, not pushed, stacked on `feat/bl-010a-desktop-scaffold`) / BL-020 (#85)
- State: REVIEW
- Done: the app renders nothing until the stored settings are loaded, so a stored light choice on a dark OS no longer flashes dark (`system` still follows the OS live). `persistThemeChoice` (settings.ts) is the single path for saving a choice. New `theme-persistence.test.ts` (mocked IPC): fresh profile follows a dark/light OS, a stored choice wins over the OS, a saved choice reloads identically (restart). Every component already carries dark-mode classes (header, nav, role selector, settings screen, notice and badge); text inherits the themed body colors.
- Files touched: `apps/desktop/ui/src/{App.tsx,settings.ts,theme-persistence.test.ts}`, `docs/PROGRESS.md`.
- Tests: `pnpm check`; `pnpm --filter @draftorb/desktop build:ui`.
- Contrast (WCAG, rendered-DOM audit on Windows via headless Edge — every text element on Pick + Settings screens in both themes measured with computed styles; all >= 4.5:1, minimum 6.29 white-on-indigo-600, nothing adjusted):

| Theme | Pair                                            | Ratio |
| ----- | ----------------------------------------------- | ----- |
| light | body text slate-900 on slate-50                 | 17.06 |
| light | muted slate-600 on white (header)               | 7.58  |
| light | muted slate-600 on slate-50 (pick placeholder)  | 7.24  |
| light | badge amber-900 on amber-100                    | 8.15  |
| light | notice amber-900 on amber-50                    | 8.75  |
| light | selected white on indigo-600                    | 6.29  |
| dark  | body text slate-100 on slate-900                | 16.30 |
| dark  | muted slate-300 on slate-800 (header)           | 9.85  |
| dark  | muted slate-300 on slate-900 (pick placeholder) | 12.02 |
| dark  | badge amber-200 on amber-900/40 over slate-800  | 10.19 |
| dark  | notice amber-100 on amber-900/30 over slate-900 | 13.96 |
| dark  | selected white on indigo-600                    | 6.29  |

- Blockers / next step: verify on Windows 11 (real OS theme switch, first paint). Disabled controls use opacity-50 (exempt from contrast).
- Pitfalls: the window background is native until the page paints; a brief blank frame is expected.

### Previous handoff (BL-010a)

- Date: 2026-11-17
- Branch/PR: `feat/bl-010a-desktop-scaffold` (local only, not pushed) / BL-010a (#72), skeleton part
- State: REVIEW
- Done: `apps/desktop` is now the app skeleton: React 19 + Tailwind 3 frontend (`ui/src`), header with patch/data status placeholder, "Unvalidated model" label and theme toggle, navigation (Pick enabled, Setup/Game disabled, Settings), SUPPORT-only role selector driven by `roleAvailability`, D-107 theme plumbing, zod-validated settings stored by the program (`load_settings`/`save_settings` Rust commands, atomic write in the app config dir). Restrictive CSP in `tauri.conf.json`. `report_metrics`/`process_uptime_ms` kept for `scripts/bench.ts`. `@tauri-apps/api` recorded in D-116.
- Files touched: `apps/desktop/**`, `vitest.config.ts`, `pnpm-lock.yaml`, `docs/{SETUP,ARCHITECTURE,DECISIONS,PROGRESS}.md`.
- Tests: `pnpm check`; `cargo test` in `apps/desktop/src-tauri`.
- Blockers / next step: remaining for BL-010a: Windows 11 launch and threshold re-measure with the real app, data status and download/cache/stale notice (BL-010b, needs the BL-004 host and a `connect-src` CSP entry), BL-014 pick-screen behavior, Windows CI job (BL-003).
- Pitfalls: `gen:icon` now also writes `icons/icon.png` (non-Windows builds need it). The bench script is Windows-only (taskkill, PowerShell).

### Previous handoff

- Date: 2026-11-17
- Branch/PR: `chore/bl-008-ci-safety` (local only, not pushed) / BL-008 (#111)
- State: REVIEW
- Done: `scripts/check-secrets.mjs` gains a `PUUID-like identifier` needle (78 base64url chars with a letter and a digit, `+/=` excluded at the boundaries); the synthetic PUUID in `packages/etl/src/riot/client.test.ts` is split by concatenation. New `scripts/check-public-paths.mjs` (`profiles/` directories and SQLite files; git ls-files or `--dir`) and `scripts/check-pr-title.mjs` (`BL-<n>[a-z]` from `PR_TITLE`). New CI job `safety` (pull_request only, not Dependabot). Documented in WORKFLOW.md and TESTING.md.
- Files touched: `scripts/check-{secrets,public-paths,pr-title}.{mjs,test.ts}`, `packages/etl/src/riot/client.test.ts`, `.github/workflows/ci.yml`, `docs/{WORKFLOW,TESTING,PROGRESS}.md`.
- Tests: `pnpm check`; each script has fixture-violation tests.
- Blockers / next step: the `safety` job can only be proven green once pushed. BL-004 must run `check-public-paths.mjs --dir` on the public aggregates tree. Bug-fix PRs titled only with `B-xxx` fail the title check by design of the ticket criterion; raise with the owner.
- Pitfalls: do not wire `--dir` into `etl.yml`: the state tarball (private) intentionally contains `profiles/`.

### Previous handoff (BL-012)

- Date: 2026-11-17
- Branch/PR: `feat/bl-012-bans-engine` (local only, not pushed) / BL-012 (#75), schema + engine part
- State: REVIEW
- Done: `draftInputSchema.bans` (max 10, unique, banned-and-picked rejected with the champion id), `poolUnavailable` reason `banned`, `DRAFT_RESULT_SCHEMA_VERSION` 1 -> 2. Engine: `buildCandidateSet` excludes banned champions (picked wins over banned) and exposes `banned`; pool entries report `banned`; the unseen blind opponents exclude picked and banned champions. No scoring math or config change. SPECS §2/§4/§5/§7/§7.1 updated.
- Files touched: `packages/shared/src/schemas/{core,draft}.ts`, `packages/shared/test/{index,parity}.test.ts`, `packages/engine/src/{recommend,recommend-pool,recommend-test-utils}.ts`, `packages/engine/test/recommend-bans.test.ts`, `docs/{SPECS,PROGRESS}.md`.
- Tests: `pnpm check`; new `recommend-bans.test.ts` written red first.
- Blockers / next step: the UI part of BL-012 (manual bans input, UI test) remains for after BL-010a; legacy `apps/web` has no bans UI.
- Pitfalls: any consumer pinning `DraftResult.schemaVersion` to 1 must move to 2.

### Previous handoff (BL-005)

- Date: 2026-11-17
- Branch/PR: `chore/bl-005-delete-joint-model` (local only, not pushed) / BL-005 (#71)
- State: REVIEW
- Done: deleted the joint draft model per D-112 (gates D-092/D-092a failed, no consumer): `packages/engine/src/joint/` and its index re-export, `packages/etl/src/joint-fit.ts`, `commands/fit-model.ts` and its CLI registration, `packages/engine/test/joint.test.ts`. Fixed stale docs: ARCHITECTURE.md (status, `latest.json`, Electron -> Tauri D-115), DATA_MODEL.md (aggregates for all roles), GLOSSARY.md (`exportMinGames` default 10), PLAN_SUMMARY.md (shell language resolved by D-115), CONVENTIONS.md (theme D-107, storage D-101/D-114), proposed-etl-schedule.md (D-094 note).
- Files touched: `packages/engine/src/{index.ts,joint/}`, `packages/engine/test/joint.test.ts`, `packages/etl/src/{cli.ts,joint-fit.ts,commands/fit-model.ts}`, `docs/{ARCHITECTURE,DATA_MODEL,GLOSSARY,PLAN_SUMMARY,CONVENTIONS,proposed-etl-schedule,PROGRESS}.md`.
- Tests: `pnpm check`.
- Blockers / next step: owner review; branch is local only.
- Pitfalls: historical mentions of joint/`fit-model` remain on purpose in DECISIONS.md, AUDIT.md, PROGRESS_ARCHIVE.md, TICKETS.md, PROMPTS.md and docs/reports/.

### Previous handoff (BL-002)

- Date: 2026-11-16
- Branch/PR: `feat/bl-002-tauri-spike` / BL-002 PR (this PR)
- State: REVIEW
- Done: BL-002 Windows Tauri spike — new `apps/desktop/` (Tauri v2 shell + Vite/TS frontend running a real `recommend()` on the `full_draft_support` golden fixture), `scripts/bench.ts` benchmark, `scripts/gen-icon.ts` icon generator, report `docs/reports/bl-002-tauri-spike.md` (median cold start 362 ms external / 330 ms Rust-side after paint, engine call 0.089 ms avg, idle memory 349 MB — all inside the AUDIT §6 estimates; GO recommendation for D-115, owner confirmation lines left blank), dependency decision D-116, project board BL-001 moved to Done.
- Files touched: `apps/desktop/**`, `docs/{DECISIONS,PROGRESS,reports/bl-002-tauri-spike}.md`, `eslint.config.mjs`, `tsconfig.json`, `.gitignore`, `pnpm-lock.yaml`; project board.
- Tests: `pnpm check` green (1237 tests); benchmark numbers in the report.
- Blockers / next step: owner reviews the PR and fills the confirmation lines in the spike report (thresholds + GO/NO-GO for D-115); then BL-003 (#69) Windows CI job and BL-004 (#70) public aggregates.
- Pitfalls: plain `cargo build` produces a DEV-mode Tauri app (loads `devUrl`, ERR_CONNECTION_REFUSED without a dev server) — production binary needs `pnpm --filter @draftorb/desktop tauri build`; `tauri-build` requires `src-tauri/icons/icon.ico` on Windows even with `bundle.active: false`; Rust `target/` and `src-tauri/gen/` are gitignored; scripts are `.ts` run via `tsx` (not `.mjs`) to stay inside the TS project service.

## Session log (newest first)

### 2026-11-27 — Devin — BL-031a summoners + starter data path (issue #92)

- Done:
  - Migration `022_summoners_starters.sql`: `participants.summoner1_id/summoner2_id` (match-v5 `spell1Id`/`spell2Id`), new aggregate tables `summoner_ctx` (per champion/role/bucket/context/spell-pair, mirrors `rune_ctx`) and `starter_ctx` (per champion/role/bucket/context/bundle along exact-lane -> champion -> role -> global).
  - Ingestion persists spell ids (`participants.ts`, `matches-persist.ts`); new resumable `pnpm etl backfill-summoners [--limit=N] [--call-budget=N]` refetches match-v5 details to fill NULL spell columns on pre-migration rows.
  - Aggregators `aggregate-summoners.ts` (same D-021 back-off chain as runes) and `aggregate-starters.ts` (net `participant_starters` bundles, `starterBundleKey`), wired into `etl aggregate`.
  - Exports `roles/<ROLE>/summoners/<championId>.json` and `roles/<ROLE>/starters/<championId>.json` + `roles/<ROLE>/starters.json` (role/global fallback) for SUPPORT/TOP/JUNGLE; same `exportMinGames` + `evidenceMinDistinctPlayers` gates and raw-denominator pick shares as the rune export. `MANIFEST_SCHEMA_VERSION` 7 -> 8 with frozen `manifestSchemaV7`; desktop offline cache accepts v5/v6/v7 manifests.
  - Engine `recommendSummoners` (`packages/engine/src/summoners.ts`, mirrors `recommendRunes`: lane slots -> damage mix -> global shrinkage, D-102 fields, Master+ toggle) + `SummonerConfig`/`DEFAULT_SUMMONER_CONFIG` + `SUMMONER_RESULT_SCHEMA_VERSION`; shared zod schemas `schemas/summoners.ts`, `schemas/starters.ts`.
  - D-106 Top Teleport check on real match-v5 data (newest 400 matches on 16.23 + 120-match samples of 16.13/16.16/16.19/16.21): TOP Teleport share ~27–40% across patches (31.0% on 16.23), Flash+Ignite stays modal (~45–50%); all collected patches postdate the quest (public 26.1), no pre-quest baseline exists. Finding recorded as D-137 — no advice change, SPECS §8.3 added documenting the data path.
- Files touched: `packages/etl/{migrations/022_summoners_starters.sql,src/{participants,matches-persist,summoners-backfill,aggregate-summoners,aggregate-starters}.ts,src/commands/{aggregate,backfill-summoners}.ts,src/export/{index,summoners,starters,export.seed}.ts,src/cli.ts}`, `packages/shared/src/{index.ts,schemas/{core,manifest,summoners,starters}.ts}`, `packages/engine/src/{summoners,config,index}.ts` + `test/summoners.test.ts`, `apps/desktop/ui/src/data/export-data.ts`, fixtures in `apps/{web,desktop}` + `packages/shared/test`, `docs/{DATA_MODEL,SPECS,DECISIONS,PROGRESS}.md`.
- Tests: `pnpm check` green — typecheck, lint, prettier, 1774 vitest tests.
- State left: REVIEW — awaiting owner review / PR.
- Next step: after merge, run `pnpm etl migrate && pnpm etl backfill-summoners` on the real DB (resumable, `--call-budget` to bound), then `pnpm etl aggregate && pnpm etl export` to publish v8 files; BL-031b (#93) builds the UI on these exports.
- Pitfalls / notes for next AI: `participants` had NO summoner columns before migration 022 — the ticket premise was wrong; spell ids only exist in match-v5 detail payloads, so historical rows need the backfill (NULL pairs are skipped by aggregation). Code comments reference D-134 for the D-086 bundle acceptance, which lands in a parallel PR — if that PR renumbers, fix the references. `starter_ctx` uses COALESCE expression unique index because SQLite treats NULLs as distinct in PRIMARY KEYs. Teleport = spell id 12 (`_Jade` variant 712 unused in observed data); Smite = 11.

## Session log (newest first)

### 2026-11-16 — Devin — BL-002 Windows 11 Tauri spike + benchmark report

- Done:
  - Scaffolded `apps/desktop/`: `src-tauri/` minimal Tauri v2 app (two commands: `process_uptime_ms`, `report_metrics`), `ui/` Vite + vanilla TS frontend importing `@draftorb/engine` + `@draftorb/shared`, zod-validating `ui/src/fixture.json` (input+data of golden `full_draft_support`) and rendering top-10 `recommend()` output; `scripts/bench.ts` (5-run cold-start/engine-latency/idle-memory benchmark) and `scripts/gen-icon.ts` (PNG-in-ICO generator, tauri-build requirement).
  - Installed Rust toolchain (rustup 1.100.0, MSVC via VS 2022 Community already present); release exe ~9 MB, frontend bundle 128 kB JS / 37.6 kB gzip.
  - Measurements (median of 5): external cold start 362 ms, Rust-reported start→interactive 330 ms (paint-aware via double rAF), `recommend()` avg 0.089 ms (200 iters), idle memory 349 MB across 7 processes (draftorb.exe + WebView2 children).
  - Wrote `docs/reports/bl-002-tauri-spike.md` with methodology, proposed thresholds (cold start <1.5 s, recommend <5 ms, memory <450 MB on real data), GO recommendation for D-115, and blank owner-confirmation lines; added D-116 (Tauri/vite deps) to DECISIONS.md.
  - Fixed lint/typecheck integration: desktop scripts are `.ts` via `tsx`, `**/target/**` eslint-ignored, `apps/desktop` added to root tsconfig references.
- Files touched: `apps/desktop/**`, `docs/{DECISIONS,PROGRESS,reports/bl-002-tauri-spike}.md`, `eslint.config.mjs`, `tsconfig.json`, `.gitignore`, `pnpm-lock.yaml`; GitHub project board (BL-001 → Done).
- Tests: `pnpm check` green — typecheck, lint (0 errors), prettier, 1237 vitest tests.
- State left: REVIEW — awaiting owner review of the PR and the spike report confirmation lines.
- Next step: owner confirms thresholds/GO-NO-GO in the report; then BL-003 (#69) Windows CI job, BL-004 (#70) public aggregates release.
- Pitfalls / notes for next AI: `cargo build` alone = dev-mode app (ERR_CONNECTION_REFUSED); use `pnpm tauri build`. Re-run `bench.ts` with real `data/public/` exports once available — fixture is only 6 kB.

## Session log (newest first)

### 2026-11-15 — Devin — BL-001 decisions D-111..D-115 and AGENTS.md language/shell update

- Done:
  - Appended D-111 (shared aggregates public), D-112 (delete joint draft model code), D-113 (keep raw data and ETL timeline extraction), D-114 (public versioned champion pool file `data/pool.config.json`) and D-115 (TypeScript engine + Tauri shell) to `docs/DECISIONS.md`, each ACCEPTED (owner, 2026-11-15) with an Amends line where the decision map specified one; added the status-header notes ("amended by" / "code deleted by D-112") on D-001, D-079, D-092, D-092a, D-098, D-099, D-101 and D-109 without touching any decision body.
  - AGENTS.md: golden rule 2 now states the Windows desktop program is a Tauri shell around the TypeScript engine (D-115) pending the spike; golden rule 4 keeps every ETL/engine requirement and adds the Rust-toolchain exception scoped to the desktop shell only; repo layout `apps/desktop` line updated from Electron to Tauri.
  - GOALS.md platform line and open items updated (language D-115 pending spike, aggregates location D-111, pool versioning D-114 resolved; Riot policy and patch display still open); REVIEW_CHECKLIST.md Windows bullet now states the final D-115 rule.
  - Issues #67, #68, #69 renumbered after the owner confirmation comment on #67: language/shell decision D-110 -> D-115, range D-110..D-114 -> D-111..D-115; the AGENTS.md rule-4 amendment text moved from the D-110 bullet to the D-115 bullet in #67.
- Files touched: `docs/{DECISIONS,GOALS,REVIEW_CHECKLIST,PROGRESS}.md`, `AGENTS.md`; GitHub issues #67, #68, #69.
- Tests: docs-only change; `pnpm check` run before merge.
- State left: REVIEW — awaiting owner review.
- Next step: owner merges the PR; then BL-002 (#68) Windows Tauri spike and the aggregates-publishing ticket (D-111 host).
- Pitfalls / notes for next AI: D-110 is the ETL snapshot-integrity decision (PR #116, B-070); the language decision is D-115 — older entries saying "BL-001 writes D-110..D-114" are outdated, the real range is D-111..D-115. D-114 records the owner quote "Yes, we can version the pool" (translated from French); D-115 records "Performance only, but I can still change it later." (translated from French)

### 2026-11-15 — Devin — Backlog ticket prefix `B-` → `BL-`

- Done: renamed the backlog ticket prefix from `B-xxx` to `BL-xxx` to disambiguate from bug IDs (`B-xxx` in `docs/BUGS.md`). Retitled all 48 backlog issues (#67–#114) and rewrote their bodies (`Ticket ID:`, `#nn (B-xxx)` refs, `B-xxx`/`B-id` generics); verified no bug references were touched (issue #8 keeps its bug refs). Updated `.github/ISSUE_TEMPLATE/ticket.yml`, `.github/pull_request_template.md`, `docs/PROGRESS.md`, `docs/REVIEW_CHECKLIST.md`; added the `B-`/`BL-` namespace note to `docs/BUGS.md`. Historical docs (`TICKETS.md`, `PROGRESS_ARCHIVE.md`, bug entries) keep `B-xxx` = bugs.
- Files touched: `.github/ISSUE_TEMPLATE/ticket.yml`, `.github/pull_request_template.md`, `docs/{BUGS,PROGRESS,REVIEW_CHECKLIST}.md`; GitHub issues #67–#114.
- Tests: docs-only; `pnpm check` before merge.
- State left: REVIEW.
- Pitfalls / notes for next AI: backlog ticket IDs are `BL-xxx` (GitHub issues), bug IDs are `B-xxx` (`docs/BUGS.md`). New tickets must use `BL-` in the title and `Ticket ID:` field.

### 2026-11-15 — Devin — GitHub issue/project tracking alignment

- Done:
  - Restored `docs/TICKETS.md`, `docs/PROMPTS.md`, `docs/PROGRESS.md` and `docs/PROGRESS_ARCHIVE.md` (deleted by the PR #66 merge) with OBSOLETE banners on TICKETS/PROMPTS pointing to GitHub issues; `docs/BACKLOG.md` stays deleted.
  - Added the "Tickets" section to `AGENTS.md` (read the issue first; acceptance criteria are the contract; decisions go to DECISIONS.md as PROPOSED).
  - Added `.github/ISSUE_TEMPLATE/ticket.yml`, updated `.github/pull_request_template.md` (`Closes #___`, ticked acceptance criteria with evidence) and `docs/REVIEW_CHECKLIST.md` (exact PROPOSED list, Closes #n, D-023 backtest citations, Riot-policy GO gate, reviewer file list).
  - GitHub side: created missing plan issues, set project fields (Status, Milestone, Size, Owner decision needed), edited BL-005/BL-014/BL-023/BL-018/BL-013a/BL-043a/BL-044a/BL-044b/BL-043b per owner instructions; conformity and migration-loss reports are in the PR description.
- Files touched: `AGENTS.md`, `.github/ISSUE_TEMPLATE/ticket.yml`, `.github/pull_request_template.md`, `docs/{REVIEW_CHECKLIST,PROGRESS,TICKETS,PROMPTS,PROGRESS_ARCHIVE}.md`.
- Tests: docs-only change; `pnpm check` run before merge.
- State left: REVIEW — awaiting owner review.
- Next step: owner merges the PR, then BL-001 (#67) writes D-110..D-114.
- Pitfalls / notes for next AI: GitHub issues are the ticket tracker; `docs/BACKLOG.md` is gone — issue bodies that still reference it are listed as non-conforming in the PR description. Do not implement D-110..D-114 before BL-001 records them.

### 2026-11-15 — Devin — BL-000 backlog and review process

- Done:
  - Added `docs/BACKLOG.md` as the authoritative rework backlog with BL-000 marked DONE and explicit `Status` fields for every ticket/sub-ticket.
  - Moved the owner-approved D-114 pool-versioning text into BL-001 so BL-001 writes D-110..D-114 without a numbering gap; removed the premature D-114 entry from `docs/DECISIONS.md`.
  - Reverted the premature AGENTS.md rule-4/Rust amendment; BL-001 now owns that edit when D-110 is written.
  - Updated live docs (`AGENTS.md`, `README.md`, `docs/WORKFLOW.md`, `docs/SETUP.md`, `docs/REVIEW_CHECKLIST.md`, `docs/AUDIT.md`) to point to `docs/BACKLOG.md`; marked `docs/TICKETS.md` and `docs/PROMPTS.md` OBSOLETE with deletion deferred.
  - Archived the previous PROGRESS.md content into `docs/PROGRESS_ARCHIVE.md` and restarted this file as the live handoff log.
  - Tightened BL-005's deletion grep and BL-014's D-023 validation-gate acceptance criteria.
- Files touched: `AGENTS.md`, `README.md`, `docs/{AUDIT,BACKLOG,DECISIONS,PROGRESS,PROGRESS_ARCHIVE,PROMPTS,REVIEW_CHECKLIST,SETUP,TICKETS,WORKFLOW}.md`.
- Tests: docs-only change; `pnpm check` green (111 files / 1237 tests; lint 0 errors, 120 pre-existing warnings; Prettier clean).
- State left: REVIEW — awaiting owner review of PR #66.
- Next step: owner merges PR #66, then BL-001 writes D-110..D-114.
- Pitfalls / notes for next AI: `docs/BACKLOG.md` is authoritative for ticket status; GitHub issues are snapshots and any project board is a view only. Do not implement D-110..D-114 before BL-001 records them.
