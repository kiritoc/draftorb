# DECISIONS (ADR log)

Status: PROPOSED (made by AI, awaiting owner) / ACCEPTED / SUPERSEDED. Newest at bottom.

> Ticket IDs (`T-xxx`) refer to the retired Stage-1 backlog (`docs/TICKETS.md`, deleted 2026-11-15); full ticket text: history: see git log (`git log --follow -- docs/TICKETS.md`). Current scope: `docs/GOALS.md`; task tracking: GitHub issues/project.

### D-001 — TypeScript everywhere — ACCEPTED, amended by D-098, amended by D-115

Single language for ETL, engine, web, desktop, vision (opencv.js/tesseract.js/onnxruntime). Best fit for vibe coding and Windows setup (Node only). Java rejected despite owner expertise (would need 2 languages).

### D-002 — Static site + precomputed JSON, no backend — ACCEPTED, amended by D-099

Free hosting, no maintenance. Engine runs client-side.

Update (2026-11-07, D-079): there is no hosting any more (local only). The no-backend, static JSON design stands.

### D-003 — SQLite for ETL — ACCEPTED

No server to install. `better-sqlite3`.

### D-004 — Two rank logics — ACCEPTED

Draft probabilities from games near user's rank; runes/items from user's rank and above (experts), with experience filters. See SPECS §3.

### D-005 — Phase 1 scope = Support/Diamond/one region — SUPERSEDED by D-097

### D-006 — No paid services, no runtime LLM — ACCEPTED

Scoring is deterministic stats + manual tags.

### D-007 — Auto-detection order: LCU/Live Client API, then vision — ACCEPTED

Vision is a fallback. Policy check required before shipping.

### D-008 — Rank at collection time approximates rank at game time — ACCEPTED

Documented limitation. Owner decision 2026-10-29.

### D-009 — English only in the repo — ACCEPTED, amended by D-159

Code, docs, commits, tickets, bugs, logs and UI text are English. Chat language with AI assistants is free; anything written to files is English.

### D-010 — Dependencies for T-001 scaffold — ACCEPTED

All MIT-licensed, free, widely used:

- **typescript** 5.x — TypeScript compiler (devDep)
- **vitest** 3.x — Test runner, fast, Vite-native (devDep)
- **eslint** 9.x — Linter, flat config (devDep)
- **@eslint/js** + **typescript-eslint** — ESLint TypeScript support (devDep)
- **prettier** 3.x — Code formatter (devDep)
- **react** 19.x + **react-dom** 19.x — UI framework (web dep)
- **vite** 6.x + **@vitejs/plugin-react** — Build tool (web devDep)
- **tailwindcss** 3.x + **postcss** + **autoprefixer** — Styling (web devDep)

### D-011 — Contract parity before ticket closure — ACCEPTED

Context: `T-002` was marked DONE even though the shared package did not implement all schemas required by `docs/DATA_MODEL.md` and the downstream ETL ticket `T-003`.

Decision: Every shared-data ticket must include an explicit parity check against the canonical data contract before status is marked `DONE` or `REVIEW`. The acceptance criteria must list the exact schemas and payload shapes covered, and tests must fail if a required data model is absent.

Alternatives considered:

- Close on green unit tests only: rejected because it allows false positives when the shared contract is incomplete.
- Require only a code diff review: rejected because it is too easy to miss missing exported schemas and downstream breakage.

Consequences:

- Future tickets will be blocked until the schemas, exported types, and validation tests align with `DATA_MODEL.md` and any linked ETL/export requirements.
- This adds a mandatory governance gate and reduces the risk of semantic validation gaps in the next ticket.

Owner decision 2026-10-29.

### D-012 — zod dependency for shared validation schemas — ACCEPTED

- Context: Ticket T-002 requires runtime validation schemas and TypeScript types for draft inputs, recommendations, game state, Data Dragon static data, and exported JSON formats.
- Decision: Use `zod` (^4.x / 4.6.7, MIT) as the single validation dependency in `@draftorb/shared`.
- Alternatives: Joi, Yup, TypeBox, Valibot. Zod is standard in TypeScript/React monorepos, tree-shakeable, zero-runtime-dependencies beyond itself, and infers static TypeScript types without duplication.
- Consequences: Shared package depends on `zod`. Engine and web can safely import schemas without bundling extra runtime dependencies.

### D-013 — tsx dependency for ETL TypeScript CLI execution — ACCEPTED

- Context: Ticket T-003 and Epic E1 implement CLI commands (`pnpm etl static`, `migrate`, etc.) in TypeScript. Scripts must run seamlessly across Windows, macOS, and Linux without requiring a pre-build step in dev workflows.
- Decision: Add `tsx` (devDependency in root, MIT license, free) to execute TypeScript CLI files directly via Node.
- Alternatives: `ts-node` (slower, complex ESM loader issues), native `--experimental-strip-types` (requires Node 22.6+, not backwards compatible with the Node 22 minimum baseline), pre-compiling with `tsc` before every command (slow DX, extra build friction for CLI commands).
- Consequences: `pnpm etl <command>` invokes `tsx packages/etl/src/cli.ts <command>` seamlessly on all platforms.

### D-014 — @types/node devDependency for Node.js API typing — ACCEPTED

- Context: `packages/etl` implements Node.js scripts using `node:fs/promises`, `node:path`, `node:os`, `process`, and `fetch`. TypeScript compiler requires Node type definitions to type-check Node-specific packages.
- Decision: Add `@types/node` (^22.x, MIT license, free) as a root devDependency and enable `"types": ["node"]` in `packages/etl/tsconfig.json`. The `@types/node` major version is aligned to the minimum supported Node version (22).
- Alternatives: Ambient `declare` statements or relying on `DOM` lib (pollutes non-browser code with DOM types).
- Consequences: Strict typing for Node.js APIs in the ETL package. Correction 2026-10-26: `packages/engine` and `packages/shared` did not set `"types": []`, so TypeScript still loaded the root `@types/node` for them and Node globals type-checked there; engine purity was enforced only by review until B-017. Since B-017, the engine and shared tsconfigs set `"types": []` and ESLint blocks Node imports and globals in the engine.

### D-015 — In-house rate limiter and Riot client without external runtime libraries — ACCEPTED

- Context: Ticket T-010 requires a Riot API client honoring dual-window rate limits (`X-App-Rate-Limit` and `X-Method-Rate-Limit`), `Retry-After` backoff on 429, exponential backoff on 5xx, and aborting with "key expired?" on 401/403.
- Decision: Implement `RiotRateLimiter` and `RiotClient` in TypeScript using native `fetch` and zero additional runtime dependencies. Support dependency-injected `sleepFn` and `nowFn` for sub-second deterministic unit tests.
- Alternatives: Third-party rate limiters (e.g. `bottleneck`, `limiter`). Rejected to keep runtime dependencies zero, avoid bundle bloat or ESM quirks, and enable exact compatibility with Riot's multi-window header specification (`X-App-Rate-Limit: 20:1,100:120`).
- Consequences: Fully typed, zero-overhead, 100% testable client with deterministic virtual-clock tests and native zod response validation.

### D-016 — Persisted player rank_score formula — ACCEPTED

- Context: Player discovery stores a numeric `rank_score`, while the weighting logic in SPECS §3 uses broad rank buckets.
- Decision: Persist `rank_score` as the tier base plus division bonus. Tier bases are IRON=0, BRONZE=1, SILVER=2, GOLD=3, PLATINUM=4, EMERALD=5, DIAMOND=6, MASTER=7, GRANDMASTER=8, CHALLENGER=9. For non-apex tiers, division bonuses are IV=0, III=0.25, II=0.50, I=0.75. MASTER, GRANDMASTER, and CHALLENGER have no division bonus. Do not include LP in `rank_score`; retain the raw `tier`, `division`, and `lp` fields and compare them separately when exact rank ordering is needed (tier first, then division for non-apex tiers, then LP; apex tiers use tier then LP).
- Alternatives: Include LP in a single numeric score using a fixed cap; rejected because any cap saturates for high-LP apex players and rounded scores can collapse distinct LP values. A single unbounded LP score would also blur the boundaries between rank tiers.
- Consequences: `rank_score` is a stable tier/division value suitable for coarse aggregation, not a unique rank or within-division ordering. Exact ordering remains lossless in the stored rank fields. This score is distinct from the coarser rank buckets used by SPECS §3.

### D-017 — Rejected matches recorded in `match_rejects`; patch filter is a window lower bound — ACCEPTED

- Context: T-013 ingests ranked solo matches per player. The same match appears for up to 10 players, and refetching a match already rejected (wrong queue, too short, off-patch, invalid payload) wastes API budget. Recommendations weight older patches with recency decay (SPECS §3, `decay^(currentPatchIndex - gamePatchIndex)`), so keeping only the current patch would discard data the weighting is designed to use.
- Decision: New table `match_rejects(match_id PK, reason, patch, checked_at)` where `reason` is `queue|short|patch|invalid`. Any match already in `match_rejects` counts as `filtered` without a Riot call. The patch filter is a lower bound: `--since-patch=X` keeps matches whose patch is >= X (numeric compare on major.minor, so 16.10 > 16.9); when omitted every patch is kept. A `patch` reject stores the match's actual patch and is deleted and re-evaluated as soon as a run's window includes it (`--since-patch` lowered to that patch or below, or omitted). `queue`, `short`, and `invalid` rejects are permanent until `--reset`.
- Alternatives: (a) drop filtered ids silently — rejected, duplicates work across players; (b) store rejected ids inside the per-player cursor JSON — rejected, dedupe must be global; (c) exact `--patch` match — rejected, discards the older patches that recency decay is meant to down-weight and forces a full re-ingestion every patch; (d) re-evaluate every reject on any filter change — rejected for `queue`/`short`/`invalid` since those properties cannot change.
- Consequences: one extra table (migration `002_match_rejects`); recency is handled at aggregation time, not ingestion; the database grows with the window (pruning old patches is a separate concern).

Update (T-019.b, D-043): the numeric `major.minor` compare for the `--since-patch` window and `patch`-reject re-evaluation is SUPERSEDED — both now compare `patch_index` from the `patches` table. The rest of this decision (reject table, window lower bound, permanence of `queue`/`short`/`invalid`) stands.

Owner decision 2026-10-29.

### D-018 — Incremental match listing via `startTime` on done cursors — ACCEPTED

- Context: T-013 must resume after kill/restart and also pick up new games on later runs. RIOT_API.md fixes ranked solo = queue 420 but says nothing about re-running ingestion.
- Decision: Per-player cursor in `ingest_state` (`match-ingest:<platform>:<puuid>`) holds `{ status, snapshot, processed, lastGameCreation, sincePatch, stored, duplicates, filtered, invalid, updatedAt }`. `partial` cursors re-scan their stored snapshot (completed players are not re-listed). `done` cursors call `match-v5` with `startTime = lastGameCreation` (the max `gameCreation` of stored matches), so a later run only lists new games — unless the run's window is wider than the cursor's (`--since-patch` lowered or removed), in which case the player relists in full so older patch-rejected games are re-evaluated. `--reset` deletes the platform's cursors and all `match_rejects`, making changed filters (`--queue`, `--min-duration`) effective again. `--limit` selects pending (no/partial cursor) players before done players so repeated batches walk the whole population. Note `startTime` includes games already seen, so `matches`/rejects dedupe stays load-bearing.
- Alternatives: (a) always re-list the full history — rejected, wasteful and slow; (b) store the last-seen match id and page until it — rejected, paging backwards through thousands of ids costs more than a `startTime` filter.
- Consequences: a relisted game that is already stored with its 10 participants, or already in `match_rejects`, is skipped before any `getMatch` call (corrected 2026-10-26 to match the code; this line previously said repeats cost one extra `getMatch` call); `lastGameCreation` only advances on stored matches so filtered games never shrink the window.

Owner decision 2026-10-29.

### D-019 — `matches.avg_rank_score` = mean `rank_score` of known participants, plus `rank_known_count` — ACCEPTED

- Context: `matches.avg_rank_score` exists in DATA_MODEL.md but its computation is unspecified. Every rank weight in SPECS §3 depends on the game's rank, so the reliability of that estimate must be visible. At ingestion time only discovered players have a `rank_score`; the player whose match triggered ingestion is always known.
- Decision: `avg_rank_score` is the mean of known participant `players.rank_score` values, including the seed player's rank. If no other participants are known, it falls back to the seed player's `rank_score`. `matches.rank_known_count` stores the number of known ranks including the seed, so its minimum is 1; a value of 1 means only the seed's rank is known. T-014 enriches the ranks of the four bot-lane participants (league-v4 by puuid, cached in `players`) and recomputes both columns.
- Alternatives: (a) seed player's score only — rejected, ignores other known participants; (b) leave NULL — rejected, downstream buckets need a number; (c) fetch all 10 ranks during T-013 — rejected, ~10x API cost per match; T-014 does a targeted, cached version.
- Consequences: approximate by construction (documented approximation like D-008). Since only discovered Emerald+ players count as known, `avg_rank_score` is biased upward; T-014's bot-lane rank enrichment mitigates this. Aggregation can down-weight games with `rank_known_count = 1` using `unknownRankFactor`.

### D-020 — Role-relative influence matrix by game phase — ACCEPTED

- Context: Not every other player matters equally, and the ranking depends on the user's own role and on the phase of the game. For a support the bot lane (ally ADC, enemy support, enemy ADC) decides most of the laning phase, then the junglers, then mid, then top; for a top laner it is the reverse; a jungler cares first about the enemy jungler, then about the lanes it can play around. SPECS §5 only had one hard-coded support row (`roleWeightAlly`/`roleWeightEnemy`), and items/runes had no notion of who matters.
- Decision: One config table `influence[myRole][side][otherRole][phase]` in `engine/config.ts`, used by draft scoring (§5), rune contexts (§8.1) and item contexts (§8.2). `side` is `ally|enemy`. Phases: `draft` (champion pick), `lane` (runes, starting items slot k = 0, and completed item k = 1 only if purchase time < `laneEndSeconds`, default 840 s), `mid` (everything else). This one rule is used everywhere items are classified (§8.2, D-022). The `draft` and `lane` rows share the default values of the SPECS §5 table (all five roles defined, Phase 1 uses only `SUPPORT`) and may diverge later. Validation rules (T-020): every cell is defined and in [0, 1], the enemy same-role cell (direct lane opponent) is the row maximum, the config is validated by zod and a unit test fails on an incomplete row. In the `mid` phase, for every role, enemy weights become `lambda * lane + (1 - lambda) * threatShare(e) * enemiesKnown` (`threatShare` from §8.2 step 2, `lambda` = 0.3) so the fed enemy matters most whatever their lane; ally weights stay at the `lane` row. Default values are priors only: each role x phase is calibrated separately by the backtest (D-023), which measures each slot's real contribution, and any change to the table must pass that gate.
- Alternatives: (a) keep one support-only weight row — rejected, wrong as soon as the phase or the role changes and blocks later roles; (b) equal weights for every slot — rejected, dilutes the lane matchup that drives most of the outcome; (c) learn the weights only from data — rejected as a start, too noisy at Phase 1 data volumes; the priors plus backtest calibration give a safe path.
- Consequences: one config object instead of two weight rows; the role-confidence factor of §4 still multiplies every slot weight; adding a role later means filling its row, not changing code. If rejected: SPECS §5's influence table and the §8 context slots revert to the previous support-only weights (`roleWeightAlly`/`roleWeightEnemy`), and T-020 drops the matrix.

Owner decision 2026-10-29.

### D-021 — Context win rates: layered back-off with shrinkage in log-odds space — ACCEPTED, amended by D-102

- Context: The goal is "what do other players pick/build in this situation, and does it win", counting games that match the current situation exactly more than games that only match partly. SPECS §5 added independent pair deltas in percentage points: exact bot-lane matchups never got extra weight, effects could double-count, and sums could leave [0, 100] %.
- Decision: Every win-rate estimate is a chain of layers from general to exact; each layer is shrunk toward the prediction of the layer below it: `p_L = (wins_L + k_L * q_{L-1}) / (n_L + k_L)`, where `q_{L-1}` is the previous layer's prediction (not the global baseline). Exact contexts therefore dominate when they have enough games and fall back smoothly when they do not. Effects combine on the log-odds scale: `term = logit(p_L) - logit(q_{L-1})`, scaled by the D-020 influence weight and the §4 role confidence. Pair terms are summed and correlated (several describe the same matchups), so a global scale `s` (default 1.0, fit on the validation window by T-027.a) multiplies their sum; only the lane layers chain toward the running prediction `q = sigmoid(x)`. The result is converted back with the logistic function, so no score can leave [0, 1]. Layers per `myRole` (config `laneGroup(myRole)`): champion baseline -> pair terms for every known slot (weighted by `influence[myRole][*][*][draft]`) -> `lane_vs` (enemy lane-group champions) -> `lane_full` (with the ally lane partners); a layer is skipped when one of its champions is unknown. For a support the lane group is the bot lane: `lane_vs` = `(c, enemySupport, enemyAdc)`, `lane_full` = `(c, allyAdc, enemySupport, enemyAdc)`; for a top laner the lane group has no ally partner, so `lane_full` is skipped and only `lane_vs` (c vs enemy top) fires — a layer never duplicates the one below it. Counts are rank- and recency-weighted (§3); thresholds use the effective sample size `n_eff = (sum w)^2 / sum w^2`, so a handful of heavily weighted games cannot pass `minGames`. Before shrinkage, weighted counts are converted to equivalent counts (`games_e = n_eff`, `wins_e = wins_w * n_eff / games_w`) so the prior strength `k` is in raw-game units. Below `minGames` a layer contributes nothing and the reason is flagged `lowData` (golden rule 8).
- Alternatives: (a) additive percentage-point deltas (old §5) — rejected, double counts and can exceed 100 %; (b) exact-context win rate only — rejected, almost always too few games; (c) similarity-kernel weighting over raw games at runtime — rejected, needs raw games in the browser (D-002, 5 MB budget); (d) a trained model (logistic regression / GBM) — deferred, harder to explain in the UI; can be compared later through D-023.
- Consequences: two role-generic aggregated tables (`lane_vs`, `lane_full`) plus a `games_w2` column (sum of squared weights) in every aggregated table; exports keep only rows with `n_eff >= exportMinGames` to respect the size budget; reasons gain a `lane` type for the lane-group terms. Known limitation: draft baselines and pairs have no expert filter (D-004), so one-trick players can inflate some picks; T-027.a includes an optional ablation that down-weights games by `champion_games`. If rejected: SPECS §5 reverts to additive pair deltas, and `lane_vs`/`lane_full`, `games_w2` and the lane work in T-016/T-017 are dropped.

Owner decision 2026-10-29.

### D-022 — Runes and items compared like for like; definition of experts — ACCEPTED, amended by D-102

- Context: Raw item win rates are biased: late items only appear in long games and players who are ahead can afford more, so "item X has 58 % win rate" mostly measures game state. SPECS §3 also asks for players with `championGames >= 30`, but champion-mastery-v4 returns points, not games.
- Decision: An item is only compared with other items bought in the same situation: same champion, same item slot `k` (0 = starting items, k >= 1 = k-th completed item), same purchase time bucket (5 min), same state bucket at purchase (`ahead|even|behind` from the team gold difference in the timeline, §8.2 thresholds), same enemy profile bucket (threat-weighted damage mix: `AD|AP|mixed`); for the `lane` phase (k = 0 always; k = 1 only when bought before `laneEndSeconds`, D-020) the context also contains the lane-context slots (top `contextSlots` by lane-phase influence). The score is the shrunk win rate of the item versus the average of all items bought in that same context, with the D-021 back-off chain dropping context dimensions in this order: lane champions -> enemy profile -> state -> time bucket -> (champion, k). Runes use the same chain with context = lane champions -> enemy damage mix -> champion. The `contextSlots` selection ranks slots by descending lane-phase influence (ties by side, ally before enemy, then role order TOP, JUNGLE, MID, ADC, SUPPORT); back-off drops them in the reverse order, least influential first, so the strongest matchup signal survives longest. Experts: a participant counts as an expert on a champion when they have `>= minChampGames` (default 30, config) games on that champion in our own `participants` data within the patch window. The champion-mastery-v4 fallback (`championPoints >= minMasteryPoints`, default 50 000, config) applies only to participants of the role the recommendation is built from (the user's role): mastery is fetched once per (puuid, champion) pair via the by-champion endpoint (`champion-mastery-v4 .../by-puuid/{puuid}/by-champion/{id}`) and cached in `participants.mastery_points` for that champion's rows only — mastery is champion-specific, so a player's points on one champion never bleed into another. Mastery points span all queues and years, so the fallback is an approximation like D-008. `is_expert` is derived: ... (line truncated to 2000 chars)
- Alternatives: (a) raw per-item win rate — rejected, state and survival bias; (b) only pick rate ("what others build") — rejected, ignores outcome; (c) mastery points only — rejected, points also accumulate in other queues and over years.
- Consequences: at most one champion-mastery-v4 call per (puuid, champion) pair, and only for participants of the recommended role (bounded API cost); `participants` gains `mastery_points` and `is_expert` (migration 004, T-011.b); a second pass in T-014 fills `champion_games` and `mastery_points` (`is_expert` is derived at aggregation). Timeline ingestion (T-051) must record, per purchase, its completed-item index, game time and team gold difference; results are observational ("players who bought X here won Y %"), never presented as causal, and always shown with sample size and pick share. If rejected: SPECS §8.2 keeps only rule-based item scoring and T-011.b's item/expert columns and T-051/T-056's like-for-like work are dropped.

Owner decision 2026-10-29.

### D-023 — Offline backtest gates every weight and parameter — ACCEPTED, amended by D-097, amended by D-161

- Context: Influence weights, shrinkage strengths, the rank kernel and the recency decay are all guesses until checked against real outcomes. A tool that ranks champions by win rate must prove its numbers predict wins on games it has not seen.
- Decision: New ETL command `pnpm etl backtest`, split into T-027.a (draft predictions) and T-027.b (rune/item context calibration), role-parametrized (`myRole`, reports per `myRole` and per phase; Phase 1 runs only `SUPPORT`). A frozen test holdout (default: the latest patch in the window, or the last 20 % by `created_at`) is never used for training or tuning; tuning uses a rolling temporal validation window inside the training period. Evaluation: `userRank` = each holdout game's own rank bucket (a fixed-Diamond run is also reported) and `currentPatchIndex` = the patch right before the holdout; the engine predicts each holdout player's win with (a) the full draft and (b) masked drafts (blind pick, enemy lane group only, random partial). Metrics: log-loss, Brier score, calibration error over 10 bins, layer coverage (share of holdout drafts where each D-021 layer fires) and per-layer/per-slot ablation, against 0.5 and champion-baseline-only. Gate: an `engine/config.ts` parameter change is accepted only if a paired bootstrap (config `bootstrapResamples`, default 1000) with resampling unit `bootstrapUnit` (`match` default, `player` option — the same player appears in many matches, so match-level resampling can understate variance; the report includes both) shows no significant regression in holdout log-loss beyond `logLossTolerance` (config) AND the model stays significantly better than baseline-only. For runes/items the backtest checks calibration of the shrunk context win rates on holdout purchases (T-027.b). Reports go to `data/reports/backtest-<myRole>-<phase>-<timestamp>.json` (gitignored) and are linked in the PR.
- Alternatives: (a) tune by intuition — rejected, unverifiable; (b) random train/test split — rejected, leaks future patches into training and overstates accuracy; (c) a single log-loss threshold — rejected, ignores match-level correlation and gives no significance.
- Consequences: engine functions stay pure so the same code runs in the web app and in the backtest; parameter PRs need a backtest report; the harness is role-parametrized and its acceptance includes a toy dataset with a planted effect detected for at least TOP and SUPPORT. The frozen holdout is reused across parameter PRs (comparability) and refreshed when the latest patch changes; a gate result is only valid for the holdout it was run on. Release gate: the web app shows an "unvalidated model" banner unless a report explicitly records `validationStatus: "validated"` and beats the training-only baseline. T-027.a currently reports `validationStatus: "unvalidated"`; the paired-bootstrap gate and remaining validation metrics are not implemented. If rejected: SPECS §5 keeps only intuitive priors and T-027.a/T-027.b are dropped.

Owner decision 2026-10-29.

### D-024 — Champion pool: personal pool list plus an always-visible, paginated overall list — ACCEPTED, amended by D-101

- Context: Owner request. A player knows a few champions well. The tool should (1) show the best picks among _those_ champions for the current draft and (2) always show the best picks overall, so the player can also learn a new champion. SPECS §2 only had an optional `pool` "filter" and T-033 a vague "second list"; a hard filter would hide the "learn something new" case, and it was undefined whether the pool changes scores or widens the candidate set.
- Decision:
  1. **Pool.** A per-role list of champion ids owned by the user and stored only in the browser (`localStorage` key `draftorb.pool.v1`, versioned envelope `{ version: 1, pools: { <ROLE>: ChampionId[] } }`, zod-validated; no server, no account — D-002/D-006). Phase 1 UI exposes only SUPPORT; storage and schema are role-keyed. Max `poolMaxSize` per role (UI config, default 40). Blocked, full or corrupted storage never crashes the app: fall back to an empty in-memory pool and tell the user. On load, ids missing from the current `champions.json` are dropped with a notice. The pool can be exported/imported as validated JSON text to back it up or move devices.
  2. **The pool never changes scores.** `score(c)` and its reasons are identical with or without a pool. It is not a score boost and not a hard filter that hides overall picks. Known limitation: population win rates describe an average player, so a champion the user plays well may do better than shown; this is not modeled.
  3. **Engine contract.** `DraftInput.pool?` (the pool of `userRole`) stays optional. `DraftResult.recommendations` is always the complete overall ranking of every scored candidate (the engine never truncates it) with global `rank`. When `pool` is non-empty, `DraftResult` also carries `poolRecommendations` (scored pool champions in overall order; each keeps its global `rank` and gets `poolRank`, its rank inside the pool) and `poolUnavailable: { championId, reason: 'insufficientData' | 'unknownChampion' | 'picked' }[]` (the sample sizes stay in `insufficientData`, a single source; `picked` = already on the board, added in T-023, SPECS §7). Candidate set = champions with `roleProb[c][myRole] >= roleProbThreshold` (config, default 0.05) plus every pool champion; a pool champion below the threshold is scored if it passes the baseline gate and carries the warning `offRole`.
  4. **UI.** The recommendations screen always shows a "Best overall" list, even with an empty pool. When the pool is non-empty a "From your pool" list is shown above it; with an empty pool a one-line call to action replaces it. The overall list also contains pool champions, tagged "In your pool", with a UI-only toggle "Hide my pool" (default off) for learning mode; ranks stay global. Each list is paginated independently and client-side: the first `recommendationPageSize` items (default 5), then a "Show N more" button reveals the next N (N = page size) until the list is exhausted, with a "Showing X of Y" label; the button disappears when nothing remains. Visible counts reset when the draft input changes (and the pool list when the pool changes). Pool champions without enough data are listed after the ranked ones with the reason ("not enough data (n_eff 12)"), never silently hidden.
- Alternatives: (a) pool as a hard filter (old SPECS §2) — rejected, no "learn a new champion" list; (b) boost pool champions' scores — rejected, mixes preference with win probability and breaks D-023 validation and explanations; (c) one merged list with badges — rejected, pool picks get buried under the overall ranking; (d) accounts or cloud sync — rejected (D-002, D-006, golden rule 1); (e) derive the pool from match history or mastery — deferred, needs the user's puuid and extra Riot calls; (f) infinite scroll — rejected, an explicit "Show more" keeps keyboard/screen-reader use and tests simple.
- Consequences: the engine output stays complete (about 170 entries, inside the 50 ms budget) and deterministic. T-002.b adds `poolRank`, `poolRecommendations`, `poolUnavailable` and the pool storage schema; T-023 implements the contract and its tests prove that the pool never changes scores; T-032 delivers the overall list with pagination; T-033 delivers pool storage, editor, import/export and the pool list. If rejected: SPECS §2/§2.1/§5/§7/§7.1 and tickets T-002.b/T-023/T-026/T-032/T-033 revert to the single filtered-list wording. Owner confirmed the defaults: page size 5, `poolMaxSize` 40 per role, and the overall list includes pool champions by default ("In your pool" badge, "Hide my pool" toggle off). Clarification (review of PR #6): "never changes order" does not mean `recommendations` is identical with vs without a pool. Point 3 widens the candidate set, so overall `rank` may shift when pool-only champions are inserted; scores of shared champions and their relative order stay the same. T-033 must test that, not list identity.

### D-025 — Correction: Node 22 minimum raises @types/node from ^26.x to ^22.x — ACCEPTED

- Context: D-028 (formerly D-025) referenced `@types/better-sqlite3`, `@types/react`, `@types/react-dom` but the root `@types/node` was `^26.6.5` (matching Node 26, not the then-declared Node 20 minimum). D-026 raised the minimum Node version to 22.
- Decision: Correct the root `@types/node` devDependency from `^26.6.5` to `^22.18.5` to align with the Node 22 minimum. The `@types/better-sqlite3` version is unaffected.
- Consequences: `@types/node` now matches the supported Node major version; no API surface changes for the ETL package.

### D-026 — Require Node 22 (B-015) — ACCEPTED

- Context: B-015 reported that `better-sqlite3` 13.0.3 segfaults on Node 20.19.0. Investigation on Node 20.20.2 confirmed the segfault (exit code 139) when loading `better-sqlite3`'s native addon. The `better-sqlite3` 13.x release declares `engines.node: >=22`, and no 13.x version ships prebuilt binaries compatible with Node 20. The project's CI already runs only Node 22, and the owner's Node policy for this task is **B** (require Node 22).
- Decision: Raise the minimum supported Node version to 22. Set `engines.node` to `>=22.0.0` in the root `package.json`; update AGENTS.md rule 2 to "Node.js 22+"; update docs/SETUP.md and docs/ARCHITECTURE.md accordingly; align `@types/node` to the Node 22 major (`^22.x`); keep CI on Node 22 only with `node-version: ${{ matrix.node-version }}`.
- Alternatives:
  - Make Node 20 work by pinning an older `better-sqlite3` to a version with Node 20 prebuilt binaries — rejected by policy [B]; the owner requires Node 22.
  - Support both Node 20 and 22 — rejected by policy [B]; not pursued.
- Consequences: Node 20 is no longer a supported runtime. Developers and CI must use Node 22. `better-sqlite3` 13.0.3 remains pinned in `packages/etl/package.json` (it already satisfies the Node 22 requirement). The `Node version policy` open question in the retired PROGRESS.md (git history) is resolved.

### D-027 — B-011 resolution: n semantics, apex bucket name, role-prob sparsity — ACCEPTED (owner decision)

- Context: B-011 identified that SPECS §3/§7 and the shared schemas diverged on three points that T-002.b must resolve at the spec level before implementing the schemas.
- Decision (owner-chosen):
  1. **`Reason.n` and `Recommendation.reliability.games` carry `n_eff` (a real number), not raw games.** Every threshold and `lowData` flag in SPECS is evaluated against `n_eff = (sum w)^2 / sum w^2`; exposing `n_eff` makes the displayed sample size meaningful alongside weighted winrates. `DraftResult.insufficientData` continues to expose both `nEff` and `rawGames` for champions that fail the baseline gate.
  2. **The merged apex rank bucket is named `MASTER_PLUS`.** It merges MASTER, GRANDMASTER and CHALLENGER. Exports and `manifest.rankBuckets` use the 8 buckets (IRON, BRONZE, SILVER, GOLD, PLATINUM, EMERALD, DIAMOND, MASTER_PLUS), not the 10 raw rank tiers.
  3. **`role-prob.json` is sparse:** each champion entry lists only the roles with non-zero probability (roles that have games); absent roles are treated as 0. In zod 4, `z.record(roleSchema, numberSchema)` requires every key, so a sparse map must use `z.partialRecord` (or equivalent). Each champion's probabilities sum to 1 (tolerance 1e-6).
- Alternatives considered: (1) raw games — rejected because thresholds use `n_eff`, so showing raw counts would mislead; (2) `MASTER` without suffix — rejected, ambiguous with the raw MASTER tier; (3) dense maps — rejected, bloats the file with zero entries for off-role champions.
- Consequences: T-002.b schemas use `z.number().nonnegative()` (not `.int()`) for `Reason.n` and `reliability.games`; a `rankBucketSchema` with 8 values replaces `rankSchema` in bucket-typed fields; `championRoleProbabilitiesSchema` uses `z.partialRecord`; all export rows and `manifest.rankBuckets` carry the 8-value bucket.

### D-028 — Record type-only devDependencies already in use — ACCEPTED

- Context: AGENTS.md rule 6 requires every dependency to be recorded here. The 2026-10-26 review found three type-only packages in use without an entry. Renumbered from D-025 (2026-10-29) to avoid the ID collision with the D-025 correction entry below.
- Decision: Keep `@types/better-sqlite3` (^9.6.0, `packages/etl`), `@types/react` and `@types/react-dom` (^19.1.2, `apps/web`) as devDependencies. All are MIT-licensed DefinitelyTyped packages, free, with no runtime code.
- Alternatives: hand-written declarations — rejected, more maintenance for no benefit.
- Consequences: no runtime impact. `@types/better-sqlite3` ^9.6.0 is older than `better-sqlite3` 13.0.3; check the typings when upgrading either package.

Owner decision 2026-10-29.

### D-029 — Review resolutions: lowData required, manifest version pinned, zero-prob and pool-duplicate guards — ACCEPTED

- Context: Code review flagged four gaps in the T-002.b shared schemas:
  1. `Reason.lowData` was optional in the schema even though T-002.b calls it a boolean field.
  2. `manifestSchema.schemaVersion` accepted any positive integer, so tests used both 1 and 2 for the role-keyed manifest with no agreed value.
  3. `championRoleProbabilitiesSchema` accepted zero-valued role entries (e.g. `{ SUPPORT: 1, TOP: 0 }`) because `min(0)` allows 0 and the sum still equals 1, violating the sparse-map contract in DATA_MODEL.md.
  4. `championPoolSchema` accepted duplicate champion ids (e.g. `{ SUPPORT: [41, 41] }`), violating the per-role uniqueness contract that feeds recommendation generation.
- Decision:
  1. **`Reason.lowData` is required (`z.boolean()`).** The engine emits it for every reason — `true` when the reason's supporting term has `n_eff < minGames` (the term contributes 0 to the score, SPECS §5), `false` otherwise, including for non-data-driven reasons (e.g. `comp`) that carry no sample-size gate.
  2. **`MANIFEST_SCHEMA_VERSION = 2`** is a shared literal exported from `packages/shared/src/schemas/core.js`. `manifestSchema.schemaVersion` is `z.literal(MANIFEST_SCHEMA_VERSION)`. Version 2 is the agreed format for the role-keyed layout described in DATA_MODEL.md (6th baseline column `games`); it supersedes version 1 (D-030). It is bumped by convention when a JSON format changes, after which both the exporter and loader are updated together.
  3. **Zero-valued roles are rejected.** The inner value schema uses `z.number().finite().gt(0).max(1)` so any present role must have a positive probability; zero is omitted rather than encoded. This is combined with the existing sum-to-1 refinement (tolerance 1e-6).
  4. **Duplicate pool ids are rejected.** Each role's array is refined with `new Set(ids).size === ids.length`; the pool-size ceiling (`poolMaxSize`, default 40) remains a UI concern per T-002.b/D-024.
- Alternatives considered:
  - Leave `lowData` optional and let the engine choose — rejected, it removes a useful validation signal and contradicts the T-002.b acceptance criterion ("`Reason.lowData` exists").
  - Accept any version number and let exporters pick — rejected, causes the exact drift the review found (tests using 1 and 2 with no loader agreement).
  - Keep `min(0)` and add a separate zero-check refinement — rejected in favor of the simpler `gt(0)`, which communicates intent at the value level.
- Consequences: four test cases updated (zero-valued role map made sparse, duplicate pool id, manifest version pinning, zero-rejection negative test); `MANIFEST_SCHEMA_VERSION` re-exported from the package barrel. No engine or ETL code consumed these schemas yet (T-020/T-019 are not started), so no downstream breakage.

### D-030 — T-023 scoring assumptions — ACCEPTED

- Context: SPECS §5 leaves several T-023 parameters and behaviors open. Golden rule 9 requires each assumption to be recorded.
- Decision:
  1. **Blind pick share.** No pick-rate export exists yet, so `blindSafety` approximates `pickShare(e)` with normalized `roleProb[e][role]` over the remaining champions with share `>= blindOpponentMinShare` (default 0.05, separate from `roleProbThreshold`) (B-026).
  2. **Blind trigger (owner-requested change to SPECS §5, previously "fewer than 2 lane enemies known").** Blind safety applies when `blindPick` is true or any role of `laneGroup(myRole).enemies` is unknown. It scores only the unseen roles, so a known enemy is never counted twice; with `blindPick` true and the lane fully known it contributes nothing. Missing or lowData matchups count as neutral (term 0) with their full share.
  3. **Weights (priors, T-027.a tunes them).** `wComp = 1.0`, `wBlind = 1.0`, `blindWorstCaseFactor = 0.5` (worst-case term, taken per unseen role), and comp weights from `DEFAULT_COMP_CONFIG`.
  4. **Hard-counter warning.** Shown when the `counter` reason `deltaPp` of a known, non-lowData enemy pair is `<= hardCounterDeltaPp` (-4.5, the L3-negative boundary), compared on the deltaPp rounded to `DELTA_PP_DECIMALS` (the displayed value).
  5. **Unsampled levels.** Comp and blind reasons have `n = 0` and are never lowData. Their level comes from `deltaPp` alone, with positive levels capped at L1 and negative levels unrestricted. lowData reasons get level 0.
  6. **`conf_lane`.** `lane_vs` is scaled by the product of the lane-group enemy confidences only (the ally partner is not part of that context). `lane_full` uses the product over allies and enemies.
  7. **`compNeed` ignores enemies until T-025.** Only tagged board allies count as evidence, including allies whose role could not be inferred.
  8. **Ambiguous fixed roles.** When role inference fails and two or more slots on a team are fixed to the same role, those slots are dropped from role-dependent layers (pairs and lane), so they cannot form a fake complete lane.
  9. **Unknown raw counts.** `insufficientData.rawGames` and the 6th baseline column are optional; a missing or 0 count is omitted rather than reported (golden rule 8; B-025).
  10. **Warnings are codes.** `counteredBy:<ROLE>:<championId>` and `offRole`; UI text lives in the web `strings` module. Comp needs are exposed only as `filled` category codes.
  11. **Hard-counter delta = reason delta.** The warning uses the `deltaPp` of the layer-1 `counter` reason (running log-odds), so warning and reason never disagree.
  12. **Ranking ties.** Scores are compared exactly; only exactly equal scores tie, broken by championId ascending.
  13. **`reliability.nEff`.** Renamed from `reliability.games`: it is the baseline n_eff, never a raw game count (golden rule 8).
  14. **Injectable config.** All recommendation weights/thresholds/lane groups live in `RecommendConfig` (`DEFAULT_RECOMMEND_CONFIG`, `packages/engine/src/config.ts`), passed as the 4th argument of `recommend` (fixes B-027). `RecommendData` lives in `@draftorb/shared`.
  15. **Versioned contracts.** `DraftResult.schemaVersion` (`DRAFT_RESULT_SCHEMA_VERSION`, starts at 1) is required and bumped on every breaking output change (items 9, 13, `picked`, level 0 are v1). `MANIFEST_SCHEMA_VERSION` is bumped to 2 for the 6th baseline column; loaders reject other versions. Unknown values are omitted, never `null` or `0`.
- Alternatives: block T-023 until pick-rate data and the backtest exist. Rejected: it would stall E2.
- Consequences: these values live in `DEFAULT_RECOMMEND_CONFIG` (`packages/engine/src/config.ts`) and are injectable. Any change to the defaults requires the D-023 backtest.

Accepted by the owner on 2026-10-31. SPECS §5/§7 text derived from this decision is normative.

### D-031 — `role_prob` counts a single patch, no recency decay — SUPERSEDED by D-035

- Context: SPECS §3 applies recency decay `decay^(currentPatchIndex - gamePatchIndex)` at aggregation time and D-017 keeps older patches for that purpose. §3 names draft probabilities (pairs, matchups, baselines) but not `role_prob`, and DATA_MODEL.md says aggregated tables are "recomputed per patch". T-015 had to choose between single-patch counts and decay-weighted counts across patches.
- Assumption (T-015): `aggregateRoleProb` counts only participants of one target patch (default: highest stored patch, numeric major.minor compare as in D-017). `role_prob` has no `patch` column and holds one patch at a time. A target patch with no participants leaves the table unchanged; a malformed patch is a usage error.
- Alternatives: decay-weighted counts across the D-017 window (more data early in a patch, but role shifts from a patch change linger; `games` would become weighted and would need `games_w2`). Rejected for now pending owner review.
- Consequences: early in a new patch `role_prob` may rest on few games; consumers should check `games` before trusting a probability (golden rule 8). Switching to decay later only changes `packages/etl/src/aggregate.ts` and its tests.

### D-032 — `@draftorb/engine` workspace dependency for ETL baseline aggregation — ACCEPTED

- Context: T-016 must weight baseline games with the engine rank kernel (SPECS §3) so that aggregation-time weights match query-time logic.
- Decision: `@draftorb/etl` depends on `@draftorb/engine` (`workspace:*`, internal, no new third-party code or license) and imports `combinedGameWeight`, `bucketIndex`, `RANK_BUCKET_ORDER` and `DEFAULT_CONFIG`. `packages/etl/tsconfig.json` references `../engine`.
- Alternatives: duplicate the kernel in ETL (rejected: the two copies could drift apart); move the kernel to `@draftorb/shared` (deferred: a larger refactor outside T-016).
- Consequences: ETL builds after engine. Engine must not import from ETL, which would create a cycle. Changes to the kernel change aggregated baselines, so the ETL must be re-run.

Owner decision 2026-10-31.

### D-033 — Recency `patchIndex` and game rank bucket in ETL aggregation — SUPERSEDED by D-043 (T-019.b)

- Context: SPECS §3 defines recency as `decay ^ (currentPatchIndex - patchIndex)` but does not define `patchIndex`. It also does not say how a match's `avg_rank_score` maps to a rank bucket. T-016 needs both.
- Question: should a patch gap (no stored games on some patches) count as one decay step or as the real number of patches released in between?
- Decision: `patchIndex` is dense over the distinct stored patches (sorted numerically with `comparePatches`), up to and including the snapshot patch. The game bucket is `clamp(floor(avg_rank_score), 0, 7)`, i.e. the `RANK_BUCKET_ORDER` index. The snapshot patch is promoted to `currentPatchIndex` even when not yet stored, so recency is measured from it.
- Alternatives: index by real release order (needs a patch list, e.g. from Data Dragon versions); use the distance in minor versions (breaks across major versions).
- Consequences: with gaps in the collected data, older patches decay less than real time would suggest. T-017 pair aggregation must use the same indexing so baselines and pairs stay consistent.

Owner decision 2026-10-31.

### D-034 — Champion roles derived from role-prob data, `champions.json.roles` kept — ACCEPTED

- Context: the T-015.b ticket (retired backlog, history: see git log) said "replace the Data Dragon champion-tag bootstrap roles with roles derived from `role-prob.json`; remove `champions.json.roles`." However `championSchema.roles` is required (SPECS/shared), `champions.json` is documented as `id, name, icon, roles` in `DATA_MODEL.md`, and the tag-coverage validation (`packages/etl/src/tags.ts`) reads `champion.roles`. `role-prob.json` itself is not produced until T-019, so T-015.b can only derive roles from the SQLite `role_prob` table produced by T-015.
- Assumption (T-015.b): keep `champions.json.roles` as a required field, but replace its source where observed data exists: roles are derived from `role_prob` (roles with observed probability, canonical order), falling back to the Data Dragon tag bootstrap for champions without role-prob data. Add a pure, tested `deriveChampionRoles` function and a `derive-roles` ETL command that rewrites `champions.json.roles` from `role_prob`. The Data Dragon tag mapping stays as the fallback and remains covered by its existing tests.
- Alternatives: remove `roles` from `champions.json` and the shared schema. Rejected: breaks the shared contract, DATA_MODEL.md, and tag coverage; `role-prob.json` is a separate file that does not yet exist.
- Consequences: `transformChampions` gains an optional `roleProbabilities` parameter (tag fallback when absent, backward compatible). `champions.json.roles` now reflects observed probabilities once `pnpm etl derive-roles` runs after `pnpm etl aggregate`. Only roles with probability >= `roleProbThreshold` (default 0.05) are kept, and a champion always keeps at least its highest-probability role (B-046).

Owner decision 2026-11-04.

### D-035 — Decay-weighted `role_prob` evidence, superseding D-031 single-patch assumption — ACCEPTED

- Status note (2026-11-04): implemented in T-015.c; accepted by the owner 2026-11-04.

- Context: D-031 (PROPOSED) made `aggregateRoleProb` count one target patch only, with `role_prob` having no `games_w`/`games_w2` columns and no recency decay. SPECS §3 applies recency decay at aggregation time and never drops older patches. The single-patch implementation wipes `role_prob` on every aggregate: after one newer-patch match is ingested, the next `pnpm etl aggregate` rebuilds the table from ~10 participants, dropping champions absent from that patch. The `role-prob.json` export carries no `games` signal, so D-031's mitigation ("consumers should check games") cannot work. Baselines (T-016/D-033) already use cross-patch decay with a dense patch index — the two tables followed different rules.
- Decision: `aggregateRoleProb` stores decay-weighted evidence like the other aggregate tables: `games` (raw count), `games_w` (sum of recency weights), `games_w2` (sum of squared weights). Weight = `recencyFactor(patchIndex, currentPatchIndex, decay) * reliabilityFactor(rankKnownCount, unknownRankFactor)`, using the same dense patch index and snapshot-patch rules as D-033. `prob = games_w(champion, role) / sum_roles games_w(champion, role)`, preserving the sum-to-1 invariant. `role-prob.json` stays a bare sparse map of probabilities (no `p`, `games` wrapper), so D-027, D-029, the shared schema, parity tests, and engine consumers do NOT change. Migration 009 adds `games_w` and `games_w2` to `role_prob`. The exporter (T-019) drops champions below `exportMinGames`; aggregate.ts itself does not filter.
- Alternatives considered:
  - Keep D-031 single-patch counts. Rejected: wipes champions absent from the latest patch; contradicts SPECS §3 recency; no sample-size signal survives export.
  - Per-champion "keep old row" guard. Rejected: leaves rows of unknown age and a third behavior beside D-033; does not match the decay-weighted model of other aggregate tables.
  - Change export to `{ [championId]: { role: { p, games } } }`. Rejected: breaks D-027/D-029 sparse-map contract, shared schema, parity tests, engine `roleProb` consumers, and would require a manifest schemaVersion bump plus engine consumer work outside this ticket.
- Gate: `exportMinGames` (default 10, raw `games` floor) is used by the exporter (T-019), not by `aggregate.ts`. `n_eff` is computable from `games_w`/`games_w2` but is not used as a storage filter because `role_prob` is single-role-pair evidence (no user-bucket weighting); using `n_eff` here would mix concepts that belong to per-bucket tables like `baseline`. A raw-game floor is the simplest gate the exporter can apply before writing the bare sparse map.
- Consequences: `aggregate.ts` signature changes from `(db, patch?)` to `(db, { patch?, config? })`; callers updated. Migration 009 applied before first real collection run. T-015.c tracks this work, sequenced with T-015.b and before T-019.

Owner decision 2026-11-04.

### D-036 — Rune aggregation scope decisions (T-018 follow-ups) — ACCEPTED

- Update (T-018 review, 2026-11-01): both gaps are now implemented in T-018. Mastery fallback: a participant is an expert when in-window `champion_games >= minChampGames` OR cached `mastery_points >= minMasteryPoints` (enrichment only fetches mastery for the recommended role, so the fallback is role-limited). Rank weighting: migration 011 rebuilds `rune_ctx` with a `rank_bucket` column; each game contributes to every user bucket with `expertWeight(gameBucket, userBucket, alpha, wMax)` (0 below the user bucket). The text below is kept for history.

- Context: T-018 implemented basic rune aggregation per SPECS §8.1 and D-022 but deferred two features described in D-022: (1) mastery fallback for participants of the user's role, and (2) rank-based expert weighting. The handoff notes these as intentional gaps.
- Assumption (T-018): these features are intentionally deferred to a follow-up ticket after the baseline rune export (T-019) is complete. Mastery fallback requires a config option `minMasteryPoints` and user-role input to identify which participants are of the recommended role (mastery is fetched per (puuid, champion) and cached in `participants.mastery_points`). Rank-based expert weighting requires a migration to add a `rank_bucket` column to `rune_ctx` (matching the per-bucket tables like `baseline`) and a decision on whether to store separate rows per bucket or weight by bucket at aggregation time.
- Alternatives:
  - Implement both features in T-018. Rejected: would expand scope beyond the baseline aggregation and defer the export.
  - Drop mastery fallback entirely and rely only on `champion_games`. Rejected: D-022 specifies the fallback for participants of the user's role.
  - Drop rank-based weighting entirely and treat all experts equally. Rejected: D-022 says "rank-based expertWeight" is a future addition.
- Consequences: T-018 stores a single expert-weighted `rune_ctx` table with no rank bucket column. Follow-up work will require a migration if rank buckets are added. Mastery points are already stored in `participants` from T-014 but are not used in T-018.

_Note: D-037..D-042 were never assigned; numbering resumes at D-043._

### D-043 — Patch index from Data Dragon versions.json — ACCEPTED, amended by D-108

- Context: SPECS §12 requires a `patches(patch_index, version_label, released_at)` table. `matches.patch` is TEXT `major.minor` (RIOT_API.md). Data Dragon `versions.json` lists versions newest-first; hotfixes share a `major.minor` label.
- Decision:
  - Table `patches(patch_index INTEGER PRIMARY KEY, version_label TEXT NOT NULL UNIQUE, released_at INTEGER)`.
  - `version_label` = `major.minor`, identical to `matches.patch`.
  - `patch_index` assigned once, oldest-first starting at 1, append-only, never reassigned or renumbered.
  - Ordering source: Data Dragon `versions.json`, reversed (newest-first -> oldest-first ordinal).
  - Hotfixes: all source versions sharing the same `major.minor` label collapse to one `patch_index`; one patch = one `patch_index`; the grouping rule is defined here, once.
  - One parse is allowed and defined once: `gameVersion` -> `major.minor` label. Version strings are never compared numerically for age, windows, or breakpoints; age/window/breakpoint logic uses `patch_index` only.
  - A match whose label is absent from `patches`: refresh `patches` from the source first; if still absent, a typed error / `invalid` reject (never a silent skip), distinct from `patch` and `pruned`.
- Alternatives:
  - Numeric version comparison for age — rejected: the source ordinal is the source of truth; parse-once maps to `patch_index`, then only ordinals are used.
  - Dense-over-stored-patches index (D-033) — rejected: gaps in collected data distort recency.
- Consequences: D-033's dense-over-stored-patches index and the numeric-compare part of D-017 are superseded by T-019.b (not before). Aggregate tables are rebuilt each run, so switching is a code change plus re-run, not a data migration. With gaps in collected data, recency follows real patch distance, not stored-patch distance.
- Implementation note (2026-11-04): `versions.json` also lists legacy entries that are not `major.minor.patch` (e.g. `lolpatch_7.20`, `lolpatch_3.7`); T-019.b ignores them when building `patches`.

Owner decision 2026-11-04.

### D-044 — Retention and prune — ACCEPTED

- Context: SPECS §13 requires bounded retention. D-017 leaves "pruning old patches" as a separate concern. `matches`/`participants`/`item_events` have ON DELETE CASCADE.
- Decision:
  - No parallel stats tables. Existing aggregate tables (`baseline`, `pair_ally`, `pair_enemy`, `lane_vs`, `lane_full`, `rune_ctx`, `item_build`, `role_prob`) are the only statistics store; recomputed on every `aggregate` run with weights baked in (SPECS §14, D-045).
  - Raw `matches`/`participants`/`item_events` kept for the last N patches only (`retentionPatches`, default 20, ETL config). The retention window must contain the frozen holdout plus the training window (D-023/T-027.a). With `decay = 0.85`, data 20 patches back weighs 0.85^20 ≈ 0.04, so the default prune drops under 5% of the recency weight mass.
  - `pnpm etl prune [--keep-patches N] [--dry-run]` (`N` defaults to `retentionPatches`): in ONE transaction, for matches with `patch_index <= latest - N`, write a `match_rejects` tombstone with reason `pruned` (actual `patch`, `checked_at`) and delete the match (cascade removes `participants`/`item_events`). Idempotent. `--dry-run` prints counts only. Manual use: after a major game rework (e.g. a season start or an item-system overhaul) the owner may run it once with a smaller `N` to delete older data for good; the tombstones keep that data from being re-ingested even though the default ingestion window is wider. A global `reset` breakpoint (D-047) is the reversible alternative: it zeroes the old data at aggregation without deleting it.
  - `match_rejects.reason` list becomes `queue|short|patch|invalid|pruned`. This extends D-017's list; do not edit D-017. `patch` keeps its D-017 meaning (re-evaluated when a run's window includes it). `pruned` is permanent: `findRejection` never deletes or re-evaluates it, whatever `--since-patch` says.
  - `--reset` (D-018) clears `queue|short|patch|invalid` rejects and keeps `pruned`. Only the explicit flag `--reset-tombstones` clears `pruned`; its help text warns that pruned matches become fetchable again.
  - Default ingestion window: `patch_index >= latest - retentionPatches + 1`, so ingestion never re-adds data the next prune would delete. An explicit `--since-patch` below this bound is a usage error unless `--reset-tombstones` is also given.
  - If `match_rejects.reason` has a CHECK or enum in the real migrations, T-019.c adds a migration (next free number) allowing `pruned`. If not, none.
  - Aggregate tables are rebuilt each run: no purge, no soft delete, no grace period. `reset` breakpoints give weight 0 at aggregation; they do not delete data. Retention and weighting are independent.
  - Invariant: rows are never deleted to express a weight; they are deleted only for retention (outside the window).
- Size estimate (assumptions stated): assume `M` matches per patch (unknown; parameterize), ~20 stored rows per match (1 match + 10 participants + ~8 item events + 1 tombstone), ~150 bytes per row. Retained rows ≈ N × M × 20 × 150 bytes. For N=20, M=1000: ≈ 6 MB. Tombstones ≈ N × M × 1 row × ~60 bytes ≈ 1.2 MB. Aggregate tables bounded by key cardinality × 8 rank buckets × N patches, not by match count.
- Alternatives:
  - Keep full history — rejected: unbounded growth.
  - Soft-delete + grace period — rejected: complexity without benefit since aggregates are rebuilt.
  - Parallel stats tables (`champion_stats`, `matchup_stats`, `item_stats`, `build_stats`) — rejected: no producer/consumer, cannot represent engine consumption (F2/F3).
- Consequences: prune must run before backtest evaluation; the holdout patch must be inside the window. Pruned matches cannot return through any ingestion or reset path except `--reset-tombstones`.
- Review note (2026-11-04): the first draft defaulted to 8 patches, which pruned ≈ 27% of the recency weight mass (0.85^8 ≈ 0.27) to save a few MB of easily kept data; the owner raised it to 20.

Owner decision 2026-11-04: keep 20 patches by default, with manual pruning still possible after a major game rework.

### D-045 — Weight formula — ACCEPTED, amended by D-102

- Context: SPECS §14 needs one weight formula combining rank kernel, reliability, recency, and change weight. Two decays (0.85 in section 3, 0.7 in the PR) conflict; keep one: `decay = 0.85`.
- Decision:
  - Single formula (SPECS §14), stated once: `w = rankKernel × reliability × recency × changeWeight`.
    - `rankKernel(gameBucket, userBucket)`, `reliability(rank_known_count, unknownRankFactor)`, `recency(decay, currentPatchIndex - patchIndex)` exist (SPECS §3, `combinedGameWeight`, D-032, D-033).
    - `decay = 0.85` (SPECS §3). There is no separate decay constant distinct from `decay`.
    - `changeWeight(entities, patchIndex, asOf)`: across time = product of change weights at patches q with `p < q <= asOf`; across entities of the row's entity set INCLUDING the global entity = min; floor `minWeight` (default 0.05, ETL config) except `reset` = 0 (no floor); only events with `patch_index > p` AND `patch_index <= asOf` apply; `asOf` = snapshot's `currentPatchIndex` (backtest: patch before holdout).
  - Entity set per aggregate table: baseline {champion}; pair_ally {champion, ally champion}; pair_enemy {champion, enemy champion}; lane_vs {champion, opp1, opp2}; lane_full {champion, partner, opp1, opp2}; rune_ctx {champion} plus every rune id of the row's page (keystone, primary style, sub style, selected perks from `perks_json`; stat shards excluded); item_build {champion, item}; role_prob {champion}. The global entity is added to every set. For `rune_ctx` the weight is computed per game from that participant's own page.
  - Weights baked into `wins_w`, `games_w`, `games_w2`; `n_eff`, thresholds, exports, engine unchanged.
  - Purity: engine `changeWeight` is pure, receives plain data (events, breakpoints); SQLite reads stay in ETL.
  - Safety: change weighting disabled by default (`changeWeightEnabled` = false, ETL config; neutral weights 1.0). Enabled only after T-027.a passes the D-023 gate. With flag on and no events/breakpoints, aggregates byte-identical to current output (regression test).
  - Every new parameter (`minWeight`, band edges/weights, default `weight_factor`) is a prior; changes only through the D-023 gate.
- Alternatives:
  - A second decay constant distinct from `decay=0.85` — rejected: two decays on same rows.
  - Read-time weights in the web app — rejected: D-002 precomputes JSON; only aggregation/export time is coherent.
- Consequences: config names camelCase (`changeWeightEnabled`, `minWeight`, `retentionPatches`) in ETL config; engine parameters stay in `engine/config.ts`.

Owner decision 2026-11-04.

### D-046 — Automatic change score from CommunityDragon game data — ACCEPTED

- Context: SPECS §15 needs deterministic change scoring per patch without full snapshots, so that data from before a balance change can be downweighted (D-045). The first draft read Data Dragon, but Data Dragon champion files do not carry ability values: on 16.22.1 `champion/Ahri.json`, Q `effect` holds only `null`/zero arrays, `vars` is empty and the tooltip uses placeholders (`{{ totaldamage }}`); only `cooldown`, `cost`, `range` and base `stats` are real. Ability damage and ratio changes, the most common balance changes, would be invisible, while tooltip rewording would be visible. CommunityDragon publishes the game's own data files per patch. Checked on 16.21: `game/data/characters/ahri/ahri.bin.json` (≈ 64 KB) has `Characters/Ahri/Spells/AhriQAbility/AhriQ` with `mSpell.DataValues` `BaseDamage = [10, 35, 60, 85, 110, 135, 160]`, `mSpellCalculations.TotalDamage` with an AP `mCoefficient` of 0.5, `cooldownTime` and `mana`, and `Characters/Ahri/CharacterRecords/Root` with base and per-level stats. `game/items.cdtb.bin.json` (≈ 16 MB) has `Items/<id>` records with `price`, `recipeItemLinks` and `mFlat*`/`mPercent*` stat mods. Patch folders exist back to `10.1`.
- Decision:
  - Source: CommunityDragon `https://raw.communitydragon.org/<major.minor>/` (same label as `matches.patch`), fetched with `fetch`, no new dependency, no key. Free game data, not a third-party stats site (golden rule 1). Data Dragon stays the source of the published catalogs (`champions.json`, `items.json`, `runes.json`, T-003) and of the Summoner's Rift item filter (`item.json` `maps["11"]`); CommunityDragon is used only by `pnpm etl changes`.
  - Files: champions — `plugins/rcp-be-lol-game-data/global/default/v1/champion-summary.json` (numeric id -> alias; ids < 0 skipped), then `game/data/characters/<alias>/<alias>.bin.json` (alias lowercased); items — `game/items.cdtb.bin.json`; runes — `game/perks.cdtb.bin.json` (`mScript.mSpellScriptData.mEffectAmount`/`mCalculations`; the plugin `perks.json` only has tooltips with `@placeholders@`).
  - Command `pnpm etl changes <patch>` writes `entity_change_scores(entity_type, entity_id, patch_index, content_hash, change_score, details)`; `entity_type` IN (`champion`,`item`,`rune`); `entity_id` = numeric champion/item/perk id; unique key `(entity_type, entity_id, patch_index)`; re-run overwrites. `change_score` REAL in [0,1] or NULL, rounded to 4 decimals. `content_hash` + `details` only (no snapshots); the previous patch's files are re-downloaded when needed.
  - Algorithm (TypeScript terms):
    1. Allowlist extraction (configurable, normative list in SPECS §15): only balance fields are read; everything else in the game files (skins, VFX, animation, icons, client/tooltip data, unresolved `{hash}` names) is ignored. Champion: numeric base and per-level stats of the character record; for every spell of the record's ability list, `DataValues` (keyed by `name`, not by position), `mSpellCalculations` formula parts (referenced data value names and `mCoefficient`s), `cooldownTime`, `mana`, `castRange`. Item: `price`, `recipeItemLinks`, numeric `mFlat*`/`mPercent*` mods and item `DataValues`. Rune: numeric values once located.
    2. Flatten into `Map<string, Leaf>` (path -> leaf), leaf `number | number[]`. Numbers rounded to 6 decimals first (the files store float32 values such as `0.30000001192092896`).
    3. `content_hash` = sha256 of canonical JSON (sorted keys) of the map (`node:crypto`). Equal -> `change_score = 0`.
    4. Otherwise sum contributions:
       - number: `min(1, abs(new-old) / max(abs(old), 1e-6)) * 0.5`, per-leaf cap 0.5.
       - number[] same length: `mean(relative change per index) * 0.5` (one contribution per array). Different length: 0.3.
       - structural: a spell added, removed or replaced in the ability list -> 0.6 each; a data value or calculation added or removed -> 0.3 each; item recipe changed -> 0.3; stat mod added or removed -> 0.3.
    5. `change_score = min(1, sum)`, rounded to 4 decimals.
  - Text is never compared, so tooltip rewording cannot change a score.
  - Properties (tested): rewording or reordering never changes the score (allowlist + canonical JSON + name keys); magnitude matters beyond the per-leaf cap; monotone in change size for fixed keys.
  - Bands (half-open): [0, 0.1) x1.0; [0.1, 0.3) x0.9; [0.3, 0.6) x0.5; [0.6, 1] creates `suggested` breakpoint (source `auto`, mode `downweight`, `weight_factor` 0.2). While a suggestion is pending or after rejection: effective weight = [0.3, 0.6) band weight (x0.5), never 1.0 (F18).
  - Fallback: missing/unreadable/incomplete source, or no previous patch with data -> `change_score = NULL`, weight 1.0, warning logged (first patch: NULL, no warning). Stated once in SPECS §15; all other sections reference it. Never invent a score, never block the pipeline.
  - Fixtures (arithmetic shown in SPECS §15): cooldown scalar 10->9 = 0.05 ([0,0.1) x1.0); armor 30->36 (0.1) + cooldown 10->9 (0.05) = 0.15 ([0.1,0.3) x0.9); damage array [10,9,8,7,6]->[9,8,7,6,5] ≈ 0.065 ([0,0.1) x1.0); AP ratio 0.5->0.55 = 0.05; ability replaced = 0.6 ([0.6,1] suggested); identical = 0; skin/VFX-only change = 0; ARAM-only item = 0.
  - Verification update (2026-11-04, prototype on 16.20 -> 16.21 and 16.21 -> 16.22; results in SPECS §15 and the retired PROGRESS.md, git history). The algorithm above is refined as follows (normative text in SPECS §15): champions limited to the Data Dragon catalog (drops `Jade_*` game-mode variants) and items to `maps["11"]`; all entry paths and field names compared in FNV-1a hashed form (CommunityDragon resolves hashed names over time); `DataValues`/`mDataValues` keyed by name (position keys created false changes when values were inserted); a change repeated inside one entity counts once; the 0.6 structural weight applies to root spells only (child missiles were false positives); perk per-mode overrides ignored; a score for the still-live patch is provisional because folders change during the patch (hotfixes) and are final once the next patch is out. Remaining false-positive class: internal data refactors with the same in-game effect, handled by rejecting the suggested breakpoint.
  - Sequencing: manual breakpoints (T-019.e) ship before automatic scores (T-019.d). T-019.d starts with a verification step on two real consecutive patches: every champion and item change listed in the official patch notes must get a non-zero score, unchanged entities must score 0, and the list of misses and false positives is recorded (was tracked in the retired PROGRESS.md, git history) before the allowlist is frozen. Whether change weighting is turned on at all is decided by the backtest (D-023, T-027.a); it stays off (`changeWeightEnabled = false`) otherwise.
- Alternatives:
  - Data Dragon as the source — rejected: no ability values, so most champion changes are invisible.
  - Ignore-list over whole files — rejected: game files are dominated by skin/VFX entries (65 entries in Ahri's file), so almost every patch would look changed.
  - Parsing official patch notes — rejected: brittle HTML, and runtime LLMs are excluded (D-006).
  - Detecting changes only from shifts in our own win rates — rejected for now: too noisy at Phase 1 volumes; may become a second signal later, through the D-023 gate.
  - Python `difflib.SequenceMatcher` / text similarity — rejected: text is no longer compared.
  - Full JSON snapshots — rejected: unbounded (D-006).
  - Pending suggestion = weight 1.0 — rejected: biggest changes get least protection.
- Consequences: no new dependency (`fetch`, `node:crypto` are built-in). A new external host (community-run, not Riot): its format can change and some names are hashed; the fallback covers outages and unreadable files. About 11 MB of champion files plus 16 MB of item data downloaded per patch compared; only hashes and details are stored.

Owner decision 2026-11-04 (after the Data Dragon review above: CommunityDragon source, allowlist, manual breakpoints first).

### D-047 — Breakpoints — ACCEPTED

- Context: SPECS §16 needs manual/validated override of automatic change weights. The PR's table lacks uniqueness, CHECK constraints, and a lifecycle.
- Decision:
  - Table `data_breakpoints(id INTEGER PRIMARY KEY, scope_type TEXT NOT NULL, scope_id INTEGER, from_patch_index INTEGER NOT NULL, mode TEXT NOT NULL, weight_factor REAL, status TEXT NOT NULL, source TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL)` with CHECKs: `scope_type IN ('champion','item','rune','global')`; `scope_id IS NULL` iff `scope_type='global'`; `mode IN ('reset','downweight')`; `weight_factor IS NULL` for `reset` and `0 < weight_factor <= 1` for `downweight`; `status IN ('suggested','active','rejected')`; `source IN ('auto','manual')`; `reason NOT NULL` with `length(reason) > 0`; `from_patch_index >= 1`.
  - Unique expression index `idx_data_breakpoints_unique` on `(scope_type, COALESCE(scope_id, -1), from_patch_index, source)`. Re-running detection cannot duplicate rows.
  - Affected data: `patch_index < from_patch_index`. An active breakpoint replaces the automatic change weight for that entity/patch with its `weight_factor`; still multiplies with change weights of other patches. Several active breakpoints on same entity/patch: `reset` dominates (0); otherwise `weight_factor`s multiply, floored at `minWeight`. One rule, same whether or not they share `from_patch_index`. A breakpoint applies at aggregation to any retained data with `patch_index < from_patch_index`; if none remains it has no effect (F39).
  - Scope table (which aggregate tables each scope affects):
    - champion: `baseline`, `pair_ally`, `pair_enemy`, `lane_vs`, `lane_full`, `rune_ctx`, `role_prob` (rows keyed by champion)
    - item: `item_build` only. Champion-wide win-rate shifts from item reworks are handled by `champion` or `global` breakpoints (documented limitation; cascade is a rejected alternative).
    - rune: `rune_ctx`
    - global: all aggregate tables
  - Lifecycle: `suggested -> active` (validate) or `rejected`. CLI `pnpm etl breakpoint list|add|validate|reject`. `pnpm etl status` shows "review needed" count for suggested breakpoints. Web badge out of scope. Manual `add` creates `active` row with `source='manual'` and mandatory `reason`.
  - Hotfix limitation: hotfixes merged into the same `patch_index` never downweight same-patch data (known limitation; change events apply to `patch_index <` the change patch).
  - Breakpoint on pruned patch: see the affected-data rule above (`patch_index < from_patch_index`; no retained data = no effect).
- Alternatives:
  - item breakpoint cascades to champion tables — rejected: champion/global breakpoints are the tool.
  - `weight_factor = 0` as reset — rejected: reset is its own mode; require 0 < weight_factor <= 1.
- Consequences: `status` enum has no `validated` (use `active`); `weight_factor` NOT NULL required only for downweight.
- Note (2026-11-04): manual breakpoints do not depend on D-046 and ship first (T-019.e before T-019.d). Rows with `source = 'auto'` appear once T-019.d lands.

Owner decision 2026-11-04.

### D-048 — No separate Bayesian smoothing — ACCEPTED

- Context: SPECS §17 proposed smoothing `smoothed_winrate = (weighted_wins + K × p0) / (effective_games + K)` with data-driven `p0`.
- Decision: NOT adopted.
  - D-021 layered shrinkage on equivalent counts already provides Bayesian-style smoothing (`k` in raw-game units).
  - `p0` = weighted role average equals 0.5 under complete-role matches (one participant per role per team), so it adds nothing over §5's fixed 0.5 prior.
  - `K = 20` semantics conflict with D-021's equivalent-count conversion.
  - For items, `p0` is undefined (no role).
- Alternatives:
  - Adopt as is — rejected: redundant with D-021; `p0` = 0.5 adds nothing.
  - Adopt with equivalent-count conversion — rejected: still redundant; D-021 shrinkage is the single smoothing mechanism.
- Consequences: no `K`, `p0`, or smoothing table. Edge cases in §17 reference §5/D-021 for confidence.

Owner decision 2026-11-04.

### D-049 — Preserve rank buckets in rune exports — ACCEPTED

- Status note (2026-11-04): implemented in the rune-export rank-bucket work (migration 011 `rune_ctx.rank_bucket`, B-038 fix); accepted by the owner 2026-11-04.

- Context: `rune_ctx` stores rank-specific aggregates because expert weighting depends on the user's rank bucket. The export grouped pages only by context key and level, which merged these distinct statistics.
- Decision: include `rankBucket` on every exported rune context, group by it, and bump `MANIFEST_SCHEMA_VERSION` to 3.
- Alternatives:
  - Keep the existing payload and merge buckets — rejected: consumers cannot distinguish rank-specific data, and exported rates combine different populations.
  - Export separate files per bucket — rejected: adds path complexity without changing the rune-context contract.
- Consequences: consumers must accept schema version 3 and read `rankBucket` on rune contexts.

Owner decision 2026-11-04.

### D-050 — Reserve the user's role during ally role inference — ACCEPTED

- Status note (2026-11-04): implemented in B-043; accepted by the owner 2026-11-04.

- Context: B-043. Ally role inference ran with all 5 roles available, so an unfixed ally could be assigned `userRole` even though the user occupies it (e.g. an unfixed Senna ally inferred as SUPPORT while the user plays support). The ally then produced no ally-pair synergy for the role it actually plays.
- Decision:
  - `inferRoles` takes `excludedRoles` (default `[]`, keeping existing behavior): the exact solver skips any assignment that puts an excluded role on an unfixed slot, and a fixed slot holding an excluded role makes the call return `null`.
  - `resolveViableSubset` forwards `excludedRoles` to its `inferRoles` calls.
  - `resolveKnownSlots` takes `reservedRoles` (default `[]`): slots fixed to a reserved role are dropped first (they conflict with the user and lose only role-dependent effects — pairs and lane — like the D-030 ambiguous case; they still count for comp via `input.allies` and stay excluded from candidates via `buildCandidateSet`). Dedup, inference and the viable-subset fallback then run with `reservedRoles` as `excludedRoles`. An unfixed ally that can only play a reserved role fails inference and is dropped by the existing fallback.
  - `recommend` passes `[userRole]` for the allies call; the enemies call is unchanged.
- Alternatives:
  - Treat a conflicting fixed ally as authoritative and drop the user's role — rejected: `userRole` is the input that defines the request.
  - Keep the current behavior — rejected: the ally is scored against the wrong role and its real synergy is lost (e.g. an ADC Senna ally contributes no ADC synergy).
- Consequences: no output-shape change (`DRAFT_RESULT_SCHEMA_VERSION` unchanged). Enemy inference is untouched: every enemy role is legitimately possible.

Owner decision 2026-11-04. Rationale: the user can fix the role of any champion they know; their own role is always known, so `userRole` is authoritative and no ally may take it.

### D-051 — Latest-patch pointer for the web app — ACCEPTED

- Context: ARCHITECTURE.md says the web loads `data/public/manifest.json` (latest), but export only writes `data/public/<patch>/manifest.json`, so nothing tells the web which patch is current.
- Decision: export writes `data/public/latest.json` = `{ schemaVersion, patch, manifest: "<patch>/manifest.json", generatedAt }` as the last step after the patch directory is published; the web fetches it first, then the referenced manifest.
- Alternatives:
  - Copy the latest manifest to `data/public/manifest.json` — rejected: its `files` paths are relative to the patch dir, so a copy needs rewriting and can drift.
  - Hard-code the patch in the web build — rejected: needs a redeploy per patch.
- Consequences: one extra small fetch; old patch dirs stay addressable; T-029 implements it.

Owner decision 2026-11-04.

### D-052 — Pick-rate export semantics for `blindSafety` — ACCEPTED

- Context: B-026. `blindSafety` needs `pickShare(e)` = the share of picks of champion `e` in an unseen enemy role, but no pick-rate export existed, so the engine approximated it with `roleProb[e][role]` (the share of `e`'s own games played in that role — a different quantity).
- Decision:
  1. **Source.** `pick-rate.json` is computed from the `role_prob` table's `games_w` per (champion, role): `share(e, role) = games_w(e, role) / sum_e games_w(e, role)`. Each (champion, role) cell is gated by `n_eff >= exportMinGames` like every other export, then shares are renormalized per role to sum 1 (round6, largest share absorbs the residual, same rule as B-049).
  2. **Scope.** Global like `role-prob.json`, independent of `manifest.roles`: `role_prob` has no rank-bucket or platform split, so pick shares are global across buckets and platforms (same aggregation scope as role probabilities).
  3. **Threshold.** `blindOpponentMinShare` now applies to the pick-share value. With real shares (a handful of picks above a few percent) the 0.05 default keeps only reasonably popular opponents; the value may need retuning once real data exists (T-027.a).
  4. **Fallback.** `RecommendData.pickRate` is optional: exports published before `pick-rate.json` existed keep the roleProb approximation until re-exported. The backtest's `RecommendData` always carries real pick rates.
- Alternatives:
  - Per-rank-bucket pick shares — rejected for now: `role_prob` carries no bucket dimension; would need a new aggregation.
  - Required `pickRate` field — rejected: already-published patch exports have no `pick-rate.json` and cannot be regenerated while the database is locked.
- Consequences: `pnpm etl export` writes `pick-rate.json` (manifest `files`, no schemaVersion bump — additive file, loader treats it as optional). Engine behavior is unchanged until an export containing the file is loaded.

Follow-up: retune blindOpponentMinShare (0.05) in T-027.a once real pick-rate data exists.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-053 — Champion avatars from the Data Dragon CDN — ACCEPTED

- Context: the pool editor needed a browsable champion set with avatars, but `champions.json` stores only the icon file name (`Annie.png`) and no images are shipped with the export.
- Decision: resolve avatar URLs at runtime against the Data Dragon CDN (`https://ddragon.leagueoflegends.com/cdn/<version>/img/champion/<icon>`). The export patch is a `major.minor` label, so `apps/web/src/data/champion-icons.ts` maps it to the newest matching full version from `api/versions.json` (fetched once per session). Every failure path (CDN down, unknown patch, missing version) degrades to `null` and the grid renders a letter placeholder — avatars never block the app.
- Alternatives:
  - Bundle icons into `data/public/<patch>/` at export time — rejected by the owner: adds ETL work and per-patch image weight for no functional gain while the app already requires network access for its data.
  - CommunityDragon icons — rejected: Data Dragon is the documented static-data source (RIOT_API.md) and its `img/champion/` path is stable and key-free.
- Consequences: one extra small fetch (`versions.json`) per session; avatar availability depends on Riot's CDN, mitigated by the placeholder fallback. `square/` portraits return AccessDenied on this CDN, so the 128x128 `img/champion/` portrait is used.

Owner decision 2026-11-05 (avatar source chosen in session).

### D-054 — Insufficient-data pool champions render as list cards with baseline win rate — ACCEPTED

- Context: pool champions that fail the baseline gate were only summarized in a warning line ("Pool champions not recommended: ..."), so the user could not see them in the "From your pool" list or read a win rate when data exists. SPECS §7.1 already requires unscored pool champions to be listed after the ranked ones.
- Decision:
  1. `insufficientData` entries may carry `winRate`: the baseline `p0` fraction (SPECS §5) for the user's rank bucket, present only when the baseline row has weighted evidence (`games_e > 0`). Missing or empty baseline rows omit it rather than inventing a prior-only 50%.
  2. `DRAFT_RESULT_SCHEMA_VERSION` stays 1: the field is optional and additive.
  3. The web "From your pool" list renders `poolUnavailable` champions after ranked recommendations as cards with a "Not recommended" badge, the reason (insufficient data with `n_eff`/raw games, already picked, or not in the champion catalogue) and the win rate when present. The warning line is removed.
- Alternatives:
  - Show the raw (unshrunk) win rate — rejected: tiny samples can read 0%/100% and contradict the engine's `p0`.
  - Compute the win rate in the web layer — rejected: it would duplicate baseline indexing/weighting logic that belongs to the engine.
- Consequences: SPECS §7/§7.1 updated; UI strings stay centralized; ETL exports and the backtest are unaffected (engine output only).

Owner decision 2026-11-05.

### D-055 — Patch-index implementation details for T-019.b — ACCEPTED

- Context: D-043 fixes the `patches` table and the source ordinal, but leaves implementation choices open: where `patch_index` lives for stored matches, what `currentPatchIndex` is when no snapshot is given, when `patches` is refreshed, and how orphans and catalog drift are handled. The draft below was owner-reviewed; the revisions are part of this decision.
- Decision (implemented 2026-11-06):
  1. `matches.patch` stays a TEXT `major.minor` label; there is no `patch_index` column on `matches` or `match_rejects`. Aggregation and ingestion resolve labels through `patches` (prepared lookup / in-memory map). A `REFERENCES` FK was rejected: the real database can hold labels absent from `patches` until the first refresh, and rebuilding `matches` under `foreign_keys = ON` would cascade-delete `participants`. Instead a regression test asserts no orphan labels exist after ingestion, and read commands report orphans (below).
  2. `currentPatchIndex` = the snapshot's `patch_index` when `aggregate [patch]` is given (promoted even with no stored games at it, as before), else the highest `patch_index` among stored matches. The max in `patches` is NOT used. `loadPatchWindow` returns an empty window (`currentPatchIndex = -1`) when no stored label resolves within the bound.
  3. Ingestion resolves each match label through `createPatchResolver`: one `versions.json` fetch per run, on the first miss (shared with the empty-table retention refresh via `resolver.refresh()`). A failed refresh is a transient player failure, not an `invalid` reject.
  4. `aggregate`, `derive-roles` and `matches` fetch `versions.json` only on a miss — when the explicit snapshot label or a stored label needed for the run is absent from `patches` — at most once per run (`ensurePatchCoverage`). Offline runs work whenever every needed label already resolves.
  5. Graceful degradation on the read path: fetch fails but every needed label resolves -> proceed with a warning; fetch fails and the explicit snapshot label cannot be resolved -> fail with an error naming the label; fetch fails and only stored labels are missing -> proceed, exclude them, and log the excluded match count plus the distinct labels; fetch succeeds but Data Dragon still does not know the explicit label -> reject with a clear error.
  6. Orphan labels are rare and visible: `loadPatchWindow` returns `orphanLabels`/`orphanMatches`; the exclusion path never drops silently.
  7. Ordering is NUMERIC by (major, minor), never string order (`14.10` > `14.9`) and independent of `versions.json` position: `parsePatchLabels` dedupes hotfixes and sorts numerically; unparseable entries are skipped with a warning. `patch_index` is gap-free from 1 and stable: `refreshPatches` verifies the stored table is contiguous and numerically ordered and that every missing label sorts after the newest stored one, then appends — it refuses to renumber or misorder.
  8. `gameVersion` -> label uses the same `major.minor` format as the Data Dragon label (tested on representative strings).
  9. `backtest` copies `patches` into its in-memory database.
  10. `released_at` is removed (migration `014_patches_drop_released_at`): `versions.json` carries no release dates and nothing populated the column.
  11. Reproducibility: `aggregate` records `{ patch, patchIndex, currentPatchIndex, patchesMaxIndex, aggregatedAt }` in `ingest_state` (`aggregate:snapshot`); `export` publishes it as `patch-meta.json` (hashed in `manifest.files`, not schema-validated — the strict manifest schema is unchanged, so existing snapshots stay valid).
- Alternatives: a `patch_index` column on `matches`/`match_rejects` (denormalized, needs backfill and rewrite on catalog changes — rejected, the lookup is cheap and labels are already stored); `currentPatchIndex` = max `patch_index` in `patches` (penalizes all games by a constant when a brand-new patch has no games yet — rejected, the stored-max matches prior semantics); FK `matches.patch REFERENCES patches(version_label)` (rejected, see 1); keeping `released_at` NULL forever (rejected — a permanently empty column is worse than none).
- Consequences: read commands fetch only on a miss; recency follows real patch distance (gaps in collected data count); aggregates written before this change keep working (snapshot metadata is simply absent until the next `aggregate` + `export`).

### D-056 — `matches --refresh`: ingestion scoped to already-ingested players — ACCEPTED

- Context: `matches` orders pending (no/partial cursor) players before done players (D-018) so repeated `--limit` batches walk the whole discovered population. Once `players` has discovered more players than were ingested, there is no way to run a cheap "refresh the set we already collected" pass: a plain run walks all pending players first, and `--limit` can never reach the done players.
- Decision: new boolean flag `--refresh` on `pnpm etl matches`. It restricts the player selection to puuids that already have an ingest cursor for the platform (any status, `partial` or `done`); ordering and `--limit` then apply within that subset. Done cursors keep the D-018 incremental listing (`startTime = lastGameCreation`), so a refresh costs ~1 match-list call per player plus any genuinely new games. `--refresh` combined with `--reset` is a usage error (reset clears the cursors the flag selects on).
- Alternatives: (a) reorder done players first globally — rejected, it would starve pending ingestion; (b) a `--tier`/`--players-file` filter — rejected as more machinery than needed for the weekly-refresh use case; (c) selecting by stored `matches` instead of cursors — rejected, the cursor is the resume mechanism and a stored match without a cursor cannot happen.
- Consequences: `pnpm etl matches euw1 --refresh` refreshes exactly the ingested set (e.g. the top-250 batch) without touching pending players; full-population ingestion remains the default no-flag behavior.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-057 — Scheduled ETL refresh in GitHub Actions with DB state on an orphan branch — SUPERSEDED by D-078

- Context: the owner obtained a Riot **personal key** (no expiry) and wants the pipeline to refresh the database every 12h, persist the ~265 MB SQLite between runs, and auto-publish `data/public` exports. Constraints: the DB is gitignored and >100 MB (GitHub's per-file limit) uncompressed; the deployed site serves only committed `data/public` JSON; ingestion must stay resumable and bounded under the 6h job limit.
- Decision:
  1. State lives on orphan branch `etl-db` as a single gzipped file `DraftOrb.sqlite.gz` (~58 MB, under the 100 MB limit). Each run fetches it, and at the end checkpoints WAL + VACUUMs, re-gzips and force-pushes an **amended single commit** so branch history stays ~58 MB.
  2. The job refuses to run when `etl-db` is missing (a fresh empty DB could otherwise overwrite good state); reseeding is a documented manual git procedure (SETUP.md).
  3. Cadence: cron every 12h (`37 */12 * * *`) + `workflow_dispatch`. Each run: `migrate` → `check-key` → `static` → `matches --refresh` → `matches --limit 100` (bounded pending ingest) → `prune` → `aggregate` → `derive-roles` → `export` → `status`.
  4. Compact/upload steps use `if: always()` so partial progress (cursors, stored matches) is saved even when a pipeline step fails; exports are committed to `main` only on success. `GITHUB_TOKEN` pushes do not trigger `push`-event workflows, so the job dispatches `deploy.yml` via `gh workflow run` (workflow_dispatch is the allowed exception) when exports changed; the workflow holds `contents: write` + `actions: write`.
  5. Secret: `RIOT_API_KEY` (personal key) in Actions secrets; `GITHUB_TOKEN` with `contents: write` covers clone/push of both branches.
- Alternatives: (a) `actions/cache` — rejected: cache entries can only be written from inside a workflow, so the existing local DB could never be seeded; eviction would force a multi-day rebuild. (b) GitHub artifacts — rejected: same seeding problem plus the ~500 MB free storage quota vs ~58-150 MB per run. (c) Cloudflare R2/B2 — viable and more durable, deferred: needs an external account and secrets; revisit if the gzipped DB approaches 100 MB. (d) Committing the DB to `main` — impossible (>100 MB/file). (e) `workflow_dispatch`-only — rejected, the owner wants automatic refresh.
- Consequences: every run costs ~58 MB download + ~58 MB upload; pending-player ingest advances ~100 players/run (~2,648 pending → ~26 days to fill at current cadence); the state branch must never be deleted; if the gzipped DB nears 100 MB, reduce `--per-player`/retention or migrate to R2/B2.

Update (2026-11-07, D-078, D-079): points 1 and 2 (state on the orphan branch etl-db) are SUPERSEDED by D-078. The parts of point 4 about committing exports to main and dispatching deploy.yml are SUPERSEDED by D-079. Cadence, step order, concurrency group, if: always() state upload and the main-only guard stand.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-058 — Retriable `invalid` rejects for unknown patch labels — ACCEPTED

- Context: PR #49 review pointed out that a match rejected `invalid` only because its `major.minor` label was absent from `patches` (D-043/D-055, e.g. Riot returns a match from a patch Data Dragon has not published yet) stays rejected forever: `findRejection` only re-evaluates `patch` rejects, and D-017's update says `invalid` rejects are permanent until `--reset`. The spec does not distinguish label-unknown `invalid` rejects from genuinely broken payloads.
- Decision (assumption, PROPOSED): `findRejection` treats an `invalid` reject that carries a patch label as retriable — it re-resolves the label through the run's patch resolver and drops the reject once the label is known, so the match is refetched and re-evaluated. `invalid` rejects without a label (schema/participant failures), `queue`, `short` and `pruned` rejects stay permanent as before. Related review fixes in the same change: `--reset`/`--reset-tombstones` now run only after `--since-patch` validation succeeds (a failed run no longer destroys cursors or tombstones); `--reset-tombstones` forces done cursors to relist in full AND uncapped so cleared tombstones' matches are actually reachable however old they are; `ingestMatches` reports `stoppedEarly` when the 3-consecutive-failure breaker trips and `etl matches` exits non-zero on it, so scheduled runs never publish a partial refresh (isolated transient failures still exit 0 — the breaker exists to tolerate them); the ETL workflow refuses to run on non-`main` refs so a manual dispatch cannot publish exports to a branch `deploy.yml` does not build.
- Alternatives: (a) a new reject reason + migration — rejected, the label-carrying `invalid` row already identifies the retriable case; (b) revisiting completed cursors on every catalog refresh — rejected, far broader than the rare Data Dragon lag; (c) keeping `invalid` fully permanent per D-017 — rejected, it makes the lag case unrecoverable without a manual `--reset`.
- Consequences: matches rejected during a catalog lag self-heal on a later run once `versions.json` catches up (the rejected match's `gameCreation` never advanced `lastGameCreation`, so incremental listing still returns its id); the "`invalid` is permanent" wording in D-017/SPECS §13 now has this one exception.

Update (2026-11-07, D-079): deploy.yml is retired; the main-only guard stays.

Owner confirmation (2026-11-15, owner review of the DECISIONS_AMENDMENTS status table): the assumptions marked PROPOSED in this entry are confirmed by the owner.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-059 — Rune recommender interpretation details (SPECS §8.1) — ACCEPTED

- Context: T-040 implements the engine side of SPECS §8.1, which leaves several mechanics unspecified: which champions count as "context slots" under partial drafts, what "the same page's win rate in the next broader context" means when the page is absent there, how pages are identified across contexts, and what the adaptation hint contains.
- Decision (assumptions, PROPOSED):
  1. Context slots are the lane-group champions whose role was resolved by §4 inference (fixed or inferred), sorted by descending lane-phase `influence` with the spec tie-breaks (ally before enemy, then role order TOP, JUNGLE, MID, ADC, SUPPORT), capped at `contextSlots`. Prefix keys are emitted for n = selected count down to 1 in the exact `lane:`/`damagemix:`/`global` `context_key` format the aggregator writes. A partial-draft key can only match export data when the known champions coincide with an aggregation prefix; otherwise it misses and back-off continues — it can never produce a wrong match.
  2. Page identity across contexts = all exported page fields (`primaryStyleId`, `subStyleId`, `keystoneId`, `selectedPerkIds`, `statShardIds`); rows describing the same displayed page are merged (weighted counts summed, pick shares added, `players` maxed).
  3. Shrinkage: each page's win rate at a context is shrunk toward the same page's shrunk estimate at the nearest broader context where it has data (recursive, D-021 style); when the page is absent from every broader context, the prior is the pooled (all-pages) estimate of the immediate next broader context; the broadest level shrinks toward 0.5. Prior strength `kRune` = 40 equivalent games (prior, tunable via `RuneConfig`).
  4. A page is scored once, at the most specific context of the chain where it appears; ranking is by that shrunk win rate, tie-break by that context's `pickShare`, then by page key for determinism. `lowData` uses `config.minGames` on the scoring context's `n_eff`; low-data pages are flagged, never dropped.
  5. The enemy damage mix is computed over every enemy board champion (role inference not required), with the same rules as the ETL aggregator (untagged/`NONE` ignored, `MIXED` counts for both, none tagged -> `mixed`).
  6. The adaptation hint reports the `statShardIds` of the most-picked page (by `gamesW`) inside the `damagemix:<mix>` context matching the enemy team; no hint when that context or its shards are absent. The engine does not interpret shard semantics (no armor/MR mapping exists in the data).
  7. Output contract: `RuneRecommendationResult` (`RUNE_RESULT_SCHEMA_VERSION` = 1) with `pages` (top `topPages`, default 3), `adaptationHints`, `damageMix` and `dataAvailable` (false when no export context matches the user's rank bucket).
- Alternatives: (a) shrink toward the broader context's raw `winsW/gamesW` — rejected, a 2-game broader sample would dominate the prior; (b) prior = 0.5 whenever the page is missing in the next broader level — rejected, the pooled context estimate is strictly more informative; (c) emitting lane keys for arbitrary known subsets — rejected, the aggregator only writes influence-order prefixes, so non-prefix keys can never match.
- Consequences: T-041 (runes UI) consumes `RuneRecommendationResult` as-is; T-027.b calibrates `kRune`/`topPages` through the D-023 gate.

Note: kRune = 40 and topPages = 3 are priors; calibrated in T-027.b through the D-023 gate.

Owner confirmation (2026-11-15, owner review of the DECISIONS_AMENDMENTS status table): the assumptions marked PROPOSED in this entry are confirmed by the owner.

Update (2026-11-30, B-114) — ACCEPTED (owner, 2026-11-30): item 4 ranking is amended to apply the B-086 evidence-first rule to rune pages: pages that pass the D-102 evidence gate (`meetsEvidenceGate`: `n_eff` and distinct players) rank before thin pages; within each class the order stays shrunk win rate, then `pickShare`, then page key. Scoring context, `lowData`, `nEff` and the adaptation hint are unchanged. Owner answer to "yes or no on TS-11, TS-16, ..." (translated from French): "EVERYTHING."

Update (2026-11-30, B-118) — ACCEPTED (owner, 2026-11-30): item 4 scoring context is amended, for rune pages, summoner pairs and starter bundles alike: a pick is still scored exactly once, but at the most specific matched context in which it passes the D-102 evidence gate; when it passes in none, at its most specific sighting as before. `winRate`, `nEff`, `players`, `pickShare`, `lowData`, `contextKey` and `contextLevel` all come from that one context, so a shown number and its sample always match. Shrinkage toward the next broader context is unchanged. Rejected alternative: keep the narrow score but label it with the broader sample (the number and its sample would come from different contexts). Implemented once in `packages/engine/src/context-chain.ts`. Owner answer to "yes or no on ... TS-17 ..." (translated from French): "EVERYTHING."

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-060 — PUUIDs are encrypted per API key; `etl rekey` rewrites them on key change — ACCEPTED

- Context: B-062 — after `RIOT_API_KEY` changed (dev key -> personal key), every stored puuid returned `400 Exception decrypting` on all by-puuid endpoints while match IDs kept working. Riot encrypts PUUIDs (and account ids) per key holder (DevRel issues #759, #471, #20), so puuids collected under one key are unusable under another.
- Decision: new `pnpm etl rekey [platform] [--dry-run] [--limit=N]` command. It re-fetches every row of `matches` by match ID (key-independent) under the current key and pairs each stored `participants` row with the fresh payload via a stat fingerprint (team id, champion id, kills, deaths, assists — verified unique per match). The resulting old->new puuid map is applied in one transaction to `participants`, `item_events`, `players` (rename, or merge+delete when the new puuid already exists) and `match-ingest:` cursors in `ingest_state` (rename; drop cursors/players rows whose puuid no scanned match references — they are undecryptable anyway and `etl players` re-creates pending players). Conflicting mappings abort the run before any write; failed match fetches are skipped and reported (re-run is idempotent). Dry run reports the mapping size without writing.
- Alternatives: (a) wipe puuid-bearing tables and re-ingest everything — rejected, loses ~3.6k stored matches' participant stats and all ingest cursors for no benefit since match IDs survive; (b) re-run `etl players` and treat new puuids as new players — rejected, splits `champion_games`/`is_expert` per (puuid, champion) across the old/new puuid of the same account and orphaned cursors; (c) verify each unmapped players row with a by-puuid call — rejected, ~2.6k extra calls for rows that are stale by construction.
- Consequences: after any `RIOT_API_KEY` change, run `pnpm etl rekey` (dry-run first) before `matches`; cost ~1 match-detail call per stored match (~3.6k calls, ~1-2 h on the personal key's 100 req/2 min). Players rows not referenced by any match are deleted and must be re-discovered via `pnpm etl players`. Ops note for the CI state branch: run rekey on the `etl-db` database (or reseed `etl-db` from a rekeyed local DB) — the scheduled workflow itself is unchanged.

Note: back up the DB (or run on a copy) and use --dry-run first. After an API key change, also apply it to the latest state release (D-078).

Update (2026-11-30, B-093): stale `players` rows and `match-ingest:` cursors are deleted only after a complete scan (no `--limit`, no failed match fetch); otherwise they are kept and counted in the log. A rejected API key (`RiotAuthError`) aborts the run before any write.

Update (2026-11-30, B-105): the mapping is also applied to the timeline-era tables `match_participant_ids`, `participant_starters` and `participant_challenges`, in the same transaction. Since B-106, item-build aggregation also resolves timeline participant ids from `item_events`, so a database rekeyed before B-105 recovers with one `pnpm etl aggregate` run.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-061 — Personalization is a third list ("For you"); `score(c)` stays unchanged — SUPERSEDED by D-072

- Context: owner request — the user's own match history should personalize recommendations (champions, runes, summoner spells, items) while the objective "best" lists stay visible. D-024 already established that preference data (the pool) never changes `score(c)`; personal statistics are another preference signal and must obey the same invariant.
- Decision:
  1. The recommendation screen shows three lists: **Best overall** (`recommendations`, always), **From your pool** (`poolRecommendations`, when the pool is non-empty) and **For you** (`personalRecommendations`, when a user profile is loaded). "For you" is a separate engine output produced by a new pure function `personalize(...)`; it receives the unchanged recommendation list, a `UserProfile` data object and the draft context, and never mutates `score(c)`, reasons, ranks or pool fields.
  2. Phase 1 scope: personalization applies to `myRole = SUPPORT` games only; profile games in other roles are ignored by the engine (stored anyway for later phases).
  3. Sparse data (golden rule 8): a "For you" entry without enough personal games is labeled "insufficient data" with its effective sample size; it never gets a fabricated percentage.
  4. `DraftResult` gains an optional `personalRecommendations` field. Whether this bumps `DRAFT_RESULT_SCHEMA_VERSION` is decided in the implementing ticket (additive optional field, likely stays v1 like D-054).
- Alternatives: (a) fold personal win rate into `score(c)` — rejected, breaks the D-024 invariant, the D-023 backtest comparability and the explanations contract; (b) replace "Best overall" with the personalized list — rejected, the owner explicitly wants both; (c) merge personalization into the pool mechanism — rejected, the pool is user-curated champions, personalization is statistical and applies to all candidates.
- Consequences: engine gains a pure `personalize` function and a `PersonalConfig` in `config.ts`; shared gains the `UserProfile`/result schemas (T-080/T-083); SPECS §7.1/§18 and DATA_MODEL are updated. If rejected: the feature reduces to favorites + pool import (D-065) only.

### D-062 — User profiles are produced by an ETL command and exported as JSON; the web app never calls Riot — SUPERSEDED by D-067, D-068

- Context: golden rules 1, 3 and 5 plus D-002 (static site, no backend) and D-006 (no runtime services): the browser cannot hold the Riot API key, so personal match data must be fetched offline and shipped as data files, exactly like the aggregate exports.
- Decision:
  1. New ETL command `pnpm etl user-sync "<gameName>#<tagLine>" --platform EUW1` resolves the Riot ID to a puuid (account-v1, `europe` regional routing for EUW), fetches ranked solo/duo matches (match-v5, queue 420) incrementally — only matches newer than the profile's stored cursor — plus champion mastery (champion-mastery-v4, platform routing). Per game it stores champion, role, ally ADC, enemy support/ADC, enemy team champions, rune page (keystone + full page), items (final and, when the timeline is fetched, build order), summoner spells, win/loss and timestamp (DATA_MODEL.md).
  2. A second step of the same command (or `pnpm etl user-export`) writes one JSON file per profile (`data/users/<puuid>.json`) validated by a zod schema in `packages/shared`, plus recomputes favorites (D-065). The web app only loads these files; the engine receives the profile as a plain data object (golden rule 3).
  3. New SQLite tables `user_profiles`, `user_games`, `user_mastery` (DATA_MODEL.md); resumable like `matches` (D-018 pattern: a per-profile `last_game_creation` cursor).
  4. No new dependencies: `fetch`, `better-sqlite3` and zod are already used.
- Assumptions (PROPOSED, open for owner): (a) queue 420 only, consistent with the main ingestion; other queues are a later option; (b) the match timeline is fetched for synced matches to get the item build order (~1 extra request per game — acceptable for a manual command, flagged as an open question in the retired PROGRESS.md, git history); (c) mastery uses `champion-masteries/by-puuid/{puuid}/top?count=200`.
- Alternatives: (a) browser-side fetch with a user-supplied key — rejected, puts a secret in the browser and burns the personal key's rate limit; (b) LCU/Live Client API for own stats — deferred to E6/E7 and only covers the current game, not history; (c) third-party stats sites — forbidden (golden rule 1).
- Consequences: new shared schemas, new ETL tables/command, new RIOT_API.md endpoints; rate-limit cost is manual and bounded (~2-3 requests per game). The profile selector can only list profiles that were synced — adding a Riot ID requires running `user-sync` (documented limitation).

### D-063 — Privacy and storage of exported user data — SUPERSEDED by D-069

- Context: a profile JSON contains one person's match history (personal data). `data/public/**` is committed and deployed to the static site; `data/` raw/sqlite paths are gitignored.
- Decision:
  1. `data/users/` is **gitignored by default**: synced profiles stay on the owner's machine and are never committed by accident (`.gitignore` gains the entry).
  2. Publishing is explicit: `user-sync`/`user-export` accepts `--publish`, which copies the chosen profile JSON into `data/public/users/<puuid>.json` and regenerates `data/public/users/index.json` (`{ schemaVersion, profiles: [{ puuid, riotId, gameCount, syncedAt, file }] }`). Only profiles the owner deliberately publishes are deployed.
  3. The default profile is `KiriToc#Toc` on EUW1 (owner request); the selector lists whatever `index.json` contains.
- Alternatives: (a) commit all user exports — rejected, personal data in git history and repo bloat; (b) never publish, load profiles via a file picker — deferred as a possible later UX (avoids publishing entirely but complicates the selector); (c) encrypt profiles — rejected, the engine needs plaintext stats and the threat model is a public static file anyway.
- Consequences: the feature works locally out of the box; deploying it for other users requires the owner to publish their own profile. `DATA_MODEL.md` documents both locations.

### D-064 — Personal statistics: recency weighting, Bayesian shrinkage, fallback hierarchy, trust blend — SUPERSEDED by D-073

- Context: the "For you" list must surface champions the user is personally good with without inventing numbers on tiny samples. The method mirrors the repo's existing conventions (`n_eff`, shrinkage, back-off) but on the user's own games.
- Decision (all constants are priors in engine config, tunable later):
  1. **Recency weight** per user game: `w = 0.5^(age_days / HALF_LIFE_DAYS)`, `HALF_LIFE_DAYS = 60`. `age_days` comes from the game timestamp vs the profile's `syncedAt`/export time passed into `personalize` (the engine stays pure — no `Date.now()`).
  2. **Effective sample**: `n_eff = (sum w)^2 / sum w^2`, same convention as SPECS §3.
  3. **Personal win rate** at a context level: `p = (wins_w + K_SHRINK * p_global) / (games_w + K_SHRINK)`, `K_SHRINK = 15`, where `p_global` is the user's own recency-weighted win rate over all in-scope games (Support, phase 1). Small samples shrink toward the user's global rate, not the population's.
  4. **Fallback hierarchy** — use the first level with `n_eff >= MIN_GAMES` (`MIN_GAMES = 3`): L1 same ally ADC + same enemy support; L2 same enemy support; L3 enemy composition tags (hand-written `champion-tags.json` damage/archetype match); L4 role overall (all the user's Support games); L5 champion overall (all the user's games on that champion). A `levelFactor` (L1..L5 = 1.0, 0.9, 0.8, 0.7, 0.6) down-weights broader levels inside the trust formula.
  5. **Trust blend**: `trust = (n_eff * levelFactor) / (n_eff * levelFactor + K_TRUST)`, `K_TRUST = 20`. `metaNorm(c)` is rank-normalized over the complete overall list: `1 - (rank - 1) / (N - 1)` for N > 1 (1 for N = 1) — chosen because `score(c) = sigmoid(x)` clusters near 0.5 and its absolute scale is uncalibrated, while rank position is stable. `personalScore(c)` = the shrunk personal win rate (fraction). `personalizedScore(c) = (1 - trust) * metaNorm(c) + trust * personalScore(c)`. "For you" sorts by `personalizedScore` desc, tie-break overall `rank`.
  6. **Reason badge** per entry: personal WR %, effective games at the matched level, the fallback level used, and `+d vs meta` where `d = round(100 * (p - score(c)))` percentage points against the champion's unchanged meta `score(c)`.
- Alternatives: (a) min-max normalize `score(c)` — rejected, sensitive to outlier candidates; (b) fixed trust regardless of sample — rejected, a 1-game fluke would dominate; (c) shrink toward the population win rate — rejected, the point is the user's own skill; (d) log-odds blending — rejected, the personal term is a rate estimate, not a matchup logit term.
- Consequences: new pure engine module + `PersonalConfig`; golden tests pin the arithmetic (TESTING.md); constants are priors pending a personalization backtest (open question tracked in the retired PROGRESS.md, git history).

### D-065 — Favorites definition and include/only/hide semantics — SUPERSEDED by D-074

- Context: owner request — favorites can feed the champion pool and be filtered/shown in recommendations, without ever touching `score(c)` (D-024 invariant).
- Decision:
  1. **Definition (computed at export time)**: top `favRecencyCount = 15` champions by recency-weighted game count over the user's Support games in the last 90 days, UNION top `favMasteryCount = 5` champions by champion-mastery points. Stored in the profile JSON as `favorites` (combined, deduplicated list plus the two sources).
  2. **Pool import**: the web app offers "Import favorites into pool" which appends missing favorites to the SUPPORT pool (respecting `poolMaxSize` and the existing storage validation). Import is explicit — favorites are never silently added.
  3. **Mode toggle** `favoritesMode`: `include` (default — favorites get a star badge, nothing else changes), `only` (only favorites appear in the recommendation lists), `hide` (favorites are removed from the lists). Modes filter/flag the displayed entries of the engine's complete output; they never change `score(c)`, reasons or ranks, and apply to "For you" the same way.
- Alternatives: (a) auto-sync favorites into the pool — rejected, the pool is the user's explicit choice (D-024); (b) per-champion favorite flags in pool storage — deferred, the derived list covers the request; (c) favorites as an engine input — rejected, filtering is presentation, scoring is untouched.
- Consequences: profile JSON carries `favorites`; web gains the toggle and import action (T-082); SPECS §2.1/§7.1/§18 updated.

### D-066 — Minimum sample sizes and "insufficient data" behavior — SUPERSEDED by D-075

- Context: golden rule 8 — never invent data. Personal statistics are thinner than aggregate data, so thresholds and labeling must be explicit.
- Decision:
  1. "For you" entries need `n_eff >= MIN_GAMES` (3, D-064) at the matched fallback level to show a percentage; below that the entry shows "insufficient data" with its `n_eff` (and level reached), never a number.
  2. Personal runes and summoner spells: "Your best" needs >= 5 games on the champion+setup before showing a rate; below that it shows insufficient data (SPECS §18).
  3. Champions failing the engine baseline gate stay in `insufficientData` as today; personalization does not rescale them.
  4. The insufficient-data state is part of the output contract (sample size always visible), not a UI-only hiding.
- Alternatives: (a) hide insufficient entries — rejected, hides information the user needs; (b) lower thresholds — rejected until real profile volumes are known; revisit with data.
- Consequences: shared result schemas carry the insufficient-data fields; UI renders badges per SPECS §18.

### D-067 — Personalization ships as static data only: no login, no server, no sessions — ACCEPTED, amended by D-096

- Context: the deployment target is GitHub Pages, which serves only static files. An earlier planning pass assumed per-user profiles synced on demand (`user-sync`, D-062) with a possible selector; the owner has now fixed the model: the app is public, there is NO login and NO server, and only the pipeline ever talks to Riot. This supersedes the delivery side of D-062 and the storage side of D-063 (both marked SUPERSEDED).
- Decision:
  1. Visitors never write to any database and never call Riot. All profile data is produced by the GitHub pipeline (D-068/D-070) and exported as static JSON under `data/public/`, exactly like the aggregate exports (D-002).
  2. The Riot key exists only in GitHub Secrets (pipeline) and the local `.env` (development). It never appears in committed files or in the built site; a build-time check enforces this (D-069).
  3. Rejected alternatives (recorded so they are not re-proposed): a login page (impossible on static hosting without a backend); the Riot key as a password (puts a secret in the browser, burns the key's rate limit, violates golden rule 5); server-side sessions or a hosted API (violates golden rules 1 and 2 — no paid hosting, no backend); encrypted profile data behind a password gate (the engine needs plaintext stats and the threat model is a public static file anyway — same reasoning as D-063).
- Alternatives: any server-backed personalization — rejected, contradicts the deployment target and the free-only rule.
- Consequences: personalization is limited to data the pipeline can precompute for configured profiles; there is no per-visitor personalization beyond browser-local state (the pool and favorites toggle, D-074).

Update (2026-11-07, D-079): the premise 'the app is public' is SUPERSEDED; the app is local only. No login, no server, and the key living only in the pipeline stand.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-068 — Profile configuration is declarative and committed; only configured profiles are synced — ACCEPTED, amended by D-096

- Context: with no login (D-067) the set of personalized profiles must be fixed in the repository. The owner wants `KiriToc#Toc` on `EUW1` as the default and only entry for now, but the structure must allow adding more configured profiles later without code changes. Visitors can never add a profile.
- Decision:
  1. A committed, secret-free config file `data/profiles.config.json` lists profiles: `{ schemaVersion, profiles: [{ id, riotId: { gameName, tagLine }, platform, label, options }] }`. Default and only entry: `KiriToc#Toc`, `EUW1`, label shown in the UI (e.g. "KiriToc's picks"). `id` is a stable slug used for the export file name.
  2. New ETL command `pnpm etl profile-sync [profileId] [--publish]` reads the config, resolves each configured profile's puuid (account-v1, regional routing `europe` for EUW1), fetches ranked solo/duo matches (match-v5, queue 420) incrementally via a per-profile cursor (D-018 pattern), plus champion mastery (champion-mastery-v4), stores them in SQLite (DATA_MODEL.md) and exports the anonymized JSON (D-069). `--publish` writes into `data/public/profiles/`; without it the export stays local/gitignored for development.
  3. Adding a profile = adding a config entry and running `profile-sync` (locally or via `workflow_dispatch`). Adding a profile of another person requires that person's consent — noted in the config file docs and SETUP.md.
- Alternatives: (a) visitors type a Riot ID in the UI — rejected, would need a backend/key in the browser; (b) sync every configured profile on every run vs on demand — decided in D-070; (c) environment variables for the profile list — rejected, the config must be reviewable in git and diffable.
- Consequences: new shared zod schemas for the config and the export; new ETL tables/command; `data/profiles.config.json` is committed and validated like the manual tag files.

Update (2026-11-07, D-079): exports are no longer published. --publish writes to data/public/profiles/, which is gitignored; CI packs it into the state release (D-078).

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-069 — Profile exports are public, minimal and anonymized; a build check blocks key leaks — ACCEPTED, amended by D-096

- Context: the profile owner (the repository owner) accepts publishing their own stats. But `profile_games` rows sit next to other players' data, and a careless export could leak other Riot IDs, puuids or match ids, or the API key itself.
- Decision:
  1. Export only minimal aggregated or per-game fields: champion ids, role, ally ADC and enemy ADC/support champion ids, enemy team champion ids, rune page ids, summoner spell ids, item ids in build order, win/loss, timestamp (day precision is enough). NEVER export other players' names, Riot IDs or puuids, and no match ids (they can identify other participants).
  2. The profile owner's own identifiers may appear only in the profile label/riotId block of the config-driven index, which is the owner's explicit choice; the consent rule of D-068 applies to any additional profile.
  3. Size cap: export at most the last 180 days and at most `profileMaxGames` (default 500, config) games per profile; favorites and all statistics are computed over the exported set so the JSON stays bounded (target well under the 5 MB per-file budget of SPECS §10).
  4. A build-time check fails if `RGAPI-` or the configured key value appears in committed files or in the built site output (`apps/web/dist`); documented in TESTING.md and enforced by a ticket (T-092). The check scans for the pattern, not the secret itself.
- Alternatives: (a) export full match rows — rejected, leaks foreign identifiers and bloats the file; (b) no cap — rejected, unbounded growth as the profile ages; (c) rely on code review for key leaks — rejected, a single accident publishes the key permanently in git history.
- Consequences: the exported JSON is safe to commit under `data/public/profiles/`; the anonymization whitelist lives next to the export code and is covered by tests (TESTING.md).

Update (2026-11-07, D-079): exports are no longer public or committed. The anonymization whitelist and the key-leak build check stay as defense in depth; the check also scans data/public before it is packed into the release.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-070 — Profile sync runs inside the existing scheduled pipeline and reuses the `etl-db` state branch — SUPERSEDED by D-078

- Context: the profile tables live in the same SQLite database the scheduled ETL already persists on the orphan branch `etl-db` (D-057). A separate workflow would duplicate the restore/upload machinery; folding `profile-sync` into `etl.yml` reuses it.
- Decision:
  1. `etl.yml` gains a `profile-sync` step (all configured profiles) after `matches --limit 100` and before `prune`/`aggregate`/`export`, so profile games are stored, pruned by the same retention rules where applicable and exported in the same run. `workflow_dispatch` allows a manual sync. Only configured profiles are ever synced — there is no visitor-facing trigger.
  2. Persistence: the same `etl-db` gzip state branch (D-057) — no new storage mechanism. The alternative of committing only the exported profile JSON and re-fetching history every run was rejected: it would re-download the profile's entire match history each run (~2-3 requests per game) and lose the incremental cursor. `actions/cache` and artifacts remain rejected for the same reasons as D-057.
  3. Safety: the job already has `concurrency.group: etl-refresh` with `cancel-in-progress: false`, `permissions: contents: write + actions: write`, the `main`-only guard, `if: always()` state upload and non-fatal publish steps (D-057/D-058). `profile-sync` inherits all of them; a failed Riot call must not wipe existing data — a failed sync keeps the previously exported JSON and the stored rows (export is skipped or the step fails before `data/public` changes; the state branch still saves partial progress via cursors).
  4. Rate limits: profile sync adds ~2-3 requests per new game plus 1 account-v1 and 1 mastery call per profile per run — negligible next to the ~250-player match refresh at 100 req/2 min (RIOT_API.md). Details and the "to verify" items are in RIOT_API.md.
- Alternatives: (a) a dedicated `profile-sync.yml` workflow — rejected, duplicates state handling and could race `etl.yml` on the same DB branch; (b) `actions/cache` for profile state — rejected per D-057; (c) sync on every push to `data/profiles.config.json` only — rejected, staleness between pushes.
- Consequences: one cron cadence refreshes both datasets; the state branch grows slightly (profile tables are small: hundreds of games vs ~3.6k matches).

Update (2026-11-07, D-078): persistence moves from the etl-db branch to release assets of a private repo (D-078).

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-071 — Riot key for the pipeline: GitHub Secrets + local `.env`; expiry and rotation rules — ACCEPTED

- Context: golden rule 5 — no secrets in git. Development keys expire every 24 h, which would silently break a scheduled pipeline; the owner already holds a personal key (no expiry, limits verified 2026-11-06: 20 req/s, 100 req/2 min — RIOT_API.md) stored as the `RIOT_API_KEY` Actions secret.
- Decision:
  1. `profile-sync` reads `RIOT_API_KEY` from the environment exactly like the other ETL commands; in CI it comes from GitHub Secrets, locally from `.env`. `.env.example` documents this (ticket item).
  2. The scheduled pipeline requires a key that does not expire daily: the personal key (current) or a production key if Riot requires one for a public site — **to verify** with Riot's dev portal terms (RIOT_API.md marks it unverified; do not invent policy).
  3. If the key ever changes, stored profile puuids are subject to the same per-key encryption as match puuids (B-062/D-060): `pnpm etl rekey` covers `participants`/`players`; the profile tables need the same treatment — recorded as an open question/ticket note (assumption: `profile-sync` re-resolves the Riot ID to a puuid each run and re-keys `profile_games`/`profile_mastery` by match id + champion, mirroring `rekey`; to be confirmed at implementation).
  4. Manual rotation procedure (documented in SETUP.md): update the GitHub secret and `.env`, run `check-key`, run `rekey`/profile re-key if puuids fail, then let the next scheduled run resume.
- Alternatives: a second dedicated secret for profiles — rejected, one key per project is simpler and the rate budget is shared anyway; committing the key — forbidden (golden rule 5).
- Consequences: SETUP.md gains a "Profile sync" section; the 24 h dev-key expiry is a documented non-option for scheduling.

Note: the Riot terms for a personal key are still to verify. A private, local-only tool lowers the risk but does not remove the need to check.

Update (2026-11-15, D-091): the production-key question in point 2 is resolved — the owner registered DraftOrb as a personal product on the Riot Developer Portal, so the personal key is the pipeline key (D-094 keeps the scheduled cron).

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-072 — The personalized list is labeled with the profile label, never "For you" — ACCEPTED, amended by D-100

- Context: D-061 introduced a third list named "For you" fed by a `UserProfile` the visitor supposedly owns. Under D-067/D-068 the data belongs to a configured profile (`KiriToc#Toc`), not the visitor; "For you" would be misleading.
- Decision:
  1. The recommendation screen shows the personalized list beside "Best overall" and "From your pool", labeled with the profile's label from the config — e.g. **"KiriToc's picks"** (format `<gameName>'s picks`, with the platform shown once, e.g. "(EUW)"). It is never called "For you" and never implies the visitor's own stats.
  2. `score(c)` stays unchanged: the personalized list is a separate engine output (`personalize(...)`, D-073), exactly like the pool never changes scores (D-024 invariant, reaffirmed). `recommendations` and `poolRecommendations` are untouched.
  3. With no profile exported (fresh clone, sync never run) the list is absent and the UI shows nothing — no empty-state noise for visitors.
  4. If several configured profiles are ever exported, a simple selector among them is enough (future, not a ticket now).
- Alternatives: (a) keep "For you" — rejected, factually wrong for visitors; (b) a neutral name like "Personalized" — rejected, hides whose stats drive it; (c) merging the personalized entries into "Best overall" — rejected, breaks the D-024 separation and the objective-vs-personal distinction.
- Consequences: D-061 is superseded; SPECS §7.1/§18 and GLOSSARY use the profile label; UI strings stay centralized.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-073 — Profile statistics: recency weighting, shrinkage, fallback hierarchy, trust blend — ACCEPTED, amended by D-097, D-089

- Context: same statistical need as D-064, but the subject is the configured profile's Support games (phase 1), not "the user's" games. Constants are priors in engine config, tunable later; there is still no personalization backtest (open question).
- Decision (carried over from D-064 with profile semantics):
  1. **Recency weight** per profile game: `w = 0.5^(age_days / HALF_LIFE_DAYS)`, `HALF_LIFE_DAYS = 60`. `age_days` = game timestamp vs the export's reference time passed into `personalize` as an argument (engine stays pure — no `Date.now()`, golden rule 3).
  2. **Effective sample**: `n_eff = (sum w)^2 / sum w^2` (SPECS §3 convention).
  3. **Profile win rate** at a context level: `p = (wins_w + K_SHRINK * p_profile) / (games_w + K_SHRINK)`, `K_SHRINK = 15`, where `p_profile` is the profile's recency-weighted win rate over all in-scope games (Support games, phase 1). Small samples shrink toward the profile's own global rate.
  4. **Fallback hierarchy** — first level with `n_eff >= MIN_GAMES` (`MIN_GAMES = 3`): L1 same ally ADC + same enemy support; L2 same enemy support; L3 enemy composition tags (hand-written `champion-tags.json`); L4 role overall (all the profile's Support games); L5 champion overall (all the profile's games on that champion). `levelFactor` = 1.0/0.9/0.8/0.7/0.6 for L1..L5. The same hierarchy drives the profile's win rate "in the current matchup/setup" shown next to the objective list.
  5. **Trust blend**: `trust = (n_eff * levelFactor) / (n_eff * levelFactor + K_TRUST)`, `K_TRUST = 20`. `metaNorm(c)` is rank-normalized over the complete overall list: `1 - (rank - 1) / (N - 1)` for N > 1 (1 for N = 1) — `score(c) = sigmoid(x)` clusters near 0.5 and its absolute scale is uncalibrated, while rank position is stable (SPECS §5). `personalScore(c)` = the shrunk profile win rate (fraction). `personalizedScore(c) = (1 - trust) * metaNorm(c) + trust * personalScore(c)`. The personalized list sorts by `personalizedScore` desc, tie-break overall `rank`.
  6. **Reason badge** per entry: profile WR %, effective games at the matched level, the fallback level used, and `+d vs meta` = `round(100 * (p - score(c)))` pp against the champion's unchanged meta `score(c)`.
- Alternatives: (same as D-064, still rejected) min-max normalize `score(c)`; fixed trust; shrink toward the population win rate; log-odds blending.
- Consequences: new pure engine module + `PersonalConfig`; golden tests pin the arithmetic (TESTING.md); constants are priors pending a personalization backtest.

Update (2026-11-07, D-080): the 'Reason badge ... +d vs meta' clause is SUPERSEDED by D-080. See also D-076 for the champion-scoped levels.

Update (2026-11-27, D-089, BL-033): the trust-blend formula in item 5 is AMENDED — the default `blendMode: 'logit'` computes `personalizedScore = sigmoid((1 - trust) * logit(metaScore) + trust * logit(p))` with log-odds clamped at `BLEND_EPS = 1e-4`, and insufficient-data entries keep `metaScore` (all entries share probability units). `blendMode: 'rankNorm'` preserves the original `(1 - trust) * metaNorm + trust * p` formula for comparison. `metaNorm` stays defined for the legacy mode and as documentation of the rank normalization.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-074 — Favorites are computed by the pipeline; visitors import them into their browser pool — ACCEPTED, amended by D-096, D-097

- Context: the owner wants favorites derived from the profile's real history, importable into each visitor's own pool, plus a display toggle — all without touching `score(c)` (D-024 invariant).
- Decision:
  1. **Definition (computed at export time)**: top `favRecencyCount = 15` champions by recency-weighted game count over the profile's Support games in the last 90 days, UNION top `favMasteryCount = 5` champions by champion-mastery points. Stored in the profile JSON as `favorites` (combined deduplicated list plus the two sources).
  2. **Pool import**: the web app offers "Import favorites into pool" which appends missing favorites to the visitor's SUPPORT pool (respecting `poolMaxSize` and the existing storage validation, D-024). Import is explicit — favorites are never silently added.
  3. **Mode toggle** `favoritesMode`: `include` (default — favorites get a star badge, nothing else changes), `only` (only favorites appear in the recommendation lists), `hide` (favorites are removed from the lists). Modes filter/flag the displayed entries of the engine's complete output; they never change `score(c)`, reasons or ranks, and apply to the personalized list the same way.
- Alternatives: (a) auto-sync favorites into the pool — rejected, the pool is the visitor's explicit choice (D-024); (b) per-champion favorite flags in pool storage — deferred; (c) favorites as an engine input — rejected, filtering is presentation.
- Consequences: profile JSON carries `favorites`; web gains the toggle and import action; SPECS §2.1/§7.1/§18 updated.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-075 — Minimum sample sizes and "insufficient data" for profile statistics — ACCEPTED

- Context: golden rule 8 — never invent data. Profile statistics are thinner than aggregate data, so thresholds and labeling must be explicit (carries D-066 forward).
- Decision:
  1. Personalized-list entries need `n_eff >= MIN_GAMES` (3, D-073) at the matched fallback level to show a percentage; below that the entry shows "insufficient data" with its `n_eff` (and level reached), never a number.
  2. Personal runes and summoner spells: "Profile's best" needs >= 5 games on the champion+setup before showing a rate; below that it shows insufficient data (SPECS §18).
  3. Champions failing the engine baseline gate stay in `insufficientData` as today; personalization does not rescale them.
  4. The insufficient-data state is part of the output contract (sample size always visible), not a UI-only hiding.
- Alternatives: (a) hide insufficient entries — rejected; (b) lower thresholds — rejected until real profile volumes are known; revisit with data.
- Consequences: shared result schemas carry the insufficient-data fields; UI renders badges per SPECS §18.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-076 — Personalize fallback levels are champion-scoped at every level — ACCEPTED

- Context: SPECS §18.2 / D-073 list the fallback hierarchy (L1 same ally ADC + enemy support … L5 champion overall) without stating explicitly whether L1–L4 filter the profile's games by the candidate champion. Reading them as context-only would make the profile win rate identical for every candidate until L5, which cannot rank champions — the personalized list would be meaningless.
- Decision (implementation assumption, T-095): every level is scoped to games the profile played ON the candidate champion in the SUPPORT role (phase 1 in-scope games, §18.1); the levels widen the matchup context instead — L1 adds ally ADC + enemy support, L2 enemy support only, L3 enemy damage/archetype signature (`damageType:archetype` pairs from `champion-tags.json`, draft signature ⊆ game signature), L4 any context ("role overall"), L5 identical to L4 while only SUPPORT games are in scope (kept distinct for later phases). L3's subset rule (draft signature ⊆ game signature, non-empty draft signature) is likewise an implementation choice — exact tag-set equality was rejected as too brittle for partial drafts.
- Alternatives: (a) context-only L1–L4 — rejected, no per-champion signal; (b) exact enemy tag-set equality for L3 — rejected, never matches partial drafts; (c) per-champion Jaccard threshold — rejected, an unmotivated constant.
- Consequences: `personalize()` in `packages/engine/src/personalize.ts`; golden tests pin the arithmetic; revisit if a personalization backtest suggests different scoping.

Note: this decision clarifies D-073 — every fallback level is champion-scoped, so D-073's L4 'all the profile's Support games' means the candidate champion in any context.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-077 — "Profile's best" runes/spells: page identity, pair normalization, shrinkage prior — ACCEPTED

- Context: SPECS §18.5 asks for the profile's rune pages and summoner-spell pairs per champion "with the same fallback/shrinkage rules" as D-073, but does not define what counts as one "page" or "pair", nor which prior the shrinkage uses.
- Decision (implementation assumption, T-097 engine half):
  1. **Rune page identity** = `(keystoneId, primaryStyleId, subStyleId)`; minor rune picks (`perkIds`) and stat shards do not split pages — they ride along on the first-seen game's payload for display.
  2. **Summoner spells** are an unordered pair normalized to `[min(id), max(id)]` so Flash+Heal and Heal+Flash aggregate together.
  3. **Fallback levels** reuse the D-073/D-076 champion-scoped L1..L5 hierarchy verbatim (same ally ADC + enemy support → enemy support → enemy signature → champion overall), applied per setup instead of per champion.
  4. **Shrinkage prior** is the profile's recency-weighted win rate on that champion (all in-scope games on the champion), not the profile global `p_profile` — a rune page is judged against the champion's own baseline.
  5. **Minimum sample** = 5 effective games (`DEFAULT_MIN_SETUP_GAMES`, D-075) at the matched level; below that the pick reports `insufficientData` with `nEff`, never a rate.
- Alternatives: (a) shrink toward `p_profile` — rejected, too coarse for per-champion setups; (b) include minor rune picks in page identity — rejected, fragments tiny samples; (c) ordered spell pairs — rejected, double-counts the same setup.
- Consequences: `recommendProfileRunes`/`recommendProfileSpells` in `packages/engine/src/profile-setup.ts`; golden tests pin the arithmetic. The two-column UI waits on T-041 (no runes screen exists yet).

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-078 — ETL state lives in release assets of a private GitHub repo — ACCEPTED, amended by D-167

- Context: D-057 stored the gzipped DB on the orphan branch etl-db of the PUBLIC repo, so every match row and participant puuid was downloadable by anyone, and the single amended commit with force-push left no rollback. Cloudflare R2 and Cloudflare Access were rejected because they require a payment method; the owner requires services without one.
- Decision:
  1. A private repo (name configurable, default draftorb-state) with no workflows stores state. Each ETL run publishes a release tagged state-<UTC yyyymmddThhmmZ> with assets DraftOrb.sqlite.gz and public-exports.tar.gz (the contents of data/public).
  2. A run starts by downloading the newest state-* release. If none exists the run fails (D-057 point 2 stands, so an empty DB can never overwrite good state). The first release is created manually from the local DB with the gh CLI; the procedure goes in SETUP.md.
  3. At the end of a run (if: always() for the DB asset): PRAGMA wal_checkpoint(TRUNCATE), then PRAGMA integrity_check must return ok, otherwise nothing is uploaded; then VACUUM, gzip, upload. The exports asset is uploaded only when the pipeline succeeded (D-058 exit-code semantics).
  4. Retention: keep the newest 7 state-* releases and delete older ones (tags included) only after a successful upload.
  5. Auth: a fine-grained personal access token limited to that one repo (contents read/write), stored as the Actions secret STATE_REPO_TOKEN. GITHUB_TOKEN cannot reach another repo. Tokens expire (at most one year): the expiry date is recorded in SETUP.md and the workflow fails early with a clear message if the token is rejected.
  6. The concurrency group etl-refresh (D-070) stays.
  7. Tooling: the gh CLI (to verify: preinstalled on GitHub-hosted Ubuntu runners). No new package dependency.
  8. Migration: after two consecutive successful runs on the new flow, the etl-db branch is deleted from the public repo. Whether GitHub keeps serving the old commits by SHA for some time is to verify; if that matters, the owner asks GitHub support to purge them.
  9. Public logs: the main repo is public, so workflow logs are public and secret masking does not cover other players' data. The ETL must never print other players' Riot IDs, puuids or match ids, nor the profile owner's raw game data, to the workflow log.
- Alternatives: Cloudflare R2 (free tier needs payment details on activation); Backblaze B2 (sources conflict on card requirement, free egress capped at 3x stored data); Storj (free tier is a 30-day trial only); orphan branch in a private repo (100 MB per-file git limit, history growth, force-push); actions/cache and artifacts (rejected in D-057); Hugging Face (free private storage is limited).
- Consequences: the DB is no longer publicly downloadable. About 58 MB down and up per run; 7 copies are about 400 MB plus exports. Per-asset size limit (2 GB) and absence of a total cap are from memory and to verify. The token must be rotated before it expires. If the state repo is deleted, state is lost, so the owner keeps a local copy. Supersedes D-057 points 1-2 and D-070's persistence choice.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

Update (2026-11-17, owner decision): point 9 is applied literally to error messages: Riot API errors redact PUUIDs completely (`[REDACTED]`, like match ids); the former 8-character prefix is no longer logged.

### D-079 — Local-only app: no hosting, no deploy workflow — ACCEPTED, amended by D-099, amended by D-111

- Context: the owner wants the app private and only needs the database refreshed automatically. GitHub Pages on the free plan requires a public repo; Cloudflare Access requires payment details even on its free plan.
- Decision:
  1. The app runs locally (dev server or local build). There is no hosting.
  2. The scheduled pipeline no longer commits data/public to main and no longer dispatches deploy.yml. deploy.yml is removed, actions: write is dropped from the workflow permissions, and data/public (including data/public/profiles) is gitignored.
  3. CI packs the exports into the public-exports.tar.gz release asset (D-078).
  4. New command pnpm etl pull downloads the newest state release and extracts the exports into data/public (uses the gh CLI, no new dependency; downloading the DB asset as well is an implementation option decided in its ticket).
  5. D-067 (no login, no server, key only in the pipeline) stands; only its "public app" premise is superseded. D-069's anonymization and key-leak check stay as defense in depth.
  6. The main repo stays public (code and docs only); only the state repo (D-078) is private.
- Alternatives: Cloudflare Pages + Access (payment method required); Cloudflare Pages with a small custom auth function (works without a card per owner research but adds server-side code, in tension with D-002; kept as a future option if remote access is ever needed); client-side encrypted profile on public hosting (rejected for the same reasons as D-067); Netlify/Vercel password protection (free status not verified).
- Added alternative (2026-11-08): making the main repo private (rejected: the ETL refresh takes about 1 hour per run, and the free monthly Actions minutes of a private repo — about 2,000, to verify — would not cover two runs a day, roughly 3,600 minutes; public repos run Actions for free).
- Consequences: only the owner can use the app, after running pnpm etl pull. Because exports are no longer committed to main, GitHub may disable scheduled workflows in a public repo after 60 days without repo activity (to verify): the owner sets a reminder or the workflow gets a keepalive. Data committed earlier under data/public stays in git history; the owner reviews "git log -- data/public". Supersedes the commit-exports and deploy-dispatch parts of D-057 point 4.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-080 — Personalized-list badge compares against the rank-bucket baseline — ACCEPTED

- Context: D-073's badge computed +d = round(100 * (p - score(c))) pp, which subtracts a champion's meta score from a win rate. D-073 itself says score(c) = sigmoid(x) is uncalibrated and clusters near 0.5, so the number was not meaningful.
- Decision: d = round(100 * (p - w0)) pp, where p is the shrunk profile win rate at the matched fallback level and w0 is the champion's baseline win rate (the p0 fraction of SPECS §5) for the rank bucket selected in the app — the same value D-054 exposes as insufficientData.winRate. The delta is omitted when the baseline row has no weighted evidence (games_e = 0) or the champion fails the baseline gate; a prior-only 50% is never used. The label names the bucket, e.g. "+4 pp vs Diamond avg". score(c), the metaNorm rank normalization and the trust blend of D-073 are unchanged.
- Alternatives: keep the score(c) delta (rejected, meaningless scale); drop the badge (rejected, it is useful context); compare against the profile owner's own bucket (rejected, the badge should answer "how does this profile do against typical players at the bucket the visitor selected").
- Consequences: personalized entries carry an optional baseline win rate and bucket (additive optional field, schema version decision left to the implementing ticket, as in D-054). Limitation: the profile's games may have been played at ranks other than the selected bucket. Supersedes only the "+d vs meta" clause of D-073.

Owner decision 2026-11-07.

Owner decision 2026-11-08.

### D-081 — Threat score interpretations (item gold curve, scaling factor, share shape) — ACCEPTED (owner, 2026-11-29), as design direction

- Context: SPECS §8.2 step 2 defines `threat = a*(K+0.5*A)/(D+1) + b*itemGold/avgItemGold(time) + c*scalingFactor(champion)` but leaves three terms underspecified for T-053.
- Decision (assumptions made while implementing T-053; simplest reading, pending owner review):
  1. `itemGold(p)` = sum of `goldTotal` over the items catalog entries matching `PlayerState.items` ids; unknown ids contribute 0 (never invent gold).
  2. `avgItemGold(time)` = piecewise-linear interpolation over `ThreatConfig.avgItemGoldAnchors` (seconds -> average gold invested in items), a prior curve in `engine/config.ts` since no statistics source exists; the item term is 0 when the interpolated average is <= 0 (e.g. `time = 0`), avoiding division by zero.
  3. `scalingFactor(champion)` = max of the champion tag's true `scaling` flags weighted by `ThreatConfig.scalingFactors` (early 0.4 / mid 0.7 / late 1.0 priors); untagged champions or tags with no flag set get `scalingFactorNeutral` (0.6).
  4. `computeThreatScores` takes the enemy `PlayerState[]` (order-aligned output — `PlayerState` carries no role/id, so role mapping is left to T-054) and returns `{ threats, shares }`; shares are all 0 when the total threat is not positive.
- Alternatives: a real average-item-gold curve from match data (rejected for now — no such export exists; revisit with T-051/T-056 data); scaling factor from champion stats (champion catalog carries no stats — tags are the only champion metadata); per-enemy role-keyed shares now (rejected — would need role inference inside the threat module).
- Consequences: all weights/anchors are priors calibrated only by the D-023 gate, like every other engine parameter. `mid`-phase `threatShares` consumers (T-054) must map the order-aligned shares onto roles themselves.
- Owner ruling 2026-11-29: accepted as design direction with reserves — the thresholds are uncalibrated priors (no T-027.b harness has measured them); when data is thin the analytic fallback stays labeled "rule" per D-103.

### D-082 — Item-build context interpretations (completed-item rule, profile approximation, state buckets) — ACCEPTED (owner, 2026-11-29), amended form (clauses .3/.4 superseded by D-084/D-085)

- Context: T-051 leaves several item-context terms underspecified: what counts as a "completed item" for `item_slot`, how the per-purchase threat-weighted enemy profile is derived offline, the exact state-bucket rule, and the aggregation weight. Assumptions made while implementing; pending owner review.
- Decision (assumptions made while implementing T-051; simplest reading, pending owner review):
  1. **Completed item** = Data Dragon item with empty `into`, not tagged `Consumable`/`Trinket`, **and not tagged `Lane`**; boots count via the `Boots` tag. The `Lane` tag marks the laning-phase family — Doran's-style starters, the support quest line (World Atlas -> Bounty of Worlds -> quest rewards) and lane components — which never advances the completed-item index. Rationale: read literally ("no `into`, not consumable/trinket/ward"), Doran's Blade and World Atlas would count as completed items, so `item_slot = 0` ("starting items") would almost never be populated and the lane-phase k=0 context the D-020/D-022 design is built around would be dead. This is the quest-line rule the ticket asks to be documented: the whole `Lane`-tagged family is treated as non-completed.
  2. `item_events.ts` stores raw timeline **milliseconds**; aggregation divides by 1000 for the 5-minute `time_bucket` and the `laneEndSeconds` phase check.
  3. `profile_key` = enemy champion damage types weighted by `computeThreatScores` shares. Per-purchase enemy KDA/items are not stored anywhere, so threat uses each enemy's **final** KDA and `items_json` with `avgItemGold` evaluated at the purchase second — an approximation; revisit if backtest (T-027.b) shows profile drift matters.
  4. State bucket: `ahead` when `team_gold_diff >= stateAheadGoldDiff` OR `kills_diff >= stateAheadKillsDiff`; `behind` symmetrically; `ahead` is checked first so conflicting signals resolve to `ahead`. Defaults 2000 gold / 3 kills (`ItemContextConfig`, priors).
  5. `item_build` weight = `recencyFactor * reliabilityFactor` only: the table has no rank bucket, so the `expertWeight` kernel does not apply; the D-022 expert gate (`champion_games >= minChampGames` in-window, role-limited mastery fallback) is unchanged.
  6. `lane_key` stores the full influence-sorted lane-context slot list (`lane:` + `formatSlot` entries joined by `|`); the D-022 back-off's first step drops the whole lane dimension at once (unlike rune contexts, which write one row per slot count — `item_build` has no context-level column).
  7. `lane_key` is the empty string outside the `lane` phase (column is `NOT NULL`); the export maps `''` to an absent `laneKey`, never a sentinel.
- Alternatives: store per-purchase enemy profile at ingestion (rejected — needs new `item_events` columns and a second timeline pass; the approximation is cheaper and revisit-able); unweighted enemy damage mix like rune contexts (rejected — D-022 explicitly says threat-weighted); per-backoff-level lane rows (rejected — schema has no level column and rows are additive across `lane_key`).
- Consequences: `item_slot = 0` contexts contain starting-item purchases (Doran's, World Atlas, early components); quest reward items never appear as completed items. All thresholds are priors calibrated only by the D-023 gate. T-056 must reproduce `lane_key`/`profile_key`/`state_bucket`/`time_bucket` with the same engine helpers (`item-context.ts`) or lookups will miss.

Update (Phase B, D-083..D-087): clause .1 amended (generated taxonomy +
path rows), .2 kept, .3 superseded (at-purchase threat via kill_events +
ownedItemsAt, 'unknown' profile), .4 superseded (time-normalized
stateBucket + item_state_scale), .5 kept, .6 amended (laneArchKey
archetype backoff), .7 kept (rank-agnostic, measured in D-087).

### D-083 — Item taxonomy pipeline and path decisions — ACCEPTED (owner, 2026-11-29)

Generated item classes (`data/item-classes.generated.json`, produced by
`etl classify-items` from raw Data Dragon fields `maps`, `inStore`,
`specialRecipe`, `consumed`, `hideFromAll`, `depth`, `requiredChampion`)
plus manual overrides (`data/manual/item-classes.json`). Classes:
`starter`, `quest_line`, `quest_reward`, `jungle_path`, `component`,
`boots`, `completed`, `consumable`, `excluded`. Invariants: `item_slot = 0`
and all completed slots never contain quest-line/quest-reward items;
`quest_reward`/`jungle_path` first acquisitions emit `decision_kind='path'`
rows; jungle pets are path info, not completed items. Disposition of D-082
clauses: .1 amended (taxonomy), .2 kept, .5 kept, .6 amended (archetype
level at export), .7 kept. Update (2026-…, D-083): implemented in
`packages/etl/src/item-classes.ts`, `classify-items` command, migration
018 (`decision_kind`).

### D-084 — Raw timeline facts, kill events, at-purchase threat — ACCEPTED (owner, 2026-11-29)

`item_events` stores raw purchase/undo/sold/destroyed rows keyed by
`participant_id` + `seq` (same-ms duplicates preserved); `kill_events`
stores CHAMPION_KILL facts (killer_pid NULL for non-champion kills,
assist_mask, bounty); `match_participant_ids` maps pid->puuid;
`extractor_runs` makes `etl backfill-timelines` resumable per extractor.
Pseudo participantId 0 purchases (World Atlas) are attributed to SUPPORT
participants lacking that item. Enemy threat profiles are computed AT
PURCHASE TIME from `kill_events` + `ownedItemsAt`; matches without
`kill_events` yield `profile_key='unknown'` (never invented). D-082 .3
superseded (was final-state approximation). Update: implemented in
`timeline-events.ts`, `timeline-extractors.ts`, `timeline.ts`, migrations
017-018.

- Owner ruling 2026-11-29: accepted. Note: attributing pseudo participantId 0
  purchases (World Atlas) to SUPPORT participants lacking that item is a
  heuristic, not a measured fact.

Update (2026-11-30, B-132): the purchase-time enemy KDA reconstructed from `kill_events` includes assists, expanded from the stored `assist_mask`, like the live threat path. Changes `profile_key` of aggregated rows (re-aggregation and re-export needed; no refetch).

### D-085 — Time-normalized state buckets and exported scale — ACCEPTED (owner, 2026-11-29)

`item_state_scale` stores per-(patch, time_bucket) gold-diff standard
deviation (min `minStateMatches` samples). `stateBucket(mode,
' timeNormalized')` divides gold diff by that sd (z >= `stateZAhead` =>
ahead) and falls back to legacy absolute thresholds when no scale exists.
Mode flag `stateBucketMode` on aggregation options; default
`timeNormalized`. D-082 .4 superseded (was fixed absolute thresholds).
Update: `stateBucket`/`item_state_scale` in engine `item-context.ts` and
`aggregate-items.ts`.

Update (2026-11-30, B-120) — ACCEPTED (owner, 2026-11-30): the team gold difference behind `item_events.team_gold_diff`, `item_state_scale.gold_sd`, `state-scale.json` and the `ahead|even|behind` bucket is computed from each participant's `totalGold` (gold earned), not `currentGold` (unspent gold); `currentGold` is used only when `totalGold` is absent. `lane_snapshots` store `gold` from `totalGold`, `cs` as lane minions plus jungle monsters, and `position` as `"x,y"`. `stateAheadGoldDiff` and `stateZAhead` are unchanged (a change would need a D-023 backtest). Stored rows keep the old values until the owner resets the `item-events` and `lane-snapshots` extractor runs, refetches the timelines and re-aggregates. Owner answer to "yes or no on ... TS-14" (translated from French): "EVERYTHING."

Clarification (2026-11-30, B-131) — PROPOSED (gap: D-085 does not define a sample; assumption used): a sample of `item_state_scale` is one value per (match, team, time bucket), the team gold diff at that team's first purchase in the bucket; `minStateMatches` (30, unchanged) is compared with the number of distinct matches, which is also what `sample_count` and `state-scale.json` report. Previously every purchase event counted, so one match could meet the minimum. Changes `item_state_scale`, `state-scale.json` and state buckets: re-aggregation and re-export needed.

### D-086 — Starter bundles and lane archetype backoff — ACCEPTED (owner, 2026-11-29), starter-bundle clause only (lane-archetype clause superseded by D-095)

`participant_starters` stores the net purchased bundle per
(match, participant) within `starterWindowSeconds` (default 45 s, from the
Phase A audit; was 90 s implicit). `starterBundleKey()` produces the stable
"itemId:count" grouping key in the engine. `laneArchKey()` collapses the
exact lane matchup to the most influential champion's archetype for
backoff; the extended chain is exact lane -> archetype -> role -> global.
D-082 .6 amended. Update: engine helpers + `participant_starters` table.

### D-087 — Rank dimension for item_build: measured, deferred — DEFERRED (owner, 2026-11-29)

Phase A sparsity audit showed champion+slot cells are thin (median 2
games); adding a rank dimension would fragment further. Decision: keep
`item_build` rank-agnostic; revisit only if Prompt-2 backtests show rank
interactions. No schema change.

- Owner ruling 2026-11-29: stays DEFERRED — the measured median of 2
  games/cell means the analytic fallback will often trigger, so item advice
  must stay labeled "rule" (D-103).

### D-088 — Pair main-effect adjustment (`pairMainEffectAdjust`) — PROPOSED

Review finding F2: `pairTerm` shrinks the absolute matchup win rate toward
the candidate baseline `p0_c`, so a weak (or strong) opponent contributes a
term shared by every candidate — a constant log-odds shift that inflates
absolute probabilities and slightly distorts calibration. When
`pairMainEffectAdjust` is true, `recommend` computes each known slot's mean
pair term over the candidate set (`pairMainEffects` in
`recommend-terms.ts`) and subtracts it from scored rows only; missing and
lowData rows keep 0, matching the mean interaction of the scored
population. Default `false` in `DEFAULT_CONFIG`; enable only after the
D-023 backtest gate shows improvement. Same treatment for the blind-safety
and lane layers is deferred (lane cells are ~empty; blind is candidate-
dependent through the opponent distribution). Update:
`packages/engine/src/{config,recommend,recommend-terms}.ts`, tests in
`recommend-terms.test.ts` / `recommend-pairs.test.ts`.

Update (2026-11-30, B-141): "the candidate set" above means the roleProb-threshold candidates only (`CandidateSet.roleCandidates`), before pool champions are added. Averaging over pool-only champions let the pool change `score(c)` and reasons, which breaks the accepted D-024 invariant. Without a pool the two sets are identical, so the D-023 backtest is unaffected.

### D-089 — Personalization blend in log-odds space (`blendMode`) — ACCEPTED (owner, 2026-11-27), implemented by BL-033

Review finding F5: `personalizedScore = (1-trust)*metaNorm + trust*p` mixed
an ordinal rank-position value in [0,1] with a win probability. New
`PersonalizeConfig.blendMode`: `'rankNorm'` (legacy D-073) or `'logit'`,
which blends `logit(metaScore)` and `logit(p)` and maps back through
`sigmoid`; insufficient-data entries use `metaScore` directly so all
entries share probability units. Update:
`packages/engine/src/personalize.ts`, tests in `personalize.test.ts`.

Owner approval (2026-11-27): D-089 is APPROVED with these amendments —

1. `blendMode: 'logit'` becomes the DEFAULT (replacing 'rankNorm' legacy
   behavior); 'rankNorm' stays selectable via the config.
2. Log-odds are CLAMPED at the edges: `logit` clamps its input to
   `[BLEND_EPS, 1 - BLEND_EPS]` with `BLEND_EPS = 1e-4` (same scale as the
   engine `eps`) so p = 0/1 never produces ±Infinity.
3. D-073 is AMENDED accordingly (see the update note under D-073).
4. Shrinkage/blend constants (`kShrink`, `kTrust`, `levelFactors`,
   `halfLifeDays`, `BLEND_EPS`) are marked as PRIORS — tunable later, not
   validated claims.
5. Insufficient-data entries keep using `metaScore` directly (per the
   original D-089 text) so all entries share probability units.

Update: `packages/engine/src/personalize.ts`, `packages/engine/test/personalize.test.ts`,
`packages/shared/src/schemas/personalized.ts` (doc comment only).

### D-090 — `pnpm etl tune-priors` grid search — ACCEPTED (owner, 2026-11-29), as amended

New ETL command grid-searches `k0`, `k`, `kLane` on the validation window —
the LAST TRAINING PATCH — never on the frozen temporal holdout used by
`backtest draft` (amendment below; the original text searched the holdout,
which contaminated the D-023 gate). This is the same train-only practice as
D-133: `buildEngineData` excludes the holdout patch and the validation
patch from the aggregate rebuild, and each grid point is one
`evaluatePatch` call on validation-patch rows. Default grid
k0 {10,20,40} x k {20,40,80,160} x kLane {20,40,80}; `--role` restricts
evaluation to one role's players. Results remain in-sample for patch
selection — confirm with `backtest draft` before changing `DEFAULT_CONFIG`.
`s` and `pairMainEffectAdjust` are deliberately outside the grid. Update:
`packages/etl/src/commands/{tune-priors,backtest}.ts`, `cli.ts`.

- Owner ruling 2026-11-29: accepted as amended — the grid search must run on
  the validation window, never the frozen holdout (fix tracked as BL-061 /
  issue #207; implemented 2026-11-29 — the report now carries
  `validationPatch`/`trainingPatches` and a regression test fails if the
  search ever evaluates the holdout patch).

### D-091 — Local-first ETL: schedule disabled, exports + periodic DB backups — ACCEPTED (owner, 2026-11-12), amended by D-094

Owner decision: DraftOrb is registered on the Riot Developer Portal as a
personal product (resolves the Phase 0 UNVERIFIED item). The scheduled
`etl.yml` cron is removed; `workflow_dispatch` remains for manual runs only.
Ingestion, aggregation and export now run locally as the primary path.
Publishing to the private state repo keeps two tiers: small
`public-exports.tar.gz` releases after each local pipeline run, and
`DraftOrb.sqlite.gz` only as periodic backups (the gzipped DB is ~475 MiB
≈ 23% of the real 2 GiB per-file release-asset limit — an earlier "512 MiB
cap" figure was a self-imposed 25% headroom rule, corrected 2026-11-12;
periodic cadence is an ops choice, not a storage constraint). Actions
usage drops to ~0 min/month. Amends D-078/D-079 delivery flow: the pipeline
steps are unchanged, only the trigger and publish cadence move to local.
A dedicated `pnpm etl publish` command (exports tarball + optional DB
backup asset, gh CLI, no new dependency) is ticketed as T-128; until it
lands the runbook in `docs/proposed-etl-schedule.md` documents the manual
`gh release` procedure. Update: `.github/workflows/etl.yml`,
`docs/proposed-etl-schedule.md`, SETUP.md runbook section.

Update (2026-11-30, B-121): `pnpm etl publish --keep N` prunes old `state-*` releases in chronological order (mixed-width tags safe) and never deletes the newest release that carries `DraftOrb.sqlite.gz`, so exports-only publishes cannot remove the last restorable database; deleted releases also drop their tag (`--cleanup-tag`).

### D-092 — Joint regularized draft model (T-123) — PROPOSED, code deleted by D-112, kept as the record of a negative result

`packages/engine/src/joint/` implements a jointly fit logistic model that
replaces the layered heuristic log-odds terms: per-match training rows
scored from team 1's perspective with sparse features — champion main
effects (`role:champ`), ally-pair, ordered enemy-pair, and same-role
lane-vs interaction coefficients — all L2-regularized, full-batch
gradient descent, fully deterministic (fixed row/feature order, fixed LR
schedule, no randomness). `pnpm etl fit-model` builds rows from
`participants`+`matches`, fits on patches < eval patch, and evaluates on
masked drafts (each stored participant is a hidden pick; the other nine
players are known). Validation report (rolling holdout on patch 16.22,
train <16.22 = 10,379 matches, eval = 13,946 matches, 29,198 masked picks,
2026-11-12): joint top1 0.0427 / top5 0.1580 / meanLogProb -4.199 vs
champion pick-frequency prior top1 0.0650 / top5 0.2745 / -3.754; a
joint+pick-prior hybrid (logit + 1.0*log pick count) collapses to the
prior (CI [0, 0.0001]) — the win-probability signal is negligible next to
pick frequency at current data scale (~10k training matches, pair n_eff
~2.3). Layer ablations: noAllyPairs top1 0.0441, noEnemyPairs 0.0447,
noChampMain 0.0395 — removing any layer hurts slightly, so features carry
weak but real signal. Planted-effect simulation (engine unit test)
confirms the fitter recovers an injected synergy. Gate verdict:
`validationStatus` stays `unvalidated`; the export
`data/public/joint-model.json` is written for inspection but no UI or
recommendation path consumes it. Follow-up options: fit on more patches
as the backfill lands, add pick-rate as an explicit feature rather than a
post-hoc blend, or evaluate on win-probability metrics (the existing
draft backtest) instead of pick prediction. Update:
`packages/engine/src/joint/`, `packages/etl/src/joint-fit.ts`,
`packages/etl/src/commands/fit-model.ts`.

### D-092a — Win-probability gate verdict for the joint model — PROPOSED, code deleted by D-112, kept as the record of a negative result

Follow-up measurement (same 16.22 holdout, per-participant masked drafts,
P(team win) protocol matching `etl backtest draft`): joint model log-loss
0.6929 / brier 0.2499 / accuracy 0.5088 vs constant 0.6931/0.5000 and
side-only 0.6924/0.5199. Paired bootstrap ΔlogLoss vs the best trivial
baseline: 95% CI [-0.00002, +0.00149] — includes 0 and the point estimate
is worse than side-only. Ablations: noChampMain is the worst variant
(0.6934), so champion mains carry what little signal exists; pair layers
add nothing measurable. Verdict: at ~10k training matches the joint model
has no win-prediction skill beyond team side — kill criteria from the
external review are met for pairwise/interaction terms. `fit-model` now
gates on this win-probability metric (not pick prediction) and keeps
`validationStatus: "unvalidated"`. Options kept open: refit when the
timeline/challenges backfill and more patches land, or restrict the model
to champion main effects + pick prior. Update: `joint-fit.ts` winProb
evaluation, `commands/fit-model.ts` gate.

### D-093 — Items engine v1: like-for-like backoff + analytic fallback — ACCEPTED (owner, 2026-11-29), as design direction

T-125 core (`packages/engine/src/items/`): `recommendItems` derives the
SPECS §8.2 context (slotIdx from owned completed/boots items, 5-min time
bucket, ahead/even/behind via `stateBucket` with `stateBucketMode`,
threat-share-weighted enemy profile, `lane:`/`laneArch` keys in lane phase
only) then walks `ITEM_CONTEXT_LEVELS`: laneExact → laneArch →
profile+state+time → profile+time → time → champion/slot. The first level
whose merged n_eff clears `minGames` (25) scores items by shrunk WR minus
the pooled context estimate (`kItem` = 40 equivalent games); per-item
`lowData` flags sub-gate rows inside a usable level. When no level clears
the gate the analytic fight-power model (`analyticItemPower`: item stat
components × enemy AD/AP profile × fed-enemy × state multipliers × item
tags) ranks candidates; `analyticEnabled` can disable it for a pure
insufficient-data answer. `avoid` mirrors the bottom of the same scored
list, excluding picks. `lane:` keys need role-tagged draft context
(`ItemLaneContext`) because `GameState` carries no roles — the UI/draft
layer supplies it; absent, lane levels are simply skipped. Remaining
T-125 scope: W(state) win-probability model, quest-reward/path handling,
starter bundles, build plans, modes — the retired ticket backlog
(`docs/TICKETS.md`) is in git history; current scope per GOALS.md.

- Owner ruling 2026-11-29: accepted as design direction with the same
  reserves as D-081 — thresholds are uncalibrated priors and the analytic
  fallback stays labeled "rule" per D-103.

Clarification (2026-11-30, B-138) — PROPOSED (gap: D-093 says only "slotIdx from owned completed/boots items"; assumption used): the engine indexes the next purchase the way the ETL stores `slot_idx` (completed items owned after the purchase): slot 0 only when no completed item is owned and `time <= starterWindowSeconds` (45 s), otherwise completed items owned + 1; at `ITEM_QUEST_SLOT_IDX` (7) or more the inventory is full and `recommendItems` returns no picks. Previously the engine read the previous slot's statistics and offered starters at any game time with no completed item. Not reachable from the shipped app (only `scripts/items-smoke.ts` and tests call `recommendItems`).

### D-094 — Public repo + scheduled ETL cron — ACCEPTED (owner, 2026-11-13)

Owner decision: the repository may go public. This removes the binding
constraint behind D-091 — GitHub Actions on public repositories has
unlimited standard-runner minutes, so the ~2,000 min/month private-repo
budget no longer applies and the `etl.yml` cron is re-enabled
(`37 */12 * * *`, every 12h). Nothing sensitive moves into the public
repo: the SQLite database stays gitignored, never enters git history,
and is only ever transferred as an asset of `state-*` releases in the
PRIVATE state repo (workflow artifacts are not used for it — public-repo
artifacts are publicly downloadable). `RIOT_API_KEY` and
`STATE_REPO_TOKEN` remain Actions secrets. Local ingestion via
`pnpm etl` remains supported and the overlap guard documented in
`docs/proposed-etl-schedule.md` still applies. Amends D-091: the trigger
returns to schedule; the two-tier publish model (small exports every run,
DB backup each run under `if: always()`) is unchanged. Update:
`.github/workflows/etl.yml`, SETUP.md.

### D-095 — Lane archetype as threat/need vector + pooled shrinkage — ACCEPTED (owner, 2026-11-29), as direction + log-loss gate

External review (2026-11-13) of the D-086 `laneArchKey` design: keying the
archetype off the first lane-key slot (ally ADC) with support-only tags can
never produce a value, and a single champion label is the wrong abstraction
for a 2v2 lane. Amends D-086's lane-archetype clause (starter bundles and
the rest of D-086 unchanged).

Decisions:

- **Lane shape = two coarse axes**, not one label: `enemy_threat`
  (hard_engage > poke > all_in > scaling, priority-ordered rules over enemy
  support + enemy ADC tags) and `ally_need` (needs_peel /
  self_sufficient_mobile / all_in, from ally ADC `range`, `mobility`,
  `burst`, `hardEngage`). Damage type stays its own context dimension.
- **Tag scope**: hand-tag only the ~30 meta ADCs on the subjective axes;
  `range`/`damageType` derive from Data Dragon where possible. Untagged or
  ambiguous champions map to `unknown` and are excluded from pooling —
  never guessed. New optional tag fields `mobility`, `burst` added to
  `championTagsSchema` (SPECS §6).
- **Pooling = hierarchical shrinkage**, not a hard backoff level:
  `p = (n·p_child + k·p_parent)/(n+k)` down a measured ladder
  (laneVector -> enemyThreat -> noLane -> subjectArchetype -> role/global).
  Every exported estimate carries its provenance level and effective n.
- **Adoption gate**: pooled-hierarchy vs additive-lift model compared on
  held-out log-loss (split by match id, never by participant); only levels
  that improve held-out loss ship. Same D-023 gate philosophy.
- **Known interim state**: `laneArch` in v4 exports is always empty until
  this lands — documented gap, not a bug. `laneArchKey()` stays for
  compatibility but is superseded by the vector rules.

Open: exact `enemy_threat`/`ally_need` rule tables, whether subject-side
(support archetype) pooling beats lane-side at current n, interaction
terms (enemy engage x immobile ally) — all resolved by the log-loss gate.

- Owner ruling 2026-11-29: accepted as direction + gate — `laneArch` is
  always empty in exports v4 and the log-loss gate has not passed, so this
  stays design direction pending that gate.

### D-096 — Product audience: one player, shareable code — ACCEPTED (owner, 2026-11-15)

The tool is for one player (KiriToc, Diamond, EUW1). The code may be shared; the player's profile and pool stay local. Shared aggregate statistics contain no PUUIDs and may be published; profile data stays private. PUUIDs are encrypted per API key (D-060), so another user cannot reuse this database and needs their own key for profile sync. Amends D-067, D-068, D-069, D-074 (remove the "public app" and "visitor" premise).

### D-097 — Role scope: Support, Top, Jungle in full; ADC and Mid minimal — ACCEPTED (owner, 2026-11-15)

Usage is about 70% Support, 29.5% Top/Jungle, 0.5% ADC/Mid. Supersedes D-005. Amends D-023 (backtest runs for SUPPORT, TOP, JUNGLE), D-073 and D-074 (profile scope is no longer Support-only). ADC and Mid get champion-level statistics only until a later decision.

### D-098 — Restart the code, keep the data pipeline — ACCEPTED (owner, 2026-11-15), amended by D-115

Restart the engine and app from GOALS.md. Keep the SQLite database and the scheduled pipeline (D-003, D-094). A time-boxed audit judges existing modules by interface (database schema, export formats) as keep / rewrite / delete. The implementation language is decided after the audit. Amends D-001 ("TypeScript everywhere" no longer binding for the desktop shell). No PROPOSED decision is implemented before owner approval.

### D-099 — Windows 11 desktop program; data fetched online at launch — ACCEPTED (owner, 2026-11-15), amended by D-111, amended by D-115

The app is a light, fast-starting Windows 11 program that may be compiled locally. It downloads the latest data at launch. Supersedes the "static site / local dev server" parts of D-002 and D-079 (the no-hosting rule stands). Recommended data location (open, pending the first ticket): shared aggregates as a public release asset (no token needed), profile data private. Note: `pnpm etl pull` currently relies on the GitHub CLI and a private repo (D-079).

### D-100 — Build order and version 1 — ACCEPTED (owner, 2026-11-15)

Priority order: (1) champion pick screen, (2) runes and summoners with starters, (3) in-game items with auto-fill. Version 1 is the pick screen with an "Unvalidated model" label (D-023). The player's own record appears as a badge on each champion card; the blended "my results" ranking moves to version 2. Amends D-072 (the third list "KiriToc's picks" is not in version 1).

### D-101 — Pool: per role, champion x roles, highlight only — ACCEPTED (owner, 2026-11-15), amended by D-114

The pool editor lets the player pick a champion once and tick the roles it applies to. Pool champions are highlighted, never filtered or boosted; "From your pool" stays above "Best overall" with "In pool" tags and both ranks. The pool is stored by the program, not browser localStorage. Amends D-024; D-053 (champion portraits next to names) stands.

### D-102 — Evidence rule for runes, summoners and items — ACCEPTED (owner, 2026-11-15)

Keep the expert filter (D-022). Add a per-player cap on each player's weight within a context and a minimum number of distinct players behind any number. Show win rate and pick share separately. "Master+ only" is an optional toggle, off by default. Collect extra data for the champion-role pairs in the player's pool (pool-driven collection); the draft ranking keeps using broad data. Values for the cap and minimum are set by the backtest. Amends D-021, D-022, D-045.

BL-013b measured values (patch `16.22` evidence audit, `docs/reports/bl-013-evidence-rule.md`): `evidencePlayerWeightCap = 30` weighted games per player per context row, `evidenceMinDistinctPlayers = 3`, `evidenceMasterPlusOnly = false`. Revisit with the rune/item holdout harness (T-027.b).

### D-103 — Thin-data fallback — ACCEPTED (owner, 2026-11-15)

When data is too thin: picks and runes show a broader statistic (for example the champion's win rate in that role), clearly labeled; items show a rule-based suggestion (D-093 analytic fallback), clearly labeled as a rule. D-054 stands. D-087 measured a median of 2 games per champion-and-slot cell for items.

### D-104 — Enemy roles and "safe" pick — ACCEPTED (owner, 2026-11-15)

Enemy champions are entered without roles; the tool infers roles with a confidence and the player can override (SPECS §4; D-050 stands). "Safe" means: counter the known opponent; with no opponent known, a pick that is hard to counter (D-030 blind safety).

### D-105 — Auto-fill from the game client — ACCEPTED (owner, 2026-11-15)

Draft and in-game data are read from the LCU and the Live Client Data API. Screenshot import is dropped from the plan and kept only as a fallback if client access is not allowed or does not work (D-007 stands). First ticket of the live phase: read Riot's policy on in-game advice tools and record the result in DECISIONS.md. Gold is not exposed for other players, so win/lose/even is an estimate; the threat score (D-081) uses kills, deaths, assists and items.

### D-106 — Bans and item slots — ACCEPTED (owner, 2026-11-15)

Bans come from the draft screen. Version 1 has a manual bans input; banned champions are excluded from recommendations and from enemy role assignment. Since patch 26.1 the ADC role quest moves boots into a separate seventh slot (6 items plus boots); mid gets free tier 3 boots; Support gets a role-quest slot for up to 2 Control Wards. Build display rule: up to 6 inventory items including boots, and ADC gets boots as a seventh slot after the quest. D-082 and D-083 (item slots, quest items) must be extended to these role quests. Top's quest upgrades Teleport; check the effect on summoner advice in the runes and summoners phase.

### D-107 — Look and feel — ACCEPTED (owner, 2026-11-15)

Visual direction C (light, clean, large targets) with a light/dark toggle that remembers the last choice. Assumption: the first launch follows the Windows theme. The style canvas lives at the artifact link shared in the interview.

### D-108 — Patch naming — ACCEPTED (owner, 2026-11-15)

The interface shows the public patch name (for example 26.22). Internal data keeps Riot's data label (for example 16.22) as `major.minor`. The mapping appears to add 10 to the major number; this is unverified and needs a check against Data Dragon before it is coded. Amends D-043.

### D-109 — Handling of the 14 PROPOSED decisions — ACCEPTED (owner, 2026-11-15), amended by D-112

None is auto-approved; each needs an explicit owner OK when its phase starts.

- Items and live game, kept as design direction: D-081, D-083, D-084, D-085, D-086, D-093.
- Fold into the items rewrite: D-082, D-087, D-095.
- Version 2: D-089 (approved by the owner 2026-11-27, implemented by BL-033).
- Draft-model experiments, used only by the backtest until validated: D-088, D-090, D-092, D-092a.

### D-110 — ETL state upload gated on snapshot integrity — ACCEPTED (owner, 2026-11-15)

Amends D-078 point 3: the `DraftOrb.sqlite.gz` upload now runs only when the "Compact and check database" step succeeds (`steps.compact.outcome == 'success'`). Pipeline-step failures still save partial progress (compact succeeds -> upload proceeds), but a failed/torn snapshot is never published (B-070). The compact step additionally refuses to snapshot while another process holds the DB and treats gzip's "file size changed while zipping" warning as fatal; `timeout-minutes` raised 300 -> 360 after a backlog run hit the cap.

### D-111 — Shared aggregates are public — ACCEPTED (owner, 2026-11-15)

Amends D-079 and D-099: the shared aggregates (`data/public/<patch>/` tree and `latest.json`) are published as a public release asset that anyone can download with no token; the exact host (the public main repo or a dedicated public repo) is decided by the aggregates-publishing ticket. `profiles/` (it contains the owner's Riot ID) and the SQLite database stay private. AUDIT.md section 5e verified the export tree contains no PUUIDs, match ids or foreign player names.

### D-112 — Delete the joint draft model code — ACCEPTED (owner, 2026-11-15)

Amends D-092 and D-109: delete the joint draft model code — engine `joint/`, ETL `joint-fit` and `fit-model`, the `joint-model.json` export and their tests. D-092 and D-092a stay in this log as the record of the negative result (both validation gates failed, no consumer). This overrides D-109 for D-092 and D-092a only (D-109 kept them as backtest experiments); D-088 and D-090 are unchanged.

### D-113 — Keep the raw data and the ETL timeline extraction — ACCEPTED (owner, 2026-11-15)

Keep the raw data and the ETL timeline extraction (`item_events`, `kill_events`, `lane_snapshots`, `participant_challenges`, `participant_starters`). The engine items layer is a rewrite in v3. D-081..D-087, D-093 and D-095 stay PROPOSED and follow D-109; each needs explicit owner approval when the items phase starts. Do not delete the raw tables.

### D-114 — Public versioned champion pool file — ACCEPTED (owner, 2026-11-15)

Amends D-101 (storage and sync mechanics) and feeds D-102 (pool-driven collection). Owner approval (translated from French): "Yes, we can version the pool". The player's champion pool is versioned in the public repo as `data/pool.config.json` (secret-free, zod-validated, `schemaVersion`, champion ids per role with an optional display name), following the pattern of `data/profiles.config.json` (D-068). The program stays the source of truth for the screen; an "Export to repo file" action writes the file and the user commits it; the program warns when its pool and the repo file differ; the scheduled pipeline reads only the repo copy; the pool never changes scores (D-101). The repo is public, so the pool list is public.

### D-115 — Language and shell: TypeScript engine with a Tauri shell — ACCEPTED (owner, 2026-11-15)

Amends D-001, D-098 and D-099. TypeScript engine with a Tauri shell for the Windows 11 program. The Windows spike (issue #68) validates it against owner-confirmed thresholds; the starting thresholds from AUDIT.md section 6 (start under about 3 s, idle memory under about 400 MB) are estimates and need owner confirmation after measurement. The owner's criterion is performance and changing later stays possible (full Rust once the ranking is validated, or Electron as fallback). Owner approval, verbatim: "Performance only, but I can still change it later." (owner quote, translated from French) AGENTS.md rule 4 amendment: the no-compiler native-dependency rule stays for `packages/shared`, `packages/engine`, `packages/etl` and tooling; the Windows desktop shell may require the Rust toolchain for Tauri.

### D-116 — Desktop spike dependencies: Tauri v2 + Vite — ACCEPTED (owner, 2026-11-16)

BL-002 (issue #68) introduces the first desktop-shell dependencies: npm `@tauri-apps/cli` ^2.9 (dev-only, MIT/Apache-2.0) and the Cargo crates `tauri` 2.12 + `tauri-build` 2.x (MIT/Apache-2.0, ~400 transitive crates locked in `apps/desktop/src-tauri/Cargo.lock`), plus `vite` ^6 reused from `apps/web` (already in the repo). Rust toolchain (rustup, MSVC) is required to compile the shell per the D-115 amendment of AGENTS.md rule 4; it does not affect `packages/shared`, `packages/engine`, `packages/etl` or tooling. `withGlobalTauri` is enabled only for the spike; the real app should import `@tauri-apps/api` instead. Measurements and the GO/NO-GO recommendation are in `docs/reports/bl-002-tauri-spike.md`; the owner confirmed the GO on 2026-11-21 with adjusted thresholds (cold start < 3 s, idle memory < 400 MB, `recommend()` < 5 ms per call on real data) — see the report's "Owner confirmation" section.

Update (2026-11-17, BL-010a): the app skeleton adds npm `@tauri-apps/api` 2.12.4, pinned exactly (2.12.5 was published less than 7 days before; the `invoke` bridge that replaces `withGlobalTauri`; MIT/Apache-2.0, free, small JS-only package with no runtime dependencies), plus `react`, `react-dom`, `tailwindcss` and `zod` at the same version ranges as `apps/web` and `packages/shared`. No new Rust crates. `withGlobalTauri` is now off.

### D-117 — Patch label mapping verified for the 16.x series (BL-019) — ACCEPTED (owner, 2026-11-17)

Implements D-108 as amended by the owner on 2026-11-16 (issue #84: the UI shows BOTH the public name and the internal Riot data label).

- Method: two anchors checked against primary sources on 2026-11-17. (1) Current patch: Data Dragon `api/versions.json` newest entry `16.22.1` and the official "Patch 26.22" notes (AUDIT §5b). (2) Season start: the official "Patch 26.1 Notes" (leagueoflegends.com, published 2026-01-07) introduce the items Bandlepipes, Protoplasm Harness and Bastionbreaker; these names are present in Data Dragon `16.1.1/data/en_US/item.json` and absent from `15.24.1`. Data Dragon lists exactly `16.1.1` … `16.22.1` (22 versions) and the public series runs 26.1 … 26.22, so both series are contiguous and aligned at both ends.
- Rule: internal major 16 ↔ public major 26 with the same minor (`16.N` → `26.N`). Any other major (15.x and older, 17.x and later) is unverified: the UI shows the internal label only and marks the public name as unknown. 2025 (15.x) public names used a different scheme and are not mapped.
- No code path compares version strings for ordering (SPECS §12); the mapping is a pure label transform.

### D-118 — Desktop data hand-off choices (BL-006) — ACCEPTED (owner, 2026-11-17)

Implements D-114 and D-101 for the desktop program; the full contract is SPECS §19. Owner choices from the 2026-11-17 interview:

- One setting, the local repo folder: the program derives `<repo>/data/public/profiles/` (private profile export, read-only) and `<repo>/data/pool.config.json` (public pool file) from it, instead of two separate settings.
- When `index.json` lists several profiles, v1 always uses the first entry (no profile setting).
- When the program pool and `data/pool.config.json` differ, the program only shows a warning; import from and export to the repo file stay manual actions in the pool editor (no automatic import, even when the program pool is empty).
- Sign-off: the owner validated SPECS §19 as a whole on 2026-11-17 ("Approved as written"); BL-016a and BL-018 may build on it.

### D-119 — Personal-record badge counts raw games, minimum 5 (BL-018) — ACCEPTED (owner, 2026-11-17)

Implements the v1 badge of D-100/SPECS §18 within D-075 (sample size always visible, never an invented number).

- Scope: the profile's games on the champion **in the role being drafted** (champion + role, consistent with the per-role pool of D-101), from the profile export read per SPECS §19.2 (already bounded to the last 180 days and at most `profileMaxGames` games, D-069).
- Counting: raw games and raw win rate (no recency weighting, no shrinkage). The badge always shows the game count; the win rate is shown only from **5 games** up (same threshold as D-075 point 2 for "profile's best" runes and spells); below that it shows "Not enough data" with the count; no profile export loaded → "No data".
- The badge never changes `score(c)` or ranks (D-072, D-101). The v2 personalized list keeps its own weighted rules (D-073).

### D-120 — PR titles carry exactly one work item id: BL-xxx or B-xxx — ACCEPTED (owner, 2026-11-17)

Owner delegated the choice ("choose, best practice"; translated from French). Amends the BL-008 (issue #111) acceptance criterion "PR titles without a BL-xxx ticket id fail".

- Rule: a pull request title must carry exactly one work item id: a backlog ticket `BL-<n>` (optionally one lowercase letter, GitHub issue) or a bug `B-<nnn>` (`docs/BUGS.md`). Repeating the same id is fine; two different ids fail (one work item = one PR). Enforced by `scripts/check-pr-title.mjs` in the CI `safety` job.
- Why: every change stays traceable to one tracked item, and bug fixes keep their single source of truth in `docs/BUGS.md` instead of a duplicate GitHub issue per bug.
- Bug PRs reference their `docs/BUGS.md` entry in the body instead of `Closes #n`; the entry records the fix and the regression test (TESTING.md).

### D-121 — Legacy web app frozen until deletion — ACCEPTED (owner, 2026-11-17)

`apps/web` is frozen until it is deleted: no new features and no alignment with new contracts or decisions (e.g. the `banned` pool reason label, the D-117 dual patch label, the 300-line convention for `DraftScreen.tsx`). The only allowed changes are the minimum needed to keep `pnpm check` green when shared contracts change. All product work goes to `apps/desktop` (D-115). Review findings on `apps/web` are closed as "frozen" unless they are security issues.

Deleted 2026-12-16 (BL-083, #281): `apps/web` and its wiring are gone; `apps/desktop` is the only app.

### D-122 — DB size alert thresholds and raw-timeline retention plan — ACCEPTED (owner, 2026-11-21)

Report: `docs/reports/bl-007-db-size.md` (state release `state-20261112T1035Z`, DB 1.208 GiB / ~209 MiB gzipped (local `gzip -6` estimate; the published asset size is authoritative), ~81% derived aggregate tables + ~19% raw `participants`, all raw timeline tables empty).

Thresholds (issue #110 comment, 2026-11-16, confirmed 2026-11-21): two levels — **1 GiB = alert, 1.5 GiB = retention decision required** — measured on the **published gzip asset** (the constrained resource, ~10% of the 2 GiB limit today), plus a **growth-rate trigger**: months until the 2 GiB release-asset limit (D-091) at the current pace matters more than absolute size. The DB file size is a secondary signal only (already ~1.2 GiB). Growth pace is computed as the delta between two consecutive `state-*` release assets; until two post-backfill snapshots exist, the backlog-bounded projection in the report (~350–450 MiB expected) is the substitute pace.

Retention/prune plan for the raw timeline tables (`item_events`, `kill_events`, `lane_snapshots`, `participant_challenges`, `participant_starters`, `item_build` inputs):

- Keep raw events for a **rolling window aligned with the D-044 match-retention window** (`--keep-patches`, currently 20 patches) — owner choice 2026-11-21 over a shorter 8-patch window.
- Prune only **after** the derived aggregates that consume them (`item_build`, `entity_change_scores`, lane/item contexts) have been rebuilt for the retained window; pruning raw rows never changes `data/public` exports, which come from aggregate tables.
- **Personal-data minimization**: `item_events`/`kill_events`/`lane_snapshots`/`participant_challenges` carry `puuid` columns — the largest PII surface in the DB. A rolling window bounds it; `participants.puuid` (encrypted) stays as the aggregation input.
- **Amends D-113** (owner-approved 2026-11-21): windowed pruning of raw _rows_ is allowed (tables kept, rolling window above). No row is deleted until the pruning command exists and the owner triggers it; D-113's "do not delete the raw tables" still holds for the tables themselves.
- VACUUM needs up to 2× free space on the runner; schedule compaction inside the existing time budgets.
- Follow-up (not in this PR): wire `pnpm etl check-state-private` into a scheduled workflow using the state-repo token already present in `etl.yml`, so the private-repo guarantee is enforced automatically.

Update (2026-11-30, B-107) — ACCEPTED (owner, 2026-11-30): `pnpm etl prune` (already scheduled, and already cascading into `item_events`, `kill_events`, `participant_starters` and the other FK tables) also deletes the `participant_challenges` and `lane_snapshots` rows of each pruned match, and sweeps orphan rows of those two tables (no `matches` row) on every non-dry run; `--dry-run` only counts them. The reject paths of `matches` delete them with the match. No schema migration: the two tables keep no foreign key. Owner answer (translated from French): "Entire scope." Approved as part of the full review scope on 2026-11-30; the text of this entry was not individually reviewed by the owner.

### D-123 — Public aggregates host: rolling `data-latest` release on the main repo — ACCEPTED (owner, 2026-11-25, BL-004)

D-111 delegated the host choice to this ticket. Accepted contents (confirmed at PR #140 review):

- **Host**: the public main repo (`kiritoc/draftorb`, i.e. the `origin` remote), not a dedicated repo — no new infrastructure, `gh release` works today, and release noise is minimal (one rolling tag).
- **Tag/asset**: rolling tag `data-latest` (override `--tag`) with a single asset `aggregates.tar.gz`; each publish uses `gh release upload --clobber`, giving a stable URL `releases/download/data-latest/aggregates.tar.gz` for the app. Patch history is not kept as releases (the data is regenerable; the private state repo keeps the audit trail).
- **Contents**: `latest.json` + the `<patch>/` tree selected by `latest.json` (other patch dirs are not packed) + `champion-tags.json` at the archive root (public curated data the engine needs for `RecommendData.tags`); `profiles/` and SQLite excluded by path rule and verified by a content scan (PUUID-like + `RGAPI-`) before packing.
- **Command**: `pnpm etl publish-public` (`--dry-run` builds and scans without uploading, `--out=path` writes the tarball locally). `pnpm etl pull`/`publish` (private state repo) are unchanged.

### D-124 — Desktop aggregate download uses `tauri-plugin-http` (BL-010b) — ACCEPTED (owner, 2026-11-25)

GitHub release assets (`release-assets.githubusercontent.com`) do not send `Access-Control-Allow-Origin`, so the webview's `fetch` is CORS-blocked even though the URL is public. Options weighed: a custom Rust download command (more bespoke code, progress reporting, atomic write and hash check Rust-side), a CORS-enabled mirror (extra hosting), or the official plugin.

- npm `@tauri-apps/plugin-http` ^2.9.0 and Cargo `tauri-plugin-http` 2.9 (MIT/Apache-2.0, free; versions pinned together — the Tauri CLI warns when they diverge): requests run in Rust, no CORS. `apps/desktop/ui/src/data/aggregates.ts` uses its `fetch` only when `isTauri()`; the plain-browser path keeps the native `fetch` (dev/tests). The plugin scope is checked on the initial URL; `reqwest` follows redirects without re-checking, so the release-asset hosts are likely unreachable surplus — to be verified on the Windows spike and the allowlist tightened to `github.com/.../data-latest/*` if confirmed.
- Capability `http:default` scoped to `github.com/.../data-latest/*`, `release-assets.githubusercontent.com/*` and `objects.githubusercontent.com/*` in `src-tauri/capabilities/default.json`; `core:default` added for the window. The CSP `connect-src` hosts stay broader than the allowlist on purpose: plugin requests bypass webview CSP anyway, and tightening is deferred to the same spike check.
- Plain `fetch` stays for ddragon images (img-src, no CORS needed) and any future CORS-enabled endpoints.

- Integrity: the tarball's manifest copy lists every archive entry with sha256 — including the root files `latest.json` and `champion-tags.json` as `/name` entries added by `publish-public` (`augmentManifestWithRootFiles`). The desktop loader is fail-closed: a missing hash, a hash mismatch or an uncovered tar entry rejects the archive. `manifest.json` itself is the trust root (it travels inside the same HTTPS asset); whole-asset replacement is bounded by GitHub release integrity, not by this scheme.
- Cache: files land under `<config>/data-cache/` via `data_cache_*` commands; root files and `cache-meta.json` are written last and old patch dirs are pruned after commit, so a mid-download crash leaves either the previous consistent cache or a detectable `latest.json`/meta mismatch (treated as no cache).
  Update (2026-11-30, B-112): a same-patch refresh used to pass that check while mixing two releases. The download now blanks `latest.json` before its first data write and restores it after every other file (then writes `cache-meta.json`), loaders treat a blank pointer as no cache, and the meta check also compares `generatedAt`. An unchanged release (same patch, `generatedAt` and manifest text) is not rewritten at all. Trade-off: a failure during the write phase discards the previous cache until the next successful download (keeping it would need a staging directory and a new Rust rename command).

Consequences: the artifact and the app must ship together — an archive built before this decision lacks the `/name` manifest entries and is rejected by the new loader, so `pnpm etl publish-public` must be re-run before release. In a plain browser (vite dev, tests) the native `fetch` is still CORS-blocked against release assets; tests mock it and dev uses the in-memory cache. The plugin holds the whole tarball in memory before JS sees it (~1.5 MiB today — fine).

Reevaluate if: the artifact grows past ~25–50 MiB (then a Rust-side download command wins on memory/progress/atomicity), a web version of the app returns (then `raw.githubusercontent.com`/GitHub Pages send `Access-Control-Allow-Origin: *` and could replace the plugin path, within the 100 MiB/file and git-history costs), or GitHub changes release-asset hosting/CDN.

### D-125 — `blindPick` input semantics: manual override vs automatic trigger — ACCEPTED (owner, 2026-11-29), option (c)

`recommend.ts` computes `blindApplies = input.blindPick || !laneEnemiesKnown`, matching SPECS §5. Consequence: a UI toggle can never change the output — when a lane-group enemy role is unknown blind safety already applies, and when all are known `blindOpponents` gets an empty role list so the term is 0. The desktop pick screen therefore ships without the control (B-074, PR #142); `apps/web` still renders the same dead toggle (frozen, D-121).

Question for the owner: what should `blindPick: true` mean?

- (a) Keep OR semantics: the field is meaningless; remove it from `DraftInput` in a later cleanup.
- (b) Redefine as an override: when true, score ALL lane-group enemy roles as unseen (not only the unknown ones), so a player who knows the enemy comp can still ask for safe-pick scoring. Requires an engine change, tests and a SPECS §5 amendment.
- (c) Keep the field but document it as reserved for a future mode.

Recommendation: (b) if a manual blind-pick mode is wanted for live drafts; otherwise (a).

- Owner ruling 2026-11-29: chose option (c) — keep `blindPick` documented as a reserved field (SPECS §5); the option (b) override is NOT built. Re-evaluation triggers when `matchup.enabled` flips true (D-133).

### D-126 — Role enablement: baseline champion coverage, UI-computed — ACCEPTED (owner, 2026-11-29) (BL-011, direction confirmed by owner 2026-11-26, implementation BL-050)

`pnpm etl export` now writes the full role layout for `SUPPORT`, `TOP` and `JUNGLE` (D-097) and lists all three in `manifest.roles`; `ADC`/`MID` stay at champion-level statistics (global `role-prob.json`/`pick-rate.json`) with no role directory — champion-level baseline exports for them belong to BL-024. Assumption recorded per workflow rule 9: BL-011's "keep ADC/MID at champion-level statistics only" is read as "do not export pair/lane layers for them", not "export a baseline-only role directory".

The ticket requires a per-file sample-size report and a documented UI enablement rule ("a role appears selectable only when its export passes the agreed sample-size check"). `pnpm etl sample-report [patch]` (`packages/etl/src/export/sample-report.ts`) prints, per file under `roles/<ROLE>/`, the row count and min/median/max `n_eff` (`games_w^2 / games_w2`), pooled per role; it reads the published export so it also works on `pnpm etl pull` data. First run on the local euw1 database (patch 16.22): TOP 95 903 rows / median n_eff 19.3, JUNGLE 94 934 rows / median 20.6 — both far above `exportMinGames` (10) and `minGames` (25) on baselines.

Exporting a role does not make it selectable: the desktop UI still enables only `SUPPORT` (`DEFAULT_ENABLED_ROLES` in `apps/desktop/ui/src/config.ts`), and enabling TOP/JUNGLE is a separate UI change (BL-050) gated on the rule below. `validate-export` fails the pipeline only when a role the app enables (`RELEASE_BLOCKING_ROLES` in `packages/etl/src/export/sample-check.ts`, currently `SUPPORT`) yields zero "Best overall" picks; other exported roles are still schema-validated, but an empty recommendation list only logs a warning, so a thin TOP/JUNGLE sample never holds back SUPPORT data.

Agreed enablement rule (owner-confirmed in session 2026-11-26, implemented by BL-050):

- **Scope**: the pick screen's draft data only — the five `roles/<ROLE>/` tables plus global `role-prob.json`/`pick-rate.json`. Rune/build files are irrelevant (v2/v3 surfaces have their own evidence rules, D-102).
- **Mechanism**: UI-computed at load time. `loadPickData` already parses every manifest file; the app computes the verdict from the exact data on disk and feeds `enabledRoles` to `AppShell`/`RoleSelector`. No export format change, no `schemaVersion` bump, self-heals on thin patches.
- **Statistic**: baseline champion coverage — distinct champions with at least one `baseline.json` row whose `n_eff = games_w^2 / games_w2 >= minGames` (25).
- **Bucket**: DIAMOND only (`rankToBucket(userRank)` — the player's actual rank; buckets are near-identical in practice).
- **Threshold**: >= 50 covered champions. Measured on patch 16.22: SUPPORT 64, TOP 112, JUNGLE 75 — all enable; a genuinely thin export disables the role.
- **Pair/lane tables**: not gated; thin matchup data already surfaces honestly as `lowData` reasons.
- **Pool personalization**: none at the gate — enablement is a dataset property, not a player property. Per-champion thinness is already handled by `insufficientData` cards (n_eff/raw games/win rate, D-075). "Good for me" ranking is v2 (BL-033). A "N of your M pool champions lack data" hint may come later as a non-blocking nicety.
- **Failure UX**: the existing disabled `RoleSelector` button; the `roleNeedsData` string is updated since it goes stale once data exists but coverage fails.

`pnpm etl sample-report [patch]` (`packages/etl/src/export/sample-report.ts`) remains the tuning tool: it prints per-file row counts and min/median/max `n_eff` for every `roles/<ROLE>/` file in the published manifest, and it reads the published export so it also works on `pnpm etl pull` data.

### D-127 — Record badge shows three win-rate figures (BL-051) — ACCEPTED (owner, 2026-11-29)

Extends D-119 (personal-record badge) per issue #158; owner confirmed the interpretations in session 2026-11-26.

- The badge on every champion card (scored recommendations and pool-unavailable cards) shows three labeled figures: the champion's baseline win rate in the drafted role at the rank bucket selected in the UI (`roles/<ROLE>/baseline.json`, the `p0` source), the profile's raw win rate on the champion across **all** roles (not only D-097 in-scope roles — the badge is a personal stat, not an engine input), and the profile's raw win rate on the champion in the drafted role.
- Counting rules unchanged from D-119: raw games and raw win rate, no recency weighting or shrinkage; a personal figure shows its rate only from `RECORD_MIN_GAMES` (5) games, else "not enough data" with the count; no profile export → "no data".
- The champion average is the shrunk baseline `p0` (`baselinePrior` with `k0`) shown only when the row passes the same baseline gate the engine uses (`n_eff >= minGames`); otherwise "not enough data". Its sample is the effective `n_eff`, labeled `n≈`.
- Everything stays presentation: the badge reads `recommend()` output plus the profile export and baseline tables; it never feeds `DraftInput` and never changes `score(c)`, reasons or ranks (D-072/D-101 invariant, same as D-119).
- Implementation note: `indexBaselines` is newly exported from `@draftorb/engine` so the UI reuses the exact baseline indexing/gating instead of duplicating it.

### D-128 — Minimal roles (ADC/MID): baseline-only export, champion-level recommendations — ACCEPTED (owner, 2026-11-29) (BL-024)

Implements the BL-024 half of D-097/D-126: ADC and MID become selectable roles backed by champion-level statistics only — no pair, lane, rune or build claims.

- **Export**: `pnpm etl export` writes `roles/ADC|MID/baseline.json` only (the five-table role directory stays SUPPORT/TOP/JUNGLE). `manifest.roles` now lists all five roles and `manifest.minimalRoles` marks the baseline-only subset; `MANIFEST_SCHEMA_VERSION` is bumped 4 -> 5. Rationale for an explicit field over inferring from missing files: a truncated or partially synced export must not be mistaken for a minimal role, and the UI loader stays fail-closed.
- **Engine**: `RecommendConfig.minimalRoles` (default `['ADC','MID']`, `MINIMAL_ROLES` in `config.ts`) makes `recommend()` skip role inference and every matchup layer (pairs, lane_vs/lane_full, comp, blind) for those roles; the score is the shrunk baseline win rate (`p0`) alone, so `roleProb`/`pickRate` champion-level stats still drive candidate selection, pool join and `n_eff` gating. `minimalRoles: []` in config restores the full-layer path (used by tests that exercise layer mechanics).
- **UI**: `createRecommendData` accepts a `minimal` flag (from `manifest.minimalRoles`) and defaults the four pair/lane tables to empty instead of requiring the files; `PickData.minimal` drives a one-line "champion-level stats only" note on the pick screen. Role enablement is unchanged — the D-126 baseline-coverage rule now applies to ADC/MID like every other role, so they appear once their baseline export is thick enough.
- **Pick share stays engine-internal for now**: `pick-rate.json` exports shares without their sample denominator, and SPECS §7 forbids a percentage without a sample size, so cards show win rate + `n_eff` only. Surfacing pick share needs a denominator export (schema work, separate ticket) — delivered by D-131 (BL-052).
- **Backtest parity**: `buildRoleRecommendData` empties the pair/lane tables for minimal roles so the backtest sees the same inputs production ships (the DB still holds the raw aggregates; only the shaped `RecommendData` mirrors the export).
- **validate-export**: `checkPublishedExport` validates minimal roles from `baseline.json` alone (empty pair/lane tables) and keeps SUPPORT as the only release-blocking role.

Open question for the owner: none blocking — if ADC/MID later get full matchup exports, dropping them from `minimalRoles` (engine config + manifest field) restores the full pipeline without code changes.

### D-129 — Thin-data cards render in "Best overall" for every gated candidate — ACCEPTED (owner, 2026-11-29) (BL-017)

- Context: D-103 requires thin-data picks to show a broader statistic clearly labeled as broader, but SPECS §7.1 only placed insufficient-data cards in the pool list; non-pool champions below the baseline `n_eff` gate had no rendering surface and showed nothing.
- Decision (implemented, accepted by the owner 2026-11-29): every `DraftResult.insufficientData` entry renders as an unavailable card appended after the ranked "Best overall" entries — the same card and pagination pattern as the §7.1 pool unavailable cards — showing `nEff`, `rawGames` when known, and the baseline win rate labeled "Broader win rate" only when weighted baseline evidence exists (`games_e > 0`, D-054). A champion with no baseline row shows "insufficient data" with `nEff` 0 and no percentage. Pool members appear in both lists, mirroring scored pool champions; "Hide my pool" filters them from Best overall too. SPECS §7 thin-data paragraph updated to match.
- Alternatives: a separate "Insufficient data" section (rejected: adds a third list the spec does not define); rendering only pool thin champions (rejected: non-pool candidates would still show nothing, violating D-103); showing the raw unshrunk win rate (rejected by D-054: tiny samples can read 0%/100%).

(Renumbered from the branch's original D-127 after BL-051/BL-024 took D-127/D-128 on main.)

### D-130 — Windows installer shipped unsigned via GitHub releases (BL-025) — ACCEPTED (owner, 2026-11-27)

The desktop app ships as an NSIS installer built by `.github/workflows/release.yml` on `windows-latest`: pushing a `v*` tag creates a GitHub release with the installer attached, and `workflow_dispatch` uploads the same artifact without a release. `tauri.conf.json` enables `bundle.active` with `targets: ["nsis"]` (BL-002 left bundling off and delegated the choice to this ticket; NSIS gives a single per-machine/per-user installer with no extra runner dependencies — the Tauri bundler fetches its own NSIS toolchain).

The artifact is **unsigned** — owner-approved shipping state (confirmed 2026-11-27; consistent with the 2026-11-16 note on issue #113 that Smart App Control is disabled on the owner machine and signing becomes mandatory only if the app is shared). Windows SmartScreen shows the expected "Windows protected your PC" warning; the documented safe path is More info → Run anyway (SETUP.md > Installing the Windows app). No code signing, no auto-update (updates = install the newer release), no macOS/Linux builds, no secrets in the workflow or artifact. New CI-only dependencies in the workflow: `dtolnay/rust-toolchain@stable` (Rust toolchain, channel-pinned — the D-115 exception covers the Rust toolchain for `apps/desktop` builds) and `Swatinem/rust-cache@v2` (cargo build cache). Both are GitHub Actions of a few KB each (`dtolnay/rust-toolchain` MIT, `Swatinem/rust-cache` LGPL-3.0 — CI-only, never shipped), pinned to a major tag like the rest of the workflow; they add no runtime footprint and use no secrets.

### D-131 — Pick share with sample denominator on cards, all roles (BL-052) — ACCEPTED (owner, 2026-11-29)

Resolves the D-128 deferral and issue #163. Owner decision (approved in session): show pick share WITH its sample denominator on champion cards for **all** roles, full and minimal alike, consistently.

- **Export**: new sibling file `pick-rate-samples.json` — `{ [role]: { [championId]: n_eff } }` where `n_eff = games_w^2 / games_w2` of the exact same `exportMinGames`-gated `role_prob` rows that produce `pick-rate.json` (single shared gate pass in `packages/etl/src/export/pick-rate.ts`, so share and `n` can never diverge). `n_eff` was chosen over the raw weighted count because it is the codebase's standard effective sample (D-027, `reliability.nEff`, every `lowData`/`minGames` gate). `MANIFEST_SCHEMA_VERSION` bumped 5 -> 7 on merge (see merge note below); `manifestSchemaV5` and `manifestSchemaV6` are frozen for the latest-pointer guard alongside `manifestSchemaV4`.
- **Engine/UI**: pick share stays display-only. It is deliberately kept OUT of `RecommendData` — `PickData.pickRateSamples` sits next to `data` so it can never reach `recommend()`; `score(c)`, candidate selection and ranks are untouched (D-024/D-101 invariants, same argument as D-127's badge).
- **Display**: `RecommendationCard` shows `Pick share P% · n≈N · all ranks` next to `Sample n_eff` — the `all ranks` tag marks the difference from the rank-bucketed win-rate sample. Below `DEFAULT_CONFIG.minGames` (25, the same reliability threshold as `lowData`) the card shows "not enough data" instead of a share; a champion with no gated row shows the same label. Exports without `pick-rate-samples.json` (legacy data) show no pick-share figure at all rather than a misleading fallback.
- **Scope**: all five roles, not only ADC/MID — one consistent figure avoids a role-dependent card layout, and the underlying export is already global across roles.
- **Cache compat**: the desktop loader accepts the frozen v5 manifest shape (`manifestSchemaV5`) so a pre-BL-052 offline cache keeps working — the samples file is simply absent and no pick-share figure shows. v4 and older manifests are still rejected (they predate `minimalRoles`). Sample keys are aligned to the emitted shares: a gated row whose share rounds to zero is excluded from both files.
- **Merge note (PR #168)**: BL-017 (D-129, thin-data cards in "Best overall") and BL-013a/BL-013b (D-132, `players` evidence fields) merged to main while this branch was open; BL-013a had already published schema v6. This branch therefore ships `MANIFEST_SCHEMA_VERSION` 7 = main's v6 shape (`players` fields) + `pick-rate-samples.json`, with a frozen `manifestSchemaV6` matching the published v6 layout kept in `PUBLISHED_MANIFEST_SCHEMAS` and the desktop cache union (v5 and v6 caches both still load).

### D-132 — Evidence rule edge semantics: cap scope and pick-share denominator — ACCEPTED (owner, 2026-11-29) (BL-013a, PR #166 review)

Two boundary questions raised by review of the D-102 mechanism (BL-013a); the implemented reading is recorded here and confirmed by the owner on 2026-11-29.

- **Cap scope.** `evidencePlayerWeightCap` is applied per aggregated row — per (context x choice) cell, i.e. per rune page (`perks_hash`) or per item (`item_id`) — not per context across all choices. A player active in several choices of the same context can therefore contribute up to the cap to each of them. Rationale: the aggregation row is the context-choice cell, the D-102 wording ("each player's weight within a context") is ambiguous on this point, and the BL-013b audit (`docs/reports/bl-013-evidence-rule.md`) measured and calibrated the cap per exported row. Alternative: cap the player's total weight across all choices of a context and scale each option proportionally — stricter, but it invalidates the audited values and needs re-measurement (T-027.b).
- **Pick-share denominator.** `pickShare` uses the raw `games_w` total of the rows present at export (before the `n_eff`/`players` export gates), matching the pre-existing convention. Rows suppressed at aggregation by `evidenceMinDistinctPlayers` never reach the export, so they are absent from the denominator: exported pick shares are shares of retained (minimum-player) evidence, not of all observed weight. Alternative: persist pre-gate context totals so suppressed weight still counts in the denominator — a heavier pipeline change (new stored totals + migration), flagged for owner decision.
- Owner ruling 2026-11-29: accepted as written — the pick-share denominator excludes rows dropped by the distinct-player gate, so shares are slightly inflated; this is acceptable.

### D-133 — Matchup layers behind a report-driven flag; champion baseline is the default ranking — ACCEPTED (owner, 2026-11-26, BL-014), gate replaced by D-161

The D-023 gate failed on the first real report (BL-014): on holdout patch 16.22 the deployed engine's log-loss (0.6972) is significantly _worse_ than the champion-baseline-only model (0.6950); paired bootstrap Δ = −0.0023, 95% CI [−0.0029, −0.0016] on the `match` unit and [−0.0028, −0.0018] on the `player` unit (repeat appearances clustered by player id). The owner rejected both ticket fallback options (champion-level stats only / keep the unvalidated ranking) and chose a third: **baseline by default, matchups behind a flag driven by the backtest report**.

- **Flag**: `RankWeightingConfig.matchupEnabled` (engine default `true` = pre-flag behavior; apps pass the report-derived value). When false, `recommend` skips every matchup context layer (pairs, lane_vs, lane_full, comp need, blind safety): `score(c)` is exactly the champion baseline prior `p0`, `reasons` is empty and no `counteredBy`/matchup warning can appear. `offRole` pool warnings and the `insufficientData` baseline gate are unchanged — pool semantics (D-024/D-101) are untouched. Minimal roles (ADC/MID, D-128) never run the layers regardless of this flag.
- **Report-driven**: `data/public/backtest-draft.json` gains a `matchup` block. `matchupConfigFromReport` (web) turns layers on only when `validationStatus === 'validated'` AND `matchup.enabled === true` with a sane `shrinkageK` AND the report's `roles` and `matchup.roles` cover the drafted role (scored holdout picks only) AND the report's `holdoutPatch` equals the loaded export patch (a stale or role-mismatched report keeps them off — review follow-up on BL-014). A missing/unreadable/inconsistent report keeps them off (fail-safe). The desktop shell does not ship the report in the aggregate archive yet, so `PickScreen` pins `matchupEnabled: false` until it does (tracked as B-080).
- **Banner**: the "unvalidated model" label is replaced by "Champion baseline ranking: scores are champion win rates only — matchup advice is disabled because the backtest has not validated it." (web banner; the desktop header pill shows the same meaning as "Baseline ranking"). It disappears only when `matchup.enabled`.
- **Shadow mode**: `pnpm etl backtest draft` still evaluates the full matchup model on the holdout (the report's headline log-loss/Brier/gate) — the matchup score is always computed and logged, never shown while the flag is off.
- **Shrinkage experiment (partial pooling)**: hypothesis — the negative signal comes from thin matchup cells, i.e. noise. Table-derived matchup terms (pair, lane, blind-safety opponent terms) are multiplied by `gamesE / (gamesE + matchupShrinkK)`; `compNeed` has no sample size and is never shrunk. `k` is selected on the LAST TRAINING PATCH ONLY (engine data rebuilt from earlier patches), over the grid `off, 0, 25, 50, 100, 200, 400` (`off` = layers disabled = baseline). Ties break toward more shrinkage. The selected variant is then evaluated EXACTLY ONCE on the frozen holdout through the paired-bootstrap gate: `matchup.enabled` requires the match-unit CI lower bound of (baseline − engine) log-loss to exceed `logLossTolerance`. Parity is not enough. No holdout peeking: nothing is re-tuned after seeing holdout results.
- **Gate thresholds are provisional**: `ETL_CONFIG.backtest` = `bootstrapResamples` 1000, `confidenceLevel` 0.95, `logLossTolerance` 0, `minHoldoutMatches` 30 (the gate cannot pass on fewer distinct evaluated holdout matches — resampling a handful of matches is not evidence), gate unit `match` (`player` interval always reported, clustered by player id so repeat appearances resample together). Marked `thresholdsPendingOwnerConfirmation` in the report — owner confirmation still needed.
- **Re-check**: re-run `pnpm etl backtest draft --roles=SUPPORT,TOP,JUNGLE` after every data refresh (noted in SETUP.md); revisit when match volume is ~×3 and ~×10 of the 24k-match baseline. If shrinkage does not help, stay on baseline and reconsider option 1 (champion-level statistics only, no ranking) with the negative result in hand.
- **Scope links**: extends D-097 (ADC/MID already champion-level only — now the default for every role until validated) and amends the D-100 "unvalidated model" label semantics: the label is replaced by the baseline-ranking banner while `matchup.enabled` is false. SPECS §5 documents the two new config params. Composes with D-128 (minimal roles): ADC/MID skip the layers unconditionally, so the flag only governs SUPPORT/TOP/JUNGLE.
- **First run (BL-014, patch 16.22 holdout)**: the train-only CV on patch 16.21 selected variant `off` — champion baseline log-loss 0.6958 beat every matchup variant (k=0: 0.6962; k=25..400: 0.6962–0.6963). Shrinkage did not recover the signal, so `matchup.enabled = false`, `validationStatus = 'unvalidated'` and the app stays on the champion-baseline ranking. The negative result is kept in `backtest-draft.json` (`matchup.candidates`) for the ×3/×10 revisit.

(Renumbered D-129→D-130 after BL-017 took D-129 on main, then D-130→D-133 after BL-025 claimed D-130 on `feat/bl-025-windows-installer`; D-131 is BL-052 and D-132 is BL-013.)

### D-134 — Setup screen: mode switch, starter/summoner scope, M2 role enablement — ACCEPTED (owner, 2026-11-27)

Owner decisions recorded for the runes/summoners/starters data path (BL-030a/BL-031a, amends SPECS §18.5).

- **D-086 partially accepted for v2 — starter bundles only.** `participant_starters` stores the net starter bundle per (match, participant) within `starterWindowSeconds` = 45 s and `starterBundleKey()` produces the stable `"itemId:count"` grouping key. The lane-archetype clause of D-086 is **superseded by D-095**, which stays PROPOSED until M3.
- **Setup-screen backoff chain for starters and summoner spells:** (champion, role, exact lane) -> (champion, role) -> role-only -> global. Exact-lane coverage must be measured first; the exact-lane level is dropped if it almost never passes the D-102 evidence gate.
- **Mode switch, not columns.** The setup screen switches between "top players" and "my data" modes; switching re-queries the chosen source without a restart and each mode shows its data source. This replaces the side-by-side two-column layout previously described in SPECS §18.5.
- **M2 role scope.** SUPPORT/TOP/JUNGLE only. Role enablement on the setup screen = `manifest.roles` minus `minimalRoles`, plus D-103 insufficient-data states when a role's setup data is thin. The BL-050/D-126 baseline-coverage enablement mechanism stays pick-screen-only.
- **"Insufficient data" is a normal state**, handled by the D-103 broader-statistic fallback (labeled), never an error.

### D-135 — Profile setup fallback levels are support-shaped for every role — ACCEPTED (owner, 2026-11-28; per-role matchup contexts deferred to a follow-up ticket)

`recommendProfileRunes`/`recommendProfileSpells` reuse the D-073 L1..L5 matchup predicates (ally ADC id, enemy support id, enemy `damageType:archetype` signature) for every role, and BL-030a parameterized only the game-role filter (SUPPORT -> the picked role, D-097). For TOP/JUNGLE the lane-shaped L1..L3 contexts (bot-lane ally/enemy ids) rarely match profile games, so profile pages mostly resolve at L4/L5 champion level — honest under D-103 but possibly thinner than intended. Question for the owner: define per-role matchup contexts for the profile fallback (e.g. TOP vs enemy TOP, JUNGLE vs enemy JUNGLE) in a later ticket, or keep champion-level-only profile setup for non-SUPPORT roles until then. Working assumption until answered: keep the shared predicates; insufficient matchup data falls back to champion level, clearly labeled.

### D-136 — Personalization role scope: drafted-role games, in-scope roles SUPPORT/TOP/JUNGLE — ACCEPTED (owner, 2026-11-28; per-role favorites deferred to a follow-up ticket)

- Context: D-097 widened the profile scope beyond Support, but SPECS §18.2 does not say explicitly which stored games feed `personalize()`/`recommendProfileRunes`/`recommendProfileSpells` for a TOP or JUNGLE draft, or what happens for ADC/MID drafts.
- Decision (implementation assumption, BL-032):
  1. **In-scope roles** = SUPPORT, TOP, JUNGLE (`PERSONALIZE_IN_SCOPE_ROLES` in `personalize.ts`). Games played in ADC or MID are stored in the export but ignored by the personalization engine until a later phase (SPECS §18.1 "stored but ignored").
  2. **Drafted-role scoping**: the weighted game pool contains only games the profile played in the drafted role (`PersonalizeContext.role` = `DraftInput.userRole`). `p_profile`, every fallback level L1..L5 and the rune/spell setup aggregation all draw from that pool — "the in-scope role" of §18.2 reads as the drafted role. Games in other roles never leak into the estimate.
  3. **ADC/MID drafts**: `personalizeScopeRole` returns null, the pool is empty and every entry reports insufficient data — consistent with ADC/MID "minimal" (champion-level aggregate stats only, D-097/D-128); personalization for them waits for a later phase.
  4. **L4 vs L5**: identical while the pool is single-role, as §18.2 states; the levels stay distinct so a later phase can widen L5 to champion-overall across roles without changing call sites.
- Alternatives: (a) pool all in-scope roles' games regardless of drafted role — rejected, a champion's TOP win rate would be polluted by JUNGLE/SUPPORT games; (b) include ADC/MID games at champion level — rejected, §18.1 keeps them ignored until a later phase; (c) L5 spanning in-scope roles now — deferred, spec marks the levels "kept distinct for later phases".
- Consequences: `PersonalizeContext` gains a required `role` field; `personalizeContext` fills it from `userRole`. SPECS §18.2/§18.5 clarified. Open gap flagged, not implemented: the export-time `favorites` are still a single SUPPORT-only recency list (`computeFavorites` in `packages/etl`) while §18.4/GLOSSARY describe per-role favorites — needs a schema decision (per-role favorites object) before implementation.

### D-137 — Top Teleport quest check: summoner advice unchanged (BL-031a, D-106) — RECORDED

D-106 asks to check the effect of Top's role-quest Teleport upgrade (live since public patch 26.1) on summoner advice. Verified against real match-v5 data, not assumed:

- **Method**: sampled match details via the Riot API — the newest 400 stored matches (patch 16.23) plus 120-match samples of patches 16.13, 16.16, 16.19 and 16.21 — reading `spell1Id`/`spell2Id` per participant (spell id 12 = Teleport; the `_Jade` variant 712 never appeared).
- **Finding**: Teleport is a strong minority pick for TOP, not a default. Patch 16.23 TOP share carrying Teleport = 31.0% (248/800); per-patch TOP TP share = 53.8% (16.13, n=26 — too small to read), 39.5% (16.16), 34.6% (16.19), 27.5% (16.21), 37.1% (16.23) — no trend break, noise band roughly 27–40%. The modal TOP pair stays Flash+Ignite (`4:14`, ~45–50%); Teleport rides mostly as `4:12` (~28–36%) with small `6:12`/`12:14` tails. MID shows a similar ~36% Teleport share, unrelated to the Top quest. JUNGLE and SUPPORT never take Teleport.
- **Coverage caveat**: every collected patch (internal 16.4–16.23, i.e. public 26.4–26.23 under the D-108 +10 mapping) postdates the quest introduction (public 26.1), so the database holds no pre-quest baseline; the observed shares are the post-quest equilibrium. The pair-based recommendation path (`summoner_ctx`, unordered `minId:maxId` pairs) needs no quest special-casing: whatever the quest does to Teleport's strength is already baked into the recorded picks, and a future patch that makes TP near-mandatory for Top would surface automatically as a dominant `*:*12` pair share.
- **Conclusion**: no change to summoner advice, no SPECS update required by this check. Revisit only if a data refresh shows TOP Teleport share collapsing the pair distribution (e.g. `4:12` > ~70%) or a new upgraded-Teleport spell id appearing in `participants.summoner*_id`.

### D-138 — Setup screen enters no draft-slot context in v1 — ACCEPTED (owner, 2026-11-28; draft handoff deferred to a follow-up ticket)

- Context: `SetupRuneResult`/`recommendSetupRunes` consume a full `DraftInput`, and the rune recommender's lane/matchup contexts (SPECS §8.1 back-off chain, D-073 L1..L3) only match when allies/enemies are known. The pick screen keeps its draft state internal, so BL-030b had no locked-champion or draft handoff to reuse.
- Decision (implementation assumption, BL-030b): the setup screen offers role, champion and rank selection only; `DraftInput.allies`/`enemies` stay empty. Expert pages therefore resolve at the `damagemix:`/`global` levels and profile pages at the champion-record levels — every page still labels its source via `source`/`sourceLevel` (D-103), and "insufficient data" remains a normal state. The optional Master+ toggle maps to `evidenceMasterPlusOnly` (D-102, off by default).
- Alternatives: (a) lift the pick screen's draft state into shared state so the setup screen reuses the locked champion and slots — rejected for this ticket (pick-screen changes are out of scope; revisit when summoners/starters land in BL-031b, which need the same context); (b) duplicate draft-slot entry on the setup screen — deferred, doubles input work for marginal context gain.
- Consequences: rune pages are honest but broader than they could be; a later ticket can add draft handoff or slot entry without changing the engine contract.

### D-139 — Setup starters have no profile source; spell names are a static UI map — ACCEPTED (owner, 2026-11-28; profile starter bundles deferred to "Later")

- Context: BL-031b shipped the summoner-spell and starter-item sections of the setup screen (§18.5). Two display/data gaps surfaced that no existing decision covers.
  1. **Starter items, "my data" mode.** The profile export (`profile_games`) stores `items`/`itemsOrdered` but no starter-window bundle: `starterBundleKey` requires net purchases within `starterWindowSeconds` (45 s, D-086), which needs item timestamps the profile does not record. There is no honest way to recommend the player's own starter bundles.
  2. **Summoner spell display names.** The aggregate exports (`roles/<ROLE>/summoners/<championId>.json`) carry spell ids only; no spell catalog is published to `data/`.
- Decision (implementation assumption, BL-031b):
  1. `recommendSetupStarters` in `myData` mode always returns `picks: []`, `dataAvailable: false` and the labeled `profileChampionWinRate` broader statistic — an honest insufficient-data state, never an invented bundle. The `SetupStarterPick.games` field stays in the schema so a future profile export that records starter-window bundles can carry profile figures without a contract change.
  2. Spell names come from a small static map in the desktop UI (`summonerSpellNames` in `strings.ts`, consumed by `setup/summoner-spells.ts`) covering the standard Data Dragon `summoner.json` ids including the `_Jade` role-quest variants; unknown ids render a labeled `Spell <id>` fallback. A published spell catalog can replace the map without touching the result contract.
- Addendum (Devin Review on PR #179): the expert-mode thin-data fallback for all three setup sections is the shared D-103 `championRoleWinRate` statistic (the champion's win rate in the drafted role). Issue #93's "most-played baseline" phrasing is read as this labeled broader statistic — starter bundles have no separate baseline table, so no distinct "most-played bundle" fallback exists. ACCEPTED by the owner on 2026-11-28 (see D-139 header).
- Alternatives: (a) reconstruct starter bundles from `itemsOrdered` first-N-items — rejected, the window is time-based and `itemsOrdered` has no timestamps, so any cut would invent data (golden rule 8); (b) export a spell catalog through ETL now — deferred, names are display-only and the map is ~40 entries; revisit if new spell ids appear regularly.
- Consequences: "my data" starters are permanently thinner than runes/spells until the profile schema grows starter-window data; the UI states this explicitly rather than hiding the mode. If the owner wants profile starters, the ETL must first store per-game starter bundles in `profile_games`.

### D-140 — Riot policy on local client reading and real-time advice: GO for personal use, including the in-game advice feature — ACCEPTED (owner, 2026-12-10) (BL-040a, #180)

- Context: D-105/D-007 gate all M3 live-data tickets (#97-#100) on a Riot policy check. Research completed 2026-11-27 against primary sources only; full verbatim citations (URL + anchor + fetch date + Wayback capture) live in `docs/reports/bl-040-riot-policy.md`.
- **Record before sign-off (2026-11-27 to 2026-11-29, superseded by the 2026-12-10 sign-off below).** The bullets from here to the 2026-11-29 ruling are kept as history; they no longer gate anything.
- **The owner must read the linked policy passages themselves; an AI summary alone is not sign-off** (ticket requirement).
- Findings (neutral summary — see the report for exact quotes):
  - The League Client API is documented on the developer portal but labeled "not officially supported for use with third party applications"; developers using it must register/annotate the product in the Developer Portal and disclose which endpoints are used (report A2); General Policies add a product-registration requirement for LCU consumers (A4). Riot's 2024 Vanguard FAQ says apps built on the LCU/in-game APIs are "still expected to work" but unsupported and not owned by DevRel (A3).
  - The Live Client Data API is documented under Game Client API ("only available locally for native applications"); the "not officially supported" disclaimer appears only under the League Client API heading — whether it covers Live Client is unstated (A2/A8).
  - Closest real-time-advice language: the LoL Game Policy unapproved list bars "any game-session-specific information that would be previously unknown to the player" and "Apps that dictate player decisions"; Game Integrity bars removing game decisions and permits ("may") highlighting decisions that give multiple choices — permissive guidance, not a mandate (A2/A4). The TFT policy article is the most explicit Riot text on this feature class — dynamic real-time recommendations unapproved, static pre-game recommendations acceptable — but its applicability to LoL products is unverified (A7).
  - Riot ToS §7.1 bars "unauthorized third party programs … that interact with the Riot Services" and accessing "areas of the Riot Services that are not made available to the public"; whether read-only local client reads count as unauthorized is the central unresolved ambiguity (A5).
- If the verdict is GO (per source: LCU, Live Client Data API), the design consequences are: register/annotate the product in the Developer Portal with endpoint disclosure; a kill switch disabling LCU features without rewrite; re-verification of the verdict each major patch; and the empirical field check — the owner runs `scripts/live-client-probe.ts` during a real game and attaches the output to #180 before sign-off (the probe redacts player identifiers such as summonerName/gameName/tagLine/displayName in every written file).
- If NO-GO or ambiguous: default is NO-GO per the ticket; M3 scope reduces to manual input + screenshot fallback evaluation (D-007/D-105 plan B).
- Owner ruling 2026-11-29 (superseded by the 2026-12-10 sign-off below) — per-source verdicts:
  - **LCU: GO.**
  - **Live Client Data API: GO for read/measure only** — polling +
    GameState mapping on narrow endpoints, no `allgamedata`, behind a kill
    switch, disabled by default, and it stops when the game ends.
  - **In-game advice: NO-GO by default** — it reopens only on a written
    answer from Riot.
- The verdict was recorded unsigned pending the owner's passage review +
  `scripts/live-client-probe.ts` run; the owner's position is a
  recommendation, not legal analysis.
- **Owner sign-off 2026-12-10: GO for personal, single-user use** of the LCU, the Live Client Data API (read-only) and the in-game advice feature. The passage-review and probe conditions are waived by the owner; `scripts/live-client-probe.ts` stays available. Scope: personal use only, no distribution, no other users (D-096, D-141).
  - Before any public distribution, Riot's written answer is required. The draft question is stored in `docs/reports/bl-040-riot-policy.md` ("Draft question for Riot"), and #259 tracks the answer.
  - Design constraints, not legal cover: advice always proposes **several options with one highlighted recommendation**, never a single prescription (D-143); narrow read-only endpoints only (no `allgamedata`); a kill switch in Settings; polling stops out of game; the verdict is re-checked each major patch.
  - Defaults: for personal use, Live Client reading and in-game advice are **on by default**, like `lcuEnabled` (absent = on), with a Settings toggle as the off switch. "Disabled by default" is required only before any public distribution. This amends D-147 item 3; the code change (default value and Settings toggle) belongs to the first v3 ticket.
  - This sign-off does not change Riot's policies. ToS §7.1 and the Game Policy apply to the account that uses the tool, even for personal use. Residual risk accepted by the owner: action on the player's account.
- Status: **ACCEPTED (personal use only)** — owner, 2026-12-10.

### D-141 — Riot API terms already in use and the sharing boundary — ACCEPTED (owner, 2026-11-29) (BL-040b, #181)

- Context: document the Riot terms the project already relies on (personal key, scheduled ETL, published aggregates, Data Dragon/CommunityDragon assets) and what changes if the app is ever shared — feeding the "shareable code" boundary question raised in `docs/AUDIT.md` (profile exports carrying the owner's Riot ID). Citations: `docs/reports/bl-040-riot-policy.md` section B.
- **The owner must read the linked policy passages themselves; an AI summary alone is not sign-off.**
- Findings (neutral summary):
  - Personal API keys are sanctioned for "products that are intended for just the developer or a small private community", limited to 20 req/s + 100 req/2 min per region, and may not serve public consumption including alpha/beta tests (report B1). DraftOrb is registered as a personal product; observed usage is within limits. Binding constraints found: no excessive/abusive request volume (A1), delete Game Information on termination (A1), GDPR erasure forwarding to developers (A1).
  - Publishing derived aggregate statistics is addressed by the archived Data Policies: aggregates must identify their queues and must not enable player shaming (B3) — consistent with the anonymized aggregate JSON the ETL publishes (D-111).
  - Data Dragon is a permitted asset under the API asset whitelist; CommunityDragon is a fan project under Riot's Legal Jibber Jabber with no redistribution terms of its own (B6).
  - Sharing boundary: personal keys already cover "products that are intended for just the developer or a small private community", so sharing with a small private circle does not by itself force a production key. A production key (working prototype + Riot review) is required only for public distribution — public consumption explicitly includes open alpha/beta tests — plus one product per key, the mandated "not endorsed by Riot Games" boilerplate, the key never shipped in binaries, and immediate shutdown on key revocation (B1/B4/B5).
- Owner ruling 2026-11-29: accepted — personal/pre-release use only; no
  public distribution until the production-key boundary is clarified. The
  queue-420 export check was tracked separately as BL-062 / issue #208;
  resolved: the manifest carried no queue identity, so `queueId` was added
  (schema v10, frozen `manifestSchemaV9` keeps older exports loadable).
- Status: **ACCEPTED** (owner, 2026-11-29) — recorded for owner review; no behavior change implied for the current single-user scope.

### D-142 — Per-role matchup contexts for the profile setup fallback — ACCEPTED (owner, 2026-11-29) (BL-056, #184)

- Context: D-135 recorded that `recommendProfileRunes`/`recommendProfileSpells` reused the Support-shaped L1..L3 matchup predicates (ally ADC id, enemy support id, enemy `damageType:archetype` signature) for every role, so TOP/JUNGLE profile pages mostly resolved at L4/L5 champion level. BL-056 implements the deferred per-role contexts.
- Decision (implementation, accepted by the owner 2026-11-29):
  1. **Per-role spec table** (`roleMatchupSpec` in `packages/engine/src/matchup-context.ts`): SUPPORT unchanged — L1 = ally ADC + enemy SUPPORT, L2 = enemy SUPPORT; TOP — L1 = enemy TOP + enemy JUNGLE, L2 = enemy TOP; JUNGLE — L1 = enemy JUNGLE + enemy MID, L2 = enemy JUNGLE; ADC/MID — no spec (out of scope, D-097/D-136). L3 (enemy signature) and L4/L5 (champion levels) are unchanged. The spec is a `(side, role)` slot list resolved through a `MatchupIdLookup`, factored for reuse by the draft-handoff ticket BL-058 (#186).
  2. **Enemy roles in profile games are inferred engine-side**: the export stores only `allyAdcId`, `enemySupportId`, `enemyAdcId` and the five `enemyChampionIds` (no enemy roles, no other ally ids). `profile-setup.ts` runs `inferRoles` over `enemyChampionIds` with fixed slots for the stored SUPPORT/ADC ids and `role-prob.json` probabilities — the same inference the draft side applies. Stored ids always take precedence; an unresolvable slot disables its level rather than guessing (D-075/D-103). No export schema or ETL change.
  3. **OPEN QUESTION — JUNGLE L1 secondary slot = enemy MID.** JUNGLE has no lane opponent, so L2 = enemy JUNGLE (mirror matchup) and L1 adds a second slot. Enemy MID was chosen as the canonical jungle duo laner (level-2 ganks, roam routes); alternatives are enemy TOP or enemy ADC. TOP's L1 secondary = enemy JUNGLE (gank/roam pressure on the top lane). Only the `roleMatchupSpec` table would change if the owner prefers different pairings.
- Alternatives: (a) extend the profile export with per-role matchup ids (`enemy_top_id`, `enemy_jungle_id`, ...) — rejected for this ticket, it needs a schema version bump, an ETL change and a re-sync, while existing exports would still need the inference fallback; (b) champion-level-only profile setup for TOP/JUNGLE — rejected, it is the thin behavior D-135 flagged; (c) reuse the pick-screen `laneGroups` — they define pick-screen matchup layers, not profile-game predicates, and cover only one enemy role for TOP/JUNGLE.
- Consequences: `PersonalizeContext` gains optional `allyRoleIds`/`enemyRoleIds` maps (filled by `personalizeContext`; hand-built contexts fall back to `allyAdcId`/`enemySupportId`). SPECS §18.5 documents the per-role L1/L2. `personalize()` (§18.2 champion list) intentionally keeps the original predicates — out of BL-056 scope, possible follow-up. Real-data check (`scripts/verify-profile-matchup.ts`): TOP/JUNGLE L1/L2 matches exist on the owner's export but stay below `DEFAULT_MIN_SETUP_GAMES` = 5, so pages still label L4 with `nEff` — honest under D-103.
- Owner ruling 2026-11-29: accepted — the JUNGLE L1 enemy-MID assumption
  (item 3) is documented as such and stays until the data grows: per-role
  L1/L2 matches exist in the export but under 5 games, so the
  `DEFAULT_MIN_SETUP_GAMES` gate keeps pages at L4 with `nEff` (D-103).
  Revisit when those cells pass the gate.
- Status: **ACCEPTED** (owner, 2026-11-29).

### D-143 — Sell advice: minimal spec record — ACCEPTED (owner, 2026-12-12) (BL-063, #209)

- **Gate: resolved 2026-12-10.** D-140 is now ACCEPTED with the in-game advice feature GO for personal use, so the gate no longer blocks implementation; this entry itself stays PROPOSED until the owner accepts it.
- Context: GOALS.md v3 lists "what I should sell?" on the game screen (BL-046 / #106). BL-063 writes the minimal spec record so the owner can review the guardrails before any implementation ticket is opened.
- What sell advice is: for the current `GameState` (§8.2), suggest which of the player's **owned** items are candidates to sell — for example to free a slot for a better buy, to cut a completed item back to components, or to swap a weak early item for a later one.
- Data basis: rule + data hybrid per D-103. Where match data on sells/ups exists and meets the evidence gates it may back a data-driven suggestion; thin data falls back to a labeled rule-based suggestion. Every suggestion carries a human-readable `reason` plus a sample size (`n`/`players`) or the explicit `"rule"` label — never a bare recommendation.
- Owner guardrails (2026-11-29 decisions session, Q6):
  1. **Quest items are identified through the D-083 taxonomy** — classes `quest_line` / `quest_reward` (and `jungle_path`, `consumable` where relevant) — never a hardcoded item-id list. When implemented, a test must assert that quest/path/consumable items are never proposed as sell candidates.
  2. **Phrasing is options, never commands.** Suggestions read as candidates ("candidates if you are short a slot", "consider selling X for Y"), never "sell X" — the Riot game-policy risk is apps that dictate player decisions (D-140 report A2/A4; TFT-style real-time recommendation language is the closest analog).
  3. **Multiple options, one highlighted pick (owner, 2026-12-10).** Every advice surface proposes several options and marks one as the recommendation to feature; it never returns a single prescription. Applies to sell advice and, per D-140, to all in-game item advice.
  4. **Suggestions reference only items the player owns** in the current `GameState`; the tool never invents an inventory.
- Open questions left for the implementation ticket: the gold-efficiency model (what counts as "gold spent" vs "value kept" when selling a completed item vs its components), whether selling a completed item refunds its components, when in the phase/time sell advice appears (pre-buy check vs standalone), and whether sell suggestions integrate with the §8.2 "what to skip" output or form their own section.
- Alternatives: (a) full spec section in SPECS.md now — rejected, the verdict on #180 was pending when this entry was written (resolved by D-140 on 2026-12-10) and a full spec would imply implementation intent; SPECS §8.2 carries only a pointer to this entry; (b) hardcoded quest-item exclusion list — rejected by the owner guardrails, the D-083 taxonomy already encodes the classes and stays current with patches.
- Status: **ACCEPTED** (owner, 2026-12-12) — accepted together with D-175 when reviewing PR #270 (BL-046).

### D-144 — LCU champ-select reader: Rust transport, kill switch, mapping contract — ACCEPTED (owner, 2026-11-29) (BL-041a, #97)

- Context: BL-041a (#97) implements the LCU leg of SPECS §9 auto-detection (D-105; D-140 verdict GO for LCU, owner ruling 2026-11-29). Owner requirements added in the #97 comment: kill switch from THIS ticket, endpoint list for Developer Portal annotation before distribution, timeout + clean error state, manual input unaffected.
- Decision (implementation, pending owner confirmation):
  1. **Transport = Rust Tauri command, not the webview.** The webview cannot reliably do HTTPS to the LCU's self-signed certificate, and `tauri-plugin-http`'s scope allowlist does not cover `127.0.0.1`. New module `apps/desktop/src-tauri/src/lcu.rs` exposes `lcu_champ_select_snapshot`: lockfile discovery (`DRAFTORB_LCU_LOCKFILE` env override -> `%LOCALAPPDATA%\Riot Games\League of Legends\lockfile` -> install dir of the running LeagueClientUx/LeagueClient process via PowerShell, the same trick as `scripts/live-client-probe.ts`; evaluated lazily in that order and the resolved path cached per app run), Basic auth `riot:<password>`, GET requests only.
  2. **Dependencies**: `reqwest` 0.12 with `rustls-tls` (already in the tree via `tauri-plugin-http` 2.9 — pure-Rust TLS, no OpenSSL toolchain needed), `serde_json`; dev-dependency `tokio` (macros/rt) for tests. All MIT/Apache-2.0, free. `danger_accept_invalid_certs(true)` is scoped to loopback by construction: the client only ever dials `127.0.0.1`, same approach as the probe script.
  3. **Endpoints used — Developer Portal annotation list (required before any distribution, D-140)**: `GET /lol-gameflow/v1/gameflow-phase` (polled on every tick) and `GET /lol-champ-select/v1/session` (only while the phase is `ChampSelect`). Both are read-only; this module calls no other LCU endpoint.
  4. **REST polling, not WebSocket**: the frontend polls every 2 s (`createLcuPoller` in `ui/src/lcu/lcu-poller.ts`). Polling keeps the Rust side free of a ws crate and is fast enough for champ select; revisit only if pick latency proves noticeable in practice.
  5. **Kill switch**: `settings.json` field `lcuEnabled` (optional boolean; absent = enabled). Rationale for enabled-by-default: auto-fill is the feature's purpose (AC "fields populate automatically") and the flag is the emergency off-ramp the owner asked for, not an opt-in gate; the setting has no UI yet — #98 adds the toggle, and until then the flag can be flipped by editing `settings.json`. Enforced twice: the Rust command returns `{state:"disabled"}` after reading `settings.json` but before any LCU file or network access, and the TS poller short-circuits on the same setting, so no code path reads the client while disabled.
  6. **Output contract**: the command returns `{state: disabled|unavailable|ok, phase, session}`; `ui/src/lcu/lcu-map.ts` (pure, vitest-covered) maps the session to `{userRole, userChampionId, allies[<=4], enemies[<=5], bans[<=10]}` in the pick screen's slot shape (`{championId, role?}`). Mapping assumptions: `championId > 0` is the committed pick — `championPickIntent`/hover states are ignored so fields do not flicker; position precedence `assignedPosition` > `selectedPosition` > `position`, mapping TOP/JUNGLE/MIDDLE/BOTTOM/UTILITY -> TOP/JUNGLE/MID/ADC/SUPPORT (`NONE`/unknown yields no role, leaving engine inference in charge); enemy roles are filled from the client's assigned positions — real data beats inference (D-104) and stays user-overridable; bans are `actions` with `type:"ban"` and `completed:true`, deduplicated and capped at the `DraftInput` limit of 10; the local player is identified multi-strategy because `isPlayer` is not confirmed against a real session: (a) session `localPlayerCellId` matched against participant `cellId`, then (b) participant `isPlayer:true` — the schema carries no session-level summoner/game id, so no summoner-matching strategy exists; when neither matches the snapshot reports `userIdentified:false`, keeps user fields null and leaves the first `myTeam` members in `allies` (possibly including the local player) as a flagged degraded state rather than silently mis-filling fields.
  7. **Failure contract**: client closed/crashed -> `lockfile-missing`, `request-failed` or `lcu-poll-timeout` states; 3 s HTTP timeout per request plus an 8 s cap on the whole poll, so the UI can never hang (AC). `apps/web` untouched (D-121).
- Alternatives: (a) `tauri-plugin-http` `dangerousAcceptInvalidCerts` fetch from the webview — rejected, it would need a `127.0.0.1` scope entry and gives less explicit control over lockfile auth; (b) a Node-side reader — rejected, the desktop app has no Node runtime; (c) WebSocket push — deferred, polling suffices for v1; (d) disabled-by-default kill switch — rejected per item 5.
- Consequences: `ui/src/lcu/` (`lcu-types`, `lcu-map`, `lcu-client`, `lcu-poller`) is the module #98 (BL-041b) consumes; this ticket wires nothing into the pick screen. The endpoint list in item 3 must be annotated in the Developer Portal before distribution. Live Client Data API remains out of scope (read/measure only per the owner ruling).
- Status: **ACCEPTED** (owner, 2026-11-29) — Rust transport + deps + enabled-by-default kill switch confirmed.

Update (2026-11-30, B-115) — ACCEPTED (owner, 2026-11-30): item 6 mapping contract amended to tolerate the champ-select session shape seen in public captures: `actions` may be an array of action groups (array of arrays) or a flat array, both flattened; the enemy team is read from `theirTeam` (the client's key) and falls back to `enemyTeam`; position strings are matched case-insensitively. Ban rule, local-player strategy and the snapshot shape are unchanged; no summoner, puuid, game-name or chat field is declared. Not verified against a real client: no real capture exists in the repository. Owner answer to "yes or no on TS-11, TS-16, TS-17, TS-18, ..." (translated from French): "EVERYTHING."

Update (2026-11-30, B-123): the loopback-only scope of item 2 is now enforced, not assumed: both the LCU and the Live Client Data HTTP clients ignore proxy settings (`no_proxy`) and never follow redirects (a 3xx answer is reported as `LCU/LCD returned HTTP 3xx`). The user agent follows the crate version. Not a new decision.

### D-145 — Role-quest slot modeling in `item_build` (BL-043b/c, #102) — ACCEPTED (owner, 2026-11-29)

- Context: D-106 (accepted) extends the D-082/D-083 item-slot model to the patch-26.1 role quests. The BL-043a audit (`docs/reports/role-quest-data-audit.md`) proved which facts exist: ADC boots purchases are fully recorded in `item_events` and sit outside the 6-item `items_json` array; SUPPORT control-ward (item 3340) purchases exist but the item is class `consumable`; MID free tier-3 boots is proxy-only (`item_events` has no cost field); TOP Teleport quest is unmeasurable. This entry records the interpretation choices made while implementing; pending owner review.
- Decision (assumptions made while implementing; simplest reading consistent with the audit, pending owner review):
  1. **One quest slot index for every role quest**: `ITEM_QUEST_SLOT_IDX = 7` (engine `item-context.ts`, structural constant). The regular range stays 0 = starting purchases, 1..6 = completed items (boots included for non-ADC roles). Slot 7 cannot collide with a regular slot because at most 6 inventory items exist.
  2. **ADC**: every `boots`-class purchase emits an `'item'` row at slot 7 and boots are excluded from `ownedCompleted()` for ADC only, so completed items keep slots 1..6. Boot upgrades/rebuys each emit a row at slot 7 — the same per-purchase semantics completed items already have (undo/sold/destroyed still net out through `owned`).
  3. **SUPPORT**: purchases of `CONTROL_WARD_ITEM_IDS` ({3340}) emit `'item'` rows at slot 7 for SUPPORT participants only; other roles' ward buys stay invisible (plain consumables). "Up to 2" is the in-game slot capacity — a display rule, not an aggregation cap: every purchase event is a proven fact and rebuys net out like any other item.
  4. **MID**: no quest modeling. Free-vs-paid tier-3 boots cannot be proven from `item_events` (no cost field), so MID boots stay ordinary completed-index items — matching the audit finding that MID boots sit inside `items_json`.
  5. **TOP**: nothing modeled; the Teleport quest upgrade is unmeasurable from stored data (champion-select spell ids only, D-137 already covers the consequence).
  6. **Quest-slot rows keep `decision_kind='item'`** (they are real purchases) and go through the unchanged phase rule — `itemPhase(7, …)` is always `mid`, so quest contexts carry no `laneKey`.
  7. **Export**: build contexts with `slotIdx >= ITEM_QUEST_SLOT_IDX` gain `questSlot: true` (optional field, absent elsewhere); manifest schema version bumped to 9, v8 frozen for the latest-pointer guard and the desktop offline cache.
  8. The engine mirror `ownedCompletedCount` gained an optional `myRole` parameter so `deriveItemContext` reproduces the ADC slot math.
- Alternatives: (a) a third `decision_kind='quest'` — rejected, it forces an `item_build` table rebuild migration and splits quest purchases away from `builds/` pick shares, while `slot_idx` already isolates the contexts; (b) per-role slot indexes — rejected, one shared quest index is simpler and roles never share a context key; (c) modeling MID free boots via a Data Dragon price lookup — rejected for this ticket, it needs a new data dependency and still cannot prove which purchase was the grant.
- Consequences: `item_build` rows for ADC/SUPPORT quest slots appear under `roles/<ROLE>/builds/` with `questSlot: true`; old exports remain valid (field optional) and old manifests remain loadable (v8 frozen). `item_build` needs no migration — `slot_idx` is a plain INTEGER and `decision_kind` is unchanged. Sample-size caveat from the audit stands: timeline evidence is patch 16.23 only.
- Status: **ACCEPTED** (owner, 2026-11-29) — shared slot index 7, SUPPORT-only ward modeling, MID/TOP unmodeled.

### D-146 — LCU auto-fill UI merge/override semantics (BL-041b, #98) — PROPOSED

- Context: BL-041b wires the BL-041a poller (`LcuPollState`/`LcuDraftSnapshot`, D-144) into the pick screen. The ticket requires auto-populated fields, per-field user override, ban capture (D-106) and a visible "auto" state, but leaves the merge/override rule open ("pick the simplest honest behavior and record it"). This entry records the semantics implemented in `apps/desktop/ui/src/lcu/lcu-autofill.ts` (pure, vitest-covered) and surfaced in SPECS §9.
- Decision (assumptions made while implementing; pending owner review):
  1. **Per-aspect auto tracking.** Each pick slot tracks `champion` and `role` flags separately (`'user'`, `'ally-<i>'`, `'enemy-<i>'` keys). A client value writes an aspect only while that aspect is empty or still flagged auto; any user edit to that aspect clears its flag and the client never writes it again — manual edits win permanently (until "New game" remounts the screen). Editing a champion does not freeze the role and vice versa: the client's `assignedPosition` is independent of the champion in the slot.
  2. **Refresh-until-touched.** While an aspect stays auto, every snapshot rewrites it, so pick swaps and late role assignments mirror the client live. Absence never erases: a snapshot that stops reporting a value leaves the last auto value in place (champ-select picks/positions are stable once committed; clearing would flicker).
  3. **Degraded snapshots fill only unambiguous fields.** `userIdentified: false` (D-144) skips the user slot and all ally slots — the mapper cannot exclude the local player, so filling them could silently mis-fill — while enemy picks and bans still auto-fill. The status bar shows the degraded warning.
  4. **Bans union with removal memory.** Client bans merge into the ban list (deduplicated, capped at the `DraftInput` limit of 10, order preserved). Removing an auto-supplied ban records its id in `removedBans` so later snapshots cannot re-add it; a ban the user adds manually stays manual even when the client also reports it.
  5. **One-click confirm = freeze.** "Confirm draft" converts every current auto value into the user's own (badges clear) and stops all further auto writes; "Resume auto-fill" re-enables filling for still-empty/manual-cleared slots without overwriting confirmed values. This is the ticket's "one-click confirm": one click accepts the detected draft as final.
  6. **Detected role is a hint, not a write.** The client's `userRole` never changes the screen-level role selector by itself; the status bar offers a one-click "Use <role>" button. Recommendations keep using the selected role until the user adopts the detected one (the role drives pool, data and engine context — silently switching it would be a bigger surprise than a stale pick).
  7. **Enemy auto roles display as client-supplied.** `enemyRoleViews` gains an `auto` source for slots whose role flag is auto; they behave as fixed roles for the engine (real assigned positions beat inference, D-104) but label "Auto <role> (client)" instead of "Manual".
- Alternatives: (a) auto-fill only ever fills empty slots and never refreshes — rejected, pick swaps and late assignments would leave stale fields during a live draft; (b) whole-slot touched flag instead of per-aspect — rejected, a role-only edit would freeze an unrelated champion aspect; (c) auto-switching the role selector on detection — rejected per item 6; (d) per-slot confirm buttons — rejected as clutter, the single draft-level confirm covers the use case.
- Consequences: `lcu-autofill.ts` is the single merge point (no business logic in components); `DraftSlotState`/`DraftInput`/engine contracts unchanged; `apps/web` untouched (D-121). Real-client validation is still pending (lockfile/auth/mapping verified only against fixtures — see BL-041a follow-ups).
- Status: **ACCEPTED** (owner, 2026-11-29) — including the noted edge that deliberately emptied slot fields are refilled by the next snapshot ("empty aspect is fillable"), unlike bans which carry `removedBans` memory.

Update (2026-11-30, B-117) — ACCEPTED (owner, 2026-11-30): items 1, 2 and 4 are amended at the champ-select session boundary. A new session starts when a `snapshot` poll follows at least one `idle` or `disabled` poll since the previous snapshot (a transient `error`/`unavailable` tick and the very first snapshot do not start one). At that point every client-owned value is dropped (auto champions and roles become empty, auto bans are removed, `removedBans` is cleared) before the new snapshot is merged; manual edits survive. "Absence never erases" and "manual wins until New game" still hold inside one session. Owner answer to "yes or no on ... TS-22 ..." (translated from French): "EVERYTHING."

Open point (PROPOSED, gap no decision covers; assumption used): after "Confirm draft" nothing is flagged auto and `confirmed` stays true, so a new session clears nothing and auto-fill stays frozen until "Resume auto-fill" or New game. Changing that (for example resuming automatically at a new session) needs an owner decision.

### D-147 — Live Client Data reader: narrow endpoints, default-off kill switch, GameState mapping contract — ACCEPTED (owner, 2026-11-29) (BL-042a, #99), item 3 amended by D-140

- Context: BL-042a (#99) implements the Live Client Data leg of SPECS §9 (D-105). Owner ruling 2026-11-29 (D-140): LCD is GO for read/measure only on NARROW endpoints — `/liveclientdata/allgamedata` is explicitly excluded, the kill switch defaults to DISABLED, and polling must stop/back off out of game. The ticket's `allgamedata` scope text is overridden by this ruling where they conflict.
- Decision (implementation, pending owner review):
  1. **Transport = Rust Tauri command, same pattern as D-144.** New module `apps/desktop/src-tauri/src/live_client.rs` exposes `lcd_game_state_snapshot`: plain `GET http://127.0.0.1:2999` (no auth, no TLS), 2 s timeout per request, GET-only. The webview cannot reach `127.0.0.1` anyway — the CSP `connect-src` allowlist does not include it — so a TS-side fetch was never viable. `DRAFTORB_LCD_BASE_URL` overrides the base URL for dev/tests. No new dependencies (`reqwest`/`serde_json`/`tokio`-dev already in the tree via D-144).
  2. **Endpoints used — narrow set only**: `GET /liveclientdata/gamestats` (fetched first as the cheap liveness probe) and `GET /liveclientdata/playerlist`. `/liveclientdata/allgamedata` and `/liveclientdata/activeplayer` are never called; `/liveclientdata/eventdata` is allowed but unused by this ticket (nothing in `GameState` needs it yet). Fields exposed only by the excluded endpoints stay unpopulated — see item 5.
  3. **Kill switch default OFF**: `settings.json` field `liveClientEnabled` — only an explicit `true` enables reading (absent/malformed/missing file = disabled), the inverse of `lcuEnabled`. Enforced twice like D-144: the Rust command returns `{state:"disabled"}` after reading `settings.json` but before any network access, and the TS poller short-circuits on `isLiveClientEnabled` (`=== true`) before invoking the command. No Settings UI yet — enabling means editing `settings.json`, same interim state LCU had before BL-041b; a toggle can ride the game-screen ticket.
  4. **Out-of-game = clean idle, with backoff**: the LCD server only runs during a game, so connection-refused/HTTP-error maps to `unavailable`/`request-failed` — the expected "not in game" signal, never thrown. `createLiveClientPoller` (`ui/src/live-client/`) serializes ticks on a `setTimeout` chain and stretches the cadence exponentially on consecutive `unavailable`/`error` results (2 s base, capped at 15 s), resetting to base on the first `snapshot` — no busy-loop on a dead port. No gameflow-phase gate: the LCU poller's phase is not exposed outside the pick screen, and LCD server absence already gates I/O.
  5. **GameState mapping contract** (`ui/src/live-client/live-client-map.ts`, pure + vitest): populates the shared `GameState`/`PlayerState` (SPECS §8.2) — `time` from gamestats (`gameTime`, else `gameLength` sum), per-player `championId`/`kills`/`deaths`/`assists`/`cs`/`level`/`items` (one entry per occupied slot, `itemID > 0`), team-split `allies`/`enemies`, and `kills` = team kill diff over every parsed player with a known team. **Honestly unpopulated**: `goldDiff`, `towers`, `dragons` — gold is only exposed by the excluded `activeplayer`/`allgamedata` endpoints and D-105 already makes win/lose/even an estimate; tower/dragon counts would need `eventdata` team attribution that is not reliably mappable, so they stay absent (optional fields) rather than invented. The win/lose/even labeling itself is a UI concern for the advice ticket.
  6. **Local-player identification by hint**: the narrow endpoints expose no local-player marker, so `me` is resolved only when `localChampionId` (the drafted pick, supplied by the consumer) matches exactly one playerlist entry — `localRole` breaks ties via `position`-derived role (mirror matches stay unidentified when ambiguous). Unidentified or missing-clock snapshots still return the full mapped `players` list with `localPlayerIdentified: false`/`gameState: null` — measurement data is never blocked by the `me` problem.
  7. **Champion name resolution is lookup-based**: LCD `championName` is the localized display name; the mapper takes a caller-built `championIdByKey` map (normalized: lowercase alphanumerics only, via exported `lcdChampionKey`) over catalog names. Unresolvable names land in `unmappedChampionNames` and are excluded from `GameState` — a real-game validation item, since locale/name drift is only observable live.
  8. **Privacy by construction**: the zod schemas declare only the fields the mapper reads; `summonerName`, `riotId*`, `runes`, `abilities`, `championStats` are never declared, so they are stripped on parse (same approach as D-144). Caveat recorded honestly: the raw `playerlist` payload — including those undeclared identifiers — transits the IPC boundary into webview memory before parsing; "never read" means never mapped/logged/persisted, not absent from process memory.
- Alternatives: (a) TS-side `fetch` — rejected, CSP `connect-src` lacks `127.0.0.1` and would need a scope/CSP change for no benefit; (b) `allgamedata` single call — rejected by the owner ruling; (c) `activeplayer` for the local-player marker and own gold — rejected, endpoint excluded; (d) identifying `me` as the only non-bot — rejected, real games have no bot markers and practice-tool assumptions would silently misidentify in normals; (e) fixed-interval polling without backoff — rejected, it busy-loops on the dead port out of game.
- Consequences: `ui/src/live-client/` (`live-client-types`, `live-client-map`, `live-client-client`, `live-client-poller`) is the module BL-043+ consumes; nothing is wired into any screen and `apps/web`/`packages/engine`/`packages/shared` are untouched (GameState already existed). Real-game validation is pending — fixtures only; the first live run should confirm `championName`↔catalog matching, `gameTime` semantics and the local-player hint strategy (follow-ups belong on #99 or the game-screen ticket).
- Status: **ACCEPTED** (owner, 2026-11-29) — narrow endpoints only, default-off kill switch, backoff out of game, honest GameState gaps, hint-based local-player identification. No UI surface ships in this ticket.

Update (2026-12-10, D-140 sign-off): item 3 is amended for personal use. `liveClientEnabled` becomes on by default (absent = on, like `lcuEnabled`) and gets a Settings toggle as the off switch; "disabled by default" is required again only before any public distribution. Not implemented yet: the default and the toggle change in the first v3 ticket, together with the D-150 transport fix (see the D-166 update). The endpoint list and every other item are unchanged.

Update (2026-12-11, first v3 ticket): implemented. `live_client_enabled` (Rust) and `isLiveClientEnabled` (TS) now read a missing file, malformed JSON or an absent field as enabled; only `false` disables. Settings has the toggle "In-game reading and item advice". Item 1 transport: see the D-150 update. Before any public distribution the default must go back to off (D-140).

### D-148 — SUPPORT role-quest slot counts Control Ward (2055), not the Stealth Ward trinket (3340) — ACCEPTED (owner, 2026-11-30)

- Context: D-145 item 3 set `CONTROL_WARD_ITEM_IDS` to {3340} after the BL-043a audit, which labels item 3340 "Control Ward". Item 3340 is the Stealth Ward trinket (Riot's Live Client Data sample shows `"Warding Totem (Trinket)", "itemID": 3340`; Data Dragon names 2055 "Control Ward" and 3340 "Stealth Ward"; the audit's own timing, 4,306 of 4,434 SUPPORT "purchases" at minute 0, fits a free trinket). Review finding TS-11, bug B-119.
- Decision: amends D-145 item 3: `CONTROL_WARD_ITEM_IDS` = {2055}. The SUPPORT quest slot (slot 7) aggregates Control Ward purchases; trinket pickups produce no row. Everything else in D-145 stands (D-145 itself is not edited).
- Caveat: the BL-043a audit measured item 3340 only. The SUPPORT purchase volume of item 2055 in `item_events` has not been measured (the local database is empty, B-090); the slot should not be called "best-covered" until it is.
- Consequences: no migration; `pnpm etl aggregate` and `pnpm etl export` must be re-run, and exported `roles/SUPPORT/builds/*.json` quest-slot contexts change. `participant_starters` bundles are unaffected (`3340:1` is a true raw fact). A dated correction note was added to `docs/reports/role-quest-data-audit.md`.
- Owner answer to "yes or no on TS-11, ..." (translated from French): "EVERYTHING."

### D-149 — Item builds count a row key at most once per game (SUPPORT quest slot excepted) — ACCEPTED (owner, 2026-11-30)

- Context: D-145 items 2 and 3 describe per-purchase semantics ("every purchase event is a proven fact"). In `aggregate-items` a player who buys, sells and re-buys the same item in one context contributed the game twice to that `item_build` row (`gamesW = 2w`, `gamesW2 = 2w²`, so `n_eff = 2` from one game). Review finding TS-12 (re-buy half), bug B-104.
- Decision: amends D-145 items 2 and 3: within one participant's game, each `item_build` row key (champion, role, slot, time bucket, state bucket, profile, lane key, decision kind, item) is accumulated at most once, however many live purchases map to it. Exception kept as the finding recommends: SUPPORT control wards in the role-quest slot (slot 7, D-145 item 3, D-148) keep per-purchase counting (up to 2 charges in game). Undone purchases contribute nothing (B-104 undo half). Slot arithmetic, key format and the D-102 cap are unchanged.
- Consequences: no migration; `pnpm etl aggregate` and `pnpm etl export` must be re-run.
- Owner answer to "yes or no on ... the re-buy half of TS-12 ..." (translated from French): "EVERYTHING."

### D-150 — Live Client Data transport: HTTPS or HTTP (amends D-147 item 1) — ACCEPTED (owner, 2026-12-11)

- Context: D-147 item 1 and `apps/desktop/src-tauri/src/live_client.rs` use plain `GET http://127.0.0.1:2999` (no TLS). Riot's developer documentation (https://developer.riotgames.com/docs/lol, "Game Client API") states that the Game Client APIs are served over HTTPS with a self-signed certificate and lists every Live Client Data endpoint as `https://127.0.0.1:2999/liveclientdata/...`; SPECS §9 item 2 also says `https://`. D-147's own consequences say real-game validation is pending, and `scripts/live-client-probe.ts` tries HTTPS first and records which protocol answered, but no probe result is recorded. Review finding F-12, bug B-125.
- Assumption to confirm (not implemented): the game client answers the two Live Client Data endpoints over HTTPS only. Nothing is changed until the owner runs `pnpm exec tsx scripts/live-client-probe.ts` during a real game and reports which protocol answered (the dump must not be committed or pasted publicly; B-108 redacts it).
- Candidate implementations once the result is known: (a) HTTPS confirmed: `DEFAULT_BASE_URL = https://127.0.0.1:2999` and `.danger_accept_invalid_certs(true)` on the Live Client client, with the loopback-only justification D-144 item 2 records for the LCU client (B-123 already enforces no proxy and no redirects); existing tests keep using `http://` stubs; add one test that an `https://` base URL pointing at a plain-HTTP stub yields `unavailable`/`request-failed`; update D-147 item 1, SPECS §9 and the `live_client.rs` comments. (b) If the answer differs between game versions: try HTTPS first and fall back to HTTP, as the probe does (one extra refused connection per poll out of game; the poller's backoff bounds it).
- The endpoint list does not change (D-140 annotation list unaffected); the reader stays off by default (D-147 item 3) and no screen consumes it yet.
- Status: PROPOSED (gap: needs a fact about a running game, not only an approval). Superseded by the 2026-12-11 update: ACCEPTED.

Update (2026-12-10, owner, D-166 update): the first v3 ticket implements candidate (b), HTTPS first with HTTP fallback, so no probe run is needed before it. This entry stays PROPOSED until that ticket records which protocol real games answer.

Update (2026-12-11, first v3 ticket, branches `fix/b-125-lcd-https-transport` + `feat/bl-042b-game-screen`): candidate (b) is implemented in `live_client.rs`.

- Every poll tries `https://127.0.0.1:2999` first, then `http://127.0.0.1:2999`. The client accepts the self-signed certificate (`danger_accept_invalid_certs(true)`, justified as in D-144 item 2: loopback only, no proxy, no redirects, B-123).
- Fallback rule: the next scheme is tried only when the current one got no HTTP answer at all (connection refused, TLS failure, timeout). Once a server answered, even with an error status, its error is reported and the other scheme is not tried; playerlist uses the scheme that answered gamestats. Out of game both attempts are refused at once, and the poller's backoff bounds the extra attempt. Worst case per poll: three 2 s request timeouts, under the 8 s poll cap.
- The `ok` payload carries `transport: "https" | "http"`, and the Game screen shows it on the connected line ("Reading the game client (HTTPS)"), so the owner can record the protocol from the first real game without the probe. `DRAFTORB_LCD_BASE_URL` stays a single base URL with no fallback.
- Tests: an `https://` base on a plain-HTTP stub is `request-failed`; HTTPS then HTTP on the same stub answers over HTTP; an answered HTTP 404 does not fall back; refused on both schemes names both in the message. Not tested: a real TLS server (no self-signed test server in the dev dependencies) and a real game.
- Still PROPOSED: which protocol real games answer is not recorded yet.

Update (2026-12-11, first real game — practice tool, solo): the Game screen status line read "Reading the game client (HTTPS)" at 0:16 game time, so the game client answered over HTTPS and the HTTP fallback was not needed. The local player's own fields populated and the role came from the client position; other players were absent (solo practice tool), so their fields and local-player identification in a full lobby remain unverified. Status: ACCEPTED — the transport question is answered (HTTPS); the implemented HTTPS-first/HTTP-fallback stays as protection for game versions that might differ.

### D-151 — `matches --refresh` visits the least recently refreshed players first — ACCEPTED (owner, 2026-11-30)

- Context: `selectPlayers` orders completed players by pool match, then `rank_score` descending, then puuid (BL-023, D-102). With `etl.yml` running `matches --refresh --time-budget 240` and a refresh pass longer than the budget (B-071 logged player 1408 of 1650 after six hours), the same lowest-ranked players were skipped on every run; their cursors aged and their older games became unreachable under the per-player listing cap. Review finding TS-26, bug B-130.
- Decision: in refresh mode only, completed players are ordered by their cursor's `updatedAt` ascending (least recently refreshed first), before the pool and rank keys; pending players still come first, and the non-refresh order is unchanged. A budget stop now logs how many selected players were not reached. No number is tuned.
- Owner answer (translated from French): "Entire scope." Approved as part of the full review scope on 2026-11-30; the text of this entry was not individually reviewed by the owner.

### D-152 — Reason levels use the displayed (rounded) delta — ACCEPTED (owner, 2026-11-30)

- Context: `buildReasons` computed a reason's level from the unrounded `deltaPp`, while the reason shows the value rounded to two decimals and the `counteredBy` warning compares the rounded value. At a threshold the three disagreed (raw -4.497 showed -4.50 pp with an L2 badge next to a hard-counter warning). SPECS §5 said only "from a reason's `deltaPp`". Review finding TS-52, bug B-158.
- Decision: levels for pair, lane, comp and blind reasons are computed from `roundDeltaPp(deltaPp)`, the value shown. `mapDeltaPpToLevel` and every threshold are unchanged. The 23 golden scenarios are unchanged by this rule (checked: the golden suite passes without edits).
- Owner answer (translated from French): "Entire scope." Approved as part of the full review scope on 2026-11-30; the text of this entry was not individually reviewed by the owner.

### D-153 — Reason badge wording follows the reason type — ACCEPTED (owner, 2026-11-30)

- Context: the desktop recommendation card took the badge word from the level sign only ("weak", "synergy", "strong", "counter" from the level label) and always appended " vs <first champion>". An ally synergy with a negative level read "counter vs <ally>", a favourable enemy matchup read "synergy vs <enemy>", lane reasons named only `with[0]` (an ally for lane-full), and the countered-by warning printed the raw role code. Review finding TS-61, bug B-166.
- Decision: the badge noun follows `reason.type`: `synergy` → "synergy with <ally>", `counter` → "matchup vs <enemy>", `lane` → "lane" without a champion name (lane-full `with` mixes allies and enemies), `comp` and `blind` unchanged. Direction is carried by the badge color and the signed delta; the tooltip reads "favourable L<n>", "unfavourable L<n>" or "neutral". The countered-by warning shows the role display name (for example "(Mid)"). `apps/web` is untouched (D-121). New strings: `reasonMatchup`, `reasonLane`, `reasonWith`, `reasonLevelTitle`; the level-label strings are removed.
- Owner answer (translated from French): "Entire scope." Approved as part of the full review scope on 2026-11-30; the text of this entry, including the new user-visible wording, was not individually reviewed by the owner.

### D-154 — One stat-shard order in every export: offense, flex, defense — ACCEPTED (owner, 2026-11-30)

- Context: both exports emit a field named `statShardIds`, but the rune export ordered it `[offense, defense, flex]` and the profile export `[defense, flex, offense]`, so the same page had two arrays depending on its source and no consumer could tell which shard belongs to which row. Review finding TS-63, bug B-168.
- Decision: every exporter writes `statShardIds` in the in-game row order `[offense, flex, defense]`; documented on the shared schema fields (`schemas/runes.ts`, `schemas/profiles.ts`, `schemas/setup.ts`) and in `docs/DATA_MODEL.md`. The engine does not interpret shard positions. Exported bytes change for every rune file and profile export: re-export (and re-run `profile-sync`) to publish the new order.
- Owner answer (translated from French): "Entire scope." Approved as part of the full review scope on 2026-11-30; the text of this entry was not individually reviewed by the owner.

### D-155 — An unreadable settings or pool file is never overwritten — PROPOSED

- Context: after Rust F-01 (B-096) the shell reports real read failures instead of returning `""`. Both desktop loaders treated a rejected read like corrupt content (defaults plus a "reset" notice) and the next save replaced the file, so a settings or pool file locked for a moment (antivirus, sync client, editor) was destroyed; losing `lcuEnabled: false` re-enables League client reading. Review finding TS-65, bug B-175. D-101/D-114 (program-owned files) and SPECS §2.1 (notices) do not cover this case.
- Question for the owner: is "refuse to save until a later read succeeds" the right behaviour, or should the user be able to confirm an overwrite?
- Assumption used: when the read itself rejects, `loadSettings` / `loadPool` return defaults (an empty pool) with `unreadable: true` and a distinct notice ("could not be read; … left untouched"); `saveSettings` / `savePool` then reject without writing until a later read of the same file succeeds (the pool is re-read on every data refresh; settings at the next launch). Corrupt content keeps the existing reset behaviour; a file whose bytes are not UTF-8 counts as corrupt content (the shell prefixes that error with `invalid content: `). Only the pool editor's own read sets or clears the pool guard; the App sync-status read is a probe that never touches it. No retry loop, no file watcher.

### D-156 — Pick-screen draft order, live detection limits and card labels (BL-066) — ACCEPTED (owner, 2026-12-09)

- Context: BL-066 (draft-order pick flow, live draft detection, pick-screen layout) needs the user's pick position, which team picks first, and hover vs lock-in from the League client. The snapshot type `LcuDraftSnapshot` (BL-041a, `lcu-map.ts`) exposes none of them: no local or per-player cell id, no session id, no hover/lock distinction (any non-zero `championId` counts as picked, D-144). The task forbade editing the snapshot type, the poller and Rust.
- Question for the owner: may `lcu-map.ts` expose additive, optional fields (local player cell id, per-player cell ids, completed pick actions) so the position and the first-picking team can be read live and a hovered champion is not counted?
- Assumption used: `deriveLiveDraft` leaves `userPosition` and `playerTeamFirst` as `null`, so "My team first" and "Position" stay manual (the lock logic is wired and activates once the values exist). A hovered champion counts as picked. Allies arrive in myTeam order without the local player, which is the ordinal layout of the pick targets; with a manual position that differs from the real one the labels (Ally n) can be off. The first pick on a team's first slot flips "My team first"; a first pick elsewhere does not. Enemy roles are never shown as confirmed.
- Card labels: `reliability.nEff` is a rank-kernel-weighted effective sample, not a raw game count, so the card says "<Rank> effective games"; the pick-share sample is role-wide over all ranks ("All-rank effective games", "Data scope: all ranks").
- Owner ruling 2026-12-09 (roadmap handoff question 1, answer "defaults"): yes, `lcu-map.ts` may expose the additive optional fields (local player cell id, per-player cell ids, completed pick actions). The existing snapshot fields and their meaning stay unchanged. The implementation ticket must use real champ-select captures (D-158 item 4) and keep the current manual fallback when the fields are absent. The card labels above are accepted as shipped (they will be reworded by the i18n and display-level work, D-159 and D-164).
- Status: ACCEPTED (owner, 2026-12-09). Implementation is not done yet.

### D-157 — Allies and enemies do not move the ranking while matchup layers are off (BL-066) — ACCEPTED (owner, 2026-12-05)

- Context: the owner reported that adding allies and enemies does not update the player's recommendations. The wiring is correct (pick -> draft state -> `draftInput` -> `runRecommend`). By accepted decisions the engine only lets allies and enemies move the scores when matchup layers are on (D-133: a validated backtest report for the role) and the role is not a minimal one (D-097: ADC and Mid). Otherwise a pick only removes that champion from the candidate list. `pick/draft-influence.test.ts` pins both behaviours.
- Done: the pick screen now shows a notice when the draft has allies or enemies and the ranking ignores them, naming the reason (minimal role, or matchup advice not validated).
- Owner choice (2026-12-05, revised the same day): show the results of both rankings instead of a single on/off switch. A session-only selector "Ranking: General | Matchup | Both" (default Both, never persisted) controls two stacked blocks. General = champion statistics at the selected rank, ignoring allies and enemies; Matchup = the same statistics adjusted for allies and enemies. Each block carries its own all-champions list and its own pool list, so there are four lists. The matchup block uses the validated backtest config when there is one (D-133), otherwise the full model (`shrinkK` 0) labelled \"Experimental: not validated by the backtest, so it can rank worse than the general ranking\". D-097 is untouched: for Mid and ADC no separate matchup ranking exists (it would equal the general one), the selector is locked to General with an explanation. The \"You\" suggestion follows the matchup ranking when it is shown, else the general one. The header badge \"Baseline ranking\" still reflects only the backtest validation.
- Status: ACCEPTED (owner, 2026-12-05, in chat during PR preparation).
- Update (owner, 2026-12-09, review of the roadmap decisions): the default view becomes "General". The Matchup block stays one click away and "Both" stays available, still session-only. Reason: the default view must show what is validated; the experimental matchup ranking is known to rank worse than the baseline (D-133) and double counts the lane opponent (B-179). The "You" suggestion keeps following the matchup ranking only when it is shown. Implemented on branch `feat/default-ranking-view-general` (`DEFAULT_RANKING_VIEW` in `apps/desktop/ui/src/pick/matchup-mode.ts`).

### D-158 — Roadmap working frame (handoff 2026-12-06, questions 1-5) — ACCEPTED (owner, 2026-12-09)

- Context: the BL-066 handoff (2026-12-06) closed with 22 open questions, each with a proposed default. The owner answered "ok + defaults" on 2026-12-09, with the corrections to questions 7, 8 and 20 recorded in D-160. D-156 is accepted in its own entry and D-157 was already accepted on 2026-12-05.
- Decision:
  1. Answers to the handoff questions are recorded as ACCEPTED decisions D-158 to D-166.
  2. The AI may create branches and pull requests. The owner runs CI, the ETL and the backtest.
  3. The owner provides real data when a task needs it: one anonymized `data/public` export of a patch plus its backtest report.
  4. The owner tests each PR by hand on Windows, from a checklist in the PR description, and provides 2-3 real champ-select sessions as redacted JSON for test fixtures.
  5. The owner merges. PRs may be stacked.
- Validated roadmap scope (owner answers in the same handoff):
  - Math: more data with the current key; an evaluation protocol for the ranking (D-161); uncertainty shown without hiding raw values; personalization as the main item to fix (D-162); patch drift; sequential draft and bans (D-163); learned roles and comp tags.
  - UX: a display mode readable at a glance with at least 3 options, plain wording instead of jargon, LCU on by default, visible data freshness and confidence, compact window and shortcuts, French and English UI (D-159), draft history (D-164). Onboarding without a terminal is out of scope.
  - Functional: Riot compliance (D-165); fast free data updates with the current key (D-160); v2 then v3 (D-166). License and community, distribution, and the remaining functional items are out of scope.
- Status: ACCEPTED (owner, 2026-12-09).

### D-159 — UI text in English and French — ACCEPTED (owner, 2026-12-09), amends D-009

- Decision: user-visible UI text ships in English and French through resource files: one set of strings per language behind the existing `strings` module. Code, identifiers, comments, docs, commits, tickets, logs and error details written to files stay in English (D-009). French copy addresses the player informally ("tu"). The French resource file is the only place in the repository where French text is allowed.
- Consequences: the `AGENTS.md` language rule carries the same exception. Number and percent formatting follow the selected language (today `pick/format.ts` hard-codes `en-US`). The language choice is a setting; the default follows the Windows display language (proposed during the review, confirmed by the owner on 2026-12-09).
- Status: ACCEPTED (owner, 2026-12-09). Not implemented yet.

### D-160 — Data collection on EUW1: call budget, ETL cadence, patch mode and automatic publishing — ACCEPTED (owner, 2026-12-09)

- Context: handoff questions 7, 8 and 20, and functional item 4 (fast free updates). Review on 2026-12-09, from docs, not from run logs:
  - Question 7 proposed collecting EUW1, EUN1, NA1 and KR. The binding limit today is the pipeline, not the region.
  - `etl.yml` runs every 12 h with `matches` budgets of 240 + 60 minutes, so ingestion uses about 10 of every 24 hours of the key's application budget. RIOT_API.md measured 100 requests / 120 s on EUW1; Riot documents app limits per region.
  - Volume: the database grew from 26,765 matches (2026-11-19, BL-007) to more than 79,000 (B-176, early December), roughly 3,700 new matches a day, or about 52,000 per two-week patch. Ten hours of budget is about 30,000 calls, so the pipeline spends about 8 calls per stored match, not the 2.1-2.3 documented in RIOT_API.md. At that efficiency a fully used budget gives about ×2.4 (about 125,000 matches per patch), and more once avoidable calls are cut. These are estimates from docs, not from run logs.
  - EUW1 is also the player's region, so the data and the evaluation (D-161) cover the population the player plays in, with no cross-region weighting. The owner chose to stay on EUW1 (translated from French: "if you think EUW1 is enough, then we stay on that").
  - EUN1 would add almost no volume: match-v5 (most calls) routes EUW1 and EUN1 to `europe` (`platformToRegion` in `packages/etl/src/riot/types.ts`), so they share one budget.
  - Timelines already use about 1-2% of the call budget (`timeline --limit 200` per run), so the "25% cap" default changes nothing today.
  - A 3-hour cadence cannot work as written: a run lasts 3-5 hours by construction and `cancel-in-progress: false` queues the next run.
  - The workflow lives in the public repository, so Actions minutes are free (D-123); the "public or private" question is settled.
  - `data-latest` is only published by a manual `pnpm etl publish-public`, so the app downloads data as old as the last manual publish.
- Decision:
  1. Collection stays on EUW1 only, ranked solo/duo, Emerald and above, in one job. The app has no region setting; the manifest keeps its `region` field, so regions can be added later without a format change. Multi-region is reconsidered only if, after the changes below, EUW1 still yields fewer than about 80,000 matches per patch (about 160,000 games per role, the order of magnitude a 1-point policy test needs, D-161 power note). It would then use NA1 and KR (independent budgets), never EUN1.
  2. First priority: measure the real calls per stored match and cut avoidable calls (listings that return already known matches, rank and mastery enrichment, retries). Going from about 8 to the documented 2.3 calls per match gives about ×3.5, more than a continuous schedule alone (about ×2.4). The archive records one refresh with 286 new matches for 877 duplicates, so known-match listings are a likely cause.
  3. Timelines may use up to 25% of each run's call budget (about 18,000 a day at full budget, enough to cover every new match), selected by match-id hash rather than newest first (D-169).
  4. The schedule and time budgets are set so ingestion uses the daily application budget continuously (for example a run every 6 hours whose budgets fit inside the interval) instead of two 5-hour runs a day. Exact values are set in the implementation PR and measured on real runs.
  5. Patch detection: a scheduled check of Data Dragon `versions.json`. For 72 hours after a new patch, a "patch mode" ingests only matches from the new patch (match-date filter) and exports more often.
  6. Delta exports, so the app downloads only files that changed (D-167).
  7. The scheduled ETL runs the rolling draft evaluation and `publish-public` after a successful `validate-export`. Only the activation rule of D-161 item 4 can turn model layers on or off. Scheduled runs never touch the sealed holdout.
- Update (2026-12-10), measured volume. An independent review measured the private state snapshot `state-20261209T1533Z` (database of 2026-12-09, about 16:00 UTC); it was not reproduced in this session. Its total (157,810 matches) equals the sum of the training and holdout games in the 2026-12-10 backtest report (156,766 + 1,044), which corroborates it. The "Volume" context bullet above (about 3,700 matches a day, 52,000 a patch) and the "about 8 calls per match" and "×2.4 / ×3.5" arithmetic derived from it are superseded:
  - Stored matches went from 79,361 (2026-11-27) to 157,810 (2026-12-09), about 6,380 a day. About 90% of that is catch-up on patch 16.23 (34,684 to 105,210); 16.22 gained 4,185, the new 16.24 holds 1,044 and older patches about 2,700. Steady state is about 4,900-6,100 matches a day between 2026-11-25 and 2026-12-08 (about 5,500), so about 75,000-85,000 matches per fully covered two-week patch. The catch-up is not a nominal rate.
  - The ingestion is incremental: 4,624 player cursors, all done, each listing from `startTime = lastGameCreation`. Volume follows the number of tracked players and their games, not the schedule: if a run already visits every player inside its budget, a more frequent or longer schedule adds almost nothing, and only more tracked players (the `players` tier quotas) add volume. Whether runs finish inside their budget, and how many calls a stored match really costs, is not known; D-169 item 5 measures it, and items 2 and 4 above stay conditional on that measurement.
  - Multi-region (item 1): about 77,000 matches a patch is about 154,000 player-games per role, which is at the 80,000-match reopening line, not clearly under it. Collection stays on EUW1; re-measure on 16.24, the first patch that saturates under the current setup. Pooling 2-3 closed patches (D-161 item 4) gives 150,000-250,000 matches for an evaluation window.
- Status: ACCEPTED (owner, 2026-12-09). Item 7 partly implemented by BL-078 (update below); the other items are not implemented yet.

Update (2026-12-11, BL-078): item 7 is implemented for publishing and for the existing frozen-holdout report; the rolling D-161 evaluation stays with the evaluation harness ticket.

- After a successful `validate-export` and the state snapshot, `etl.yml` runs `pnpm etl backtest draft --roles=SUPPORT,TOP,JUNGLE`, bounded by `BACKTEST_TIME_LIMIT` (30 min). A failure or timeout is a `::warning::` and the archive ships without `backtest-draft.json`, so the app keeps matchup layers off (D-133 fail-safe). The 30-minute bound is an implementation choice pending the first measured run: ingest budgets plus the other steps already take up to about 5h10 of the 360-minute job.
- `pnpm etl publish-public --dry-run --out=…` builds and scans the archive in the `refresh` job, which keeps `contents: read`. A separate `publish-public` job, the only one with `contents: write`, replaces the `data-latest` asset with the preinstalled `gh` CLI and runs no repository code, so no third-party package runs next to a write token. A failed build or upload fails the workflow.

### D-161 — Ranking evaluation protocol and validation gate — ACCEPTED (owner, 2026-12-09), amends D-023 and D-133

- Context: the only evaluation today is one frozen holdout patch reused from PR to PR, with log-loss of the pick actually made. The gate needs 30 holdout matches (`ETL_CONFIG.backtest.minHoldoutMatches`, marked `thresholdsPendingOwnerConfirmation`). Handoff §7 and questions 9 and 11.
- Decision:
  1. Prediction and calibration, rolling: train on patches up to p, test on the closed patch p+1. Scheduled ETL runs use only this evaluation (D-160 item 7).
  2. Sealed holdout: 10% of matches chosen by a hash of the match id, among matches created after the date this rule is adopted (older matches were already used by `tune-priors` and the D-133 experiment). They are excluded from every training and tuning step and evaluated only when the model version changes (an engine PR), on an owner-triggered run, never by scheduled runs.
  3. What is measured: only what is known in champ select. Predictions use the visible champions, roles, the main user's own history and side; never other players' skill or history, even when the model used them to correct its estimates during fitting. Evaluation uses masked drafts (0 to 5 enemies hidden at random, since match-v5 gives no pick order). A layer's gain is measured on the candidate-varying terms only, by ablation: a term that is the same for every candidate can improve match prediction without changing the choice.
  4. Activation of model layers (replaces the D-133 single-holdout gate): one paired-bootstrap log-loss test on a pooled window of the last 2-3 closed patches (rule of item 3) must pass, and the sealed holdout must pass for that model version. Pooling keeps the power that two separate tests would lose (two tests at 50% power each pass together only about 25% of the time). A layer turns off only when its estimated gain on the pooled window is negative, not merely non-significant, so a small real effect does not flicker. The rule is evaluated per closed patch, not per ETL run.
  5. The "validated" badge is separate from activation and is built last. It claims that following the recommendation wins more: doubly robust estimator, bounded pick propensity, bootstrap by match, positive lower bound on the pooled window. A layer can be active and calibrated without the badge; the UI says so.
  6. Agreement gain (sanity check) and pairwise consistency of the displayed difference.
  7. Size: at least 5,000 games per role in each evaluation window. This replaces the provisional 30-match floor and settles `thresholdsPendingOwnerConfirmation`.
  8. The main user's population: every metric weights games by the rank kernel around the user's rank (Diamond), because the collected games are mostly Master+. A calibration check on the main user's own games is reported as indicative only (a few hundred games).
  9. Display: two candidates whose difference is under 0.5 percentage points, or whose intervals overlap, are labelled "≈ equivalent". The numeric order is kept.
- Power note, recorded so the gate is not read as a promise: with a 50% base rate and 80% power, a two-group comparison needs about 157,000 games per group for 0.5 points, 39,000 for 1 point and 10,000 for 2 points. A doubly robust estimator has more variance than this simple case, and "followed the recommendation" is a fraction of a patch's games. At the current EUW1 volume, policy effects of 1 point or less are not expected to pass even on a pooled window. For a single model coefficient, the effect detectable at 80% power is about 0.5 points at 80,000 matches and 0.6 points at 52,000 (one patch), before the rank weighting of item 8 reduces the effective sample. D-160 item 1 ties its multi-region condition to this. 10. **Persistence test** (added 2026-12-10). For each role and each closed patch pair, regress every champion's win rate on the next closed patch (at the user's rank, weighted by the test patch's `n_eff`) on its estimate computed from the earlier patches. Report the slope with a bootstrap interval over champions. A well-shrunk estimate has a slope close to 1; a slope well below 1 means too little shrinkage. It works on champion-level aggregates, so a few hundred champions per role give it resolving power where match-level log-loss has none (see the update below). It selects `k0` per role (D-168 item 1) before any prior reaches the app.
- Update (2026-12-10), first backtest on the new data (`backtest-draft.json`, generated 2026-12-10 00:43). Holdout patch 16.24 has only 1,044 matches, far below the 5,000-per-role floor of item 7. Engine log-loss 0.69423, baseline 0.69254, constant 50% 0.69315; the paired difference is −0.0017 with a 95% match-unit interval of [−0.0051, +0.0015], so it settles nothing. On the validation patch 16.23 the baseline-only variant has 0.69319, no better than 50%. The calibration slope is about 0.35 (a prediction of 54% corresponds to about 51% observed, 46% to about 48%). Two orders of magnitude for planning: at this comparison's variance, a standard error of 0.00025 needs about 50,000 matches (about 1,044 matches give 0.0017); and perfect knowledge of champion strength, with the spread measured in D-168, would improve log-loss by only about 0.0003-0.0007 per pick. Match-level log-loss therefore cannot validate the champion ranking within a patch: pooled windows (item 4) and the persistence test (item 10) carry that job.
- Status: ACCEPTED (owner, 2026-12-09; items 1-5 and 8 refined by the owner-approved reviews the same day; item 10 added on 2026-12-10 as a direct consequence of the first measured data, to confirm with the owner). Item 10 implemented on branch `feat/persistence-test`: `pnpm etl backtest persistence` (`packages/etl/src/backtest/persistence.ts`) estimates each champion on earlier patches with the engine's own weighting and `baselinePrior`, regresses its next-closed-patch win rate on it for a grid of `k0`, and reports slope, bootstrap interval over champions, weighted MSE and the best `k0` per role; sealed holdout matches are left out of the data it reads. It has run on simulated data only (the slope at `k0` = 20 is about 0.27 there, as in the real calibration slope of about 0.35); the first run on the real database is the owner's. The other items are not implemented yet. Implemented before any model change (roadmap order in `docs/PROGRESS.md`).
- Update (2026-12-11): items 1-4 and 6-8 are implemented by `pnpm etl backtest rolling` (rolling window, masked drafts, candidate-centered ablation, pooled paired bootstrap, size rule, rank-kernel weights; `--sealed` for item 2), with the implementation choices recorded in D-174 (PROPOSED). Sealed matches are now also kept out of the frozen `backtest draft` report (B-182). Items 5 and 9 and the app's use of the report are not implemented. First real-data run (window 16.21-16.23, cap 8,000): ~31 min, ~2.9 GiB peak, size rule met; every comparison is `negative` at magnitudes of about -0.0001 log-loss or less — see `docs/reports/d161-rolling-first-run.md`.

### D-162 — Personalization from the player's own history — ACCEPTED (owner, 2026-12-09)

- Context: owner's main math item. `personalize()` exists in the engine (logit blend, D-089) but no desktop screen calls it.
- Decision:
  1. First step: wire the existing `personalize()` into the desktop app (roadmap step 1; it does not depend on the new model). It feeds the blended "my results" list (D-100, v2); "Best overall" stays the population ranking.
  2. Data: ranked solo/duo games only. The current recency weighting stays (`halfLifeDays` 60 in `personalize.ts`); games older than 6 months are dropped (their weight is already below 0.125).
  3. The handoff defaults match the current constants, so they are confirmed, not changed: a personal figure from 5 games, `kShrink` 15 toward the player's own win rate in the role, then `kTrust` 20 toward the population estimate (SPECS §18.2). SPECS §18.2 is amended only when a value changes. These constants are loose: 5 wins in 5 games move the blended score by about +2.5 points, the whole spread between champions. Until item 4 replaces them, personal figures and the "my results" list are labelled "indicative".
  4. With the new draft model (D-168, D-170), `kShrink` and `kTrust` are estimated from the histories of all collected players (empirical Bayes) instead of being set by hand; the main user's few hundred games are too few to fit them. The personal effect becomes a residual relative to what the population model predicts in those games. The pool still never changes `score(c)` (D-024).
- Update (2026-12-10), item 1 implemented on branch `feat/personalize-wiring`. The pick screen shows a list titled "<gameName>'s picks" (never "For you"), labelled "indicative", built by `buildPersonalList` from `personalize()`:
  - Meta reference: the general (champion-baseline) recommendations, always computed even when the General view is hidden. The matchup list is not used as reference while it is unvalidated.
  - Hidden for ADC and Mid (no in-scope profile games, D-097/D-136). The user's own pick is left out and ranks are renumbered; the overall rank stays on each card.
  - An entry without enough games shows its effective sample size and no percentage (golden rule 8).
- Status: ACCEPTED (owner, 2026-12-09). Item 1 implemented (pending merge); items 2-4 not implemented yet.

### D-163 — Sequential draft: bans, learned comp tags, "You" suggestion — ACCEPTED (owner, 2026-12-09)

- Decision:
  1. Ban recommendations: the champions whose presence most lowers the win probability of the player's pool, using the active (validated) model layers. Without validated matchup layers, the fallback ranks the champions of the roles that face the player by (win rate − role mean) × pick share, lane opponent role first, and labels the list "based on champion strength only". The enemy's likely remaining picks are shown as information only.
  2. Comp tags are learned from data; the hand-written tags (`champion-tags.json`) remain the fallback.
  3. The "You" suggestion follows the matchup ranking when it is shown, else the general one (confirms D-157; the default view becomes General, D-157 update of 2026-12-09).
- Status: ACCEPTED (owner, 2026-12-09). Not implemented yet.

### D-164 — Display levels, focus mode, compact window and draft history — ACCEPTED (owner, 2026-12-09)

- Decision:
  1. Three display levels: Essential / Standard / Detailed. The default is Standard, set in Settings and switchable with a key. Reasons and warnings are part of Standard: the level replaces the window-height rule that hides them below 800 px (B-178).
  2. Focus mode: three visible options, pool first.
  3. Window: a compact banner, automatic show/hide on champ select, a configurable global shortcut and keyboard control. The handoff proposed Ctrl+Alt+D, but Ctrl+Alt is AltGr on Windows (it types characters on AZERTY), so the default avoids Ctrl+Alt and is chosen in the implementation PR. Always-on-top is off by default. Second-screen layout and a ghost mode come later. New Tauri plugins (global shortcut, window state) are recorded as dependencies in the implementation PR.
  4. Draft history: stored locally, outcome read from the profile export, no sharing.
- Status: ACCEPTED (owner, 2026-12-09). Not implemented yet.

### D-165 — Riot registration update and in-app legal notice — ACCEPTED (owner, 2026-12-09)

- Context: DraftOrb is registered on the Riot Developer Portal as a personal product (RIOT_API.md, verified 2026-11-12). The LCU endpoint annotation required by D-140 and D-144 is not recorded as done. The desktop app shows no "not endorsed by Riot Games" notice (it only appears in docs).
- Decision: prepare the product registration text with the LCU and Live Client endpoint list (D-144 item 3, D-147) for the owner to submit. Add an "About" page with the legal notice.
- Implementation (branch `feat/about-legal-notice`): Riot's non-endorsement boilerplate (Developer Portal wording, `docs/reports/bl-040-riot-policy.md`) is shown at the bottom of every screen, because the policy asks for a readily visible location; Settings gains an "About" section with the data sources. The registration text is `docs/reports/riot-product-registration.md`.
- Status: ACCEPTED (owner, 2026-12-09). App part implemented; the owner still submits the registration update on the Developer Portal.

### D-166 — v2 and v3 scope; aggregate scope — ACCEPTED (owner, 2026-12-09), item 2 amended by the D-140 sign-off (2026-12-10)

- Decision:
  1. Implement v2 (runes, summoners, starters, blended ranking) and then v3 (in-game items, "fed" option, sell advice).
  2. v3 ships behind a flag that is off by default, and is not released while Riot has not confirmed in writing (D-140 stays the gate; D-143 guardrails apply). v3 work does not start before the D-168 estimation core is active in the app: the owner runs CI, ETL, backtests, manual tests and merges, so the scope is sequenced.
  3. Aggregates stay limited to Summoner's Rift ranked solo/duo (queue 420, D-141 / BL-062). ADC and Mid stay minimal (D-097).
- Status: ACCEPTED (owner, 2026-12-09).

Update (2026-12-10, D-140 sign-off; owner answers to the BL-040a review): item 2 is amended.

- "Released" means public distribution. For personal use, v3 runs in the owner's build with in-game advice on by default and a Settings toggle as the off switch (D-140, D-147 update). Off by default and Riot's written answer are required only before any public distribution.
- The "no v3 work before the D-168 estimation core is active" sequencing is removed. D-168 is the draft model (champion priors, hierarchy, calibration); the item recommender has its own engine (`packages/engine/src/items/`) and data (`item_build`), so the core is not a prerequisite.
- The real prerequisite is the Live Client transport (B-125, D-150): the first v3 ticket implements D-150 option (b), HTTPS first with HTTP fallback, so the reader works whichever protocol the game client answers, without a manual probe run. D-150 stays PROPOSED until that ticket.

### D-167 — ETL state as self-contained chunks; each run uploads only new data — ACCEPTED (owner, 2026-12-09) as direction, amends D-078

- Context: D-078 uploads the whole database (`DraftOrb.sqlite.gz`) at the end of every run and keeps 7 copies. The file grows with every run. It was 1.21 GiB (209 MiB gzipped) at 26,765 matches (BL-007), and `rune_ctx` alone was 53.5% of it; `docs/proposed-etl-schedule.md` (undated runbook) cites about 475 MiB gzipped. The per-asset limit of GitHub releases is 2 GiB (D-078 consequences). The owner's direction (translated from French): "The data stays, so we can perfectly well have pieces in the assets (each piece self-sufficient) and just push the new data each time."
- Decision (direction accepted; the details below are the working design for the implementation ticket):
  1. **Derived tables leave the state.** Aggregate tables (`baseline`, `pair_ally`, `pair_enemy`, `lane_vs`, `lane_full`, `role_prob`, `rune_ctx`, `item_build`, `summoner_ctx`, `starter_ctx`, `item_state_scale`) are rebuilt by every `aggregate` run already: D-044 for the original tables, and the code for the later ones (`commands/aggregate.ts` for `summoner_ctx` and `starter_ctx`, `aggregate-items.ts` clears and rewrites `item_state_scale`). They are not uploaded.
  2. **Raw match data is stored as chunks.** A chunk is one self-sufficient gzipped file holding complete matches: the `matches` rows and every raw row keyed by those match ids (participants, timeline-derived tables, snapshots, challenges). A chunk can be imported into an empty migrated database on its own.
  3. **Each run uploads only its new chunk**, plus a small **core** asset with the mutable bookkeeping: players, ingest cursors (`ingest_state`), `match_rejects`, `patches`, profiles, extractor progress, and a chunk index (asset name, sha256, patch range, match count). The core is the trust root. A chunk the index does not list is ignored, so a failed run never corrupts state. D-078's 7 rolling copies apply to the core only.
  4. **Granularity (working assumption):** one chunk per run while a patch is current. When a patch closes, its run chunks are compacted into one sealed per-patch chunk. Retention (`retentionPatches`) then deletes whole patch chunks, and `prune` becomes an asset deletion. The per-match `pruned` tombstones of D-044 would make the core grow with every pruned match; the working assumption is to replace them by a per-patch pruned marker plus the existing ingestion floor (`patch_index >= latest - retentionPatches + 1`), after checking that listings by `startTime` never return matches of pruned patches.
  5. **Restore:** download the core plus every listed chunk, import them into a fresh database, then run the pipeline as today. Sealed chunks never change, so the workflow may cache them (for example `actions/cache` keyed by sha256) to save the download. The cache is an optimization, never the source of truth (D-057). Without the cache, each run still downloads the whole raw history; the saving is on uploads and on the 2 GiB per-asset ceiling.
- Exceptions to "the data stays" (rows that change after ingestion), to settle in the implementation ticket:
  - Late enrichment: participant rank, mastery and `champion_games` (B-133 recount), match `avg_rank_score` and `rank_known_count`.
  - Late timeline and extractor output for matches already in a chunk (`timeline --limit` drains a backlog).
  - `rekey` after an API key change rewrites every stored puuid (D-060).

  Options: carry such updates as rows in the next run chunk, where a later chunk wins per primary key; or rewrite the affected open chunk; and rewrite every chunk only for `rekey`, which is rare.

- Public side: the public archive follows the same idea for D-160 item 6. It is split into self-sufficient assets that the app downloads only when their sha256 in the manifest changed. Most aggregate files change on every run (new matches and recency decay), so the saving is mainly on static catalogs and rarely changing tables. Measure before building.
- To verify: the GitHub limit on assets per release and the total release storage of the private state repo. Compacting per patch keeps the asset count to about `retentionPatches` sealed chunks plus the open patch's run chunks.
- Status: ACCEPTED (owner, 2026-12-09) as direction. Not implemented yet. The implementation PR records the final chunk format and the update rule.

### D-168 — Draft model v2, estimation core — ACCEPTED (owner, 2026-12-09)

- Goal: for the main user, a ranking that is always present, correct on average, honest about its confidence, and that answers "is there a better pick than my usual, for me?".
- Context (review on 2026-12-09, from code and docs, nothing measured in that session; the figures were re-derived by a second, independent review):
  - The baseline prior is weak: `k0` = 20 toward 0.5 implies a spread of about 11 points between champion win rates, and `k` = 40 about 8 points per matchup. If the real spread is 2-3 points, `k0` should be of the order of 400. The real value has to be estimated from data.
  - Pair-level matchup cells are almost empty (median `n_eff` about 2 in the 2026-11-12 review), and a pair-level joint model had no skill beyond team side at about 10,000 matches (D-092, D-092a). The matchup layers also double count the lane opponent (B-179) and sum correlated terms with hand-set influences.
  - The draft review split the model work into this accepted core, the data plumbing it needs now (D-169) and experiments judged by the harness (D-170).
- Scope: user roles SUPPORT, TOP and JUNGLE. ADC and Mid champions enter only as allies' and enemies' features; recommendations for an ADC or Mid user stay champion-level (D-097, GOALS non-goal).
- Decision:
  1. **Estimation.**
     - Empirical Bayes for `k0` and `k` instead of hand-set values.
     - Hierarchical priors: role mean, then champion across ranks, then champion at the user's rank.
     - A rank trend per champion instead of eight independent rank rows.
     - Patch drift as a prior carried from the previous patch with inflated variance, wider for champions changed by the patch (Data Dragon diff), instead of `0.85^k` weights.
     - B-179 is fixed in the current engine first (roadmap step 0), so the harness measures the stacked layers without the double count. Chosen fix: for 1v1 lane groups the `lane_vs` layer is skipped, because its rows hold exactly the games of the lane opponent's `pair_enemy` term; keeping the pair term keeps the "matchup vs" reason and the `counteredBy` warning. The partial overlap of the 2v2 bot lane is left to D-170 item 3.
  2. **Team side is a calibration term only.** Blue or red side is known in champ select. It adjusts the displayed win probability and never the order, because it is the same for every candidate.
  3. **The ranking never disappears.** When a layer is off or its data is thin, the score falls back to the validated level above it, and the reliability level says which one is in use. Each recommendation carries a reliability level calibrated on the rolling evaluation ("solid", "likely", "about equivalent", D-161 item 9). Only active layers appear as reasons.
  4. **Structure of the personal score.** The main user's score lives in its own list ("my results", D-100, v2). "Best overall" stays the population score, and the pool never changes `score(c)` (D-024). What goes inside the personal score beyond D-162 is decided by the D-170 experiments.
  5. **Evaluation** follows D-161 items 3 and 4: only champ-select information at prediction time, masked drafts, gain measured on candidate-varying terms, pooled-window tests, and the persistence test of D-161 item 10.
- Update (2026-12-10), measured spread of champion win rates. The "k0 of the order of 400" in the context rested on an assumed spread of 2-3 points. Estimated by a heteroscedastic method of moments on the `roles/<ROLE>/baseline.json` rows with `n_eff` >= 25 of the 16.23 export generated 2026-11-29 (database then about 79,000 matches), with sampling variance p(1-p)/`n_eff`, Diamond bucket:

  | Role    | True spread (SD) | Equivalent `k0` | Median `n_eff` | Share of the champion-estimate variance that is real |
  | ------- | ---------------- | --------------- | -------------- | ---------------------------------------------------- |
  | SUPPORT | 1.9 points       | about 700       | 138            | about 16%                                            |
  | TOP     | 1.2 points       | about 1,900     | 244            | about 11%                                            |
  | JUNGLE  | 1.6 points       | about 1,000     | 810            | about 45%                                            |
  | MID     | 1.8 points       | about 800       | 190            | about 19%                                            |
  | ADC     | 1.4 points       | about 1,300     | 116            | about 8%                                             |

  Emerald and Master+ give the same values within 0.1-0.2 points. With `k0` = 20 the "Best overall" list is mostly sampling noise, which matches the calibration slope of about 0.35 (D-161 update). The current database holds about twice as many matches (D-160 update), so these shares roughly double, to about 15-32% (JUNGLE about 60%); that is an extrapolation, not a measurement. Caveats: the spread includes player-skill effects, and the rank-bucket rows of a champion overlap. These values are inputs, not constants: the pipeline re-estimates `k0` per role at each aggregation and the persistence test (D-161 item 10) validates it before use.

- Update (2026-12-10), baseline prior per role. `pnpm etl backtest persistence` run by the owner on the 157,810 stored matches (sealed holdout excluded) rejects `k0` = 20 for every role (regression slope of next-patch win rate on the estimate 0.17-0.46, upper bound of the interval below 0.6) and finds a best `k0` whose slope is close to one:

  | Role    | Points | Champions | Slope at `k0` = 20 | Best `k0` | Slope at best     |
  | ------- | ------ | --------- | ------------------ | --------- | ----------------- |
  | TOP     | 434    | 144       | 0.17 [0.03, 0.27]  | 2000      | 1.06 [0.64, 1.37] |
  | JUNGLE  | 297    | 92        | 0.26 [0.13, 0.41]  | 2000      | 0.92 [0.41, 1.52] |
  | MID     | 383    | 136       | 0.32 [0.19, 0.43]  | 700       | 0.85 [0.54, 1.19] |
  | ADC     | 281    | 97        | 0.41 [0.13, 0.58]  | 1000      | 0.93 [0.47, 1.07] |
  | SUPPORT | 287    | 101       | 0.46 [0.33, 0.56]  | 700       | 0.87 [0.58, 1.12] |

  They agree with the independent moment estimates of the first update (700, 1,900, 1,000, 800, 1,300) except for JUNGLE (2000 against 1,000), whose interval is wide. The values are adopted as constants in the engine config (`BASELINE_K0_BY_ROLE`, `k0ByRole`, `roleBaselineK0`), used by the recommendation score, the setup broader statistic, personalization and the record badge, on branch `feat/per-role-baseline-k0`. The dynamic export planned above is not needed for now: the spread of champion win rates is a stable property, so the persistence test is simply re-run after large data changes and the constants updated. The best `k0` was chosen on the same patch pairs that give the slope, so the slopes at the best `k0` are slightly optimistic; the full report (weighted MSE per `k0`) was checked the same day: the curve is flat near its minimum and rises faster below it than above. Relative to the minimum, the squared error is +0.2% (TOP at 1500), +0.1% (JUNGLE at 1500), +0.3% (MID at 1000), +0.4% (ADC at 1500) and +0.9% (SUPPORT at 1000); at 700 TOP costs +3.9% and JUNGLE +3.1%. The independent JUNGLE estimate of 1,000 costs +1.1%, which these data cannot separate from 2000, so JUNGLE stays at 2000 (the safer side of the curve). The distinction between roles is therefore worth at most about 1.5% of the squared error; the gain is in leaving `k0` = 20: against it the squared error of the next-patch prediction falls by 47% (TOP), 42% (JUNGLE), 38% (MID), 42% (ADC) and 33% (SUPPORT). Effect: win probabilities move toward 50% (a champion at 60% over 250 games is now shown at about 52.6% for SUPPORT) and a thin high win rate no longer outranks a well-sampled slightly lower one.

- Status: ACCEPTED (owner, 2026-12-09). Item 1 (per-role `k0`) implemented as above; the other items are not implemented yet. Each change still reaches the app only through the D-161 activation rule; for `k0` the persistence test of D-161 item 10 is that rule.

### D-169 — Data plumbing for the model work, started now — ACCEPTED (owner, 2026-12-09)

- Context: some data cannot be recovered later, and some current columns cannot serve the planned model. Checked in code on 2026-12-09:
  - `participants.champion_games` is the player's total count of stored games on that champion, future games included, written to every row (`enrichment.ts` `updateChampionGamesAll`, same definition in `prune.ts`). `mastery_points` is the value at enrichment time. Neither is the experience at the time of the match, so a model using them would leak future information.
  - `timeline.ts` fetches timelines newest first (`ORDER BY m.created_at DESC`). At about 400 a day for about 3,700 new matches (about 11%), the backlog never drains and the timeline sample is not random.
  - Pool-driven collection only reorders players (D-151); no column records which matches it brought, and that information cannot be rebuilt later.
- Decision (implemented at the start of roadmap step 2, before cadence changes):
  1. **Collection source per match**, recorded at ingestion: seed, or pool-driven. Matches already stored are marked unknown.
  2. **Experience at match time**: the number of the player's earlier stored games on the champion, computed from stored matches at aggregation time. No API call. `champion_games` and `mastery_points` are never used as match-time features.
  3. **Timeline sampling**: select pending timelines by a hash of the match id instead of newest first, and raise the share toward the D-160 cap of 25% of the call budget.
  4. **Sealed holdout membership** (D-161 item 2): a deterministic hash rule on the match id, applied to matches created after the adoption date of this decision. Nothing is stored for it; the rule is fixed in code and tested.
  5. **Calls per stored match** are measured and logged per run (D-160 item 2), together with the calls used against the budget, the number of tracked players, and why each run stopped (all players visited, time budget or call budget reached). This decides whether volume is limited by the schedule or by the tracked-player set (D-160 update of 2026-12-10).
- Status: ACCEPTED (owner, 2026-12-09). Item 1 implemented on branch `feat/d169-collection-source` (migration 024, `matches.collection_source`: `pool` when the player that first stored the match was already seen on a pool champion x role pair, else `seed`; earlier rows stay NULL, the first source wins). Item 3 (ordering only) implemented on branch `feat/d169-timeline-sampling`: pending timelines are taken from the most recent patch first and, inside a patch, in the order of a salted SHA-256 of the match id (`packages/etl/src/match-hash.ts`, shared with the sealed-holdout rule of item 4 under a different salt). The per-run `--limit` of the workflow is unchanged at 200: raising it toward the 25% share waits for the call measurements of item 5. Item 4 implemented on branch `feat/d169-sealed-holdout-rule` (`packages/etl/src/sealed-holdout.ts`: `isSealedHoldout(matchId, createdAtMs)` is true for 10% of matches created from 2026-12-11T00:00:00Z, by the `holdout` salt of `match-hash.ts`). The adoption date is an assumption, chosen as the first day boundary after the 2026-12-10 backtest that looked at patch 16.24: the owner confirms or changes it before merge. The rule only defines membership; excluding sealed matches from aggregates and training is part of the evaluation harness (D-161, roadmap step 3). Item 5 implemented for `etl matches` on branch `feat/d169-run-measurements`: every run ends with one public-log-safe line, `Run report: calls=<n> (<endpoint>=<n>, ...); stored=<n>; calls per stored match=<x>; players visited=<n>/<selected> (skipped=<n>, failed=<n>); stop=<complete|time-budget|call-budget|failures>.`, and the result carries the same fields. The rate limiter now counts requests per method key. The first scheduled runs after merge give the numbers that D-160 items 2 and 4 are waiting for; the timeline command is not measured yet. Item 2 implemented on branch `feat/d169-match-time-experience`: `loadMatchTimeExperience(db)` in `packages/etl/src/match-time-experience.ts` streams, for every stored participant, the number of the player's earlier stored games on the same champion (by `created_at`, then match id). It is a lower bound of the real experience (only stored matches count, and `prune` removes old ones), meant as a relative measure. It has no consumer yet: the D-170 experiments use it. The only reads of `champion_games` today are the expert selection of runes, summoners, starters and items (D-022), a selection rule, not a model feature; the column and `mastery_points` stay out of any model.

### D-170 — Draft model experiments judged by the harness — PROPOSED

- Context: the parts of the model work that are research bets, not certainties (second review of 2026-12-09). Each item ships only if it passes the D-161 activation rule; a failed item is recorded as a negative result, like D-092.
- Experiments:
  1. **Player-skill and experience correction.** Fit champion strength with a player effect and the match-time experience of D-169 item 2. The experience curve is estimated within players (player-by-champion fixed effects), because players who keep a champion are those who win with it, which inflates a naive curve. Player effects are used during fitting only: predictions never use other players' skill (D-161 item 3).
  2. **Personal residual.** The main user's effect on a champion relative to what the population model predicts in his games, with `kShrink` and `kTrust` estimated from all collected players (D-162 item 4). Combined with experiment 1, it gives P(win | draft, the user plays c) for the "my results" list.
  3. **Team-level features instead of pair cells.** One regularized logistic model with a few dozen coefficients:
     - counters as axes: damage type against enemy tanks, poke against engage, mobility against burst and CC;
     - tempo: team early, mid and late scaling difference, and its interaction with peel and waveclear. Scaling comes from the manual tags and from a data-derived profile (win rate by game duration relative to the champion's mean). Duration is an outcome, so the data-derived profile is only a candidate feature;
     - unknown enemies are replaced by their expected feature values from role probabilities and pick rates.
  4. **Lane and jungle sub-model**, the riskiest item.
     - Direct lane matchup: fit the lane advantage at 10-15 minutes (gold, XP, CS from `lane_snapshots`) on the two facing champions, antisymmetric (one parameter per pair), hierarchical (role, archetype against archetype, champion pair). Convert advantage to win probability with a link learned per role, discounted for late-scaling champions. For JUNGLE the facing champion is the enemy jungler. SUPPORT 2v2 uses duo features (engage, range, sustain, kill potential).
     - Jungler impact: gank pressure (tags `hardEngage`, `ccCount`, `mobility`, plus a profile learned from early kill participation) against the vulnerability of the target lane's champion.
     - A fast check predicts lane advantage at 15 minutes on unseen patches, for tuning and debugging only.
     - Depends on the B-120 extractor reset, a timeline refetch for recent patches, the D-169 timeline sampling, and on whether `kill_events` stores time and position (not checked).
  5. **Counter-pick risk and "safe"** (amends D-030 and D-104 on acceptance). The ranking is the expected win probability over likely opponents. When the lane opponent still picks after the user, the default ordering becomes "Safe first": the expectation minus a counter-pick risk term with a fixed weight (a preference, not a fitted parameter; match-v5 gives no pick order to learn it from). Otherwise the expectation alone, with a "safe" label on candidates that no likely counter drops below a threshold. The pick position already comes from the manual "Position" and "My team first" inputs and `pick/draft-order.ts`; D-156 detection makes it automatic later.
  6. **Pool-driven matches in matchup estimates** (amends D-102 on acceptance). Population tables and priors use seed matches only (D-169 item 1). Pool-driven matches enter matchup estimates only if estimates with and without them differ by no more than their noise. Otherwise the main user's usual picks would be over-represented by mains and favoured.
- Data hints: item profiles from `items_json` give a cheap tankiness and damage-mix proxy. Finer profiles (damage dealt, crowd control time, healing) would need new match-v5 fields stored for new matches; whether `participant_challenges` already carries them has not been checked.
- Risks and limits:
  - The expected gain is of the order of one point of win rate. Draft-only win prediction is inherently weak.
  - Lane advantage mixes the matchup with player skill, runes, summoner spells and jungle help; a lead only partly converts to a win.
  - Archetypes miss very specific mechanics; champion-pair estimates exist only once their data suffices.
- Order: experiments 1 and 2, then 3, then 5, then 4 and 6.
- Status: PROPOSED. Each experiment needs the owner's acceptance before it is built.

### D-171 — Spike metrics sink is opt-in via `DRAFTORB_SPIKE_METRICS` — ACCEPTED (owner, 2026-12-10)

- Context: B-157 — the BL-002 `report_metrics` Tauri command shipped in production builds and every launch wrote `%TEMP%/draftorb-spike-metrics.json` from a frontend-supplied string. The sink cannot be limited to debug builds because `apps/desktop/scripts/bench.ts` measures the release binary.
- Decision: `report_metrics` writes the file only when the process environment carries a non-empty `DRAFTORB_SPIKE_METRICS`; `bench.ts` sets it on the spawned exe. The frontend keeps invoking the command unconditionally — a no-op without the env var — because the WebView cannot read process env vars. `process_uptime_ms` is unchanged (it only returns a number and feeds the same benchmark).
- Status: ACCEPTED (owner, 2026-12-10, in chat). Fixes B-157.

### D-172 — Matchup persistence test for `k`/`kLane` — ACCEPTED (owner, 2026-12-10)

- Context: the D-161 item 10 persistence test selected `k0` per role (D-168 item 1); the matchup shrinkage priors `k` (pair terms) and `kLane` (lane terms) were still the SPECS §3 guesses of 40 with no persistence-style evidence (follow-up noted in PROGRESS on 2026-12-10).
- Method: `pnpm etl backtest matchup-persistence` (`packages/etl/src/backtest/persistence-matchup.ts`) applies the same protocol to matchup cells. For every closed patch, each cell's win rate is estimated from the earlier patches with the engine's own weighting (rank kernel, recency decay, equivalent counts) and shrunk toward the champion baseline prior `p0` by `(winsE + k*q0)/(gamesE + k)`, then regressed on the cell's observed rank-weighted win rate on the test patch; slope with a bootstrap interval over cells plus weighted MSE per prior strength on a grid. Cells mirror `aggregate-pairs.ts` and the engine lookup keys: `pairAlly`/`pairEnemy` per (side, champion, other champion, other role), `laneVs`/`laneFull` per lane-group context; the pooled `pair` and `lane` groups match the two config values. Lane cells are emitted only for non-1v1 lane groups: for TOP/JUNGLE/MID `lane_vs` duplicates the enemy pair cell (B-179) and `lane_full` is skipped, so there is no distinct prior to test. Sealed-holdout matches are left out; the latest patch is never a test patch.
- Assumption (to confirm): lane cells shrink toward `p0`, the champion baseline prior — a first-order stand-in for the engine's running prediction (baseline + pair terms), which averages out to `p0` across drafts. Recorded per golden rule 9.
- First run (2026-12-10, on the owner's request, branch `feat/matchup-persistence`; 157,868 stored matches, roles TOP/JUNGLE/SUPPORT, sealed holdout excluded — nothing sealed yet):
  - `k` (pairs): best 640 for every role's pooled `pair` group — TOP slope 0.94 [0.86, 1.02], JUNGLE 0.74 [0.66, 0.83], SUPPORT 0.75 [0.70, 0.80]. The MSE curve is flat from 640 to 10240 (spread under 0.5%); today's 40 gives slopes 0.14-0.21, and 640 cuts the MSE by 22-26% against it (TOP 0.00494 to 0.00383, JUNGLE 0.00484 to 0.00372, SUPPORT 0.00414 to 0.00307). `pairAlly` and `pairEnemy` agree (best 640 each; JUNGLE `pairAlly` ties 640/2560 within 0.03% MSE).
  - `kLane` (lane, SUPPORT only — the sole non-minimal non-1v1 role): best 160, slope 0.70 [0.46, 0.92], on 1,104 cell-patch points and 971 cells; MSE nearly flat 160-640 (+0.35% at 640); `laneFull` alone has only 56 points, so `laneVs` carries the evidence. Today's 40 gives slope 0.31 and 12.6% more MSE than 160 (0.00672 against 0.00597).
- Proposal: `k` = 640 and `kLane` = 160 as new `DEFAULT_CONFIG` values. The matchup layers themselves stay behind the D-133/D-161 report flag; this evidence covers the prior strengths only. Re-run after large data changes, as for `k0`.
- Owner review (2026-12-10, full report read):
  - Accepted: `k` = 640 (`MATCHUP_PAIR_K`) and `kLane` = 160 (`MATCHUP_LANE_K`) in the engine config, one value each for every role; the curves are flat above the best value, so per-role values would gain nothing.
  - The slopes below 1 at the best `k` for JUNGLE and SUPPORT (0.74, 0.75) mean the pair cells are still slightly too spread out, but the MSE curve leaves nothing to tune; left to the D-170 model work.
  - Lane prior assumption accepted. With `k` = 640 the pair terms are small, so the engine's running prediction stays close to `p0`. Where it differs it is a better prior than `p0`, and a better prior calls for a larger prior strength: 160 is on the safe side of the measured flat range 160-640, not above it.
  - Only cells seen in both the training patches and the test patch (`n_eff` >= 25) are tested, so rare cells are extrapolated.
  - Effect: pair reasons shrink (a 100-game 60% pair cell moves the score by about +1.4 points instead of +7.1, a lane cell by +3.9 instead of +7.1) and the ranking leans more on the baseline. Two golden fixtures pinned the old deltas and were updated (ranking unchanged; one lane reason moved from level 0 to 1 because its prior includes the smaller pair terms); one pair-level test was given more evidence so its delta still exceeds 4.5 points.
  - The matchup ranking stays "not validated" (D-161): this does not activate it or change the default view. `tune-priors` keeps its old narrow grid.
- Status: ACCEPTED (owner, 2026-12-10). Implemented on branch `feat/matchup-priors`. Report: `data/public/backtest-matchup-persistence.json` (local artifact, gitignored like the other `backtest-*.json`).

### D-173 — Game screen, first v3 ticket: scope and interpretations — ACCEPTED (owner, 2026-12-11)

- Context: the first v3 ticket (owner, 2026-12-11, in chat, translated from French: "the first v3 ticket: the D-150 transport, HTTPS first with HTTP fallback, then `liveClientEnabled` on by default with a Settings toggle, then the Game screen") enables the Game tab. GOALS "Game screen" lists item advice for win/lose/even, a "fed" option, sell advice, and "only your own champion is mandatory". The issue text was not read (the owner asked for no `gh` in this session), so the choices below are assumptions recorded per golden rule 9.
- Decision (implemented on branches `fix/b-125-lcd-https-transport` + `feat/bl-042b-game-screen`, accepted by the owner 2026-12-11):
  1. **One switch for reading and advice.** The Settings toggle "In-game reading and item advice" writes `liveClientEnabled` (D-147 update) and is the off switch D-140 asks for: no reading means no advice, so a second advice flag would add nothing.
  2. **Mounted from launch, hidden like Pick.** The Game screen polls in the background through the existing poller (2 s, backoff to 15 s while no game answers), so the game is on screen as soon as the tab opens. "New game" remounts it. No automatic tab switch (D-164 owns window behavior).
  3. **Local player.** The pick-screen handoff (drafted champion, drafted role as tiebreak) is the hint (D-147 item 6). When it does not identify the player, the screen asks "Which champion are you?" over the matched players, with a warning border; the answer wins over the handoff and is dropped when no game is running, so it never leaks into the next game. Champion names that do not match the catalog are listed and left out of the advice, never guessed; the lookup adds the Data Dragon icon base name (`MonkeyKing`) as an alias that never overrides a display name.
  4. **Item options.** `recommendItems` (SPECS §8.2) runs on the mapped `GameState` with the lane context taken from the game client's positions, the build export for the champion and role, `item-classes.json`, `items.json`, `state-scale.json` and `champion-tags.json`. The screen shows the engine's top picks (3 by default) and its "did less well here" list. D-140 / D-143 item 3: several options, one highlighted ("Suggested"); a lone option is shown without the highlight, so the screen never offers a single prescription. Data picks read "Players who bought it here won X% (n≈N)" with the pick share on its own line; a pick below `minGames` reads "Not enough data (n≈N)" with no rate; analytic picks read as a labeled rule (D-103). The engine's reason strings are shown as they are.
  5. **Role.** The game client's position for the local player, else the drafted role, else the role selected on the pick screen.
  6. **Out of this ticket.** The "fed" enemy/ally option, manual entry of other missing fields, an explicit win/lose/even display (the engine's state bucket shows only through its reasons, and gold is not exposed, D-105), sell advice (D-143 stays PROPOSED) and the distinct-player count on item picks (`ItemPick` does not carry it; build rows are already gated at export, B-181).
- Alternatives: (a) mount the Game screen only while its tab is open — rejected, the first snapshot would wait for the tab and per-game answers would be lost on tab switches; (b) a separate advice toggle — rejected per item 1; (c) highlight even a lone option — rejected, it would be a single prescription.
- Status: ACCEPTED (owner, 2026-12-11).

### D-174 — Rolling evaluation harness: implementation choices for D-161 — PROPOSED

- Context: D-161 items 1-4 and 6-8 describe the evaluation protocol but leave several implementation choices open. The harness is `pnpm etl backtest rolling` (`packages/etl/src/backtest/rolling.ts`, pure core; `packages/etl/src/commands/backtest-rolling.ts`, database access). These are the assumptions it makes, for the owner to confirm (AGENTS.md rule 9). Nothing reads its report yet: the app still takes its matchup flag from `backtest-draft.json` (D-133).
- Assumptions used:
  1. **Window.** A closed patch is any stored patch except the newest. The rolling run evaluates the last `--window` closed patches (default 3), each with engine inputs aggregated in memory from all earlier stored patches, with the snapshot on the patch before it. Sealed holdout matches never enter any training window (B-182).
  2. **Champ-select draft (item 3).** For each evaluated pick: allies with their roles, enemies without roles, and 0 to 5 enemies hidden, the count uniform and the hidden enemies chosen by a seeded shuffle. The seed comes from the match id (`HASH_SALT.rollingMask`) and the participant index, so masks are reproducible and independent between players. No bans (not stored). The user rank given to the engine and used as the centre of the rank kernel (item 8) is `--user-rank`, default DIAMOND.
  3. **Candidate-varying gain (item 3).** For two variants scored on the same draft, the layer's log-odds shift on the pick minus its mean shift over the candidates both variants scored (unweighted) is added to the prediction without the layer. A shift shared by every candidate cancels out. Each layer is compared as `no-<layer>` against this centered full model; the whole model as `baseline` against the centered full model. The raw `baseline` vs `full` comparison is reported for reference only.
  4. **Ablation.** One layer at a time: ally and enemy pairs through their draft-phase influence cells set to 0 (the blind layer reads the enemy pair table itself, so it is untouched), lanes through empty lane tables, comp and blind through `wComp = 0` and `wBlind = 0`.
  5. **Picks the engine does not score** (below the baseline gate, or off-role) get the pick's baseline prior in every variant, so they add no difference either way.
  6. **Pooled test (item 4).** Paired percentile bootstrap by match of the rank-weighted mean log-loss difference over the whole window (seed fixed). Status: `pass` when the lower bound exceeds `logLossTolerance` (0), `negative` when the estimate is below 0, else `inconclusive`; `insufficient` when the size rule fails. `pass` only means "eligible pending the sealed holdout"; only `negative` would turn a layer off. The rule is evaluated per run of the command, which the owner runs per closed patch.
  7. **Size rule (item 7).** At least 5,000 distinct matches with a positively weighted pick of each evaluated role in the window. The Kish effective sample is reported next to it.
  8. **Sample cap.** At most `--max-matches-per-patch` matches per evaluated patch (default 8,000), chosen by a fixed match-id hash (`HASH_SALT.rollingSample`), to bound the runtime. Measured on the first real run (2026-12-11, window 16.21-16.23): 8,000 gives ~31 min wall and ~2.9 GiB peak on the owner's machine, under the ~60 min target, and the size rule passes with margin (24,000 matches per role vs 5,000); kept at 8,000 (`docs/reports/d161-rolling-first-run.md`).
  9. **Sealed holdout (item 2).** `--sealed` evaluates only sealed matches, patch by patch, each trained on the earlier patches (sealed matches excluded), the newest patch included. It writes `backtest-sealed.json`. It is owner-triggered only; no workflow may call it.
  10. **References.** Constant 0.5 and team side only (blue win rate of the training window).
  11. **Item 6.** Agreement: weighted share of picks in each variant's first 5 recommendations. Pairwise consistency of the displayed difference: weighted slope, through the origin, of (outcome − baseline) on (centered full model − baseline), with a bootstrap interval; close to 1 when displayed differences are as large as outcomes support.
  12. **Out of scope:** the validated badge (item 5, doubly robust estimate), the "≈ equivalent" display (item 9), the app reading this report for activation, the indicative calibration on the main user's own games (item 8), and replacing the scheduled frozen backtest (BL-078) by this evaluation (D-160 item 7).
- Status: PROPOSED.

### D-175 — Sell advice: rule + data hybrid logic and fixture states (BL-046) — ACCEPTED (owner, 2026-12-12)

- Context: BL-046 (owner, 2026-12-12, in chat) asks for sell advice on the game screen (D-103, D-106). D-143 records the guardrails and is still PROPOSED; the owner's request to implement the ticket is read as the go-ahead to build within those guardrails, not as acceptance of D-143 (AGENTS.md rule 9). The issue text and comments could not be read (GitHub API rate limit), so the ticket text pasted by the owner is the contract.
- Eligibility (`items/sell-eligibility.ts`), fail-closed allowlist:
  1. Only owned items classed `starter`, `component` or `completed` that exist in the catalog can be candidates.
  2. An item is never a candidate when it, or anything in its `from` chain, is `quest_line`, `quest_reward`, `jungle_path`, `boots`, or is tagged `Quest`, `GoldPer` or `Boots`.
  3. All boots are protected, for every role: ADC boots sit in the role-quest slot, MID tier-3 boots are a quest reward (D-106), and the game client reports neither.
  4. Consumables (including SUPPORT Control Wards) and `excluded` items (including transformed items) are never candidates.
- When (answers a D-143 open question): only with 5 or more main slots in use. Consumables and trinkets are not counted, nor are ADC boots. No gold or refund figure is shown (not modelled, never invented).
- Hybrid logic (`items/sell.ts`, at most one reason per item, at most 3 candidates):

| Order | Candidate          | Applies to  | Condition                                                                                             | Label shown        |
| ----- | ------------------ | ----------- | ----------------------------------------------------------------------------------------------------- | ------------------ |
| 1     | Leftover starter   | `starter`   | 5+ slots in use                                                                                       | `Rule`             |
| 2     | Below slot average | `completed` | n_eff >= 25, shrunk WR at least 2 points under the slot-stratified average (`kItem` 40)               | `Match data (n≈N)` |
| 3     | Unneeded resist    | `completed` | only armor or only MR; 3+ enemies; enemy threat share of other damage (untagged included) at most 0.2 | `Rule`             |
| 4     | Loose component    | `component` | 6 slots in use                                                                                        | `Rule`             |

- Data level: contexts with the current enemy damage profile first, then all contexts of the champion and role. Starter and quest-slot rows are ignored, and a slot holding a single item gives no comparison. Profile-level data that clears an item silences its rules; champion-level data that clears it does not (it says nothing about this enemy team).
- The data is purchase data, not sale data: no export records sales. The wording is observational and never claims that selling raises the win rate.
- Presentation (D-140, D-143 items 2-3): "Items you could sell", options not orders, one "Top candidate" only when there are two or more.
- Fixture states (`packages/engine/test/sell-fixtures.ts`): `roomLeft` (quiet), `fullSupport` (quest reward, boots, trinket, Control Ward, starter, component, MR item), `completedOnly` (quest line plus four completed items against an AD team). `sell.test.ts` also sweeps every protected id of `data/item-classes.generated.json` across all five roles and 1,000 seeded inventories.
- Not calibrated: every threshold above is a prior in `DEFAULT_SELL_CONFIG`.
- Alternatives: (a) a new export of `sold` events from `item_events` — a better data basis, but it needs ETL, schema and export changes outside this ticket; (b) protect boots for ADC and MID only — rejected, the role can fall back to the drafted one and be wrong; (c) no slot gate — rejected, it proposes selling items bought a minute earlier.
- Status: ACCEPTED (owner, 2026-12-12), together with D-143.

### D-176 — Item taxonomy excludes lone map-11 mode variants — ACCEPTED (owner, 2026-12-12)

- Context: B-187 (renumbered from B-185; main already carried a different B-185/D-175 when this branch merged). Data Dragon `item.json` `maps` flags map availability, not game mode. Items exclusive to a mode played on the SR map (Arena, Doom Bots PvE) carry `maps["11"]=true` and no other map flag, so `isSummonersRift` admitted them and `classifyItem` gave them gameplay classes (`starter`, `completed`); the item recommender's analytic fallback then proposed items that do not exist in ranked SR 5v5 (owner report, patch 16.24).
- Decision (implemented on branch `fix/b-185-item-mode-variants`, accepted by the owner 2026-12-12): `classifyItem` returns `excluded` when `maps["11"]===true` and no other map flag is true. The check runs after the quest/path classes so jungle-pet and quest ids keep their aggregation role. Rationale: on 16.24.1 every classic-pool item observed is flagged on at least one additional map (12, 30, 453 or another), while all 45 lone-`11` items are mode variants or pet duplicates. Assumption confirmed by the owner: no legitimate ranked-SR item is flagged on map 11 alone; if one appears, pin it back with `data/manual/item-classes.json`.
- Alternatives: (a) manual exclusion list of the 45 ids — rejected as primary mechanism, it rots every patch when Riot adds mode items (kept as the escape hatch); (b) a per-mode availability source (wiki `Module:ItemData` `modes`, CommunityDragon) — rejected for now, no free machine-readable per-mode feed in the pipeline; revisit if the heuristic misfires.
- Status: ACCEPTED (owner, 2026-12-12).

### D-177 — Draft item model over the full ranked shop — ACCEPTED (owner, 2026-12-15)

- Context: rule item advice ignored the champion, price and allies, and listed mode items (B-188). The owner wants every ranked-shop item considered, bought or not, for the exact draft, the lead and fed champions.
- Decision: the static import reads the League of Legends Wiki `Module:ItemData/data` (CC BY-SA 3.0, attributed in About) into `item-shop.json`, and Data Dragon champion records into `champion-profiles.json`. `recommendDraftItems` scores each item by damage and effective-health gain against the enemy mix and resistances, per gold, plus bonuses per effect category. The Game screen shows it beside the most bought items. Priors live in `items/draft-config.ts`.
- Consequences: no hand list of items or champions. Effect magnitudes are not modelled; items with no recognised effect are labelled. The score is never shown as a win rate. Priors are uncalibrated: `pnpm etl item-model-report` measures agreement with observed builds. Item gold of both teams estimates the lead (amends the D-147 mapping only inside the model).
- Context handling: each item is averaged over its purchase path (components, role income, 12 min window); lane opponents and the enemy jungler weigh more; team damage auras and resistance reductions count once per team; magnitudes are read for auras, reductions and emergency heals only.
- Known gap: on a Shen support draft Warmog's Armor still ranks first, because raw health outweighs effects the model does not value. Calibration and effect values are required before the ranking is trusted.

Amendment (2026-12-14, rework after the owner's review brief; ACCEPTED by the owner 2026-12-15). It replaces "Decision", "Consequences", "Context handling" and "Known gap" above; the context and the owner's constraints (every ranked-shop item considered, no hand lists of items or champions, a score is never a win rate) stand.

- **Measuring stick (built before any model change).**
  - `pnpm etl item-harness` replays the 7,800 stored timelines (16.23, 16.24) into 318,841 shop decisions: the game state at the first purchase after the previous finished item (inventories, KDA from kill events, level and cs interpolated from 5-minute snapshots, lane roles) and the item bought; no identifiers.
  - `pnpm etl item-model-report` ranks every candidate at each decision of the test patch (16.24, state as the live game exposes it: no team gold) and scores top1/top3/MRR per role and legendary slot (finished items owned + 1), beside the champion popularity of the training patch.
  - Metamorphic relations per context dimension on the committed real catalog (`packages/engine/test/draft-items-metamorphic.test.ts`, 202 cases, with and without priors) and mechanism unit tests on synthetic shops (`draft-items.test.ts`).
  - `pnpm etl item-model-scenarios`: the owner's pool (Shen SUPPORT/TOP/JUNGLE, Nami SUPPORT, Maokai SUPPORT/JUNGLE, Teemo TOP/JUNGLE) on recorded 16.24 decisions; expectations from the observed 16.24 decisions of the same class, role and slot, the scenario's own game excluded.
- **Diagnosis of the Warmog case** (measured on the patch as received, Shen SUPPORT, level 8, 10:00, enemy field 68 % physical). Warmog's value 0.635 = tank-class defence weight 0.75 (the same for every role) x 0.846 relative effective-health gain of +1,000 health at level 8; Locket of the Iron Solari 0.394 (effective health 0.398 x 0.75, utility 0.10 x 0.3, its ally shield a flat 0.06 trait bonus). Over the fixed 12-minute window from zero gold at 280 gold per minute, a 3,100-gold item still finished inside the window and its Giant's Belts gave early health: path areas 0.339 (Warmog) against 0.239 (Locket). Warmog's Heart (needs 2,000 bonus health; the item alone gives 1,120) was not parsed and added nothing: raw health, not the passive, ranked it first. Causes: self durability and ally protection in different units, cost nearly free, a class weight blind to the role, nothing about what players buy at that slot.
- **Decision (score of each candidate, `recommendDraftItems`).**
  1. Observed order: `log p(item)` from expert purchases at this finished-item slot (`roles/<ROLE>/item-priors.json`, built by the export from the timelines, D-022 experts, D-102 cap 30 and 3 distinct players), Dirichlet back-off champion -> class -> role -> the value model (softmax of z), so an item no one bought keeps a share from its value.
  2. Observed context lifts: share of the item in this context (enemy damage profile, team lead, my lead) over its share across the sibling contexts, role then class level, shrunk toward 1.
  3. Value in this game (`draft-value.ts`): durability, damage, ally protection, team amplification (once per team, not counted when an ally brings it), counters (Grievous Wounds 40 %, a game constant), utility, each in its own unit; effects count only when their parsed conditions hold (stat thresholds, an ally in reach; stacking, takedown, low-health and out-of-combat effects for part of a fight, their stats included); averaged over the slot's horizon along the purchase path from the estimated gold in hand at the role's measured income. `z` = standardised value, `zc` = the part this game adds over an average enemy team and no lead (matchup, leads, team needs).
  4. Timing: minus minutes to finish (scaled by the composition-timing horizon), plus the lane value (share of the lane phase, D-020 `laneEndSeconds`, left when finished, times the slot's lane focus).
  5. First item: an item that cannot be finished before the lane ends ranks after those that can, while enough remain to fill the picks (the UI says "Finished only after the laning phase").
  6. `score = log p + Σ liftWeight x lift + analyticWeight x z + contextWeight x zc - affordWeight x minutes + laneValueWeight x lane`. A lead or the enemy damage reaches the score through the value weights, `zc` and an observed lift; the weights are fitted jointly, which is what keeps these channels from counting twice.
- **How each dimension enters.** Matchup: threat- and lane-weighted enemy field (damage mix, resistances, healing, shields, burst, crowd control) in the value terms, plus the observed profile lift. Lane focus by slot: 0.65, 0.35, 0.15, 0, 0 of the threat weight on lane opponents and the enemy jungler (prior). Item specifics: structured wiki effects (`item-shop.json` schema version 3) with conditions; melee/ranged values; heal and shield amounts with ratio terms and a damage type, timed buffs, stat conversions, received healing, redirected damage, attack-speed slows, basic and critical damage reduction, and every unread number with its kind (`count` or `amount`); quest rewards marked `purchasable: false` (B-195). `draft-magnitudes.ts` lists every schema 3 magnitude as modelled (with its value terms) or not modelled (with a reason). Order: slot priors, horizon per slot (8, 10, 12, 15, 15 minutes, prior), lane value and the first-item rule. Role: priors, term weights and income per role; the same champion in two roles gets two rankings. Leads: my lead (kills, assists, deaths and visible item gold against my lane opponents) and team lead (team kills and item gold) separately, each moving the weights (prior gains) and its own observed lift. Composition timing: champion-tag scaling: my team late = longer horizon, any clear enemy timing = shorter. Gold: earned-gold curve per role adjusted for kills, assists and minions, minus the items owned; measured income share per role and slot. Allies: team effects they bring are not counted again; a missing frontline raises durability.
- **Calibration** (`pnpm etl item-model-calibrate`, run `calibration-phase4`, 2026-12-15; it replaces run `calibration-final4` of 2026-12-14). Maximum likelihood of the item bought among all candidates on 4,197 decisions of the odd 16.23 matches (`--per-cell=300`, the size of `calibration-final4`, whose arguments were not recorded; `--steps=60`, two rounds, paths recomputed with the fitted weights, start from the shipped weights), priors from the 78,386 records of the even ones; checked on 3,910 decisions of 16.24 (log-likelihood -2.434, top-3 61.8 %). Purchases are mostly habit, so the fit alone drives the context weights to almost nothing (fitted lift weights 0.0005-0.0019, context weight TOP 0.00007, JUNGLE 0.00007, SUPPORT 0.25). Rule (judgement, for the owner): keep the admissible context multipliers that change the top pick most often, admissible = top-3 agreement on the fit decisions within 1 point and log-likelihood within 0.1 of the fit; chosen again x32 on lifts (the upper bound of the grid, a stated limit: extended to x128 the rule chose x128, the new edge, owner answer to question 5) and x4 on `zc` (the context changes the top pick in 5.6 % of the fit decisions; 8.6 % with `calibration-final4`). The lane weight keeps its fitted value (x2 was admissible again but promoted cheap items affordable at once, e.g. a 1,500-gold item bought by 0.3 % of junglers). Weights are copied into `draft-config.ts` by script at 4 significant figures (which reproduce the run's report exactly) with their provenance. The value weights rose in every role (`analyticWeight` SUPPORT 0.0045 -> 0.169, TOP 0.343 -> 0.464, JUNGLE 0.442 -> 0.521; SUPPORT counter 0.006 -> 0.26); the context weights did not (TOP and JUNGLE `contextWeight` about 0.0003, lifts 0.015-0.06). MID and ADC are not calibrated (D-097). Sweep, weight tables and options: `docs/reports/d177-phase4-calibration.md`.
- **Measured** (`item-model-report`, 16.24 decisions, up to 400 per cell, top-3 agreement; baseline = the patch as received; `final4` = run `calibration-final4` on the engine of 2026-12-14; phase 4 = run `calibration-phase4` on the engine with the schema 3 effects; popularity = the champion's most bought items of 16.23, all players):

  | Role                                             | Slot 1                    | Slot 2                    | Slot 3                    | Slot 4                            | Slot 5                           |
  | ------------------------------------------------ | ------------------------- | ------------------------- | ------------------------- | --------------------------------- | -------------------------------- |
  | SUPPORT baseline / final4 / phase 4 / popularity | 5.8 / 86.3 / 86.3 / 82.8  | 12.5 / 71.8 / 73.3 / 67.3 | 17.8 / 55.5 / 55.3 / 45.8 | 17.8 / 26.7 / 25.2 / 21.5 (n 135) | n 7                              |
  | TOP                                              | 9.8 / 78.0 / 78.0 / 83.5  | 7.8 / 59.0 / 60.5 / 66.5  | 6.8 / 54.8 / 56.0 / 58.8  | 5.5 / 37.3 / 37.5 / 42.3          | 7.1 / 21.9 / 31.4 / 20.1 (n 169) |
  | JUNGLE                                           | 11.0 / 88.5 / 88.3 / 91.3 | 9.5 / 75.8 / 75.0 / 78.3  | 7.2 / 63.0 / 64.0 / 66.0  | 7.5 / 52.3 / 52.0 / 49.8          | 4.9 / 43.9 / 44.2 / 35.3         |

  Acceptance bar, set after the baseline: every cell with at least 100 decisions improves on the baseline (smallest gain +7.4 points, SUPPORT slot 4) and stays within 10 points of the popularity reference (largest gap 6.0, TOP slot 2). Met. One such cell drops more than 1 point against `final4`: SUPPORT slot 4, 26.7 -> 25.2 (2 of 135 decisions): the SUPPORT value channel now reaches the score, and at the fourth item AP damage items (Mejai's Soulstealer, Rabadon's Deathcap, Morellonomicon) push out the tank and utility items players bought. Top1 improves on the baseline in every cell with at least 100 decisions except SUPPORT slot 4 (11.9 % to 9.6 %, n 135: the observed order spreads over more items there). On expert decisions only, TOP slot 1 was 83.5 % with `final4` (popularity 80.3 %; not re-run).

- **Scenarios** (`item-model-scenarios`, 16.24): Shen SUPPORT first item: Locket of the Iron Solari, Zeke's Convergence, Knight's Vow (Warmog's Armor and Heartsteel finish after the lane at a support's income from 2.4 min and 588 gold: ranked after). 12 scenarios: 11 overlap the observed top 5 of their class, role and slot (Shen TOP fourth item does not: Force of Nature, Kaenic Rookern, Warmog's Armor against a thin observed cell), none has an inactive effect in its top 3, every first item is finished before the lane ends. Six top 3s changed with the phase 4 weights (listed in the phase 4 report); Shen TOP first item now proposes Zeke's Convergence third.
- **Stability and cost.** A poll 5 s later and two more minions keep the top pick (tested). One snapshot (finished items, boots, both scenarios) costs 10-19 ms in Node on the development Mac (`packages/engine/test/item-model-fixture.ts` inputs, SUPPORT, TOP and JUNGLE at slots 1-5, median of 30 calls; 12-17 ms on 2026-12-14, before the schema 3 effects were valued; the weights do not change it); budget 50 ms per snapshot at the 2 s poll. `item-model-report` ranks one decision in 16-17 ms.
- **Degradation.** The Game screen shows this model only with `item-shop.json` version 3, `champion-profiles.json` and the role's `item-priors.json`; any of them missing, unreadable, of another version or another role's means the previous advice, unchanged (a version 2 shop is tested). Unknown champions or items, no enemies, no allies, no lane roles and an empty shop never throw (tested). A failed wiki fetch writes nothing and the scheduled run retries only `pnpm etl item-model-data`. The scheduled job starts without `data/public`, so the shop it publishes is always written by the checked-out code; a manual `publish-public` from an older local tree could ship a version 2 shop, which the app treats as absent.
- **Priors the calibration does not fit** (`draft-config.ts`, each commented): the share of a fight a conditional effect is up (`conditionalUptime` 0.4); uses per fight of an effect with a cooldown, fight interval 30 s / cooldown clamped to 0.5..2 (the 0.5 minimum and the 2 maximum are fixed; without the minimum, 7 top-3 cells move by 1 to 3 decisions); fight length 6 s; class term scales; lane focus by slot; horizon by slot; the prior pseudo-count for lifts (150). Added with the schema 3 effects (assumptions): a low-health effect is up 0.3 + 0.3 x enemy burst of a fight; a missing-health heal lands at half health; current-health damage lands at 60 % health; my team's support at full signal is one enchanter kit (100 + 25 x level heals and shields per fight, split over the team), counted only through healing received (sensitivity at half and double: relation tests hold, phase 2 report); a redirect costs me as much damage as it spares the ally; basic-attack reliance is the class share scaled by enemy attack speed and critical strikes; neutral values of the new signals: basic attacks 0.4, critical strikes 0.05, ally healing 0.3, ally shielding 0.2.
- **Effect coverage** (`pnpm etl item-shop-coverage`, kept 16.24 module, legendary and boots effects). Reconciliation of the earlier sentence "90 of the 172 effects have no parsed magnitude": on 2026-12-14, 96 effects had no parsed magnitude, and 6 of them carry a counter kind the engine values with a constant (Grievous Wounds, spell shield, shield reduction), so 90 were shown as "Not valued"; the sentence counted the engine's view. Today: 54 effects have no value (48 shown as "Not valued", 6 counter kinds), 38 are partly valued (25 with an unread amount, 13 with only unread counts) and 80 fully valued, of 172. 140 numbers stay unread (39 counts, 101 amounts); the ledger classifies the others as read or as a range, duration, cooldown, gold or the champion's size, and a mutation check confirms every claim (no inert, leaking or unclaimed number).
- **Not modelled / remaining gaps.**
  - The value model alone agrees poorly with purchases (top-3 4-32 % without priors; 2.5-27 % with `final4` on the engine of 2026-12-14, re-run in phase 4: the earlier "3-35 %" was measured with the weights of a run before `final4`), which is why it is never shown alone. Its term weights are fitted on habit.
  - Registry entries not modelled: a heal from the damage the tethered ally deals (no damage estimate per ally); stats an effect grants allies (the ally part of a buff; no term values allies' stats). Such effects are shown "Partly valued".
  - Tables keyed by something other than a level (distance, the target's missing or bonus health, health difference, critical strike chance, mana spent): left unread, no engine variable (answer b).
  - Effects that scale with my own kit's heals, shields or damage (Moonstone Renewer, Echoes of Helia): the data does not hold the kit; left unread and "Not valued" (answer c).
  - Ambiguous healing wording: "increased healing, shielding, and health regeneration" without "received" (Immortal Path) fits outgoing power too; left unread (answer a).
  - Gold in hand is estimated (the Live Client's `activeplayer` gold is excluded by D-147): error 360-600 gold per role on 16.24, biased upward 130-510.
  - 16.24 is not a clean holdout any more: the income shares, gold and level curves were measured on it (16.23 snapshots predate B-120, B-189), and the design iterations of this amendment and of phases 1-4 read its report; the calibration never fits on it, but its numbers are not an unbiased estimate.
  - Starting items have no prior; the draft view shows only the observed column at slot 0.
  - The context weights come from the rule above, not from the likelihood; for TOP and JUNGLE they stay near zero.
- **Owner questions.** (1) D-102 expert filter for the priors: all-player priors (same cap and distinct-player gate) raise TOP top-3 from 78.0 % to 89.0 % at slot 1 and from 37.3 % to 55.0 % at slot 4 (validation with `final4`, all decisions; on expert decisions only the gain persists); keep experts only (current) or allow all players for this export? (`pnpm etl item-model-report --prior-players=all`, `--test-players=experts`.) (2) Accept the context-weight rule (1 point of agreement for more context)? (3) Amend D-147 to read the player's own gold from `activeplayer`? (4) B-190: which branch keeps D-177 and B-188? (5) Context weights: refitted with the schema 3 effects, they did not rise (TOP and JUNGLE `contextWeight` about 0.0003, lift weights 0.015-0.06 after the x32 of the rule, which is the edge of its grid). With the lift grid extended to x64 and x128 (same fit, measured, nothing changed), the rule chooses x128 on lifts and x4 on `zc` (fit top-3 53.0 % against 53.6 %, log-likelihood -2.7616 against -2.7504, the context changes the top pick in 8.1 % of the fit decisions instead of 5.6 %; lift weights 0.240 / 0.060 / 0.108; validation top-3 61.9 % against 61.8 %): x128 is again the last value of the grid, so the choice follows the grid, not the rule's bounds. Options: accept; widen the rule's grid (or bound it); fit them on the decisions where the context departs most from neutral; fix them as stated priors; or pool one weight across roles? Owner answer (2026-12-15): option 1, accept; the context weights stay as fitted, and the lift grid's upper bound x32 is a stated limit of the rule (`item-model-calibrate`, `LIFT_MULTIPLIERS`), with the x128 result as the reason. No weight change. (6) Support prior: one enchanter kit (100 + 25 x level per fight) is a fixed prior accepted as such (answer e); keep it fixed, or measure ally healing from recorded games later? (7) Minimum use share of long cooldowns (0.5): keep it, or drop it (30 s / cooldown, 7 top-3 cells move by 1 to 3 decisions, not refitted)? (8) Unread counts (`DraftPick.unreadCounts`, 13 effects whose only unread numbers are counts): keep them off the screen (current: the amount is valued, only a count is unread), or show them?
- Status: ACCEPTED (owner, 2026-12-15). Implemented on branch `feat/bl-080-draft-item-model` (PR #277). The owner questions keep their implemented answers (experts-only priors, the context-weight rule with the x32 bound, the fixed support kit prior, the 0.5 minimum use share of long cooldowns, unread counts off the screen); question (3), the D-147 gold amendment, remains a separate open proposal and question (4) stays tracked by B-190.

Phase 1 note (2026-12-15, situational items: schema and parser; folded into the amendment above in phase 4, kept as the record of the questions and answers). Report: `docs/reports/d177-phase1-parser.md`.

- `item-shop.json` is schema version 3 (`ITEM_SHOP_SCHEMA_VERSION`): heal and shield amounts carry ratio terms and a damage type; buffs (stats for a stated duration, the duration stored and claimed), stat conversions, received healing, redirected damage, attack-speed slows, basic and critical damage reduction; damage adds bonus/base AD, bonus armor, per-lethality and current-health terms; every effect lists its unread numbers (`unread`), so "partly valued" is derivable. A reader of another version keeps the previous advice (tested for a version-2 file in the desktop loader).
- Conventions chosen (assumptions): my own percent movement speed stays in `moveSpeed`; a buff's `moveSpeedPct` is for allies only, so nothing is counted twice. "During which" and "while empowered" take the one duration stated earlier in the effect; with none or several, no buff is read. Damage `healthRatio` keeps meaning "my maximum or bonus health" (unchanged), new terms go to `damage.ratios`.
- Until phase 2 the engine reports an effect as "Not valued" when it holds no magnitude the value model reads (`modelValues`), not from the parser's `valued`: 34 legendary and boots effects are parsed but not valued yet (listed in the report). Score changes in phase 1 come only from magnitudes the engine already read: stat maxima (Manaflow, Rod of Ages), new damage terms the engine already uses (Hullbreaker health ratio, AP ratios of Lich Bane and Dusk and Dawn), Endless Hunger's flat ability haste, Protoplasm Harness's movement speed (B-192) and Bastionbreaker Sabotage's turret damage no longer counted (B-194).
- Quest reward boots (2026-12-15, PROPOSED, owner decision needed). The kept 16.24 module has no field whose meaning is "quest reward": the seven tier-3 boots of the ranked shop obtained from the Midlane Quest carry only a free-text `req` ("Requires completion of the {{tip|Midlane Quest}} to obtain. Once the quest is completed, ... is upgraded into this item for free.") and a `buy` that redirects to their tier-2 boots; the same `req` field also holds level, Smite and augment requirements. They are therefore still boots candidates for every role (B-195; in the phase 1 probe, a SUPPORT game without enchanter allies proposed Crimson Lucidity as best boots). Proposal: read `req` with a phrasing rule ("Requires completion of the ... Quest to obtain"), mark such items in `item-shop.json` as obtained by a quest, and keep them out of the purchase candidates (for MID, D-106: the reward is free, so not a purchase either). Owner: yes (2026-12-15); implemented as `purchasable: false` (owned rewards still count), B-195 fixed.
- Questions for the owner: (a) Immortal Path's "you gain 12% increased healing, shielding, and health regeneration" does not say "received": assumption, left unread (the wording also fits outgoing heal and shield power; Actualizer uses the same wording for outgoing). (b) Tables keyed by something else than a level (distance, target's missing or bonus health, health difference, critical strike chance, mana spent; 9 effects, one variable each): assumption, left unread; each needs its own engine variable, decided in phase 2 or later. (c) Moonstone Renewer and Echoes of Helia scale with my own kit's heals and shields or damage, which the data does not hold: assumption, left unread and not estimated.
- Owner answers (2026-12-15): (a) Immortal Path stays unread and out of the probe; (b) non-level tables stay unread through phase 2, no engine variable; (c) Moonstone Renewer and Echoes of Helia stay unread and "Not valued"; (d) the movement-speed convention is accepted, units are stated in the schema and DATA_MODEL.

Phase 2 note (2026-12-15, engine; folded into the amendment above in phase 4, kept as the record of the questions and answers). Report: `docs/reports/d177-phase2-engine.md`.

- `draft-magnitudes.ts` is the single list of what the value model reads: every schema 3 magnitude path is modelled (with its terms) or not modelled (with a reason); `modelValues` derives from it and a test fails on a path in neither or both. Not modelled: a heal from the tethered ally's damage, stats granted to allies. Every magnitude is valued in the term of whoever benefits (durability for my heals, shields, temporary health, reductions and received healing; allyProtect for ally heals, shields and redirects; damage for the new damage terms; stats terms for timed stats and conversions).
- Assumptions (priors in `draft-config.ts`): a low-health effect is up 0.3 + 0.3 x enemy burst of a fight; a missing-health heal lands at half health; current-health damage lands at 60 % health; fights every 30 s; my team's support at full signal is one enchanter kit (100 + 25 x level per fight, the existing kit formula), counted only through healing received; a redirect costs me as much damage as it spares the ally; basic-attack reliance is the class share scaled by enemy attack speed and critical strikes. Neutral values for the new signals: basic attacks 0.4, critical strikes 0.05, ally healing 0.3, ally shielding 0.2.
- `unread[].kind` (`count` or `amount`) is added to shop schema 3 before its first release; `DraftPick` reports partly valued effects and effects with only unread counts apart (the screen rule is phase 3).
- Questions for the owner: (e) the support kit prior counts an enchanter ally as one kit split over the team (mean over me and four allies); assumption kept. (f) Guardian Angel's resurrection heal (50 % base health, cooldown 300 s) now enters many TOP and JUNGLE fifth-item top 3s; assumption: valued as a heal at the conditional uptime (0.4) and the smallest use share of a long cooldown (0.5), the phase 4 recalibration decides its weight.
- Owner answers (2026-12-15): (e) the support kit is accepted as a prior, not as data (`draft-config.ts` `supportKit`, commented); sensitivity at half and double the value in the phase 2 report, and the relation tests hold at the three values. (f) Not changed now. The conditional uptime (`conditionalUptime` 0.4) and the minimum use share of a long cooldown (`uses` clamped at 0.5, i.e. 30 s / cooldown never below 0.5) are fixed priors that `item-model-calibrate` does not fit. In phase 4, `item-model-report` runs with the minimum as it is and with no minimum (30 / cooldown), and the cells that differ are listed for the owner to decide.
- Phase 3 (screen): each option names its partly valued effects ("Partly valued: <effects>", from `DraftPick.partlyValued`) between "Not valued" and "Inactive now"; `unreadCounts` is not shown. Each effect is named once, in its strongest caveat: inactive now, then not valued, then partly valued (the engine's assignment order; the screen enforces it). Owner answer (2026-12-15): the champion's size is not a value. The ledger classifies a number followed by "increased size" or "bonus size" as `size`, beside range, duration, cooldown and gold (5 numbers on 16.24: Protoplasm Harness's Lifeline, Hullbreaker's Boarding Party, Heartsteel's Goliath, the size ratio of Sunfire Aegis's and Hollow Radiance's Immolate). Lifeline becomes fully valued; no magnitude changes.

Phase 4 note (2026-12-15, recalibration and documents; folded into the amendment above). Report: `docs/reports/d177-phase4-calibration.md`, metrics `docs/reports/d177-phase4-metrics.md`.

- Run `calibration-phase4` by the procedure of `calibration-final4`; acceptance bar met; weights copied by script with their provenance. `item-model-calibrate` also writes its arguments (`.run.json`) and the fit sweep the rule chose from (`.fit-sweep.json`).
- A guard newly activated: the SUPPORT counter weight left zero (0.006 -> 0.26), so the anti-shield relation asserted a strict rank move for SUPPORT. Without priors it holds (mean rank 101 -> 78). With priors it did not: the fixture's anti-shield item keeps rank 36 while its score rises 0.28 and its gap to the item above falls from 0.36 to 0.05, because no SUPPORT player of the champion bought it at that slot (share 0 of 173 at the champion level). Owner follow-up (2026-12-15): the strict rank assertion stays wherever it holds, TOP with priors included; with priors, where no player of my champion or of its class bought an anti-shield item at this slot (the back-off reaches it only at the role level), the test asserts that its counter gain and its score rise and its rank does not get worse, and prints the role and mode with the metrics. At today's weights only SUPPORT with priors takes this weaker assertion; no case is skipped. Accepted by the owner (2026-12-15), with this reading of "prior level" (the champion and class levels).

### D-178 — A "stands out in this game" item, measured beside the draft item model — ACCEPTED (owner, 2026-12-15)

- Context: with priors, the draft item model (D-177) keeps the observed order of players; no probe item reaches the three shown options and the observed order holds 34 of 36 probe rows (`docs/reports/d177-phase4-calibration.md`). The ranking is not where situational items surface. Owner brief (2026-12-15): measure a separate pick, measurement only; no change to the ranking, the weights or the screen.
- Idea (measured, not shown): among the candidates the ranking plans that the screen does not show, the item with the largest context part of its value, i.e. its value in this game (game weights, real field) minus its value against the neutral field (base weights, no lead), in standard deviations of the candidates' game values. The first-item lane rule and the ranking's affordability (horizon-averaged value) hold. The pick exists only above a threshold. Its reason comes from the engine's numbers: the value term with the largest context part, and the Battlefield signal (or the lead or frontline-need weight) that carries most of it. `standoutPick` in `packages/engine/src/items/draft-standout.ts`, with tests; not called by the ranking or the desktop UI.
- Measured (`docs/reports/d177-standout-pick.md`, 5,096 recorded 16.24 decisions, priors on): a pick exists in 86.3 / 54.5 / 19.8 / 4.1 % of the decisions at 0.5 / 1.0 / 1.5 / 2.0 sd; it is the item bought in 0.9-2.4 % of the picks (2.2-5.1 % of those where the item bought was not shown; the item ranked fourth: 13.0 %); a neutral game keeps one in 2.6 % at 0.5 sd and never from 1.0 sd; 95.6-96.7 % survive a poll 5 s later and two more minions. Leads carry 51-57 % of the picks below 2.0 sd, `physicalShare` 34-42 %, the situational signals 5-8 %. In the probe the pick is a property-selected item in 1 of 18 games. Cost: snapshot plus pick 18-35 ms (median), the pick alone 13.7 ms; budget 50 ms. Correction (BL-082): the slowest single snapshot-plus-pick call was 98.7 ms (SUPPORT slot 5); every other game's slowest call stayed under 46 ms.
- Open questions for the owner: (1) the threshold (0.5, 1.0, 1.5 or 2.0 sd, or another; from 1.0 sd a neutral game never has one); (2) keep the leads in the context part, or measure a field-only context part (base weights on both sides); (3) the neutral physical share 0.55 makes magic resistance items stand out against any team below it: keep it, or compare against the role's average enemy physical share; (4) if the pick is ever shown, share the ranking's plan to cut its cost.
- Status: MEASURED TWICE, NOT RETAINED (2026-12-16, BL-082). Round 1 was ACCEPTED (owner, 2026-12-15) as measurement only; the second round ran the narrower definition below against the fixed stop rule, the rule was not met, and `standoutPick`, its tests, its export and the measurement-only `field` option of `prepareDraft` are removed. Both reports stay as the record (`docs/reports/d177-standout-pick.md`, `docs/reports/d178-standout-round2.md`).

#### D-178 amendment — second measurement round (owner, 2026-12-16, BL-082)

Round 1 showed leads carrying 51-57 % of the picks and `physicalShare` 34-42 %; the owner fixed a narrower definition and a stop rule before the run (`docs/reports/d178-standout-round2.md`).

1. Leads are out of the context part: base weights on both sides.
2. Reference team: for the pick only, the measured average enemy field of the role replaces the neutral priors. Every signal `neutralField` replaces is measured per role on the 16.23 decisions (mean and spread) and printed beside the neutral values. `neutralField` and `neutralSignals` do not change: the ranking uses them. (Measurement note: `alliesBring` is a set, not a scalar; a family enters the reference when allies bring it in at least half of the role's 16.23 decisions — no family reaches that share, so the reference set is empty, as the neutral one.)
3. Effects only. For each candidate: its value with its effects minus its value with the effects removed (stats kept, same purchase path), in this game, minus the same difference against the reference team.
4. Reason: the Battlefield signal that carries most of that difference. Leads and frontline need cannot be a reason.
5. Candidates, the first-item rule and the scale (sd of the candidates' game values) stay as in round 1.
6. Threshold not chosen: report 0.5, 1.0, 1.5 and 2.0 sd.
7. "Pick is the item bought" is not a success criterion: the pick excludes the shown options by design. Reported for continuity only.

Stop rule: at one threshold applied to all 18 probe games, the pick is a property-selected item in at least 6 of the 9 "for" games and in at most 1 of the 9 contrasting games. No third definition either way. Met: the pick stays as a PROPOSED idea for showing (threshold and cost as owner questions); not met: D-178 is "measured twice, not retained" and the code is removed.

Outcome (2026-12-16): the rule was not met — 0 of 9 "for" games and 0 of 9 contrasting games at every threshold (0.5 / 1.0 / 1.5 / 2.0 sd); the largest context part in a "for" game was 0.70 sd. On the 5,096 recorded 16.24 decisions a pick exists in 12.4 / 1.9 / 0.3 / 0.1 % of them at the four thresholds, the reference-team game never has one (0 of 101 sampled), and the slowest snapshot-plus-pick call was 67.9 ms against the 50 ms budget. D-178 is measured twice, not retained; the code is removed.
