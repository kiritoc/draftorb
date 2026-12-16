# TESTING

## Layers

1. **Unit** (vitest): rank weighting, shrinkage, level mapping, role inference, threat score.
2. **Golden scenarios** (engine): fixed input data + draft -> expected ordering/reasons. Stored in `packages/engine/test/golden/*.json`.
3. **ETL**: fixtures of real Riot JSON (`packages/etl/test/fixtures`), mocked HTTP for the client.
4. **Web**: smoke tests (render, select champions, see recommendations).
   **Desktop shell (Rust)**: `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` (file allowlists, cache paths, kill switches, LCU and Live Client readers). Runs in the `windows` CI job (B-095), not in `pnpm check`.
5. **Vision (E7)**: evaluation harness on a screenshot dataset (accuracy per resolution/UI scale/language).
6. **Offline model evaluation** (real data, owner-run, not part of `pnpm check`): `pnpm etl backtest draft` (frozen latest-patch holdout, scheduled by BL-078), `pnpm etl backtest persistence` and `matchup-persistence` (prior strengths, D-161 item 10, D-172), and `pnpm etl backtest rolling` (D-161 items 1-4 and 6-8: rolling window of closed patches, masked drafts, candidate-centered layer ablation, pooled paired bootstrap, 5,000 games per role, Diamond rank kernel; choices in D-174). `pnpm etl backtest rolling --sealed` evaluates the sealed holdout once per model version and must never run from a workflow. Their unit tests use seeded databases only.
   Draft item model (D-177): `pnpm etl item-harness` replays stored timelines into shop decisions (state when the player stood at the shop, item bought; no identifiers, `data/raw/`), `pnpm etl item-model-report` scores the model per role and legendary slot against them (top1/top3/MRR beside the champion's popularity), `pnpm etl item-model-calibrate` fits the weights on one patch and checks them on the next (it writes the run's arguments and counts and the context sweep the D-177 rule chose from; `item-model-report --config=<run>.json` measures a run before its weights are copied into `draft-config.ts`), and `pnpm etl item-model-scenarios` runs the named scenarios. Parser coverage: `pnpm etl item-shop-coverage` reads the wiki module kept under `data/raw/wiki/<patch>/` (every build keeps the one it used, so a parser change is compared on the same source) and reports, for legendary and boots effects, how many have no value, a partial or a full one, with the unread numbers grouped by phrasing family; the ledger behind it (`packages/etl/src/wiki/effect-ledger.ts`) records, for every number of an effect text, the reader that stored it, a non-value class (range, duration, cooldown, gold, the champion's size) or `unread`. `npx tsx packages/engine/test/situational-probe.ts` prints the rank and term gains of low-health, attack-speed-reduction and healing-received items in contrasting games on the fixture. The metamorphic metrics print with `ITEM_MODEL_METRICS=1 npx vitest run packages/engine/test/draft-items-metamorphic.test.ts --disableConsoleIntercept`. Engine tests use the committed fixture `packages/engine/test/fixtures/item-model/` (real 16.24 catalog and 16.23 priors): metamorphic relations per context dimension in `draft-items-metamorphic.test.ts`, mechanism unit tests on synthetic shops in `draft-items.test.ts`. A relation guarded on a calibrated weight asserts the mechanism (the term gain moves) everywhere and the rank only where the weight carries it: the anti-shield relation asserts a strict rank move where the role's counter weight is above 0.05; with priors, where no player of the champion or of its class bought an anti-shield item at that slot, it asserts instead that the counter gain and the score rise and the rank does not get worse, and prints the role and mode with the metrics; the situational relations assert ranks where durability x (analyticWeight + contextWeight) is above 0.05. After a recalibration, list the guards that change (D-177 phase 4 report). Screen caveats (`apps/desktop/ui/src/game/draft-advice.test.ts`): "Not valued", "Partly valued" and "Inactive now" alone, together (in that order, then the after-lane line) and absent; an effect named once (inactive now over not valued over partly valued); unread counts never named; on the real engine result with the fixture's priors untouched, the shown options carry the caveats of their engine picks, and over every ranked pick of the same game an effect selected by parsed property (a valued magnitude with an unread amount or a part not modelled) is named "Partly valued" and a fully valued one is not named; a separate synthetic test raises the purchase counts of partly valued items to check the shown option. Shop loading (`apps/desktop/ui/src/data/game-items.test.ts`): a version 2 `item-shop.json` is treated as absent and the previous advice is kept; a version 3 file loads.

## Golden scenario ideas (engine)

- Blind pick, nothing known -> safe supports first.
- Only ally ADC known -> synergy dominates.
- Enemy support hard-counters candidate X -> X penalized with reason.
- Roles unknown for all champions -> inference gives sensible assignment, lower confidence reduces weights.
- Flex champion (e.g. plays mid/support) in enemy team -> confidence split.
- Low data pair -> `lowData` flag, delta 0.
- Empty pool -> only the overall list; non-empty pool -> `poolRecommendations` in overall order with `poolRank` (D-024).
- Pool champion without data -> `poolUnavailable` + `insufficientData`; unknown pool id -> `poolUnavailable`.
- Pool champion below the role threshold -> scored with the `offRole` warning.
- Web pagination: page boundaries, exhaustion hides the button, reset on draft change, two lists independent.
- Rank switch Emerald vs Diamond changes ordering only through data weights.
- Same input twice -> identical output (determinism).
- Personalization (T-095..T-098, D-072..D-075): small profile sample shrinks toward the profile's global win rate (`K_SHRINK`); recency weighting halves an old game's weight after `HALF_LIFE_DAYS`; fallback level selection picks the first level with `n_eff >= MIN_GAMES`; trust blend lets a high-trust profile pick outrank the meta #1 in the profile-labeled list while "Best overall" stays identical with and without a profile (property test); favorites `include`/`only`/`hide` modes filter or flag without touching scores; insufficient-data entries carry `n_eff` and no percentage; `personalize` is deterministic.

## Property checks

- The pool never changes any score: same scores with and without a pool for shared champions; `poolRecommendations` is a subsequence of `recommendations`; the roleProb-set subsequence keeps its relative order when pool-only candidates are inserted.
- Score never NaN; recommendations sorted desc; reasons reference only known slots; no crash with empty input.

## Rules

- Every bug fix adds a regression test.
- Path-handling tests must derive expected paths with the `path` module (`resolve`/`join` on a `tmpdir()`/`mkdtemp` base) and must not hardcode absolute POSIX paths like `/tmp/...` — they must pass on Windows, macOS and Linux.
- Never loosen a golden test to make it pass without a DECISIONS.md entry.
- **Tests must not depend on gitignored data.** `data/public` (D-079) and `data/*.sqlite*` are absent on clean checkouts and CI runners: no test, script or build step may read them. Use committed fixtures (`packages/etl/test/fixtures/`, e.g. `champions.json`), generate data inside the test (temp dirs, seeded DBs), or move the check into the ETL run where the data exists. Checks that silently skip when exports are missing are not allowed — `pnpm etl validate-export` (B-052, runs in `etl.yml` after `export`) and `pnpm etl check-tags` (tags/catalog drift, warning-only) cover the real-data assertions.

## 6. Retention, weights, change scoring, breakpoints (ETL)

- Patch ordering across a season-change fixture: Data Dragon `versions.json` reversed -> oldest-first ordinal; 14.24 -> 15.1 orders via `patch_index`, not numeric compare.
- Hotfix merge: all source versions sharing `major.minor` collapse to one `patch_index`.
- Unknown label: refresh `patches` first; if still absent, `invalid` reject.
- Prune idempotence: re-running `pnpm etl prune` deletes no additional matches; tombstone dedup (a relisted pruned match is not re-aggregated); `--dry-run` prints counts only.
- Weight product across patches; min across entities incl. global; floor at `minWeight`; `reset` = 0 (no floor).
- As-of evaluation: change events with `patch_index > asOf` have no effect; events at `<= asOf` apply.
- Byte-identical aggregates when `changeWeightEnabled` is off or no events/breakpoints exist (regression test).
- Band boundary values on half-open intervals: [0,0.1) x1.0, [0.1,0.3) x0.9, [0.3,0.6) x0.5, [0.6,1] suggested.
- Pending/rejected suggestion: effective weight x0.5 (never 1.0); monotonicity (score never decreases as change size grows for fixed keys).
- Breakpoint uniqueness and CHECK constraints; combination rule (reset dominates; downweight factors multiply).
- Key-order invariance of change score; weight in [0,1]; non-increasing with age for fixed change events; prune idempotent.
- Change-score fixtures on toy data (with shown arithmetic) AND real JSON fixtures: trimmed CommunityDragon files of two consecutive real patches under `packages/etl/test/fixtures` (D-046, SPECS §15).
- `pruned` tombstone is permanent: `--reset` keeps `pruned` rows; a widened `--since-patch` does not resurrect them; `--reset-tombstones` does; `--since-patch` below the retention bound without `--reset-tombstones` is a usage error.
- Rune `reset` zeroes only `rune_ctx` rows whose page contains that rune while `baseline` is identical; global breakpoint lowers every aggregate table.
- `profile-sync` (T-091): re-run is idempotent and fetches only matches newer than the profile cursor; export validates against the shared schema; the anonymization whitelist is enforced — the exported JSON contains no other players' names, Riot IDs, puuids or match ids (fixture test with foreign identifiers present in `profile_games`); the 180-day/`profileMaxGames` cap is enforced; favorites arithmetic (top 15 recency-weighted in 90 days union top 5 mastery) is tested; mocked-HTTP tests cover account-v1/match-v5/champion-mastery-v4/timeline incl. 429/401/schema errors; a failed Riot call keeps the previous export and stored rows.
- Secret-leak check (T-092): a planted `RGAPI-` string, including the documented `RGAPI-` + dashed-UUID format unless it is the allow-listed dummy key (B-109), (and the configured key value) in committed files or in `apps/desktop/ui/dist` fails the check; the real tree and build output pass; a planted 78-character PUUID-like identifier (BL-008; 64-char sha256 digests, 78-dash table rules and base64 integrity hashes do not match) fails too; a secret is found at every alignment against a streamed piece boundary, a text file above 4 MiB is scanned rather than rejected (B-177), and one above the 1 GiB sanity ceiling is reported, not skipped; the check never prints the secret itself. `check-public-paths` and `check-pr-title` have their own tests in `scripts/` (planted `profiles/` path and SQLite file; titles with and without a `BL-xxx` id).
- One failing insert per CHECK of both new tables (`data_breakpoints`, `entity_change_scores`) plus the duplicate-breakpoint test (NULL `scope_id` included).
- Timeline pipeline (T-051 Phase B): registry resumability per (match, extractor), `--call-budget`, participantId-0 purchase attribution to SUPPORT, same-ms duplicate `seq` ordering, transient-failure retry, no-participant-map skip; log privacy (no puuid/matchId/participantId in progress messages).
- Item taxonomy: golden `classifyItem` cases (laning starter, World Atlas, each quest reward, jungle pet, boots, legendary, component, consumable, mode/hidden exclusions); generated-file completeness test validates `data/item-classes.generated.json` against the shared schema and taxonomy invariants.
- Item-build aggregation: net replay of undo/sold/destroyed (sold-then-rebuy reuses the freed slot), `decision_kind='path'` rows for quest/jungle-path items, slot-0 purity, `participant_starters` for ALL participants, `item_state_scale` + time-normalized `stateBucket` fallback, `profile_key='unknown'` without kill events, idempotency, ETL/engine `laneArchKey` key parity.
