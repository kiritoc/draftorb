# BUGS

Severity: S1 blocker, S2 major, S3 minor, S4 cosmetic. Status: OPEN, INVESTIGATING, FIXED, WONTFIX. Add newest on top of the open list. Bug IDs use `B-xxx`; rework backlog ticket IDs (GitHub issues) use `BL-xxx` — the two namespaces are distinct.

## Open

| ID    | Sev | Area           | Title                                                                                                                                                                                                                                                                                                                                                                                                                             | Status | Found by/date              | Ticket                       |
| ----- | --- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------- | ---------------------------- |
| B-199 | S4  | etl+ci         | `packages/etl/src/backtest/recommend-data.test.ts` `beforeEach` (temp DB + `migrate`) exceeded the 10 s vitest hook timeout once on the `windows` CI job (run 49827286135); the rerun passed with no code change — flaky under parallel load                                                                                                                                                                                      | OPEN   | CI/2026-12-16              | —                            |
| B-198 | S4  | docs           | Stale doc statements found by the BL-084 inventory: SPECS/DECISIONS say `docs/TICKETS.md` was deleted but it exists; `DECISIONS_AMENDMENTS.md` is "record only" yet five places mandate reading it; `proposed-etl-schedule.md` contradicts itself on the etl.yml schedule; GOALS/AGENTS still say "pending the Windows spike" though the spike ended GO on 2026-11-21; PROGRESS.md current handoff says REVIEW for merged PR #282 | OPEN   | BL-084/2026-12-16          | —                            |
| B-197 | S3  | etl            | `pnpm etl pull` restores the newest state release and `item-harness` regenerates from its DB, which gains matches daily: `item-model-report` reproduces the phase-4 calibration cells only on `state-20261213T0951Z`                                                                                                                                                                                                              | OPEN   | BL-082/2026-12-16          | —                            |
| B-196 | S3  | engine         | Draft item model: health granted by an item effect (Rod of Ages' stacked health, timed bonus health) cancelled out of the effective-health pool                                                                                                                                                                                                                                                                                   | FIXED  | D-177 phase 2/2026-12-15   | feat/draft-item-model        |
| B-195 | S3  | etl+engine     | The seven tier-3 boots obtained only from the Midlane Quest (free-text `req`, no structured field) are ranked as boots for every role                                                                                                                                                                                                                                                                                             | FIXED  | D-177 phase 2/2026-12-15   | feat/draft-item-model        |
| B-194 | S3  | etl            | Wiki effect parser: damage dealt only to a turret or epic monster ("your next basic attack against a turret or epic monster ... to deal 300 bonus true damage") was read as champion damage (Bastionbreaker Sabotage valued as a 300 proc)                                                                                                                                                                                        | FIXED  | D-177 phase 1/2026-12-15   | feat/draft-item-model        |
| B-193 | S3  | etl            | Keeping the wiki module under `data/raw/wiki` ran inside the `item-shop.json` step: a failed save left the shop unwritten and failed `item-model-data` (scheduled import)                                                                                                                                                                                                                                                         | FIXED  | owner review/2026-12-14    | feat/draft-item-model        |
| B-192 | S3  | etl            | Wiki effect parser: the "of your ... movement speed" strip in `readMagnitudes` is lazy across a whole sentence, so a movement speed after an unrelated "of your maximum health" is dropped (Protoplasm Harness Lifeline loses its 10% movement speed)                                                                                                                                                                             | FIXED  | D-177 phase 0/2026-12-14   | feat/draft-item-model        |
| B-191 | S3  | engine         | Draft item model: an owned uniqueness-group member blocked its own upgrade (owning a Tear hid every Tear upgrade)                                                                                                                                                                                                                                                                                                                 | FIXED  | D-177 tests/2026-12-14     | feat/draft-item-model        |
| B-190 | S4  | docs           | D-177 and B-188 are used twice: the unmerged branch `docs/b-188-item-advice-coverage` gives both ids to a different proposal (coarse lane-phase contexts)                                                                                                                                                                                                                                                                         | OPEN   | D-177 rework/2026-12-14    | —                            |
| B-189 | S3  | etl            | `lane_snapshots.gold` mixes two meanings: rows stored before B-120 (no `position`, 4,800 of the 6,400 16.23 timelines) hold `currentGold`, newer rows `totalGold`                                                                                                                                                                                                                                                                 | OPEN   | D-177 rework/2026-12-14    | —                            |
| B-188 | S2  | engine+etl     | Rule item advice ignores the champion and proposes mode items (Guardian's Orb/Blade); the first draft model then ranked Warmog's Armor first for Shen SUPPORT                                                                                                                                                                                                                                                                     | FIXED  | owner/2026-12-13           | feat/draft-item-model        |
| B-187 | S2  | etl            | Mode-exclusive items (Arena, Doom Bots) flagged only on Data Dragon map `11` were classified `starter`/`completed` and proposed by the game screen's item advice (e.g. "Atma's Reckoning" 663039, "Gambler's Blade" 667101) — they do not exist in ranked SR 5v5                                                                                                                                                                  | FIXED  | owner/2026-12-12           | fix/b-185-item-mode-variants |
| B-186 | S3  | etl            | `classifyItem` recognizes quest rewards by a fixed id list: a new support reward would be classed `completed`                                                                                                                                                                                                                                                                                                                     | OPEN   | BL-046/2026-12-12          | —                            |
| B-185 | S4  | desktop        | The game-screen test fixtures class item 3850 as a `starter` named "World Atlas"; in 16.22 World Atlas is 3865 (`quest_line`) and 3850 is `excluded`                                                                                                                                                                                                                                                                              | FIXED  | BL-046/2026-12-12          | feat/draft-item-model        |
| B-184 | S3  | engine+etl     | `backtest draft` rebuilt every lookup table index inside each `recommend()` call, so the scheduled run exceeded its 30-minute bound on every ETL workflow run (holdout eval ~66 ms/match, validation eval ~39 ms/match)                                                                                                                                                                                                           | FIXED  | profiling/2026-12-12       | fix/b-184-backtest-indexes   |
| B-183 | S2  | etl            | `publish-public` refused any publishable file above its 8 MiB scan cap, so the scheduled "Build public aggregates archive" step failed on `16.24/roles/TOP/enemy-pairs.json` and the `data-latest` asset was never updated                                                                                                                                                                                                        | FIXED  | ETL run/2026-12-11         | fix/b-183-publish-scan-cap   |
| B-182 | S3  | etl            | The frozen `backtest draft` report (run by every scheduled ETL since BL-078) trained on and evaluated sealed holdout matches, which D-161 item 2 keeps out of every training step and every scheduled evaluation                                                                                                                                                                                                                  | FIXED  | code review/2026-12-11     | feat/d161-rolling-harness    |
| B-181 | S4  | engine+desktop | Item picks (`ItemPick`) carry `nEff` and pick share but not the distinct-player count, so the Game screen cannot show it (D-102); rows are already gated at export                                                                                                                                                                                                                                                                | OPEN   | v3 game screen/2026-12-11  | —                            |
| B-180 | S2  | desktop        | LCU lockfile process probe picked `LeagueClient` (emitted first, unreadable `Path`), so `find_lockfile()` reported `lockfile-missing` on non-default installs                                                                                                                                                                                                                                                                     | FIXED  | owner/2026-12-05           | #264                         |
| B-179 | S3  | etl+engine     | For 1v1 lanes `lane_vs(c, opp)` and `pair_enemy(c, opp, same role)` come from the same games and `recommend` applies both, so the lane opponent counts twice in the experimental Matchup ranking shown by default (D-157)                                                                                                                                                                                                         | FIXED  | code review/2026-12-09     | fix/b-179-lane-double-count  |
| B-178 | S3  | desktop        | Reasons and warnings are hidden by a `max-height: 800px` rule while the default window is 760 px tall, so the "why" never shows at the default size (SPECS §7)                                                                                                                                                                                                                                                                    | FIXED  | code review/2026-12-09     | fix/b-178-reasons-hidden     |
| B-177 | S2  | scripts        | `check-secrets` reported every text file above 4 MiB as `exceeds scan cap`, so the ETL "Scan exports for leaked secrets" step failed on the large JUNGLE, SUPPORT and TOP `ally-pairs.json` / `enemy-pairs.json` exports and no state release was packed                                                                                                                                                                          | FIXED  | ETL run/2026-12-05         | #227                         |
| B-176 | S2  | etl            | `pnpm etl aggregate` died with a Node heap OOM (exit 134) in `aggregateRunesByContext` once the database grew past ~79k matches, so every scheduled ETL refresh failed before re-exporting                                                                                                                                                                                                                                        | FIXED  | CI run 46869570731         | #226                         |
| B-175 | S3  | desktop        | After the F-01 fix, an unreadable settings or pool file was treated as corrupt and replaced by defaults on the next save                                                                                                                                                                                                                                                                                                          | FIXED  | review batch/2026-11-30    | TS-65                        |
| B-174 | S4  | etl            | The Riot client option `logWarnings` was stored and never read                                                                                                                                                                                                                                                                                                                                                                    | FIXED  | review batch/2026-11-30    | TS-64 item 6                 |
| B-173 | S3  | etl            | Match-id redaction required 10 or more digits, so 9-digit ids on non-EUW platforms (for example `OC1_612345678`) reached logs                                                                                                                                                                                                                                                                                                     | FIXED  | review batch/2026-11-30    | TS-64 item 5                 |
| B-172 | S4  | etl            | `pnpm etl classify-items` ignored unknown flags (a typo such as `--chek` ran the write path) and did not validate its version argument                                                                                                                                                                                                                                                                                            | FIXED  | review batch/2026-11-30    | TS-64 item 4                 |
| B-171 | S3  | etl            | `pnpm etl publish` used a predictable temp directory for the database backup, accepted `--keep=8x`, and uploaded the database without checking that the state repo is private                                                                                                                                                                                                                                                     | FIXED  | review batch/2026-11-30    | TS-64 item 3                 |
| B-170 | S3  | etl            | `pnpm etl matches --dry-run` printed full player puuids                                                                                                                                                                                                                                                                                                                                                                           | FIXED  | review batch/2026-11-30    | TS-64 item 2                 |
| B-169 | S4  | etl            | `ingestMatches` reported players never reached after a budget or early stop as processed                                                                                                                                                                                                                                                                                                                                          | FIXED  | review batch/2026-11-30    | TS-64 item 1                 |
| B-168 | S4  | etl            | The rune export ordered `statShardIds` offense/defense/flex while the profile export used defense/flex/offense                                                                                                                                                                                                                                                                                                                    | FIXED  | review batch/2026-11-30    | TS-63                        |
| B-167 | S4  | desktop        | A nav aria-label, the rank option texts (raw enum codes such as GRANDMASTER) and the "pp" unit bypassed the `strings` module                                                                                                                                                                                                                                                                                                      | FIXED  | review batch/2026-11-30    | TS-62                        |
| B-166 | S4  | desktop        | Recommendation reason badges took their word from the level sign and always said " vs ", so an ally synergy could read "counter vs <ally>"; the countered-by warning printed the raw role code                                                                                                                                                                                                                                    | FIXED  | review batch/2026-11-30    | TS-61                        |
| B-165 | S4  | desktop        | `parseTar` ignored a ustar prefix of exactly 155 bytes (no NUL terminator), so such an entry was read under a truncated name                                                                                                                                                                                                                                                                                                      | FIXED  | review batch/2026-11-30    | TS-60                        |
| B-164 | S4  | desktop        | A poll already in flight was still delivered after `stop()` or after the LCU / Live Client kill switch turned off                                                                                                                                                                                                                                                                                                                 | FIXED  | review batch/2026-11-30    | TS-59                        |
| B-163 | S4  | desktop        | A schema-valid but out-of-range profile `syncedAt` made `syncedDate` throw during render, blanking the app                                                                                                                                                                                                                                                                                                                        | FIXED  | review batch/2026-11-30    | TS-57                        |
| B-162 | S4  | shared         | Table schemas accepted rows with `wins_w > games_w`, and with matchup layers off the engine returned that unclamped `p0` as a score above 1                                                                                                                                                                                                                                                                                       | FIXED  | review batch/2026-11-30    | TS-56                        |
| B-161 | S4  | engine         | Level thresholds, priors and fed-enemy thresholds were literals in logic; the L3 value was duplicated by `hardCounterDeltaPp` and `BASELINE_PRIOR_WINRATE` was unused                                                                                                                                                                                                                                                             | FIXED  | review batch/2026-11-30    | TS-55                        |
| B-160 | S4  | engine         | Engine tie-breaks used `localeCompare` with the host collation, and lint covered neither locale-sensitive APIs in the engine nor Date/Math.random in `packages/shared`                                                                                                                                                                                                                                                            | FIXED  | review batch/2026-11-30    | TS-54                        |
| B-159 | S4  | engine         | A `PersonalizeConfig` without `blendMode` silently used the legacy rankNorm blend although D-089 makes logit the default                                                                                                                                                                                                                                                                                                          | FIXED  | review batch/2026-11-30    | TS-53                        |
| B-158 | S4  | engine         | A reason's level used the raw `deltaPp` while the displayed delta and the counteredBy warning used the rounded one, so they disagreed at a threshold                                                                                                                                                                                                                                                                              | FIXED  | review batch/2026-11-30    | TS-52                        |
| B-157 | S4  | desktop        | The BL-002 `report_metrics` spike command ships in production builds and every launch writes `%TEMP%/draftorb-spike-metrics.json`                                                                                                                                                                                                                                                                                                 | FIXED  | review batch/2026-11-30    | fix/b-157-spike-metrics      |
| B-156 | S4  | desktop        | The `profile_file.rs` and `repo_pool.rs` Rust tests left their temp directories behind                                                                                                                                                                                                                                                                                                                                            | FIXED  | review batch/2026-11-30    | F-10                         |
| B-155 | S4  | desktop        | A malformed LCU gameflow-phase body was reported as a healthy idle phase `""` instead of unavailable                                                                                                                                                                                                                                                                                                                              | FIXED  | review batch/2026-11-30    | F-08                         |
| B-154 | S4  | desktop        | Pick-screen orchestration (data loaders, engine call, draft transitions) lived inside `PickScreen.tsx` and was duplicated in `SetupScreen.tsx` and `DraftSlot.tsx`, so no test could reach it (refactor R4)                                                                                                                                                                                                                       | FIXED  | review batch/2026-11-30    | R4                           |
| B-153 | S3  | desktop        | The LCU "Use <role>" button did nothing when the detected role was disabled by the coverage verdict, with no explanation                                                                                                                                                                                                                                                                                                          | FIXED  | review batch/2026-11-30    | TS-50                        |
| B-152 | S3  | desktop        | A draft slot holding a champion id missing from the cached catalog rendered as empty and offered no Clear                                                                                                                                                                                                                                                                                                                         | FIXED  | review batch/2026-11-30    | TS-49                        |
| B-151 | S3  | desktop        | `ChampionPicker` did not scroll the keyboard-highlighted option into view, so Enter could select a champion the user could not see                                                                                                                                                                                                                                                                                                | FIXED  | review batch/2026-11-30    | TS-48                        |
| B-150 | S3  | desktop        | On first launch the pick screen showed "no cache yet" as a red load failure for the whole launch download                                                                                                                                                                                                                                                                                                                         | FIXED  | review batch/2026-11-30    | TS-47                        |
| B-149 | S4  | desktop        | Expert rune pages used a React key of styles and keystone only, so two top pages differing in minor runes or stat shards got the same key                                                                                                                                                                                                                                                                                         | FIXED  | review batch/2026-11-30    | TS-46                        |
| B-148 | S3  | desktop        | Holding Backspace on the ban target removed one ban per auto-repeat once the query was empty, and client-supplied bans removed that way were never restored                                                                                                                                                                                                                                                                       | FIXED  | review batch/2026-11-30    | TS-45                        |
| B-147 | S3  | desktop        | Escape in the champion picker inside the pool editor also closed the whole editor, discarding unsaved edits                                                                                                                                                                                                                                                                                                                       | FIXED  | review batch/2026-11-30    | TS-44                        |
| B-146 | S3  | desktop        | The pick screen rendered two `PoolEditor` instances at different tree positions, so unsaved pool edits (and the dropped-champions notice) were lost when the screen switched from loading/error/no-role to ready                                                                                                                                                                                                                  | FIXED  | review batch/2026-11-30    | TS-43                        |
| B-145 | S3  | desktop        | Rune and rune-tree icons used the versioned Data Dragon path, which returns 403, so every icon on the setup screen fell back to an initial letter                                                                                                                                                                                                                                                                                 | FIXED  | review batch/2026-11-30    | TS-42                        |
| B-144 | S4  | desktop        | The Live Client poller forked a second timer chain when `stop()` then `start()` ran during an in-flight poll, exceeding `intervalMs` and undercutting the D-147 backoff                                                                                                                                                                                                                                                           | FIXED  | review batch/2026-11-30    | TS-41                        |
| B-143 | S3  | desktop        | Settings writes used a render-time snapshot, so of two overlapping changes one was lost (including the LCU kill switch), and write failures were unhandled or silent                                                                                                                                                                                                                                                              | FIXED  | review batch/2026-11-30    | TS-40                        |
| B-142 | S4  | engine         | `PersonalizedEntry` / `PersonalizeResult` were hand-written in the engine although the shared package defines the same contract, and no test parsed engine output with the shared schema                                                                                                                                                                                                                                          | FIXED  | review batch/2026-11-30    | TS-38                        |
| B-141 | S3  | engine         | With `pairMainEffectAdjust` on, pair main effects were averaged over a candidate set that includes pool-only champions, so the pool changed `score(c)` and reasons (D-024)                                                                                                                                                                                                                                                        | FIXED  | review batch/2026-11-30    | TS-36                        |
| B-140 | S4  | engine         | `recommendItems` said "won more often" for every data pick including negative-score picks and avoid entries, returned every non-picked item when `avoidItems` was 0, and documented complete lists                                                                                                                                                                                                                                | FIXED  | review batch/2026-11-30    | TS-51                        |
| B-139 | S3  | engine         | Item `pickShare` at back-off levels that merge several contexts was a capped sum of per-context shares, so common items reported 100 %                                                                                                                                                                                                                                                                                            | FIXED  | review batch/2026-11-30    | TS-37                        |
| B-138 | S3  | engine         | The item recommender's `slotIdx` was one lower than the ETL `slot_idx`, so every completed-item lookup read the previous slot and starters were offered at any game time                                                                                                                                                                                                                                                          | FIXED  | review batch/2026-11-30    | TS-35                        |
| B-137 | S4  | etl            | `pnpm etl sample-report` threw `RangeError: Maximum call stack size exceeded` when one role file had more rows than the spread-argument limit                                                                                                                                                                                                                                                                                     | FIXED  | review batch/2026-11-30    | TS-32                        |
| B-136 | S3  | etl            | `pnpm etl static` writes catalogs under Data Dragon's newest patch while `export` reads them under the database's latest patch, so the scheduled run fails `validate-export` when the two differ                                                                                                                                                                                                                                  | FIXED  | review batch/2026-11-30    | TS-31                        |
| B-135 | S3  | etl            | `patch-meta.json` was built from a hand-checked `ingest_state` row instead of the shared `patchMetaSchema`, so a malformed snapshot was exported and then rejected by the desktop loader                                                                                                                                                                                                                                          | FIXED  | review batch/2026-11-30    | TS-30                        |
| B-134 | S4  | etl            | `export` did not compare the target patch with the patch the aggregates were computed for, so aggregates of one patch could be published under another without a warning                                                                                                                                                                                                                                                          | FIXED  | review batch/2026-11-30    | TS-29                        |
| B-133 | S3  | etl            | `prune` did not recount `participants.champion_games`, so players who lost games kept a stale count and stayed experts on games that no longer exist                                                                                                                                                                                                                                                                              | FIXED  | review batch/2026-11-30    | TS-34                        |
| B-132 | S3  | etl            | Purchase-time enemy threat in item-build aggregation ignored assists (`assist_mask` stored but never read), skewing `profile_key` toward killers and away from the live threat computation                                                                                                                                                                                                                                        | FIXED  | review batch/2026-11-30    | TS-33                        |
| B-131 | S3  | etl            | `item_state_scale` counted every purchase event as a sample, so `minStateMatches` (30) could be met by a single match and correlated samples fed the published gold scale                                                                                                                                                                                                                                                         | FIXED  | review batch/2026-11-30    | TS-28                        |
| B-130 | S3  | etl            | `matches --refresh` with a time budget always started from the same players, so the lowest-ranked completed players were skipped on every run and their cursors aged                                                                                                                                                                                                                                                              | FIXED  | review batch/2026-11-30    | TS-26                        |
| B-129 | S3  | etl            | Stored and external JSON (bootstrap champion catalog, player and profile cursors, GitHub releases response) was consumed through `as` casts instead of zod: damaged input crashed with raw errors or produced string-concatenated counters                                                                                                                                                                                        | FIXED  | review batch/2026-11-30    | TS-27                        |
| B-128 | S3  | etl            | `profile-sync` rewrote a failed profile's export (code, workflow comment and D-070 say it is kept), exported a failed first sync as a fresh empty profile, and a sync resumed over several runs stored the oldest chunk's game time as its cursor                                                                                                                                                                                 | FIXED  | review batch/2026-11-30    | TS-25                        |
| B-127 | S3  | etl            | `profile-sync` had no skip path for a permanently failing match: one 404 or schema-invalid id froze the profile's cursor, so new games were never discovered                                                                                                                                                                                                                                                                      | FIXED  | review batch/2026-11-30    | TS-24                        |
| B-126 | S3  | etl            | `backfill-challenges` and `backfill-profile-starters` stamped any non-transient error (including bugs and `TypeError: terminated`) as permanent "no data"; `backfill-summoners` aborted on the same 404 match forever                                                                                                                                                                                                             | FIXED  | review batch/2026-11-30    | TS-23                        |
| B-125 | S3  | desktop        | The Live Client Data reader speaks plain HTTP while Riot documents that API as HTTPS with a self-signed certificate; if the game accepts only TLS, every request fails and looks like "not in a game" (latent: reader off by default, no screen uses it)                                                                                                                                                                          | FIXED  | review batch/2026-11-30    | F-12                         |
| B-124 | S4  | desktop        | Two atomic-write implementations in the desktop shell with different temp-file naming (`data_cache` replaced the extension, so `a.json`/`a.csv` shared `a.tmp` and `*.tmp` entries were written in place); neither removed its temp file on failure                                                                                                                                                                               | FIXED  | review batch/2026-11-30    | F-06                         |
| B-123 | S3  | desktop        | The "loopback-only" LCU and Live Client Data HTTP clients honored proxy settings and followed redirects (the LCU one with certificate checks disabled); Basic auth, non-2xx handling and bad playerlist JSON had no test                                                                                                                                                                                                          | FIXED  | review batch/2026-11-30    | F-05                         |
| B-122 | S3  | desktop        | LCU lockfile discovery blocked an async-runtime worker and held the cache mutex across the PowerShell process probe (no timeout); the throttle and cache rules had no unit test                                                                                                                                                                                                                                                   | FIXED  | review batch/2026-11-30    | F-04                         |
| B-121 | S2  | etl            | `publish` pruned old state releases without looking at their assets (plain string sort, no `--cleanup-tag`), so exports-only publishes could delete every database backup; and an exports-only release broke the scheduled restore                                                                                                                                                                                                | FIXED  | review batch/2026-11-30    | TS-10                        |
| B-120 | S2  | etl            | `team_gold_diff` and lane snapshots used `currentGold` (unspent gold) instead of `totalGold`; snapshots also stored a NULL position (coordinate object read as a string) and a CS without jungle monsters                                                                                                                                                                                                                         | FIXED  | review batch/2026-11-30    | TS-14                        |
| B-104 | S2  | etl            | Item-build aggregation counted undone purchases (a purchase reverted by `ITEM_UNDO` kept its `item_build` row) and a re-bought item counted one game twice                                                                                                                                                                                                                                                                        | FIXED  | review batch/2026-11-30    | TS-12                        |
| B-119 | S2  | etl            | `CONTROL_WARD_ITEM_IDS` held the Stealth Ward trinket (3340) instead of Control Ward (2055), so the SUPPORT role-quest slot aggregated trinket pickups and ignored real Control Ward purchases                                                                                                                                                                                                                                    | FIXED  | review batch/2026-11-30    | TS-11                        |
| B-118 | S2  | engine         | Runes, summoner spells and starter bundles judged evidence only at a pick's narrowest sighting, so picks thin in a narrow context but well evidenced one level broader were labelled insufficient and ranked below rare broad picks                                                                                                                                                                                               | FIXED  | review batch/2026-11-30    | TS-17                        |
| B-117 | S2  | desktop        | LCU auto-fill never reset between champ-select sessions: after a dodge or between games the previous lobby's picks and bans stayed and the new lobby's bans were dropped at the 10-ban cap                                                                                                                                                                                                                                        | FIXED  | review batch/2026-11-30    | TS-22                        |
| B-116 | S4  | desktop        | LCU auto-fill badged a manual ban "auto" when the client also reported it, and counted ids blocked by the 10-ban cap as auto                                                                                                                                                                                                                                                                                                      | FIXED  | review batch/2026-11-30    | TS-58                        |
| B-115 | S2  | desktop        | The LCU session schema did not match the champ-select payload seen in public captures (nested `actions`, `theirTeam`, position letter case), so a real session was expected to fail validation and auto-fill nothing                                                                                                                                                                                                              | FIXED  | review batch/2026-11-30    | TS-18                        |
| B-114 | S2  | engine         | `recommendRunes` ranked pages by shrunk score before the D-102 evidence gate (B-086 was fixed for spells and starters only), so thin pages could push a sufficient page out of the top pages and the setup screen reported insufficient data                                                                                                                                                                                      | FIXED  | review batch/2026-11-30    | TS-16                        |
| B-113 | S2  | desktop        | After a role switch the pick screen ranked the new role with the previous role's dataset until the new load finished, with no loading indicator                                                                                                                                                                                                                                                                                   | FIXED  | review batch/2026-11-30    | TS-19                        |
| B-112 | S2  | desktop        | A same-patch aggregate refresh was not atomic: an interrupted write left a cache mixing two releases that passed every consistency check                                                                                                                                                                                                                                                                                          | FIXED  | review batch/2026-11-30    | TS-20                        |
| B-111 | S3  | desktop        | The aggregate download timeout covered only the response headers: a transfer that stalled after the headers left `ensureData` pending for the whole session                                                                                                                                                                                                                                                                       | FIXED  | review batch/2026-11-30    | TS-39                        |
| B-110 | S2  | desktop        | Every aggregate download failure (HTTP error, corrupt archive, incompatible manifest version, cache write error) was swallowed and shown as "(offline)", so an online user was never told to update the program                                                                                                                                                                                                                   | FIXED  | review batch/2026-11-30    | TS-21                        |
| B-109 | S2  | scripts        | `check-secrets` could not detect a key in the documented `RGAPI-` + dashed-UUID format, silently skipped text files above 4 MiB, and CI never gives it the `RIOT_API_KEY` value                                                                                                                                                                                                                                                   | FIXED  | review batch/2026-11-30    | TS-08                        |
| B-108 | S2  | scripts        | `live-client-probe` dumps kept other players' identifiers (`riotId`, `riotIdTagLine`, event names such as `KillerName`) and its output directory was not gitignored, while the script told the user to attach the dumps to a public issue                                                                                                                                                                                         | FIXED  | review batch/2026-11-30    | TS-09                        |
| B-107 | S3  | etl            | `prune` (and the `matches` reject paths) left orphan rows with puuids in `participant_challenges` and `lane_snapshots`, which have no FK cascade to `matches`                                                                                                                                                                                                                                                                     | FIXED  | review batch/2026-11-30    | TS-06                        |
| B-106 | S3  | etl            | Item-build aggregation resolved timeline participant ids only through `match_participant_ids`, so a database rekeyed before B-105 kept losing item builds and starter bundles without a message                                                                                                                                                                                                                                   | FIXED  | review batch/2026-11-30    | TS-07                        |
| B-105 | S2  | etl            | `rekey` did not remap `match_participant_ids`, `participant_starters` and `participant_challenges`, so after a key change item builds and starter bundles silently shrank to matches timelined after the rekey                                                                                                                                                                                                                    | FIXED  | review batch/2026-11-30    | TS-07                        |
| B-103 | S2  | etl+engine     | Sale-undo timeline events (`ITEM_UNDO` with `beforeId = 0`) were dropped at extraction, and both undo replays removed `item_id` first, under-counting a restored item when two copies were owned                                                                                                                                                                                                                                  | FIXED  | review batch/2026-11-30    | TS-13                        |
| B-102 | S2  | etl            | `loadItemClasses()` swallowed every read/parse failure of the item classes files, so a broken `data/item-classes.generated.json` silently classified every purchase as `component` and emptied the item builds                                                                                                                                                                                                                    | FIXED  | review batch/2026-11-30    | TS-15                        |
| B-101 | S2  | etl            | The unenriched-match retry pass of `matches` ignored `--time-budget`, `--call-budget` and an early stop, had no failure limit, and counted `RiotAuthError` as an ordinary enrichment failure                                                                                                                                                                                                                                      | FIXED  | review batch/2026-11-30    | TS-04                        |
| B-100 | S2  | etl            | One non-transient timeline error (404, schema) aborted every timeline run at the same match, so all older pending matches were never processed                                                                                                                                                                                                                                                                                    | FIXED  | review batch/2026-11-30    | TS-05                        |
| B-099 | S2  | etl            | Riot client read the response body outside its retry block: a connection reset or timeout after the headers escaped as a raw `TypeError: terminated` (aborting `matches`, or marking backfill matches permanently without data)                                                                                                                                                                                                   | FIXED  | review batch/2026-11-30    | TS-03                        |
| B-097 | S3  | desktop        | Lockfile process probe spawned PowerShell without `CREATE_NO_WINDOW` from the GUI-subsystem release build (visible console flashes every 30 s while the client is closed) and also spawned `pwsh` after `powershell` had answered                                                                                                                                                                                                 | FIXED  | review batch/2026-11-30    | F-02                         |
| B-098 | S3  | desktop        | Lockfile process probe decodes PowerShell output as UTF-8; Windows PowerShell 5.1 writes redirected output in the OEM code page, so an install path with a non-ASCII character may never be found (suspected, not verified)                                                                                                                                                                                                       | OPEN   | review batch/2026-11-30    | F-02                         |
| B-096 | S2  | desktop        | `load_app_file` reported every read failure (permission, directory, non-UTF-8) as a missing file, so an unreadable `pool.json`/`settings.json` loaded as empty with no notice and the next save overwrote it                                                                                                                                                                                                                      | FIXED  | review batch/2026-11-30    | F-01                         |
| B-095 | S3  | desktop        | No CI job runs the 30 Rust unit tests of the desktop shell (`cargo test` never runs on Windows); not fixed in the 2026-11-30 batch because this checkout's `.github/` predates the `windows` CI job                                                                                                                                                                                                                               | FIXED  | review batch/2026-11-30    | ci/b-095-cargo-test          |
| B-094 | S2  | etl            | `pull --db` replaced only the main database file; stale `-wal`/`-shm` sidecars from a killed writer were replayed by SQLite over the restored snapshot                                                                                                                                                                                                                                                                            | FIXED  | review batch/2026-11-30    | TS-02                        |
| B-093 | S2  | etl            | `rekey` deleted `players` rows and `match-ingest:` cursors of every match it did not scan (failed fetch, rejected key, `--limit`) and exited 0                                                                                                                                                                                                                                                                                    | FIXED  | review batch/2026-11-30    | TS-01                        |
| B-092 | S3  | docs           | Baseline `pnpm format:check` fails on the three review handoff files committed under `fable-instructions/` (not Prettier-formatted); `pnpm check` stops before the tests                                                                                                                                                                                                                                                          | FIXED  | review batch/2026-11-30    | –                            |
| B-091 | S3  | shared         | `gameStateSchema.kills` was `nonnegative` but SPECS §8.2/`stateBucket` treat it as a signed team kill diff — the first real producer (BL-042a LCD mapper) emitted `-3` and failed schema validation                                                                                                                                                                                                                               | FIXED  | Devin Review/PR #218       | BL-042a                      |
| B-090 | S3  | etl            | Local `data/DraftOrb.sqlite` is a 0-byte file (with stale `-shm`/`-wal`); database content lives only in the private state releases, so local ETL commands see an empty DB until `pnpm etl pull --db` restores it (since B-094 the restore removes the stale sidecars)                                                                                                                                                            | OPEN   | Devin/2026-11-28           | BL-043a                      |
| B-089 | S3  | desktop        | Header "Baseline ranking" pill is unconditional: once a validated backtest report ships (D-133 `matchup.enabled`), the pill keeps claiming baseline ranking while matchup layers are active — needs to be driven by the same report gate as `matchupEnabled`                                                                                                                                                                      | FIXED  | Devin Review/PR #194       | –                            |
| B-088 | S3  | desktop        | Setup loaders (`setup-runes`, `setup-spells`, `setup-starters`) served stale cache files dropped by a same-patch refresh: the download keeps the patch directory and no loader checked the current manifest's file list                                                                                                                                                                                                           | FIXED  | Devin Review/PR #179       | BL-031b                      |
| B-087 | S3  | engine         | `recommendStarters` ranked the cross-role `global` level as a peer of the champion/role levels, so a Jungle pet could displace role-specific Top bundles; slots now fill narrowest-level first                                                                                                                                                                                                                                    | FIXED  | Devin Review/PR #179       | BL-031b                      |
| B-086 | S3  | engine         | `recommendStarters`/`recommendSummoners` filled display slots by shrunk score before the D-102 evidence gate, so thin picks could push sufficient ones out and the setup screen reported insufficient data despite a usable recommendation                                                                                                                                                                                        | FIXED  | Devin Review/PR #179       | BL-031b                      |
| B-083 | S2  | etl            | `etl pull --db` crashes on the current database: `gunzipSync` cannot return the ~5.6 GB `DraftOrb.sqlite` buffer (`length` out of range, max 2,147,483,647); needs streaming decompression instead of loading the asset into memory                                                                                                                                                                                               | FIXED  | Devin/2026-11-27           | –                            |
| B-082 | S3  | engine+desktop | Setup rune path counted every expert page as sufficient: thin pages (`lowData` or below the D-102 distinct-player gate) suppressed the D-103 broader-statistic fallback, and pre-D-102 (manifest v5) rune exports were accepted as evidence-compliant                                                                                                                                                                             | FIXED  | Devin Review/PR #173       | BL-030a                      |
| B-081 | S3  | engine         | `recommendProfileRunes`/`recommendProfileSpells` filtered profile games to `role === 'SUPPORT'` only, so the "my data" setup path silently returned nothing for TOP/JUNGLE (D-097 scope)                                                                                                                                                                                                                                          | FIXED  | Devin/2026-11-28           | BL-030a                      |
| B-081 | S3  | desktop        | Pool editor repo-file actions gave no visible feedback: the status message rendered at the top of the modal while the transfer buttons sit at the bottom, so a successful "Export to repo file" looked like a no-op                                                                                                                                                                                                               | FIXED  | owner/2026-11-27           | –                            |
| B-079 | S3  | etl            | ETL end-to-end on Windows is unverified (AUDIT §5j): the Windows CI job proves install + `pnpm check` + better-sqlite3 prebuilt, but no ticket runs the real pipeline there                                                                                                                                                                                                                                                       | OPEN   | Devin/2026-11-26           | BL-003                       |
| B-078 | S4  | etl            | `aggregate.test.ts` timed out twice at the 15s vitest limit on `windows-latest` CI (plus a vitest worker RPC timeout); passed on rerun with no code change — suspected slow-runner flake                                                                                                                                                                                                                                          | FIXED  | Devin/2026-11-26           | BL-026                       |
| B-080 | S3  | desktop        | Matchup layers pinned off: the backtest report is not part of the aggregate archive, so `PickScreen` cannot drive `matchupEnabled` from `backtest-draft.json` yet                                                                                                                                                                                                                                                                 | FIXED  | Devin/2026-11-26           | BL-014                       |
| B-077 | S4  | docs           | SETUP.md is stale in two spots: `pnpm etl pull` is listed under "Planned" although it is implemented (`commands/pull.ts`), and the badge section implies `profile-sync` writes `data/public/profiles/` without the required `--publish` flag                                                                                                                                                                                      | FIXED  | Devin/2026-11-26           | BL-026                       |
| B-076 | S2  | etl            | `publish-public` packed patch files the manifest does not cover (`champions.bootstrap.json`/`champions.derived.json`), so `verifyArchive` rejected every release archive                                                                                                                                                                                                                                                          | FIXED  | Devin/2026-11-26           | #149                         |
| B-075 | S4  | desktop        | `loadPickData` zod-validates only the files `RecommendData` needs; every other manifest file is `JSON.parse`d without a schema check                                                                                                                                                                                                                                                                                              | FIXED  | review/2026-11-25          | BL-009                       |
| B-074 | S3  | desktop        | Pick screen "Blind pick" switch could never change recommendations: engine ORs `blindPick` with unknown lane roles, so the flag is unobservable                                                                                                                                                                                                                                                                                   | FIXED  | review/2026-11-25          | BL-009                       |
| B-073 | S2  | desktop        | Aggregate download-at-launch failed with `TypeError: Failed to fetch`: GitHub release assets send no CORS headers, so the webview `fetch` is blocked                                                                                                                                                                                                                                                                              | FIXED  | Devin/2026-11-21           | BL-010b                      |
| B-072 | S3  | etl            | Riot API error redaction kept an 8-character PUUID prefix in public workflow logs (D-078 point 9)                                                                                                                                                                                                                                                                                                                                 | FIXED  | review/2026-11-17          | –                            |
| B-071 | S1  | etl            | Scheduled ETL refresh never saves progress: the unbudgeted `matches --refresh` step hits the 360-minute timeout and the B-070 guard refuses the snapshot                                                                                                                                                                                                                                                                          | FIXED  | Devin/2026-11-17           | –                            |
| B-067 | S4  | etl            | `check-key` prints `undefined` for the league name                                                                                                                                                                                                                                                                                                                                                                                | FIXED  | Devin/2026-11-12           | –                            |
| B-068 | S4  | docs           | "512 MiB release-asset cap" was a self-imposed 25% headroom rule, not a GitHub limit (real cap: 2 GiB/file)                                                                                                                                                                                                                                                                                                                       | FIXED  | external review/2026-11-12 | –                            |
| B-069 | S2  | etl            | `profile-sync` marked every match `invalid`: Riot renamed `spell1Id`/`spell2Id` to `summoner1Id`/`summoner2Id` in newer game versions; `extractProfileGame` required the old names                                                                                                                                                                                                                                                | FIXED  | Devin/2026-11-13           | –                            |
| B-070 | S1  | etl            | Corrupt `DraftOrb.sqlite.gz` published by a timeout-cancelled run broke every ETL refresh (`integrity_check` errors)                                                                                                                                                                                                                                                                                                              | FIXED  | Devin/2026-11-15           | –                            |

## Duplicate bug IDs (not renumbered)

Four IDs each label two distinct bugs (per owner instruction, IDs are never renumbered; the duplicates are documented here):

- **B-081**: FIXED in the Fixed section — "Pool editor repo-file actions gave no visible feedback" (desktop) — and also FIXED in the Fixed section — "Profile setup functions ignored non-SUPPORT games" (engine, BL-030a).
- **B-026**: two FIXED entries in the Fixed section — "`blindSafety` approximates `pickShare(e)` with roleProb (no pick-rate export)" and "Engine `shrink()` returns NaN for empty contexts with zero prior strength".
- **B-027**: FIXED in the Fixed section — "Recommendation constants injectable via `RecommendConfig`" — and also FIXED in the Fixed section — "Transient enrichment failures become permanent gaps (no retry on duplicates)".
- **B-035**: FIXED in the Fixed section — "Export removes static catalogs and role-derivation snapshots" — and also FIXED in the Fixed section — "Export review findings (role-prob rounding, empty builds, publish cleanup, static catalogs)".

Review notes that predate the bug log live in [Review history](#review-history) at the end of this file.

## Template (copy below the table when detailed)

```
### B-001 — Title
- Severity / Area (engine|etl|web|desktop|vision|docs)
- Steps to reproduce:
- Expected / Actual:
- Environment (OS, Node version, patch):
- Logs / screenshot:
- Suspected cause:
- Fix (commit/ticket):
```

## Open (details)

### B-196 — Health granted by an item effect was dropped from durability — FIXED

- Severity / Area: S3 / engine (`packages/engine/src/items/draft-value.ts`, `raw`).
- Evidence: the effective-health pool was `level health + stats.hp + (item health - stats.hp)`, where `item health` was taken before effect stats were added, so health an effect grants (Rod of Ages' 100 bonus health, a timed bonus-health buff) cancelled out.
- Fix (D-177 phase 2): effect-granted health is added on top of the item health. Test "counts health an effect grants in durability" in `draft-items.test.ts`.

### B-195 — Midlane Quest reward boots are boots candidates for every role — FIXED

- Severity / Area: S3 / etl + engine (`item-shop.json`, `prepareDraft` boots ranking).
- Evidence: the seven tier-3 boots obtained only by completing the Midlane Quest (wiki `req` free text, `buy` redirected to their tier-2 boots) are in the shop and ranked as boots for SUPPORT, TOP and JUNGLE; the phase 1 probe proposed one as best boots for a SUPPORT game.
- Fix (owner decision 2026-12-15): `item-requirements.ts` reads `req` with a phrasing rule ("Requires completion of the ... Quest to obtain"); such items stay in `item-shop.json` with `purchasable: false` (owned, their stats and effects still count) and `prepareDraft` never proposes them, as a pick or as best boots. On 16.24 the rule marks the seven Midlane Quest boots. Tests: verbatim `req` values with level, Smite, augment, currency and support-quest look-alikes (`item-requirements.test.ts`), the shop build (`item-shop.test.ts`), the engine exclusion and an owned reward (`draft-situational.test.ts`).

### B-194 — Damage dealt only to turrets or epic monsters was read as champion damage — FIXED

- Severity / Area: S3 / etl (`packages/etl/src/wiki/effect-traits.ts`, `dealsDamage`).
- Evidence: Bastionbreaker's Sabotage ("empowering your next basic attack against a turret or epic monster to consume the effect to deal 300 (+ 25 per 1 lethality) bonus true damage over 3 seconds") was stored as a 300 damage proc with kind `bonusDamage`; the existing guard only looked at a target named after the damage phrase ("... damage to minions").
- Fix (D-177 phase 1): a damage phrase whose last "against ..." target before it names only turrets, structures, monsters, minions or wards is not champion damage. Look-alike test in `effect-families.test.ts` ("does not read damage dealt only to turrets or monsters"); Shaped Charge ("to a champion or epic monster") still reads its damage.

### B-193 — A failed copy of the wiki module cost the item shop — FIXED

- Severity / Area: S3 / etl (`packages/etl/src/ddragon.ts`, `importItemModelData`; introduced in 506ecd3, never released).
- Expected / Actual: `item-shop.json` is written whatever happens to the kept copy; actual the copy was saved before the shop was returned, so a save error (read-only or invalid `data/raw`) skipped the shop and made `pnpm etl item-model-data` exit non-zero.
- Fix: the shop is written first; the module is kept afterwards and only when the shop was written; a failed copy is a notice (`NOTICE: wiki module not kept: ...`), not a warning. Tests in `packages/etl/src/ddragon.test.ts` ("still writes item-shop.json when the module cannot be kept", "keeps the previous module when the fetched page does not build").

### B-192 — A movement-speed exclusion swallows a whole sentence — FIXED

- Severity / Area: S3 / etl (`packages/etl/src/wiki/effect-magnitudes.ts`, `readMagnitudes`).
- Evidence: before reading `N% movement speed`, the reader removes `\b(?:of your|equal to) [^.]*?movement speed\b`; the lazy `[^.]*?` runs from the first "of your" of the sentence. Protoplasm Harness's Lifeline ("... below 30% of your maximum health, you first gain ... 10% bonus movement speed, and 25% tenacity") loses its 10% movement speed; the ledger reports it unread (`docs/reports/d177-effect-coverage-16.24.md`).
- Fix (D-177 phase 1): the excluded clause is a share of movement speed only, reaching no further than its own number ("of your [bonus|total] movement speed", "equal to N% [of your] [bonus|total] movement speed"). Lifeline now reads `moveSpeed` 0.1. Tests in `effect-families.test.ts` ("B-192 ..."): the Lifeline sentence, and the look-alike Swiftmarch "adaptive force equal to 5% of your total movement speed" that must read no movement speed.

### B-191 — An owned group member blocked its own upgrade — FIXED

- Severity / Area: S3 / engine (`packages/engine/src/items/draft.ts` `prepareDraft`).
- Steps to reproduce: own Tear of the Goddess (group `Manaflow`) and rank the next item with the draft item model.
- Expected / Actual: the items built from the Tear stay candidates; actual every item of the group was dropped, the Tear's upgrades included.
- Fix: a group blocks a candidate only when the owned member is not one of its own components (recipe tree). Regression test in `packages/engine/test/draft-items.test.ts` ("still proposes the upgrade of an owned group member it is built from").

### B-199 — `recommend-data.test.ts` hook timeout on the windows CI job — OPEN

- Severity / Area: S4 / etl tests + CI (`packages/etl/src/backtest/recommend-data.test.ts` `beforeEach`, vitest `hookTimeout` default 10 s; `testTimeout` is already 15 s).
- Evidence: PR #284 CI run 49827286135, `windows` job — `HookTimeoutError: Hook timed out in 10000ms` in the `beforeEach` that runs `mkdtempSync` + `new Database` + `migrate(db)`; the file took 16,979 ms total. `gh run rerun --failed` passed in 10m3s with no code change; `test` (ubuntu) and local `pnpm check` were green.
- Impact: occasional red `windows` job; no product behavior.
- Fix: none yet — candidates: give this file's hooks a larger timeout, run migrations once per file (`beforeAll`) instead of per test, or raise `hookTimeout` globally.

### B-198 — Stale doc statements found by the BL-084 legacy inventory — OPEN

- Severity / Area: S4 / docs.
- Evidence (`docs/reports/legacy-inventory.md`, group 2): `docs/SPECS.md:5` and `docs/DECISIONS.md:5` say `docs/TICKETS.md` was "deleted 2026-11-15" but the file exists; `docs/DECISIONS_AMENDMENTS.md` is marked "record only" yet `AGENTS.md`, `docs/WORKFLOW.md`, `docs/agents/domain.md`, `.devin/agents/reviewer.md` and `scripts/hooks/session-start.mjs` still make it mandatory reading; `docs/proposed-etl-schedule.md` says the etl.yml schedule is both disabled (D-091 body) and primary again (D-094 note); `docs/GOALS.md`/`AGENTS.md` still say "pending the Windows spike" though the spike ended GO on 2026-11-21; `docs/PROGRESS.md` current handoff says REVIEW for merged PR #282.
- Fix: none yet; each statement needs an owner-picked wording (see the report's owner questions).

### B-190 — D-177 and B-188 ids used twice — OPEN

- Severity / Area: S4 / docs (`docs/DECISIONS.md`, `docs/BUGS.md`).
- Evidence: the unmerged branch `origin/docs/b-188-item-advice-coverage` (commit 9272a4e) records "D-177 — Preserve coarse lane-phase item contexts" and "B-188 — Early item advice recommends raw-stat items for Nami SUPPORT", while this branch uses D-177 for the draft item model and B-188 for the rule-advice bug.
- Fix: none yet; the owner chooses which branch keeps the ids. Its Nami SUPPORT case is covered by the D-177 scenarios (see D-177 amendment).

### B-189 — `lane_snapshots.gold` has two meanings — OPEN

- Severity / Area: S3 / etl (`packages/etl/src/timeline-snapshots.ts`, table `lane_snapshots`).
- Evidence (local database, 2026-12-14): on 16.23, 48,000 of 64,000 rows have no `position`; their mean `gold` at minute 10 is 1,360 while rows with a position average 3,664, and item value alone already exceeds 1,360 by then. The pre-B-120 extractor stored the unspent `currentGold`; the current one stores `totalGold` (falling back to `currentGold`).
- Impact: any reader of `gold` mixes both. The item harness (`packages/etl/src/item-harness/extract.ts`) reads gold only from rows with a position; the D-177 gold curves were measured on those rows only.
- Fix: none yet (a backfill from stored timelines, or a column for the meaning).

### B-188 — Rule item advice ignores the champion and proposes mode items — FIXED

- Severity / Area: S2 / engine+etl+desktop (`recommendItems` analytic fallback; then the D-177 draft item model).
- Steps to reproduce: open the Game screen at 0:00 as a support on patch 16.24; later, with the first D-177 draft model, open it as Shen SUPPORT with no finished item.
- Expected / Actual: expected World Atlas, then a first item a support finishes in lane; actual Atma's Reckoning and Guardian's items, then Warmog's Armor first (3,100 gold; its Heart needs 2,000 bonus health, which the item alone does not reach).
- Cause of the Warmog case (measured on the patch as received): see the D-177 amendment, "Diagnosis".
- Fix (branch `feat/draft-item-model`, released): the reworked D-177 model; on the recorded 16.24 Shen SUPPORT first-item decision its top 3 is Locket of the Iron Solari, Zeke's Convergence and Knight's Vow; Warmog's Armor (and Heartsteel) cannot be finished before the lane ends at a support's income and rank after them. Status stayed OPEN until the owner accepted D-177 and a release shipped `item-shop.json` version 2 and `roles/<ROLE>/item-priors.json`; both conditions verified met on 2026-12-16 during BL-085: D-177 ACCEPTED (`docs/DECISIONS.md` D-177) and the `data-latest` release asset `aggregates.tar.gz` (updated 2026-12-16T12:04Z) contains `16.24/item-shop.json` with `"schemaVersion":3` and `16.24/roles/{TOP,JUNGLE,SUPPORT}/item-priors.json`.

### B-185 — Game-screen fixtures mislabel World Atlas — FIXED

- Severity / Area: S4 / desktop tests (`apps/desktop/ui/src/game/test-fixtures.ts`)
- Steps to reproduce: compare `ITEMS['3850']` and `CLASSES` there with `data/item-classes.generated.json`.
- Expected / Actual: World Atlas is 3865, class `quest_line`; the fixture uses 3850, class `starter`.
- Impact: no product behavior. A test reusing these fixtures for quest-item cases would check the wrong class; the BL-046 tests use the real ids.
- Fix (commit/ticket): `feat/draft-item-model` — the fixtures use World Atlas 3865 (`quest_line`) and 16.24 stats; the tests no longer rely on 3850.

### B-186 — New quest rewards would be classed `completed` — OPEN

- Severity / Area: S3 / etl (`packages/etl/src/item-classes.ts`)
- Steps to reproduce (code reading): a `Quest` + `Lane` tagged item outside `SUPPORT_QUEST_REWARD_IDS` with an empty `into` passes every check and falls to `completed`.
- Expected / Actual: class `quest_reward`; actual `completed`, so it would advance the completed-item index in aggregation and advice.
- Impact: none with the 16.22 catalog. Sell advice is also protected by the `from` chain and tag checks (D-175). Related, unverified: id 3172 is classed `completed` among the tier-3 boots ids and should be checked against the catalog.
- Fix (commit/ticket): none yet (outside BL-046). Logged as B-184 in the original PR draft; renumbered to B-186 on merge because B-184 was taken by the backtest-indexes fix.

### B-181 — Item picks do not carry the distinct-player count — OPEN

- Severity / Area: S4 / engine + desktop (`packages/engine/src/items/types.ts` `ItemPick`, `recommend.ts` data layer; Game screen item options)
- Steps to reproduce: read `ItemPick`: it has `winRate`, `nEff` and `pickShare` but no `players`, although `itemBuildEntrySchema` carries `players`.
- Expected / Actual: SPECS §8.2 step 7 and D-102 ask for win rate and pick share with the distinct-player count; the Game screen can only show `n≈` and the pick share.
- Environment: code reading while building the Game screen (2026-12-11).
- Impact: no unsupported number is shown, because `export/builds.ts` already drops rows below `evidenceMinDistinctPlayers`; only the count itself is missing from the display. Merged contexts would need the players of each level, which the export does not sum across contexts.
- Fix (commit/ticket): none yet. Candidate: carry `players` (the maximum over the merged contexts, a lower bound on distinct players) on data picks and show it; engine change, tests first.

### B-098 — Lockfile process probe may mis-decode a non-ASCII install path — OPEN

- Severity / Area: S3 / desktop (`apps/desktop/src-tauri/src/lcu.rs` `lockfile_from_process` / `lockfile_next_to_exe`; review finding F-02, defect 3)
- Steps to reproduce (suspected): install League of Legends under a path containing a non-ASCII character, start the client, open the pick screen with LCU reading on.
- Expected / Actual: expected the lockfile to be found next to the client executable; suspected actual: the probe output is decoded with `String::from_utf8_lossy` while Windows PowerShell 5.1 writes redirected output in the console OEM code page, the decoded path is wrong, `is_file()` fails and discovery fails on every probe.
- Environment: not reproduced; needs Windows with both `powershell` and `pwsh`.
- Suspected cause: output encoding of the PowerShell child process.
- Candidate fix (not implemented by owner decision of 2026-11-30, because it can only be confirmed on Windows): prefix the probe script with `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;` and check the result under `CREATE_NO_WINDOW` with both PowerShell editions.
- Fix (commit/ticket): none yet.

## Fixed

### B-201 — State database releases could exceed GitHub's per-asset size limit — FIXED

- Severity / Area: S2 / ETL release assets (`.github/workflows/etl.yml`, `commands/publish.ts`, `commands/pull.ts`)
- Expected / Actual: database snapshots should be restorable and publishable as they grow; GitHub rejects an individual release asset of 2 GiB or more.
- Fix (PR): split oversized gzip archives into ordered byte parts below GitHub's limit, and reassemble them when downloading or restoring the database.
- Verification: `pnpm check` and database-asset round-trip tests.

### B-200 — ETL aggregation memory grew with the full participant database — FIXED

- Severity / Area: S2 / ETL aggregation (`aggregate-pairs.ts`, `aggregate-items.ts`, `aggregate-summoners.ts`, `aggregate-starters.ts`)
- Expected / Actual: aggregators should bound in-memory accumulators as the database grows; pair, item, summoner and starter aggregation accumulated data across the entire database in memory.
- Fix (PR): process data one champion at a time and write each chunk within a transaction. The aggregate CLI avoids collecting large pair, summoner and starter result arrays when it only needs counts.
- Verification: ETL tests and project typecheck.

### B-187 — Mode-exclusive items leaked into item advice via the lone map-11 flag — FIXED

- Severity / Area: S2 / etl (`packages/etl/src/item-classes.ts` `classifyItem`/`isModeVariant`, `data/item-classes.generated.json`; surfaced on the desktop Game screen, `recommendItems` analytic fallback). Renumbered from B-185 on 2026-12-12: main already carried a different B-185 (BL-046) when this branch merged.
- Steps to reproduce: in a real game, open the Game screen item advice — picks can name items that do not exist in ranked SR 5v5 (owner report 2026-12-12: "Atma's Reckoning", which exists only in Arena/ARAM).
- Expected / Actual: expected only classic-pool items; actual Data Dragon flags map availability, not game mode, so items exclusive to a mode played on the SR map carry `maps["11"]=true` and no other map flag, passed `isSummonersRift`, and were classified `starter`/`completed` — eligible pick candidates. On patch 16.24.1, 45 items had the lone-`11` signature; 32 of them were gameplay classes (e.g. 663039 Atma's Reckoning -> `starter`, 667101 Gambler's Blade -> `completed`, all the 32xxxx/66xxxx mode variants). The data layer could never pick them (they never appear in ranked `item_events`), but the analytic fallback proposes every eligible catalog item.
- Environment: Data Dragon 16.24.1 `item.json`; verified against wiki.leagueoflegends.com mode data (`"classic sr 5v5" = false` for the Arena/Doom Bots items; the 25xx items are real SR items).
- Suspected cause: `isSummonersRift` treated `maps["11"]==true` as sufficient for the classic pool; the published `items.json` keeps no mode information, so the taxonomy had no way to see mode exclusivity.
- Fix (commit/ticket): branch `fix/b-185-item-mode-variants`, decision D-176 (ACCEPTED, owner 2026-12-12). `classifyItem` now returns `excluded` for items whose only true map flag is `11`, checked after the quest/path classes so pet and quest ids keep their aggregation role. Assumption: every classic-pool item is flagged on at least one additional map (12/30/453/...); a genuinely SR-only item would need a manual override in `data/manual/item-classes.json`. Regression tests in `item-classes.test.ts` cover the starter/completed/component shapes, kept classes on multi-map items, the quest/path ordering and missing `maps`. `data/item-classes.generated.json` regenerated at 16.24.1.

### B-184 — `backtest draft` rebuilt lookup indexes on every `recommend()` call — FIXED

- Severity / Area: S3 / engine + etl (`packages/engine/src/recommend.ts`, `packages/engine/src/recommend-indexes.ts`, `packages/etl/src/backtest/draft.ts`)
- Steps to reproduce: run `pnpm etl backtest draft` (or the scheduled `ETL refresh` workflow) on the current database — the first BL-078 runs logged `backtest exceeded 30m after 1801s` twice.
- Expected / Actual: expected the report inside the workflow bound; actual every `recommend()` rebuilt all five per-bucket table indexes (`indexBaselines`, `indexPairs`, `indexLaneVs`, `indexLaneFull`) over multi-MB tables, so the matchup experiment (~7 candidates x ~106k validation matches) was estimated at ~8 h and the whole command always timed out.
- Environment: local ~10 GB `DraftOrb.sqlite` (1,690,240 participant rows; holdout patch 16.24 = 10,566 matches; validation patch 16.23 = 106,392 matches). Profiled with `packages/etl/profile-backtest.ts` (uncommitted): holdout eval 66 ms/match, validation eval 39 ms/match before the fix.
- Suspected cause: `recommend()` took no index cache; the ETL called it once per (match, participant, candidate) without sharing anything.
- Fix (commit/ticket): `createRecommendIndexes(data)` builds the five indexes once per `RecommendData` and caches them per rank bucket; `recommend()` accepts an optional shared cache (signature extended, old call sites unchanged). `runBacktestDraft`/`evaluatePlayer`/`runMatchupExperiment` build one cache per data variant (full train, sub-train) and reuse it; `championBaseline` now resolves through the baseline index instead of a linear scan. After the fix: holdout eval 3.2 ms/match, validation eval 2.0 ms/match; matchup experiment estimated ~25 min (was ~493 min). Regression test: `recommend` with shared indexes returns an identical result. `BACKTEST_TIME_LIMIT` raised 30m -> 45m for margin (job budget still fits).

### B-183 — `publish-public` scan cap blocked the public aggregates publish — FIXED

- Severity / Area: S2 / etl (`packages/etl/src/commands/publish-public.ts` `scanPublishSet`, `MAX_SCAN_BYTES`; surfaced by the BL-078 scheduled `etl.yml` run)
- Steps to reproduce: run `pnpm etl publish-public --dry-run` (or the scheduled `ETL refresh` workflow) once a manifest-covered export file passes 8 MiB — `data/public/16.24/roles/TOP/enemy-pairs.json` did on 2026-12-11.
- Expected / Actual: expected the publishable set to be scanned and packed; actual `Publishable set failed the safety scan; refusing to publish: 16.24/roles/TOP/enemy-pairs.json: exceeds 8388608 scan cap`, exit 1, so the archive was never built, the `publish-public` job was skipped and `data-latest` stayed stale. The private `state-*` release was unaffected (uploaded earlier in the job).
- Environment: GitHub `ubuntu-latest`, Node 22; the same file is ~8.3 MB locally, so the margin was already razor-thin and grows with match volume.
- Suspected cause: `MAX_SCAN_BYTES` was a fixed 8 MiB refusal so a stray huge file could not stall the whole-file `readFileSync` scan; generated exports legitimately outgrow any fixed cap (same failure mode as B-177 in `check-secrets`).
- Fix (commit/ticket): the content scan now streams each file in 8 MiB pieces cut right after a char outside the secret alphabet `[A-Za-z0-9_+/=-]` — no token can be split and the regex lookarounds see the same neighbours as a whole-file scan (the B-177 `check-secrets` pattern). The fixed cap became a 1 GiB sanity ceiling reported as `exceeds scan cap`, never a silent skip. Regression tests: a clean >8 MiB file scans clean, a PUUID planted beyond the first chunk is caught, tiny `chunkBytes` pieces still catch every needle type across multi-byte text, and a fabricated >1 GiB size is reported without being read.

### B-182 — Frozen draft backtest used sealed holdout matches — FIXED

- Severity / Area: S3 / etl (`packages/etl/src/commands/backtest.ts` rows query and `buildEngineData`)
- Steps to reproduce: seed matches created after `SEALED_HOLDOUT_FROM_MS` and run `pnpm etl backtest draft`.
- Expected / Actual: expected sealed matches (D-161 item 2) in no training window and in no scheduled evaluation; actual the in-memory training copy took every match of the training patches and the holdout evaluated every match of the latest patch, sealed ones included. Since BL-078 the scheduled ETL runs this report.
- Environment: code reading, 2026-12-11; reproduced with a seeded database in `backtest-rolling.test.ts`.
- Suspected cause: the sealed rule (D-169 item 4) was applied to the persistence tests only.
- Fix (commit/ticket): `feat/d161-rolling-harness`. `buildEngineDataForPatches` (`backtest/engine-data.ts`) copies only non-sealed matches through a SQLite function, and the draft report drops sealed rows. Regression tests: "never trains on sealed matches (B-182)" and "keeps sealed matches out of the frozen draft backtest too (B-182)".

### B-180 — LCU lockfile probe picked the process with an unreadable path — FIXED

- Severity / Area: S2 / desktop (`apps/desktop/src-tauri/src/lcu.rs` `lockfile_from_process` / `lockfile_next_to_exe`, same one-liner in `scripts/live-client-probe.ts`; BL-041a/D-144). Found as uncommitted WIP on `feat/bl-066-pick-layout`, renumbered from a colliding local B-092 when ported to `main`.
- Steps to reproduce: install League outside the default path (owner: `D:\Riot Games\League of Legends`), launch the client, open the app — the header pill shows "Auto-fill: League client not reachable" with detail `lockfile-missing`, in champ select and in game alike.
- Expected / Actual: expected lockfile discovery via the running `LeagueClientUx`/`LeagueClient` process to find `<install>\lockfile`; actual `Get-Process LeagueClientUx,LeagueClient` emits `LeagueClient` first and its `Path` is unreadable (empty), so `Select-Object -First 1 -ExpandProperty Path` produced an empty string and every probe missed. The `%LOCALAPPDATA%\Riot Games\League of Legends\lockfile` static candidate never exists on non-default installs, so the process probe was the only path — and it always failed.
- Environment: Windows 11, League installed on `D:`, client running (verified live on 2026-12-05: `D:\Riot Games\League of Legends\lockfile` exists, `LeagueClient.Path` empty, `LeagueClientUx.Path` resolves).
- Fix (commit/ticket): branch `fix/b-180-lcu-lockfile-probe`. The PowerShell script now enumerates every candidate process path (`ForEach-Object { try { $_.Path } catch { $null } } | Where-Object { $_ } | Select-Object -First 1`) instead of taking the first process object blindly; `lockfile_next_to_exe` uses the first non-empty stdout line defensively and gained a regression case. Verified against the live client on 2026-12-05: the new script returns `D:\Riot Games\League of Legends\LeagueClientUx.exe`. Not verified: `cargo test` on Windows (the changed code is `#[cfg(windows)]`; the pure parser test runs everywhere).
- Known limit: if `LeagueClientUx` itself has an unreadable `Path` (for example the client running elevated while the app is not), the probe still reports `lockfile-missing`.

### B-125 — Live Client Data reader uses plain HTTP; Riot documents HTTPS — FIXED

- Severity / Area: S3 / desktop (`apps/desktop/src-tauri/src/live_client.rs` `DEFAULT_BASE_URL`, `http_client`; D-147 item 1; SPECS §9 item 2; review finding F-12)
- Steps to reproduce: enable `liveClientEnabled`, start a real game, poll `lcd_game_state_snapshot`.
- Expected / Actual: expected in-game payloads; suspected actual: if the game client answers only over TLS, every request fails with `unavailable`/`request-failed` for the whole game.
- Environment: not reproduced; needs Windows and a running game. The four `live_client` unit tests used a plain-HTTP stub and could not detect it.
- Evidence: `live_client.rs` (plain HTTP by design, D-147 item 1, "real-game validation pending"); Riot's developer documentation lists `https://127.0.0.1:2999/liveclientdata/...` with a self-signed certificate; SPECS §9 item 2 says `https://`; `scripts/live-client-probe.ts` tries HTTPS then HTTP and records which answered, but no result is in the repository.
- Fix (commit/ticket): branches `fix/b-125-lcd-https-transport` + `feat/bl-042b-game-screen` (split of `feat/v3-live-client-game-screen`), D-150 option (b) as the owner decided (D-166 update): HTTPS first with the self-signed certificate accepted, HTTP fallback only when HTTPS got no HTTP answer, the scheme reported as `transport` and shown on the Game screen. Four new `cargo test` cases (HTTPS on a plain-HTTP stub, fallback, no fallback after an answered error, both schemes refused); `cargo test` 51/51 locally (macOS arm64). Not verified: a real TLS server and a real game. The first real game shows the scheme on the Game screen; record it in D-150.

### B-157 — report_metrics spike command ships in production builds — FIXED

- Severity / Area: S4 / desktop (`src-tauri/src/main.rs` `report_metrics`; `ui/src/metrics.ts`, `ui/src/main.tsx` call it on every launch; `apps/desktop/scripts/bench.ts` reads the file)
- Steps to reproduce: launch the installed app; `%TEMP%/draftorb-spike-metrics.json` is (re)written with a frontend-supplied string.
- Expected / Actual: expected spike-only instrumentation to stay out of the shipped program; actual it runs on every launch.
- Environment: code reading (Rust review F-11).
- Suspected cause: the command exists for the BL-002 benchmark, which measures the release binary, so it cannot simply be limited to debug builds.
- Fix (commit/ticket): branch `fix/b-157-spike-metrics`, owner decision D-171. `report_metrics` now writes the file only when the process env carries a non-empty `DRAFTORB_SPIKE_METRICS`; `bench.ts` sets it on the spawned exe, so the benchmark workflow is unchanged. The frontend still invokes the command on every launch — a no-op without the env var — because the WebView cannot read process env vars. The write decision lives in `spike_metrics_path`, covered by two `cargo test` unit tests; `cargo test` is 47/47 locally (macOS arm64, rustc 1.100.0). Not run: a packaged Windows build.

### B-095 — No CI job runs the Rust unit tests of the desktop shell — FIXED

- Severity / Area: S3 / desktop (CI, review finding F-03; the workflow edit was approved by the owner on 2026-11-30)
- Steps to reproduce: search the workflows for `cargo`: no step runs `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml`.
- Expected / Actual: expected the existing Rust tests (file-name allowlist, cache-path traversal checks, repo-folder rules, kill-switch defaults) to run in CI on Windows, the only supported platform; actual they run only when someone runs them by hand.
- Environment: `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` passes 30/30 locally on macOS 26 arm64 (rustc 1.100.0); never run on Windows.
- Why not fixed here: the planned edit adds a step to the `windows` job of `.github/workflows/ci.yml`, after `pnpm check` and next to the Tauri spike build. That job does not exist in this checkout: the import commit `4db978f` ("init from zip") changed no file under `.github/`, so `ci.yml` is still the BL-008 version (a `test` matrix on ubuntu and windows running `pnpm test`, no `pnpm check` on Windows, no Tauri build) and `release.yml` is missing, while `docs/PROGRESS.md` (BL-002 entry) and D-130 describe both. Editing the stale file would not reach the owner's real workflow.
- Planned fix (for the owner's up-to-date `ci.yml`): in the `windows` job, after `pnpm check`, add a step `name: Desktop shell Rust tests`, `run: cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml`, `if: ${{ !cancelled() }}`; document the command in `docs/TESTING.md` (Layers) and `docs/SETUP.md` (Desktop app (dev)). Do not add Rust to `pnpm check` or to the Ubuntu jobs. A failing pre-existing Rust test on the first Windows run is its own bug.
- Fix (commit/ticket): branch `ci/b-095-cargo-test`. The `windows` job of `.github/workflows/ci.yml` now exists on `main`, so the planned step was added as written: `Desktop shell Rust tests` runs `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` after `pnpm check`. Documented in `docs/TESTING.md` (Layers) and `docs/SETUP.md` (Desktop app (dev)). Checked locally on 2026-12-09 (macOS arm64, cargo 1.100.0): 45 passed. The first Windows CI run has not happened yet; a failure there is its own bug.

### B-179 — Lane opponent counted twice for 1v1 lane groups — FIXED

- Severity / Area: S3 / etl+engine (`packages/etl/src/aggregate-pairs.ts` `processMatch`; `packages/engine/src/recommend.ts` layers 1 and 2)
- Steps to reproduce: read `processMatch`. For a TOP player, every enemy goes through `addPair(pairEnemy, …, e.role, …)` and the enemy TOP also goes through `addLaneVs(me, opp1, null, …)`. In `recommend`, the pair layer scores `pair_enemy(c, opp, TOP)` and, once the lane enemy is known, layer 2 adds `lane_vs(c, opp)` on top.
- Expected / Actual: expected each game's evidence to enter the score once; actual the same games feed two terms. The lane term shrinks toward a running prediction that already contains the pair term, so the data's effective weight is about `1 - (k/(n+k))^2` instead of `n/(n+k)`. SUPPORT has a partial overlap: `lane_vs` against the enemy bot-lane duo holds a subset of the games of the two matching enemy pair terms.
- Environment: code reading on `main` at `deae053`. Not latent: matchup layers are off in the "General" ranking (D-133), but the experimental "Matchup ranking" (D-157) runs the full model and is shown by default ("Both").
- Suspected cause: SPECS §5 skips `lane_full` for 1v1 groups to avoid duplication, but `lane_vs` duplicates the pair layer too.
- Fix (commit/ticket): branch `fix/b-179-lane-double-count`, test-first. For 1v1 lane groups (TOP, MID, JUNGLE) `recommend` now skips the `lane_vs` layer, like `lane_full`, because its rows hold exactly the games of the lane opponent's `pair_enemy` term. Keeping the pair term keeps the "matchup vs" reason and the `counteredBy` warning. New tests in `packages/engine/test/recommend-lanes.test.ts` check that an identical `lane_vs` row leaves the score unchanged; the golden fixtures `top_lane_1v1_matchup` and `jungle_counter_and_lane` lose their 1v1 lane reason (rankings unchanged). SPECS §5 and D-168 item 1 updated. Not fixed: the 2v2 bot-lane partial overlap, left to D-170 item 3. `lane_vs` rows for 1v1 roles are still exported but no longer read by the draft engine.

### B-178 — Reasons and warnings hidden at the default window size — FIXED

- Severity / Area: S3 / desktop (`apps/desktop/ui/src/index.css` `@media (max-height: 800px)`; `src-tauri/tauri.conf.json` window height 760)
- Steps to reproduce: launch the app at its default size with matchup layers on (or the "Matchup ranking" view) and a draft with known allies or enemies.
- Expected / Actual: expected reason badges and "countered by" warnings on cards (SPECS §7); actual `.reco-reasons` and `.reco-warnings` are `display: none` because every grid uses `data-density="auto"` and the window is under 800 px tall.
- Environment: code reading on `main` at `deae053`; not checked in a running app.
- Suspected cause: the density rule added by BL-066 hides explanations to save height.
- Fix (commit/ticket): branch `fix/b-178-reasons-hidden` (interim fix, roadmap step 0). The `max-height` media query is removed; only the explicit `compact` density still hides the rows, and no screen uses it today. Regression test `apps/desktop/ui/src/reco-density.test.ts` (red before the fix, green after). Not checked in a running Tauri window. The display levels of D-164 replace this later (reasons and warnings belong to Standard, the default).

### B-092 — Baseline `pnpm format:check` fails on the committed review handoff files — FIXED

- Severity / Area: S3 / docs
- Steps to reproduce: on the snapshot commit `4db978f` ("init from zip"), run `pnpm check` (or `pnpm format:check`).
- Expected / Actual: expected a green format check; actual Prettier warns on `fable-instructions/draftorb-opus-start-here.md`, `fable-instructions/draftorb-rust-review-handoff.md` and `fable-instructions/draftorb-typescript-review-handoff.md`, so `pnpm check` exits 1 before `pnpm test` runs. `pnpm typecheck`, `pnpm lint` and `pnpm test` (198 files, 2085 tests) are green on their own.
- Environment: macOS 26 (arm64), Node 26.12.1, pnpm 12.15.0.
- Suspected cause: the review handoff files were committed with the snapshot. The Rust handoff states they are not meant to be committed.
- Fix (commit/ticket): not fixed in the 2026-11-30 review batch (the files are the batch's instructions and are not edited). The owner removes `fable-instructions/` (or formats it) before pushing. Until then the batch gate is "no new failure compared with the baseline": typecheck, lint and tests green, and Prettier warns on these three files only.
- Update (2026-12-09): no longer reproducible. No commit of this repository contains `fable-instructions/` (`git log --all -- 'fable-instructions/*'` is empty) and the folder is absent from the working tree, so `format:check` has nothing of it to check. Closed without a code change. Confirmed the same day: `pnpm format:check` passes on `main` at `deae053` plus the docs commit `e22201b`.

### B-177 — `check-secrets` failed the ETL on large export files — FIXED

- Severity / Area: S2 / scripts + ETL (`scripts/check-secrets.mjs` `classifyFile`, new streamed `scanFile`; `.github/workflows/etl.yml` step "Scan exports for leaked secrets")
- Steps to reproduce: run the ETL pipeline once the role pair tables grow past 4 MiB (or `node scripts/check-secrets.mjs --dist off` on a `data/public/<patch>/roles/<ROLE>/ally-pairs.json` of 18 MiB).
- Expected / Actual: expected a clean pass (no key in the files); actual `Secret leak check FAILED` with `data/public/16.23/roles/{JUNGLE,SUPPORT,TOP}/{ally,enemy}-pairs.json: exceeds scan cap`, exit 1, so the exports were not packed or uploaded.
- Environment: GitHub `ubuntu-latest`, Node 22; reproduced locally with six generated 18 MiB pair files (old script fails with the same six lines).
- Suspected cause: B-109 made a text file above the fixed 4 MiB cap a finding (correctly, so nothing is silently skipped), but generated exports legitimately outgrow any fixed cap.
- Fix (commit `fix(scripts): scan large files in streamed pieces in check-secrets`): text files are read in 8 MiB pieces cut right after a character that cannot belong to a secret (outside `[A-Za-z0-9_+/=-]`), so no token is split and the PUUID lookarounds see the same neighbour as in a whole-file scan; the literal `RIOT_API_KEY` value, which may contain such characters, is also tested across the previous piece's tail; multi-byte characters are decoded with a `StringDecoder`. The reported-not-skipped rule stays, with a 1 GiB sanity ceiling instead of 4 MiB. Regression tests plant every needle at every alignment against tiny pieces (7, 16, 64 bytes), including multi-byte text and a run longer than a piece; a mutation that cuts pieces anywhere makes four of them fail. Not run: the GitHub workflow itself (no CI in this sandbox); the same six files scan clean in about 0.9 s locally.

### B-176 — `aggregateRunesByContext` OOMed the scheduled ETL refresh — FIXED

- Severity / Area: S2 / etl (`aggregate-runes.ts`, new `aggregate-runes-accumulator.ts`)
- Steps to reproduce: run `pnpm etl aggregate` on a database with ~79k matches / ~794k participants (the scheduled `ETL refresh` workflow hit this on 2026-12-01 and 2026-12-02).
- Expected / Actual: expected the aggregation to complete; actual `FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory`, exit code 134, so `derive-roles`/`export`/`validate-export` never ran and the public exports stayed stale (the DB snapshot was still uploaded via `if: always()`).
- Environment: GitHub `ubuntu-latest` runner, Node 22, better-sqlite3.
- Suspected cause: one in-memory Map entry per (champion, role, rank bucket, context key, perks hash) plus a per-player weight map; ~240k expert-ish participants x ~20 context/bucket targets produced millions of entries (>4 GB heap).
- Fix (commit/ticket): contributions now spill into a dedicated SQLite spill file on a temp dir (a separate connection is required: better-sqlite3 refuses writes while an `.iterate()` cursor is open). The D-102 per-player cap and the distinct-player evidence gate run as SQL (`RuneCtxAccumulator.finalize`), so peak memory is proportional to the filtered result. `perksJson` is deduplicated through a `perksHash -> canonical JSON` map instead of being stored per contribution. Regression coverage: the existing `aggregate-runes.test.ts` suite (23 tests) exercises the spill path end to end; measured on the local 5.6 GB database: 137,433 `rune_ctx` rows in 83 s at 235 MB max RSS (previously >4 GB). Note: `aggregate-items`/`aggregate-starters`/`aggregate-summoners` still use the in-memory `accumulatePlayerWeighted` pattern; they have not hit the limit yet but may need the same treatment if their cardinality grows.

### B-175 — Unreadable settings or pool file was replaced by the next save — FIXED

- Severity / Area: S3 / desktop (`settings.ts` `loadSettings`/`saveSettings`, `pool/pool-store.ts` `loadPool`/`savePool`)
- Steps to reproduce: the settings or pool file is locked when the app starts (antivirus, sync client), then change a setting or save the pool.
- Expected / Actual: expected the intact file to survive; actual defaults (or an empty pool) were written over it, dropping `repoFolder` and `lcuEnabled: false` (which re-enables League client reading).
- Environment: unit tests (macOS, Node 26); reachable since Rust F-01 (B-096) made the shell report read errors.
- Suspected cause: the `catch` branches returned the same result as corrupt content and nothing remembered the failed read.
- Fix (commit/ticket): a failed read returns defaults with `unreadable: true` and new notices `settingsUnreadable` / `poolUnreadable`; while the flag is set, `saveSettings` / `savePool` reject with `settingsUnreadableSaveBlocked` / `poolUnreadableSaveBlocked` without calling `save_app_file`; the next successful read clears it. The rejection surfaces through the existing save-failure messages (B-143, the pool editor). Final-review fix: only the pick screen's own `loadPool()` sets or clears the pool guard (App's sync-status read is `loadPool({ probe: true })`), so a later successful probe can no longer unblock a save of the empty fallback pool; and the shell tags a non-UTF-8 file with `invalid content: ` (`app_files.rs` `INVALID_CONTENT_PREFIX`), which both loaders treat as corrupt content (reset, saves allowed) instead of an unreadable file that would block saves forever. D-155 PROPOSED. Regression tests: `settings-store.test.ts` and `pool/pool-store.test.ts` "unreadable … (B-175)"; `pool-store.test.ts` "a probe read never lifts the guard set by the editor read" and "treats undecodable content as corrupt"; `settings-store.test.ts` "undecodable settings file"; Rust `load_fails_for_non_utf8_content` checks the prefix.

### B-174 — Dead logWarnings option in the Riot client — FIXED

- Severity / Area: S4 / etl (`riot/client.ts`, `riot/client-options.ts`, `commands/rekey.ts`)
- Steps to reproduce: n/a (dead option).
- Expected / Actual: expected every option to have an effect; actual `logWarnings` was assigned in the constructor and never used, so `rekey`'s `{ logWarnings: false }` did nothing.
- Environment: code reading; typecheck.
- Suspected cause: leftover from an earlier logging design.
- Fix (commit/ticket): option, field and the two call-site arguments removed. No behaviour change, so no failing test is possible; the typecheck now rejects the option.

### B-173 — Match-id redaction missed 9-digit ids — FIXED

- Severity / Area: S3 / etl (`riot/types.ts` `redactMatchIds`)
- Steps to reproduce: a Riot error on `/lol/match/v5/matches/OC1_612345678`.
- Expected / Actual: expected the id redacted in the error message, URL and body (D-078 point 9); actual left as is.
- Environment: unit test (macOS, Node 26).
- Suspected cause: quantifier `{10,}` sized for EUW ids.
- Fix (commit/ticket): the quantifier is `{8,}`. Regression test: `riot/client.test.ts` "redacts 9-digit match ids such as OC1_612345678 (B-173)".

### B-172 — classify-items: non-strict flags and unvalidated version — FIXED

- Severity / Area: S4 / etl (`commands/classify-items.ts` `runClassifyItems`)
- Steps to reproduce: `pnpm etl classify-items --chek`, or `pnpm etl classify-items latest`.
- Expected / Actual: expected a usage error; actual `--chek` silently regenerated `item-classes.generated.json`, and `latest` reached Data Dragon as a version.
- Environment: unit tests with fetch stubbed (macOS, Node 26).
- Suspected cause: `args.includes('--check')` and the first non-flag argument, without `parseArgs` or `parseVersion`.
- Fix (commit/ticket): strict `parseArgs` with a `check` boolean, at most one positional, validated by `parseVersion` (`commands/shared.ts`); errors are `UsageError` with the usage line. Regression tests: new `commands/classify-items.test.ts`.

### B-171 — publish: predictable temp dir, lenient --keep, no privacy check before DB upload — FIXED

- Severity / Area: S3 / etl (`commands/publish.ts` `parsePublishArgs`, `runPublish`)
- Steps to reproduce: `pnpm etl publish --db --repo=<public repo>`; or `--keep=8x`.
- Expected / Actual: expected a refusal before any upload to a non-private repo (D-078, D-122), an unpredictable temp path and a usage error for `8x`; actual the backup was written under `draftorb-publish-<Date.now()>` in the shared temp dir, `parseInt` accepted `8x`, and only `check-state-private` (a separate command) checked visibility.
- Environment: unit tests with `gh` mocked (macOS, Node 26).
- Suspected cause: the command predates the privacy check and `pull.ts`'s `mkdtempSync` pattern.
- Fix (commit/ticket): `mkdtempSync(join(tmpdir(), 'draftorb-publish-'))`; `--keep` must match `/^\d+$/` (0 stays valid); with `--db`, `assertPrivate(repo, fetchRepoVisibility(repo))` runs before any work or `gh release create`. Regression tests: new `commands/publish.test.ts` ("rejects a non-numeric --keep such as 8x", "refuses to upload the database to a repository that is not private"). The temp-dir change has no unit test (it would need a filesystem mock).

### B-170 — matches --dry-run printed puuids — FIXED

- Severity / Area: S3 / etl (`commands/matches.ts` `runMatches` dry-run preview)
- Steps to reproduce: `pnpm etl matches euw1 --dry-run`.
- Expected / Actual: expected no puuid in output (D-078 point 9: no player identifiers in logs); actual one puuid per selected player, which would land in a public workflow log if the preview ran there.
- Environment: unit test (macOS, Node 26).
- Suspected cause: the preview line included `player.puuid`.
- Fix (commit/ticket): the preview prints the 1-based index, pool/rank reason, `rank_score` and done/pending only. Regression test: `commands/matches.test.ts` dry-run test asserts no puuid and identifies rows by `rank_score`.

### B-169 — matches counted unreached players as processed — FIXED

- Severity / Area: S4 / etl (`matches.ts` `ingestMatches`)
- Steps to reproduce: `pnpm etl matches euw1 --time-budget <small>` that stops before the last player.
- Expected / Actual: expected the summary to count only players reached; actual `players.length - playersSkipped`, so every unreached player counted as processed.
- Environment: unit test (macOS, Node 26).
- Suspected cause: the count was derived from the selection, not from the results.
- Fix (commit/ticket): `playersProcessed = playerResults.length - playersSkipped` (reached and not skipped; `playerResults` also holds skipped players), used by the log line and the result. Regression test: `matches.test.ts` "stops at the time budget before starting another player" now expects 0 processed.

### B-168 — Stat-shard order differed between the rune and profile exports — FIXED

- Severity / Area: S4 / etl (`export/runes.ts` `parseRunePage`, `profile-export.ts`), shared schema docs
- Steps to reproduce: export the same rune page through `pnpm etl export` and `pnpm etl profile-sync`.
- Expected / Actual: expected one array; actual `[offense, defense, flex]` vs `[defense, flex, offense]`, so pages could not be compared across sources and no consumer could tell which shard is which.
- Environment: unit tests (macOS, Node 26).
- Suspected cause: no documented order.
- Fix (commit/ticket): both exporters write `[offense, flex, defense]` (in-game row order); JSDoc on the three shared schema fields, a `docs/DATA_MODEL.md` note and decision D-154. No engine change. Exported bytes change: re-export and re-run profile-sync. Regression tests: `export/runes.test.ts` "exports stat shards in offense, flex, defense order (B-168)"; `profile-export.test.ts` expectation updated to the new order.

### B-167 — UI text outside the strings module — FIXED

- Severity / Area: S4 / desktop (`components/Nav.tsx`, `screens/PickScreen.tsx`, `screens/SetupScreen.tsx`, `components/RecommendationCard.tsx`)
- Steps to reproduce: open the rank selector on the pick or setup screen.
- Expected / Actual: expected display names from `strings.ts` (CONVENTIONS); actual raw codes ("GRANDMASTER"), a hard-coded `aria-label="Screens"` and a literal "pp".
- Environment: unit tests (macOS, Node 26).
- Suspected cause: text written inline.
- Fix (commit/ticket): `strings.navLabel`, `strings.rankNames` (typed `satisfies Record<Rank, string>`; option values stay enum codes) and `strings.deltaPp(sign, value)`. Rank options now read Iron … Challenger. Regression tests: new `strings.test.ts` (rank names cover `rankSchema.options`, deltaPp format) and `AppShell.test.ts` "labels the nav from the strings module (B-167)".

### B-166 — Reason badges ignored reason.type — FIXED

- Severity / Area: S4 / desktop (`components/RecommendationCard.tsx`, `strings.ts`)
- Steps to reproduce: matchup layers on (D-133); an ally synergy reason with a negative level, or an enemy counter reason with a positive level.
- Expected / Actual: expected wording by reason type; actual "counter vs <ally>" / "synergy vs <enemy>", lane reasons named only `with[0]` (an ally for lane-full), and the warning showed "(MID)".
- Environment: static-render unit tests (macOS, Node 26); scores unaffected.
- Suspected cause: ported unchanged from the frozen web card.
- Fix (commit/ticket): badge noun by `reason.type` (synergy with / matchup vs / lane / comp / blind), tooltip "favourable L<n>" / "unfavourable L<n>" / "neutral", warning role through `roleSchema` + `strings.roleNames`. Class B decision D-153 records the new wording for the owner; SPECS §5 sentence added. `apps/web` untouched. Regression tests: new `components/recommendation-card.test.ts`.

### B-165 — parseTar dropped a 155-byte ustar prefix — FIXED

- Severity / Area: S4 / desktop (`data/aggregates.ts` `parseTar`)
- Steps to reproduce: an archive entry whose ustar prefix fills all 155 bytes (the ETL writer `tar-create.ts` allows it).
- Expected / Actual: expected the full name; actual the prefix was dropped (`indexOf(0)` returned -1) and `verifyArchive` rejected the archive as missing the file.
- Environment: unit test (macOS, Node 26); unreachable with today's short archive paths.
- Suspected cause: the prefix was applied only when a NUL was found, unlike the name field.
- Fix (commit/ticket): a missing NUL means a full-length prefix. Regression test: `data/aggregates.test.ts` "reads an entry whose ustar prefix is exactly 155 bytes (B-165)" (the test `tarEntry` helper now writes the prefix field for names over 100 bytes).

### B-164 — In-flight poll delivered after stop() or after the kill switch flipped — FIXED

- Severity / Area: S4 / desktop (`lcu/lcu-poller.ts`, `live-client/live-client-poller.ts` `pollOnce`, `stop`)
- Steps to reproduce: turn the LCU kill switch off (or unmount the pick screen) while a poll is awaiting (up to the 8 s cap).
- Expected / Actual: expected nothing more merged after the switch-off; actual one more snapshot reached `onState` and could be merged into the draft before the next tick reported `disabled`.
- Environment: unit tests (macOS, Node 26).
- Suspected cause: `isEnabled()` was read only before the poll and `stop()` only cleared the timer.
- Fix (commit/ticket): a generation counter advanced by `stop()` (and by `start()` for the Live Client poller, shared with B-144) is captured before the await; afterwards a stale result is returned without `onState`, and a result arriving after the flag turned off emits `disabled`. `pollOnce` without `start()` still emits. Regression tests: "drops a pending result when the kill switch turns off (B-164)" and "does not deliver a pending result after stop() (B-164)" in both poller test files.

### B-163 — Out-of-range profile syncedAt crashed the app at render — FIXED

- Severity / Area: S4 / desktop (`profile/profile-export.ts` `syncedDate`; called by `describeProfileLoad` and `RecordBadge` during render)
- Steps to reproduce: a profile export with `syncedAt` above 8.64e12 (for example microseconds) while a repo folder is set.
- Expected / Actual: expected a fallback label; actual `toISOString()` threw `RangeError: Invalid time value` and, with no error boundary, the window went blank on every launch.
- Environment: unit test (macOS, Node 26); needs a faulty export.
- Suspected cause: `profileExportSchema.syncedAt` has no upper bound and `syncedDate` was not total.
- Fix (commit/ticket): `syncedDate` returns the new string `profileSyncedUnknown` ("unknown date") when the date is invalid or past year 9999. The shared schema is not tightened (the ETL uses it). Regression test: `profile/profile-export.test.ts` "returns a fallback instead of throwing for an out-of-range syncedAt (B-163)".

### B-162 — Table schemas accepted wins_w > games_w; score could exceed 1 — FIXED

- Severity / Area: S4 / shared schemas (`schemas/tables.ts`, `schemas/reasons.ts`)
- Steps to reproduce: a corrupt export with baseline row `[7,"DIAMOND",70,50,50,50]`.
- Expected / Actual: expected the file to be rejected; actual it validated and, with matchup layers off (the desktop default), the champion ranked first with score 1.14 ("114 %").
- Environment: unit tests (macOS, Node 26); needs a corrupt export (the ETL is the only producer).
- Suspected cause: each weight was validated alone; `recommendationSchema.score` was unbounded.
- Fix (commit/ticket): the baseline, ally-pair, enemy-pair, lane-vs and lane-full tuples refine `wins_w <= games_w + 1e-6`; `recommendationSchema.score` is bounded to [0, 1]. No `n_eff <= games` check (golden rows violate it by design) and no engine clamp (D-133 needs the layers-off score to equal the baseline). The desktop loader parses with these schemas, so a corrupt file is rejected whole. Two plain schema fixtures in `shared/test/index.test.ts` used score 12.5 and now use 0.625. Regression tests: `shared/test/recommend-data.test.ts` "weighted wins never exceed weighted games (B-162)"; `engine/test/recommend-ranking.test.ts` seeded property `0 <= score <= 1` with matchup layers on and off.

### B-161 — Engine thresholds hard-coded in logic; BASELINE_PRIOR_WINRATE unused — FIXED

- Severity / Area: S4 / engine maintainability (`levels.ts`, `config.ts`, `recommend.ts`, `context-chain.ts`, `personalize.ts`, `items/context.ts`, `items/config.ts`)
- Steps to reproduce: n/a (no wrong output); tuning one of two duplicated numbers would desynchronise the level badge and the hard-counter warning.
- Expected / Actual: CONVENTIONS: config numbers live in `config.ts`, no magic numbers in logic; actual literals 1.0/2.5/4.5, three 0.5 priors and 0.34/1.5 in logic.
- Environment: unit tests (macOS, Node 26).
- Suspected cause: numbers added inline over time.
- Fix (commit/ticket): `LEVEL_THRESHOLDS_PP` and `GLOBAL_PRIOR` in `config.ts`; `hardCounterDeltaPp = -LEVEL_THRESHOLDS_PP.l3`; `BASELINE_PRIOR_WINRATE` used by `baselinePrior` and `recommend.ts`; `context-chain.ts` (the single GLOBAL_PRIOR left after B-118) and the personalization neutral prior use `GLOBAL_PRIOR`; `ItemsConfig.fedMinShare` (0.34) and `fedEqualShareMult` (1.5). Every value identical; goldens unchanged; `items/analytic.ts` weights left for later as the finding says. Tests: `config.test.ts` "named thresholds and priors (B-161)"; existing `levels.test.ts` boundaries pass unchanged.

### B-160 — Engine tie-breaks depended on the host locale; purity lint gaps — FIXED

- Severity / Area: S4 / engine (`runes.ts`, `summoners.ts`, `starters.ts`, `profile-setup.ts`), lint (`eslint.config.mjs`)
- Steps to reproduce: run rune/summoner/starter/profile setup ranking with an exact tie on a `th`, `cs` or `sk` locale.
- Expected / Actual: expected the same order on every machine; actual ten "deterministic" tie-breaks followed the runtime's default collation (under `th`, `"1:14"` vs `"11:4"` compare equal).
- Environment: unit and lint-regression tests (macOS, Node 26); no difference for `fr` or `en`.
- Suspected cause: `localeCompare` without a fixed collation; the lint blocks did not restrict it, and the shared block restricted imports only.
- Fix (commit/ticket): new `packages/engine/src/compare.ts` `compareCodeUnits` (UTF-16 code-unit order) at all ten call sites; engine lint rejects `localeCompare` and `toLocale*` calls; the shared block gets the engine's `Date.now` / `Math.random` / argument-less `Date` rules (test files exempt, as in the engine). Exact-tie order can differ from the previous ICU order; goldens are unaffected. Regression tests: `packages/engine/test/compare.test.ts`, `packages/engine/test/lint-regression.test.ts` (localeCompare/toLocaleString), new `packages/shared/test/lint-regression.test.ts` (Math.random, Date.now).

### B-159 — Omitted blendMode selected the legacy blend — FIXED

- Severity / Area: S4 / engine (`personalize.ts` `personalize`)
- Steps to reproduce: call `personalize` with a hand-built config that omits `blendMode`.
- Expected / Actual: expected the D-089 default `'logit'`; actual `config.blendMode === 'logit'` was false, so the rankNorm blend ran.
- Environment: unit test (macOS, Node 26); no current caller affected (only `DEFAULT_PERSONALIZE_CONFIG` is used).
- Suspected cause: the field is optional but was compared without a default, unlike its sibling optionals.
- Fix (commit/ticket): `const blendMode = config.blendMode ?? 'logit'` resolved once and used at both sites. No constant changes. Regression test: `personalize.test.ts` "applies the logit default when blendMode is omitted (B-159)".

### B-158 — Reason level used the raw delta, the display and warning the rounded one — FIXED

- Severity / Area: S4 / engine (`recommend-reasons.ts` `buildReasons`)
- Steps to reproduce: a counter pair with raw delta -4.497 pp and n 500 (matchup layers enabled).
- Expected / Actual: expected one value everywhere; actual shown -4.50 pp, level -2 (L2) and a hard-counter warning (which uses the rounded value).
- Environment: unit test (macOS, Node 26); only reachable with matchup layers enabled.
- Suspected cause: `levelFromConfig` and `mapDeltaPpToLevel` received the unrounded delta.
- Fix (commit/ticket): levels for pair, lane, comp and blind reasons use `roundDeltaPp(deltaPp)`; thresholds and `mapDeltaPpToLevel` unchanged; golden suite passes unedited. Class B decision D-152 and a SPECS §5 clarification. Regression test: `recommend-reasons.test.ts` "computes levels from the displayed (rounded) delta (B-158)".

### B-156 — Rust profile_file/repo_pool tests left temp directories behind — FIXED

- Severity / Area: S4 / desktop Rust tests (`src-tauri/src/profile_file.rs`, `src-tauri/src/repo_pool.rs`)
- Steps to reproduce: `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml`, then list `draftorb-profile-*` / `draftorb-repopool-*` in the temp directory.
- Expected / Actual: expected no leftovers (the `app_files` and `data_cache` tests clean up); actual 11 directories left per run (measured on macOS).
- Environment: macOS, `cargo test`.
- Suspected cause: the tests never removed their directories.
- Fix (commit/ticket): every test removes its directory at the end, as the `app_files` tests do (F-10 temp-dir half; the user-agent half rode with F-05, B-123). Evidence: 0 leftovers after a run, 11 before.

### B-155 — Malformed gameflow-phase body reported as a healthy idle state — FIXED

- Severity / Area: S4 / desktop Rust (`src-tauri/src/lcu.rs` `lcu_champ_select_snapshot`)
- Steps to reproduce: the LCU answers the gameflow-phase GET with invalid JSON or a non-string JSON value.
- Expected / Actual: expected `unavailable`, like the session branch's `bad-session-json`; actual `{"state":"ok","phase":"","session":null}`, shown as "waiting".
- Environment: Rust unit test (macOS); cosmetic and unlikely.
- Suspected cause: `unwrap_or(Value::Null)` then `as_str().unwrap_or_default()`.
- Fix (commit/ticket): new `parse_phase(body) -> Option<String>` accepts only a JSON string; otherwise the command returns `unavailable("bad-phase-json")` (`reason` is a free string: contract unchanged). Class B (approved through the full-scope decision). Regression test: `lcu.rs` `parse_phase_accepts_only_a_json_string`.

### B-154 — Pick-screen orchestration was untestable and duplicated (refactor R4) — FIXED

- Severity / Area: S4 / desktop maintainability (`screens/PickScreen.tsx`, `screens/SetupScreen.tsx`, `components/DraftSlot.tsx`)
- Steps to reproduce: n/a (structure). `PickScreen.tsx` was 747 lines with business logic in the component (CONVENTIONS), the pick-data and catalog loaders were repeated in `SetupScreen` with different semantics, the "new champion clears the role" rule existed twice, and the engine result was copied from an effect into five states (one committed render paired a new reset key with old lists).
- Expected / Actual: expected pure, tested transitions and one loader; actual none of it was reachable without a DOM.
- Environment: unit tests (macOS, Node 26); no DOM test environment for the hook.
- Suspected cause: features accreted in the screen component.
- Fix (commit/ticket): refactor R4 (class B, approved through the full-scope decision): `pick/use-pick-data.ts` `usePickData(role | null, dataReadyNonce)` (role-tagged data, catalog, icon version, `status` loading/noCache/error/ready) used by both screens; `pick/run-recommend.ts` `runRecommend` (pure, wraps the try/catch) used through `useMemo`; `pick/draft-entry.ts` `assignChampion`, `pickPatch`, `rolePatch` used by `applyEntryPick`, `applyEntryRole` and `DraftSlot.handleChampion`. The matchup-config load stays in `PickScreen`, reset to null for every new dataset (D-133). No visual change, no engine/shared/`apps/web` change, LCU merge untouched. Setup now keeps the current role's data on a reload like the pick screen. Tests: `pick/draft-entry.test.ts` transitions, `pick/run-recommend.test.ts`. Work-item id: a bug id, because a backlog id needs an owner-created GitHub issue.

### B-153 — "Use <role>" did nothing for a role disabled by the coverage verdict — FIXED

- Severity / Area: S3 / desktop (`components/LcuStatusBar.tsx`, `screens/PickScreen.tsx`, `components/AppShell.tsx`)
- Steps to reproduce: the coverage verdict (D-126) disables a role, the client assigns it, click "Use <role>".
- Expected / Actual: expected the button only for a selectable role, otherwise an explanation; actual `App.role` silently changed, `activeRole` fell back to the previous role, the hint and button stayed and nothing visible happened.
- Environment: static-render unit test (macOS, Node 26).
- Suspected cause: `LcuStatusBar` never received `enabledRoles`; the button called `setRole` without an eligibility check.
- Fix (commit/ticket): `AppShell` passes `enabledRoles` to `PickScreen` (new optional prop); `PickScreen` computes `roleAvailability(enabledRoles)[detectedRole].enabled` (the `RoleSelector` rule) into the new `LcuStatusBar` prop `roleSelectable` (default true); when false the bar shows "Detected role: <role>" plus `strings.roleNeedsData` and no button. Refines D-146 item 6 without a new decision; one sentence added to the BL-041b paragraph of SPECS. Regression test: `components/lcu-status-bar.test.ts`.

### B-152 — Slot with an id missing from the catalog looked empty and could not be cleared — FIXED

- Severity / Area: S3 / desktop (`components/ChampionPicker.tsx`)
- Steps to reproduce: the cached `champions.json` is older than the live patch (new champion, or the offline stale cache) and the client auto-fills that champion into a slot.
- Expected / Actual: expected "Champion <id>" and a Clear option; actual the "Search champion…" placeholder with an auto badge and no Clear, while the id still fed `draftInput` and the blocked ids.
- Environment: static-render unit test (macOS, Node 26); trigger needs an id absent from the cache.
- Suspected cause: label and Clear option both came from `champions.find(...)`.
- Fix (commit/ticket): `hasValue = value !== null` drives the Clear entry and the option indices; the label falls back to `strings.championFallback(value)` like other consumers; new exported pure `pickerOptions(hasValue, filtered)`. The portrait stays conditional on a catalog entry; `lcu-autofill.ts` unchanged. Regression tests: `components/champion-picker.test.ts` fallback label and `pickerOptions` cases.

### B-151 — ChampionPicker did not keep the highlighted option visible — FIXED

- Severity / Area: S3 / desktop (`components/ChampionPicker.tsx`; used by draft slots, the pool editor and Setup)
- Steps to reproduce: open the picker and press ArrowDown past the visible options, or ArrowUp once to wrap.
- Expected / Actual: expected the highlighted option to stay visible; actual it left the `max-h-60` box (focus stays on the search input, only `aria-activedescendant` moves). Breaks the CONVENTIONS rule "keep champion pickers keyboard accessible".
- Environment: code reading. No automated regression test is possible: the behaviour depends on layout and `scrollIntoView`, `renderToStaticMarkup` renders the picker closed and the repository has no DOM test environment (adding one is a new dependency needing a decision). The "every bug fix adds a regression test" rule cannot be met here.
- Suspected cause: the `DraftEntryBar` scroll effect was never ported to the picker.
- Fix (commit/ticket): `listboxRef` on the listbox and the same `[open, active]` effect calling `scrollIntoView({ block: 'nearest' })`; the search input gets `sticky top-0` so it stays visible while the list scrolls (small visual change for the owner to check). Not verified: ArrowDown past the visible options and ArrowUp wrap in a draft slot, the pool editor and Setup.

### B-150 — No cache on first launch was shown as a red failure — FIXED

- Severity / Area: S3 / desktop (`screens/PickScreen.tsx` load effect and status branch, `screens/SetupScreen.tsx`)
- Steps to reproduce: first launch with no cache; open the pick screen while the launch download runs.
- Expected / Actual: expected a neutral downloading message; actual red "Failed to load data: No aggregate data cached yet …" until the download finished.
- Environment: unit test of the extracted view helper (macOS, Node 26); no DOM test environment.
- Suspected cause: `loadPickData` returning null was stored in `loadError` and rendered through `strings.loadFailed`.
- Fix (commit/ticket): new `pick/pick-load-view.ts` `pickLoadView` (precedence: no eligible role, error, no cache, ready/loading); no cache is `downloading` while `dataReadyNonce === 0` and the neutral `pickNoData` afterwards. `PickScreen` keeps a separate `noCache` state; `SetupScreen` uses the same helper. New string `dataDownloading` ("Downloading champion data…"). Regression test: `pick/pick-load-view.test.ts`.

### B-149 — Duplicate React keys for expert rune pages — FIXED

- Severity / Area: S4 / desktop (`components/SetupRunePages.tsx` page list key)
- Steps to reproduce: "Top players" setup for a champion whose top pages share keystone and trees.
- Expected / Actual: expected unique keys; actual React's duplicate-key warning (and possible card reuse).
- Environment: unit test of the key helper (macOS, Node 26).
- Suspected cause: the engine identifies a page by styles, keystone, `selectedPerkIds` and `statShardIds`; the UI key used only the first three.
- Fix (commit/ticket): new `runePageReactKey(page)` in `setup/format.ts` joins styles, keystone, `perkIds` and `statShardIds` in engine order (unsorted). Showing stat shards on the card stays out of scope. No engine change. Regression test: `setup/format.test.ts` "rune page key separates pages that share keystone and styles".

### B-148 — Holding Backspace on the ban target deleted the ban list — FIXED

- Severity / Area: S3 / desktop (`components/DraftEntryBar.tsx` `handleKeyDown`, `pick/draft-entry.ts`)
- Steps to reproduce: on the ban target type "yas" and hold Backspace.
- Expected / Actual: expected the query to clear and at most one ban per key press; actual every auto-repeat removed a ban (ten in a fraction of a second), and `markLcuBanRemoved` kept client bans removed until New game.
- Environment: logic read; unit test of the extracted predicate (macOS, Node 26).
- Suspected cause: no `event.repeat` guard on the Backspace branch.
- Fix (commit/ticket): new `removesLastBanOnKey(key, repeat, query, activeIndex)` in `pick/draft-entry.ts`, used with `event.repeat`; a repeated Backspace falls through to the digit branch and does nothing. SPECS §BL-022 line now says one ban per key press, auto-repeat ignored. Regression test: `pick/draft-entry.test.ts` "removes the last ban only on a non-repeated Backspace".

### B-147 — Escape in the pool editor's champion picker closed the whole editor — FIXED

- Severity / Area: S3 / desktop (`components/ChampionPicker.tsx` keydown listener, `components/PoolEditor.tsx` `handleCancel`)
- Steps to reproduce: in Edit pool, add champions, open the add-form champion picker, press Escape to dismiss the list.
- Expected / Actual: expected only the list to close; actual the modal `<dialog>` also received its native `cancel` for the same key press, `handleCancel` closed the editor and the next open reset the working copy.
- Environment: code path read; unit test of the extracted handler (macOS, Node 26). WebView2 dialog cancel behaviour not run.
- Suspected cause: the picker's document `keydown` listener never called `preventDefault()`.
- Fix (commit/ticket): exported `closePickerOnEscape(event, close)` cancels Escape and closes the list; the listener (only registered while the list is open) uses it, so Escape with a closed list still closes the editor. No dirty-check added to `PoolEditor`. Regression test: `components/champion-picker.test.ts`.

### B-146 — Two PoolEditor instances lost unsaved edits on a pick-screen branch switch — FIXED

- Severity / Area: S3 / desktop (`screens/PickScreen.tsx`, `components/PickRecommendations.tsx`)
- Steps to reproduce: during "Loading…" or the no-cache message, open Edit pool, import JSON or tick roles, wait for the pick data to load.
- Expected / Actual: expected the open editor to keep the working copy; actual the dialog re-opened from the stored pool and the textarea content was gone, without a message. The dropped-champions notice was duplicated in two states and lost the same way.
- Environment: element-tree unit test (macOS, Node 26); no DOM test environment, so state preservation itself is not exercised.
- Suspected cause: one editor in the status branch of `PickScreen`, another inside `PickRecommendations`; a branch change unmounted one and mounted the other.
- Fix (commit/ticket): `PickScreen` owns the only `PoolEditor` and one `poolDropped` state; new hook-free `PickScreenFrame` renders every branch with the same root `<div>`, a keyed body fragment and the editor at a fixed child index. `PickRecommendations` no longer renders the editor and takes `poolDropped` as a prop. `PoolEditor` unchanged; no visual change. Regression tests: `pick-screen-frame.test.ts` (root type and editor index identical across branches), `pick-recommendations.test.ts` "does not render the pool editor" and "renders the dropped-champions notice from poolDropped".

### B-145 — Rune icon URL used a versioned path that returns 403 — FIXED

- Severity / Area: S3 / desktop (`data/runes.ts` `runeIconUrl`, `components/SetupRunePages.tsx` `RuneIcon`)
- Steps to reproduce: open the setup screen with a rune page.
- Expected / Actual: expected rune icons; actual initial-letter placeholders (the `onError` fallback hid the failure).
- Environment: checked on 2026-11-30 over HTTPS from macOS: `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/perk-images/Styles/Domination/Electrocute/Electrocute.png` and the `7200_Domination.png` tree icon return 403 `application/xml`; the same paths under `cdn/img/` return 200 `image/png`.
- Suspected cause: rune icons are not documented by Riot; the code reused the versioned champion/item form.
- Fix (commit/ticket): `runeIconUrl(icon)` builds `cdn/img/<icon>`; the version parameter and the `iconVersion` prop of `SetupRunePages` are removed (champion and item icons stay versioned; `apps/web` untouched, D-121). Regression tests: `data/runes.test.ts` "builds the unversioned CDN URL" (records the check) and `setup-rune-pages.test.ts` "renders rune icons from the unversioned CDN path (B-145)".

### B-144 — Live Client poller forked two timer chains on restart during a poll — FIXED

- Severity / Area: S4 / desktop (`live-client/live-client-poller.ts` `tick`, `start`, `stop`)
- Steps to reproduce: `start(); stop(); start();` while the first poll is pending.
- Expected / Actual: expected one poll per `intervalMs`; actual two chains (6 polls in 3 s at 1000 ms instead of 3).
- Environment: fake-timer unit test (macOS, Node 26). No screen uses this poller yet (D-147).
- Suspected cause: `tick` only checked `stopped`, which `start()` had cleared again when the first poll resumed.
- Fix (commit/ticket): a generation counter advanced by `start()` and `stop()`; `tick(gen)` ends when its generation is stale. `pollOnce`, the busy result and the backoff are unchanged. Regression test: `live-client-poller.test.ts` "restart during an in-flight poll keeps a single chain (B-144)".

### B-143 — Settings writes lost overlapping changes and hid write failures — FIXED

- Severity / Area: S3 / desktop (`App.tsx` `saveFolder`, `changeLcuEnabled`, `changeTheme`; `settings.ts` `saveRepoFolder`; `SettingsScreen.tsx` `save`)
- Steps to reproduce: click Save for the repo folder, untick the LCU box before `check_repo_folder` returns; or make `save_app_file` reject.
- Expected / Actual: expected both changes stored and a visible message on a failed write; actual the folder write landed last without `lcuEnabled` (also dropped in memory), a failed folder write was an unhandled rejection, and failed LCU/theme writes were swallowed by `.catch(() => {})`.
- Environment: unit tests (macOS, Node 26); no DOM test environment, App/SettingsScreen wiring checked by typecheck, lint and build only.
- Suspected cause: each handler serialized the `settings` captured at render time and replaced state wholesale.
- Fix (commit/ticket): refactor R3: `createSettingsStore` serializes updates on one promise chain starting from the latest stored value; a rejected change keeps the value and the queue continues. `saveRepoFolder` returns `{ settings: current, error: "Could not save the settings: <detail>" }` on a failed write (both paths). `App.tsx` routes the three handlers through the store and shows failures as the app notice (restoring the stored value after the optimistic theme change); `SettingsScreen.save` catches. New string `settingsSaveFailed`. Regression tests: `settings-store.test.ts` "overlapping updates keep both fields", "a rejected write keeps the stored value and the queue usable"; `repo-folder.test.ts` failed-write cases for set and clear.

### B-142 — Personalize output types duplicated the shared schema types — FIXED

- Severity / Area: S4 / engine (`personalize.ts`), shared (`schemas/personalized.ts`)
- Steps to reproduce: change a field on one side only; it compiles and ships unvalidated.
- Expected / Actual: expected one definition (CONVENTIONS: types live in `packages/shared`); actual two packages exported a type named `PersonalizedEntry`.
- Environment: code reading; no wrong output today (fields matched).
- Suspected cause: the engine interfaces predate the shared schema.
- Fix (commit/ticket): the engine re-exports the shared `PersonalizedEntry` and aliases `PersonalizeResult` to the shared `PersonalizedResult` (names kept for the frozen `apps/web`, D-121). Guard tests: `packages/engine/test/personalize.test.ts` parses a sufficient-data, an insufficient-data and a `rankNorm` result with `personalizedResultSchema` (these passed before the change too: the types matched).

### B-141 — pairMainEffectAdjust let the pool change score(c) — FIXED

- Severity / Area: S3 / engine (`recommend.ts` `recommend`, `recommend-pool.ts` `buildCandidateSet`)
- Steps to reproduce: `pairMainEffectAdjust: true`, one known enemy with pair rows, add an off-role champion with a pair row to the pool.
- Expected / Actual: expected identical scores with and without the pool (D-024); actual every candidate's score and `deltaPp` moved.
- Environment: seeded property test (macOS, Node 26). Latent: the flag is PROPOSED and off by default (D-088); only the backtest enables it, without a pool.
- Suspected cause: `pairMainEffects` received `candidateSet.candidates`, which includes pool champions.
- Fix (commit/ticket): `CandidateSet.roleCandidates` holds the roleProb-threshold set before pool ids are added; `recommend` averages main effects over it. D-088 Update names that set. No golden change (flag off in every golden). Regression test: `recommend-pool-contract.test.ts` seeded invariance property now runs with `pairMainEffectAdjust` false and true.

### B-140 — recommendItems: false reason, avoidItems 0 returned everything, wrong docs — FIXED

- Severity / Area: S4 / engine (`items/recommend.ts` `pickReasons`, avoid lists, JSDoc; `items/types.ts`)
- Steps to reproduce: `recommendItems` with `avoidItems: 0`, or read the reasons of an `avoid` entry.
- Expected / Actual: expected an empty avoid list and no positive claim for below-average items; actual `slice(-0)` returned all non-picked items and every data entry said "players who bought X in this context won more often".
- Environment: unit tests (macOS, Node 26). Not reachable from the shipped app.
- Suspected cause: the reason ignored the score; `slice(-0)` equals `slice(0)`.
- Fix (commit/ticket): the reason is emitted only for `score > 0`; a shared `avoidList` returns `[]` when `avoidItems <= 0` (data and analytic paths); JSDoc and `ItemRecommendationResult.picks` now say top `topItems` picks (D-093). Regression tests: `packages/engine/test/items.test.ts` "returns no avoid entries when avoidItems is 0 (data and analytic)" and "never says won more often for avoid entries or negative-score picks".

### B-139 — Merged-level item pickShare was a capped sum of shares — FIXED

- Severity / Area: S3 / engine (`items/recommend.ts` `mergeContexts`, `items/types.ts`)
- Steps to reproduce: three slot contexts differing only in state bucket with item shares 0.40, 0.50 and 0.45; the `profileTime` level merges them.
- Expected / Actual: expected 18/40 = 0.45; actual `min(1, 1.35)` = 1, an invented number (golden rule 8), also used as the sort tie-breaker.
- Environment: unit test (macOS, Node 26). Not reachable from the shipped app.
- Suspected cause: each export `pickShare` is relative to its own context total; the engine added them.
- Fix (commit/ticket): `mergeContexts` recovers each context's total as `gamesW / pickShare` from any row with a positive share and sums them over every merged context; `pickShare` = merged item weight / summed total, omitted when no total is recoverable. No export or schema change. Regression test: `packages/engine/test/items.test.ts` "merged-level pickShare is a weighted share".

### B-138 — Item recommender slot index was off by one against the ETL slot_idx — FIXED

- Severity / Area: S3 / engine (`items/context.ts` `deriveItemContext`, `items/recommend.ts`)
- Steps to reproduce: `recommendItems` with no completed item at 10:00, or with one completed item.
- Expected / Actual: expected first-item statistics, then second-item statistics; actual starter candidates at 10:00 and first-item statistics for the second purchase.
- Environment: unit tests (macOS, Node 26). Not reachable from the shipped app (only `scripts/items-smoke.ts` and tests call `recommendItems`).
- Suspected cause: the ETL stores a completed purchase at the number of completed items owned after it; the engine queried with the number owned before the next purchase, and had no starter-window rule.
- Fix (commit/ticket): `slotIdx` is 0 only with no completed item inside `starterWindowSeconds`, otherwise owned + 1; `recommendItems` returns no picks at `ITEM_QUEST_SLOT_IDX` or more (full inventory). Doc comments fixed; D-093 PROPOSED clarification. Regression tests: `packages/engine/test/items.test.ts` "indexes the next purchase like the ETL slot_idx (B-138)", "returns no picks when six completed items are owned", data-layer fixtures moved to slot 2.

### B-137 — sample-report threw RangeError on large role files — FIXED

- Severity / Area: S4 / etl (`export/sample-report.ts` `buildSampleReport`)
- Steps to reproduce: run `pnpm etl sample-report` on an export where one role file has about 125,000 rows or more.
- Expected / Actual: expected a report; actual `RangeError: Maximum call stack size exceeded`.
- Environment: reproduced by a unit test with 200,000 rows (macOS, Node 26); current exported files are below the limit.
- Suspected cause: `pooled.push(...nEffs)` passes one argument per row.
- Fix (commit/ticket): append with a loop. Regression test: `export/sample-report.test.ts` "handles files with more rows than the spread-argument limit (B-137)".

### B-136 — Static catalogs and export could target different patches — FIXED

- Severity / Area: S3 / etl (`ddragon.ts` `importStaticData`, `.github/workflows/etl.yml`)
- Steps to reproduce: Data Dragon lists patch X+1 while the newest stored match is on X; the scheduled run imports catalogs into `data/public/X+1/`, exports `X` without catalogs and `validate-export` throws on the missing `champions.json`.
- Expected / Actual: expected catalogs for the exported patch; actual nothing is published until X+1 matches arrive (the previous exports release stays, so the app shows stale data).
- Environment: code path read and unit-tested (macOS, Node 26); Data Dragon timing not observed.
- Suspected cause: `static` only accepted a full version, and the export hint passed a `major.minor` label that was then used as a CDN version.
- Fix (commit/ticket): script half: `importStaticData` resolves a `major.minor` label to the newest matching `versions.json` entry (shared `resolvePatchVersions`, moved from `item-catalog.ts` to `patches.ts`) and throws `No Data Dragon version matches patch <label>` otherwise. Regression tests: `ddragon.test.ts` "resolves a major.minor label to the newest matching Data Dragon version (B-136)" and the unknown-label case. Workflow half: `etl.yml` gains a non-fatal step before `Rebuild aggregates and export` that reads the database's latest patch label (same query as `latestPatch`) and runs `pnpm etl static <label>` when `data/public/<label>/champions.json` is missing. Not run: no CI in this run.

### B-135 — patch-meta.json was not validated against its shared schema — FIXED

- Severity / Area: S3 / etl (`aggregate-meta.ts` `readAggregateSnapshot`, `export/index.ts`)
- Steps to reproduce: store `{"currentPatchIndex":5}` under `ingest_state` key `aggregate:snapshot`, then `pnpm etl export`.
- Expected / Actual: expected the file to be omitted with a warning; actual a `patch-meta.json` with `aggregatedAt: ""` was written, `validate-export` accepted it and the desktop fail-closed gate (`patchMetaSchema`) rejects it, failing the whole data load.
- Environment: reproduced by a unit test (macOS, Node 26).
- Suspected cause: `AggregateSnapshotMeta` was a hand-written copy of `PatchMeta` and the reader filled missing fields with defaults.
- Fix (commit/ticket): `AggregateSnapshotMeta` is now an alias of the shared `PatchMeta`; new `readAggregateSnapshotState` parses with `patchMetaSchema` and returns absent / invalid / ok; export omits `patch-meta.json` and warns when the stored row is invalid; `recordAggregateSnapshot` parses before writing. Regression tests: `export/region-and-config.test.ts` "omits patch-meta.json and warns when the stored snapshot is invalid (B-135)" and the valid round-trip case.

### B-134 — Export did not compare the target patch with the aggregate snapshot — FIXED

- Severity / Area: S4 / etl (`export/index.ts` `exportJson`, `aggregate-meta.ts`)
- Steps to reproduce: `pnpm etl aggregate 16.21`, then `pnpm etl export` while the latest stored patch is 16.22.
- Expected / Actual: expected a warning; actual data computed as of 16.21 was published under `16.22/` (`manifest.patch`, `latest.json`) silently; only `patch-meta.json` showed the mismatch.
- Environment: reproduced by a unit test (macOS, Node 26).
- Suspected cause: the recorded snapshot was read only to write `patch-meta.json`.
- Fix (commit/ticket): the snapshot is read once before the existing guard; when its patch differs from the export target, `export` warns `aggregates were computed for patch <a> but are exported as <b>; run pnpm etl aggregate for the target patch first`. It stays a warning (refusing to move `latest.json` would change the D-051 pointer rule). An absent snapshot stays silent. Regression test: `export/region-and-config.test.ts` "warns when the aggregate snapshot patch differs from the exported patch (B-134)" (with the matching-snapshot negative case).

### B-133 — `champion_games` went stale after a prune — FIXED

- Severity / Area: S3 / etl (`prune.ts` `pruneMatches`; expert gates in the rune, summoner, starter and item aggregators)
- Steps to reproduce: a player with 3 stored games on one champion across two patches; prune the older patch.
- Expected / Actual: expected `champion_games = 2` on the surviving rows; actual 3 until the next game on that champion is enriched, so expert status depended on ingestion history and two databases with identical rows could aggregate differently.
- Environment: reproduced by a unit test (macOS, Node 26).
- Suspected cause: denormalised count refreshed only at enrichment.
- Fix (commit/ticket): inside the prune transaction, the puuids of pruned matches are collected and, after the deletes, `champion_games` is recounted for their rows with the same definition as `countChampionGames`; `--dry-run` writes nothing. Aggregators unchanged. Regression test: `prune.test.ts` "recounts champion_games for players who lost games to the prune (B-133)" (includes the dry-run check). Owner follow-up: the next `prune` plus re-aggregation picks up corrected counts.

### B-132 — Purchase-time enemy threat ignored assists — FIXED

- Severity / Area: S3 / etl (`aggregate-items.ts` `killsStmt`, `KillEventRow`, `enemyProfileAt`; D-084)
- Steps to reproduce: an enemy with 0 kills and many assists before a purchase.
- Expected / Actual: expected the engine threat formula `(kills + 0.5 * assists) / (deaths + 1)` to see the assists; actual assists were always 0 offline, so `threatShare` and the `AD|AP|mixed` `profile_key` of aggregated rows were skewed toward killers, unlike the live path.
- Environment: reproduced by a unit test (macOS, Node 26).
- Suspected cause: the query did not select `assist_mask`.
- Fix (commit/ticket): `assist_mask` is selected and expanded per participant (bit `pid - 1`). D-084 Update line. The seed helper takes an optional `assistMask`. Regression test: `aggregate-items.test.ts` "counts assists from assist_mask in the purchase-time profile". Owner follow-up: re-run `pnpm etl aggregate` and `export` (no refetch).

### B-131 — `item_state_scale` counted every purchase event — FIXED

- Severity / Area: S3 / etl (`aggregate-items.ts` pass 1; engine `config.ts` `minStateMatches` doc; D-085)
- Steps to reproduce: one stored match with 40 purchases in the `0-5` bucket; run `pnpm etl aggregate`.
- Expected / Actual: expected no scale row (one match); actual a row built from 40 correlated samples, used for z-scores and published in `state-scale.json`. The header claimed one sample per team per match; the de-duplication variables were declared and voided. All values were held in arrays.
- Environment: reproduced by unit tests (macOS, Node 26).
- Suspected cause: unfinished de-duplication.
- Fix (commit/ticket): pass 1 reads purchases ordered by match, keeps the first per (match, team, time bucket), accumulates running sums (no arrays), and compares the distinct-match count with `minStateMatches`; `sample_count` stores that count. Value 30 unchanged. Header, `minStateMatches` JSDoc, DATA_MODEL and a PROPOSED clarification under D-085 updated. Regression tests in `aggregate-items.test.ts`: "does not build a state scale from one match" and "builds the scale from one sample per team per match" (hand-computed sd). Owner follow-up: re-run `pnpm etl aggregate` and `export` (after the TS-14 refetch).

### B-130 — `--refresh` with a time budget always started from the same players — FIXED

- Severity / Area: S3 / etl (`matches-select.ts` `selectPlayers`, `matches.ts` budget checks; D-151)
- Steps to reproduce: the scheduled `matches euw1 --refresh --time-budget 240` when one refresh pass does not fit the budget.
- Expected / Actual: expected every completed player to be refreshed over successive runs; actual the fixed pool/rank order made the same bottom of the list starve, with no log signal beyond "Time budget reached".
- Environment: ordering reproduced by a unit test (macOS, Node 26); starvation depends on real run times (LIKELY).
- Suspected cause: deterministic order not designed for budgeted runs.
- Fix (commit/ticket): in refresh mode completed players are ordered by cursor `updatedAt` ascending before the pool and rank keys (new D-151, class B approval); non-refresh order unchanged; budget stops log the number of selected players not reached; module header updated. Regression test: `matches-select.test.ts` "refresh mode orders done players by oldest cursor first (B-130)" (asserts the old order without `refresh`); existing ordering tests unchanged.

### B-129 — Stored JSON consumed through `as` casts instead of zod — FIXED

- Severity / Area: S3 / etl (`commands/derive-roles.ts`, `matches-store.ts` `readCursor`, `profile-sync.ts` `readCursor`, `state-release.ts` `listStateReleases`)
- Steps to reproduce: a bootstrap catalog `{"1":null}` for `derive-roles`; an ingest cursor with `"stored":"3"`; a releases API error object for `pull`/`publish`.
- Expected / Actual: expected a clear error or a clean restart of that player; actual a raw `TypeError`, string concatenation in progress counters (`ctx.base.stored + run.stored`), or an error object treated as a list.
- Environment: reproduced by unit tests (macOS, Node 26).
- Suspected cause: casts instead of the repository's zod rule ("never trust stored data").
- Fix (commit/ticket): `derive-roles` validates the bootstrap catalog with `championsMapSchema` and throws a `CliError` naming the file before invalidating the manifest or writing; ETL-internal `playerCursorSchema` and `profileCursorSchema` (legacy cursors without counters still accepted, defaults 0; a wrong-typed field rejects the cursor, so the player/profile restarts); new `parseStateReleases` validates the releases response and throws a `CliError` on mismatch. No migration, no new dependency. Regression tests: `derive-roles.test.ts` "rejects an invalid bootstrap catalog without rewriting champions.json (B-129)", `matches-store.test.ts` "readCursor returns null for non-numeric counters" / "readCursor accepts a legacy cursor without counters", `pull.test.ts` `parseStateReleases` cases.

### B-128 — `profile-sync` rewrote exports on failure — FIXED

- Severity / Area: S3 / etl (`profile-sync.ts` `syncProfile`/`syncProfiles`, `profile-export.ts` `writeProfileExports`; D-070)
- Steps to reproduce: (1) a profile whose sync fails mid-run; (2) a first sync that fails; (3) a sync limited by `maxGames` resumed over three runs.
- Expected / Actual: expected the previous export kept, no export before a completed sync, and `last_game_creation` = newest game; actual (1) `writeProfileExports` regenerated every profile's file from the database, (2) the first insert stamped `synced_at = now()` so a failed first sync exported `gameCount: 0` as fresh, (3) `maxCreatedSeen` lived only in memory, so the last (oldest) chunk set the cursor.
- Environment: reproduced by unit tests (macOS, Node 26).
- Suspected cause: the export ran for all profiles; first-insert timestamp; in-memory maximum.
- Fix (commit/ticket): `writeProfileExports` takes `skipIds` (failed this run) and also skips profiles with `synced_at = 0`; both keep their existing file and stay in `index.json`; the first insert stores `synced_at = 0` (no migration; the success path stamps it); `ProfileCursor.maxCreatedSeen` is persisted with every cursor write and seeds the next run. Restores D-070 and the existing comments. Regression tests: `profile-sync.test.ts` (the failing-sync test now runs a day later and checks the bytes, "a failed first sync writes no profile file (B-128)", "a sync resumed over three runs ends with lastGameCreation of the newest game (B-128)") and `profile-export.test.ts` "skipIds keeps the existing file and its index entry (B-128)".

### B-127 — `profile-sync` had no skip path for a permanently failing match — FIXED

- Severity / Area: S3 / etl (`profile-sync.ts` `syncProfile`)
- Steps to reproduce: a listed match id whose detail returns 404 (or fails the schema) during `pnpm etl profile-sync`.
- Expected / Actual: expected the id counted invalid and the sync to continue; actual the unguarded `getMatch` threw out of `syncProfile`, the cursor stayed before the id, and every later run resumed at it without relisting, so `synced_at` and the exported "my data" stopped advancing (the scheduled run only warns).
- Environment: reproduced by unit tests (macOS, Node 26).
- Suspected cause: no permanent-error branch (as `ingestMatches` has).
- Fix (commit/ticket): the detail fetch is guarded; `isPermanentMatchError` (R1) counts the id as `invalid` and advances the cursor (persisted by the existing cursor writes; not counted in `fetched`, `maxCreatedSeen` untouched); any other error, auth included, still fails the sync. Regression test: `profile-sync.test.ts` "skips a match whose detail returns 404 and keeps syncing (B-127)" (a second run lists and stores a newer id); the existing `failOn` tests still fail the profile.

### B-126 — Backfills classified unknown errors as permanent; `backfill-summoners` aborted on the same match forever — FIXED

- Severity / Area: S3 / etl (`challenges-backfill.ts`, `profile-starters-backfill.ts`, `summoners-backfill.ts`; R1 predicate from B-100)
- Steps to reproduce: a backfill run where one match fails with an error that is neither auth nor transient (a bug, `TypeError: terminated`), or a 404 match in `backfill-summoners`.
- Expected / Actual: expected only proven-permanent failures to be stamped and the rest to abort the run; actual two backfills wrote permanent "checked, nothing to record" markers for unknown errors, while `backfill-summoners` rethrew the 404 and, the match staying first in its pending order, aborted every later run at it.
- Environment: reproduced by unit tests (macOS, Node 26).
- Suspected cause: no shared permanent classification (TS-05 added `isPermanentMatchError`).
- Fix (commit/ticket): the two marking backfills mark only under `isPermanentMatchError` (400/404, schema) and rethrow anything else; `backfill-summoners` counts a permanent failure as skipped and continues (no placeholder spell ids), and throws `RiotSchemaError` for a schema mismatch. The "participant not found" branch is unchanged but now hints at running `profile-sync` first. Regression tests: `profile-starters-backfill.test.ts` (the permanent case now uses a 404; new "leaves the row NULL and rejects on an unknown error"), `challenges.test.ts` "does not mark rows on an unknown error", new `summoners-backfill.test.ts`.

### B-124 — Two atomic-write implementations with different temp-file naming — FIXED

- Severity / Area: S4 / desktop (`apps/desktop/src-tauri/src/app_files.rs` `write_atomic`, `data_cache.rs` `write`; review finding F-06 with refactor R2, F-07 cache comment)
- Steps to reproduce: make the rename fail (a directory at the target name) when writing `pool.json`, `pool.config.json` or a cache file.
- Expected / Actual: expected no temp file left behind and one naming scheme; actual `<name>.tmp` (or `<stem>.tmp` in the cache) stayed on disk (for `repo_pool::write` an untracked `pool.config.json.tmp` in the user's git clone), and `data_cache::write` used `with_extension("tmp")`, contrary to its doc comment.
- Environment: reproduced by unit tests on macOS 26 arm64 (rustc 1.100.0).
- Suspected cause: duplicated helper.
- Fix (commit/ticket): `app_files::write_atomic` is the single helper and removes its temp file when the write or the rename fails; `data_cache::write` resolves and validates the name, creates the parent and delegates to it (temp name `<file name>.tmp`). `resolve`, its errors, `save_to` creating the config dir and `repo_pool::write` never creating folders are unchanged. Doc comments of `data_cache::read` (it returns `Err` for a directory or non-UTF-8, `None` only when missing; F-07), `data_cache::write` and `prune` (consistency now rests on the B-112 pointer order) corrected. Regression tests: `write_atomic_removes_the_tmp_file_when_the_rename_fails` (app_files), `write_leaves_no_tmp_file` and `write_leaves_no_tmp_file_when_the_rename_fails` (data_cache); existing tests unchanged.

### B-123 — Loopback-only HTTP clients honored proxies and followed redirects — FIXED

- Severity / Area: S3 / desktop (`apps/desktop/src-tauri/src/lcu.rs` and `live_client.rs` `http_client`; review findings F-05, F-09 and the user-agent part of F-10)
- Steps to reproduce: set `HTTP_PROXY`/`ALL_PROXY` without a loopback `NO_PROXY`, or have the local port answer `302` to another host.
- Expected / Actual: expected requests to stay on 127.0.0.1 (D-144 item 2 justifies disabling certificate checks by that); actual both `reqwest` clients used the system proxy (LCU/LCD reading then failed with `request-failed`) and followed up to 10 redirects.
- Environment: redirect behaviour reproduced by unit tests on macOS 26 arm64 (rustc 1.100.0). No proxy test (process-wide env and a global client would make it order-dependent).
- Suspected cause: builder defaults.
- Fix (commit/ticket): both builders add `.no_proxy()` and `.redirect(reqwest::redirect::Policy::none())`; the LCU comment now describes what is enforced; the user agent is `concat!("DraftOrb/", env!("CARGO_PKG_VERSION"))` (F-10). Builders stay separate; no endpoint or timeout change; `Cargo.toml`/`Cargo.lock` unchanged. D-144 Update line. Regression tests: `lcu_get_does_not_follow_redirects`, `fetch_game_snapshot_does_not_follow_redirects`; F-09 tests `lcu_get_sends_basic_auth_for_the_riot_user`, `lcu_get_maps_a_non_success_status_to_an_error`, `fetch_game_snapshot_rejects_bad_playerlist_json` (the test helpers now send raw responses).

### B-122 — Lockfile discovery blocked inside an async command and held the cache mutex across a process spawn — FIXED

- Severity / Area: S3 / desktop (`apps/desktop/src-tauri/src/lcu.rs` `find_lockfile`, `LockfileCache`, `lcu_champ_select_snapshot`; review findings F-04 with refactor R1, F-07 comments)
- Steps to reproduce: League client closed, pick screen open; the async command calls `find_lockfile`, which spawns PowerShell while holding a `std::sync::Mutex`, then reads the file with blocking I/O. A second poll after the 8 s TypeScript timeout blocks another worker on the mutex.
- Expected / Actual: expected discovery off the async workers and no lock held across a blocking spawn; actual a worker stalled for the whole PowerShell start-up and any concurrent call parked another worker; the logic was welded to a global and untestable.
- Environment: code path; the new unit tests run on macOS 26 arm64 (rustc 1.100.0).
- Suspected cause: one function mixed cache rules, throttle and a blocking spawn under the lock.
- Fix (commit/ticket): `LockfileCache::plan` (Found / Throttled / Probe; stamps `last_probe` before the lock is released) and `record_probe`; `find_lockfile` binds the plan, unlocks, probes, then locks again to record; the command runs discovery and the file read through `tauri::async_runtime::spawn_blocking` (new reason `lockfile-task-failed` for a join error; existing reasons byte-identical). The cached path is no longer cleared when the file disappears, so a client restart is seen on the next poll without a new probe. Resolution order, the 30 s throttle, the kill-switch-first order, poison tolerance and the payloads are unchanged. Doc comments of `find_lockfile` and `static_lockfile_candidates` corrected (F-07). Regression tests: `plan_probes_once_then_throttles`, `plan_prefers_a_static_candidate_and_caches_it`, `record_probe_ignores_missing_files_and_caches_existing_ones`, `plan_finds_the_remembered_path_again_after_it_reappears`; `find_lockfile_prefers_the_env_override_and_caches_it` unchanged.

### B-121 — `publish` pruning could delete every DB backup; exports-only releases broke the scheduled restore — FIXED

- Severity / Area: S2 / etl + CI (`commands/publish.ts` `runPublish`, `state-release.ts`; `.github/workflows/etl.yml` "Fetch database state"; D-091)
- Steps to reproduce: run `pnpm etl publish` (exports only, default `--keep 8`) eight times, or once while the scheduled ETL is active.
- Expected / Actual: expected the newest database backup to survive and the scheduled run to restore it; actual pruning kept the newest 8 tags by plain string order whatever their assets (the last DB release could be deleted, tags were left behind), and `etl.yml` restores from the newest `state-*` tag whatever its assets, so the next run stopped at "Could not download DraftOrb.sqlite.gz".
- Environment: code path; the TypeScript half is reproduced by unit tests (macOS, Node 26). LIKELY for the workflow half (depends on `gh release download --pattern` failing when no asset matches).
- Fix, TypeScript half (commit `fix(etl): never prune the newest database backup when publishing state`): new pure `selectStateReleasesToPrune` (chronological `compareStateTags`, keeps the newest `keep` tags plus the newest release carrying `DraftOrb.sqlite.gz`; `keep <= 0` disables pruning); `runPublish` uses it and deletes with `--cleanup-tag`. D-091 Update; SETUP.md line. Regression tests in `pull.test.ts`: "prune selection keeps the newest release carrying the DB asset", "prune selection orders mixed-width tags chronologically", "ignores non-state tags and prunes nothing with keep 0".
- Fix, workflow half (commit `chore(ci): restore the ETL database from the newest release that has it`; approved by the owner on 2026-11-30): the "Fetch database state" step of `etl.yml` lists releases through `gh api repos/$STATE_REPO/releases?per_page=100` and picks, with the same normalized sort key, the newest `state-*` tag whose assets include `$DB_FILE`. Upload and prune steps unchanged. Not run: no CI in the 2026-11-30 batch; checked with Prettier, a YAML parser and a local bash run of the extracted snippet with a stubbed `gh`. Owner follow-up: one manual `workflow_dispatch` run.

### B-120 — `team_gold_diff` and lane snapshots used `currentGold` (unspent gold) — FIXED

- Severity / Area: S2 / etl (`timeline-events.ts` `frameGoldTimeline`, `timeline-snapshots.ts` `extractLaneSnapshots`, `riot/schemas.ts`; D-085)
- Steps to reproduce: a timeline frame where one team has just shopped (`currentGold` near 0, `totalGold` high).
- Expected / Actual: expected the gold lead from gold earned; actual the difference of unspent gold, so a team that had just shopped read as behind. This feeds `item_state_scale.gold_sd`, `state-scale.json` and every `item_build` state bucket. `lane_snapshots.position` was always NULL (the payload holds `{ x, y }`) and `cs` omitted jungle monsters.
- Environment: reproduced by unit tests (macOS, Node 26); field meanings from Riot's public sample timeline (LIKELY, not from a payload fetched by this project).
- Suspected cause: field choice at implementation.
- Fix (commit/ticket): the frame schema declares `totalGold`; team gold uses `totalGold ?? currentGold`; snapshots store `gold` from `totalGold` (fallback `currentGold`), `cs` = `minionsKilled + jungleMinionsKilled` when both exist, `position` = `"x,y"` for a coordinate object. No migration (the column is TEXT). D-085 Update (ACCEPTED, owner 2026-11-30); DATA_MODEL updated. Regression tests: `timeline.test.ts` "uses totalGold for team_gold_diff (B-120)" and "falls back to currentGold when totalGold is absent", `timeline-snapshots.test.ts` "reads total gold, total cs and the coordinate position of real frames (B-120)". Owner follow-up: reset the `item-events` and `lane-snapshots` extractor runs, refetch timelines (batched with B-103), then `pnpm etl aggregate` and `export`; expect changed `state-scale.json` values.

### B-104 — Undone purchases still counted, and a re-buy counted one game twice — FIXED

- Severity / Area: S2 / etl (`aggregate-items.ts` replay in `processMatch`; review finding TS-12)
- Steps to reproduce: (undo) events purchase 9002 at 30 s, `undo` (beforeId 9002) at 31 s, purchase 9001 at 40 s; (re-buy) purchase, sell and re-buy 9001 in one time bucket; run `pnpm etl aggregate`.
- Expected / Actual: expected only 9001 at slot 1 and one game counted once; actual the undone 9002 kept a slot-1 row (misclicks inflated pick shares and win-rate samples), and the re-buy gave `gamesW = 2w`, `gamesW2 = 2w²` (`n_eff = 2` from one game).
- Environment: code path; reproduced by unit tests (macOS, Node 26).
- Suspected cause: rows were accumulated at each purchase and never retracted; per-purchase counting (D-145 items 2 and 3).
- Fix, undo half (commit `fix(etl): retract item-build rows of undone purchases`): rows are buffered per participant during the replay; an undo with a `before_id` retracts the latest purchase of that item (an undone path item can be counted again). Regression tests: "does not count a purchase that was undone", guard "counts a re-bought jungle path item after its purchase was undone".
- Fix, re-buy half (commit `fix(etl): count a re-bought item once per game in item builds`; approved by the owner on 2026-11-30, new D-149 amends D-145 items 2 and 3): each row key is accumulated at most once per participant per game; SUPPORT control wards in the quest slot keep per-purchase counting. Regression tests: the extended "nets undo/sold/destroyed and ignores non-item classes" (re-buy weight equals a single purchase) and the guard "counts every SUPPORT control-ward purchase in the quest slot (D-149 exemption)". `docs/DATA_MODEL.md` and the file header updated. Owner follow-up: re-run `pnpm etl aggregate` and `export`.

### B-119 — `CONTROL_WARD_ITEM_IDS` held the trinket (3340), not Control Ward (2055) — FIXED

- Severity / Area: S2 / etl (`item-classes.ts` `CONTROL_WARD_ITEM_IDS`, `aggregate-items.ts` quest-slot branch; D-145 item 3)
- Steps to reproduce: aggregate a SUPPORT game with a Control Ward purchase (2055) and the game-start trinket (3340).
- Expected / Actual: expected one slot-7 row for 2055; actual one slot-7 row for 3340 (the trinket) and nothing for 2055, so every published SUPPORT quest-slot context described trinket pickups.
- Environment: reproduced by unit tests (macOS, Node 26); item identities from Data Dragon and Riot's Live Client Data sample.
- Suspected cause: the BL-043a audit labelled 3340 "Control Ward".
- Fix (commit/ticket): `CONTROL_WARD_ITEM_IDS = {2055}`; doc comment, SPECS §8.2, DATA_MODEL and a dated correction note in `docs/reports/role-quest-data-audit.md` updated; new D-148 amends D-145 item 3 (ACCEPTED, owner 2026-11-30). `participant_starters` untouched. Regression tests in `aggregate-items.test.ts`: "routes SUPPORT control-ward purchases to the quest slot only for SUPPORT" now uses 2055, and "does not treat the Stealth Ward trinket (3340) as a control ward". Owner follow-up: re-run `pnpm etl aggregate` and `export`; measure SUPPORT purchases of 2055 on the real database.

### B-118 — Evidence judged only at the narrowest sighting — FIXED

- Severity / Area: S2 / engine (`runes.ts`, `summoners.ts`, `starters.ts`, new `context-chain.ts`; D-059 item 4; refactor R2)
- Steps to reproduce: a narrow context with picks A, B, C at nEff 12 (5 players) and a broader context with the same picks at nEff 300 (60 players) plus a weaker D (nEff 200); call any of the three recommenders.
- Expected / Actual: expected A, B, C reported from the broader context as sufficient; actual each pick was scored and reported at its first (narrowest) sighting, so A, B, C were thin and, with the evidence-first ordering (B-086/B-114), the rare D ranked first and the standard picks showed no percentage.
- Environment: reproduced by the engine tests (macOS, Node 26).
- Suspected cause: the export keeps rows with n_eff >= 10 while the gate needs 25; first sighting won regardless of evidence.
- Part 1 (commit `refactor(engine): share the context-chain scoring of runes, spells and starters`): `scoreContextChain` replaces the three copies of the scoring chain; behaviour unchanged.
- Part 2 (commit `fix(engine): score each pick where it first passes the evidence gate`): `scoreContextChain` keeps the first sighting unless it is thin and a broader context passes `meetsEvidenceGate`; every reported field comes from that one context; first-sighting order is kept; rows without `players` never pass, so legacy exports behave as before. Each recommender keeps its comparator (starters still order by level before score, B-087) and the rune adaptation hint. D-059 item 4 amended (Update, ACCEPTED owner 2026-11-30); SPECS §8.1, §8.3, §18.5, the shared schema comments and the three file comments updated. No schema shape, export, migration or parameter change; goldens unchanged. Regression tests: "a pick that passes the evidence gate in a broader matched context is not returned as lowData (B-118)" and "a pick thin in every matched context keeps its most specific sighting (B-118)" in `runes.test.ts`, `summoners.test.ts` and `starters.test.ts`; the B-114 `setup.test.ts` case now asserts the broader `source`; `context-chain.test.ts` covers order, estimates and the rule.

### B-117 — LCU auto-fill never reset between champ-select sessions — FIXED

- Severity / Area: S2 / desktop (`apps/desktop/ui/src/lcu/lcu-autofill.ts`, `screens/PickScreen.tsx` poller; D-146, SPECS §9)
- Steps to reproduce: lobby A fills nine picks and ten bans; a dodge or the end of the game leads to lobby B, whose first snapshots carry no picks.
- Expected / Actual: expected lobby B to start from an empty client-filled draft; actual absence never erased, the ban list stayed at the cap so B's bans were never appended, recommendations were scored against A's picks and A's own pick was prefilled on the setup screen, while the status line said "reading champion select".
- Environment: code path; the pure functions are unit-tested (macOS, Node 26). Not verified against a real client.
- Suspected cause: no session identity in the snapshot; the poll-state transition was unused.
- Fix (commit/ticket): new pure `startLcuSession` (drops auto champions, auto roles and auto bans, clears the auto memory, keeps manual edits and `confirmed`) and `trackLcuSession` (a snapshot after at least one `idle`/`disabled` poll starts a session; `error`/`unavailable` ticks and the first snapshot do not). The `PickScreen` poller resets at a session start, merges the snapshot on the result and commits once; it never clears on `idle` (the setup screen still needs the draft). Requires B-116 (done first). D-146 Update (ACCEPTED, owner 2026-11-30) plus a PROPOSED open point (a confirmed draft stays frozen across sessions); SPECS §9 updated. Regression tests in `lcu-autofill.test.ts`: "startLcuSession clears client-owned values and keeps manual edits", "a second lobby does not inherit the first", "a reset on the empty state changes nothing", "starts a session on a snapshot after idle or disabled only". Owner to verify with a real client: two champ selects in a row (dodge or two games).

### B-116 — Manual bans were badged "auto" when the client also reported them — FIXED

- Severity / Area: S4 / desktop (`apps/desktop/ui/src/lcu/lcu-autofill.ts` `applyLcuSnapshot`; D-146 item 4)
- Steps to reproduce: ban 777 by hand, then receive a client snapshot with bans `[777, 360]`.
- Expected / Actual: expected `autoBans = [360]` (D-146: a ban the user adds manually stays manual even when the client also reports it); actual `autoBans = [777, 360]`, so the manual ban showed the "auto" badge, ids blocked by the cap were listed as auto, and `hasLcuAutoFields` could be true with no visible auto field. With the session reset of TS-22 such a ban would have been removed at the next champ select.
- Environment: reproduced by unit tests (macOS, Node 26).
- Suspected cause: `autoBans` was set to every client ban not removed by the user.
- Fix (commit/ticket): `autoBans` is derived from ownership: an id already listed stays auto only if it was auto before, an id appended in this call is auto, an id blocked by the cap is not. Restores documented D-146 behaviour (no decision change). Done before TS-22, as that finding requires. Regression tests in `lcu-autofill.test.ts`: "a manual ban the client also reports stays manual (B-116)", the extended "respects the 10-ban cap", and the guard "keeps an auto ban auto on the next snapshot".

### B-115 — LCU session schema did not match the real champ-select payload — FIXED

- Severity / Area: S2 / desktop (`apps/desktop/ui/src/lcu/lcu-types.ts`, `lcu-map.ts`; D-144 item 6)
- Steps to reproduce: feed `mapLcuSessionJson` a session shaped like public captures of `GET /lol-champ-select/v1/session`: `actions` as an array of action groups, enemies under `theirTeam`, `assignedPosition` such as `"utility"` or `"top"`.
- Expected / Actual: expected a snapshot; actual the flat `actions` schema rejected nested groups (every poll -> `lcu-session-invalid`), `theirTeam` was stripped (no enemy ever filled) and lower-case positions mapped to no role.
- Environment: reproduced with hand-built fixtures (macOS, Node 26). Not verified against a real client: no real capture exists in the repository.
- Suspected cause: the schema was written against hand-made fixtures.
- Fix (commit/ticket): `actions` accepts a flat array or an array of groups and is flattened; `theirTeam` is declared and preferred over `enemyTeam`; `POSITION_TO_ROLE` lookups upper-case the position first. Ban rule, local-player strategy and `LcuDraftSnapshot` shape unchanged; no identifier fields declared. D-144 item 6 Update (ACCEPTED, owner 2026-11-30); the `live-client-map.ts` vocabulary comment corrected. Regression tests: `lcu-map.test.ts` "maps a session in the captured client shape (B-115)" and `lcu-client.test.ts` "maps a session with nested action groups to a snapshot (B-115)"; the existing fixtures and the `{ actions: {} }` rejection still pass. Owner follow-up: one real, redacted champ-select capture would turn this tolerant schema into a verified one.

### B-114 — `recommendRunes` lacked the B-086 evidence-first ordering — FIXED

- Severity / Area: S2 / engine (`packages/engine/src/runes.ts` `recommendRunes`; D-059 item 4, SPECS §8.1)
- Steps to reproduce: a rune export whose narrow lane context holds three thin pages (nEff 12, 5 players) and whose global context holds the same pages plus a sufficient fourth page; call `recommendSetupRunes` in `topPlayers` mode.
- Expected / Actual: expected the sufficient page among the returned pages and `dataAvailable: true`; actual the three thin pages filled `topPages`, the sufficient one was cut and the setup screen showed the D-103 broader-statistic fallback.
- Environment: reproduced by the new engine tests (macOS, Node 26).
- Suspected cause: B-086 applied the evidence-first comparator to `recommendSummoners`/`recommendStarters` only.
- Fix (commit/ticket): the rune sort puts pages passing `meetsEvidenceGate` first, then shrunk score, pick share and key; nothing else changes (scoring context, `lowData`, `nEff`, adaptation hint stay; no schema or export change; no golden file changed). D-059 item 4 amended by an Update line (ACCEPTED, owner 2026-11-30); SPECS §8.1 and the `runes.ts` header updated. Regression tests: `runes.test.ts` "never lets thin pages push a sufficient page out of topPages", `setup.test.ts` "reports data available when thin narrow pages shadow a sufficient broader page (B-114)". The residual (evidence judged at the narrowest sighting) is TS-17.

### B-113 — Role switch showed recommendations from the previous role's dataset — FIXED

- Severity / Area: S2 / desktop (`apps/desktop/ui/src/screens/PickScreen.tsx` pick-data load and recommend effects)
- Steps to reproduce: on the pick screen, switch the role (role selector or LCU "Use <role>").
- Expected / Actual: expected a loading state until the new role's data is loaded; actual `pickData` was neither cleared nor tagged, so the recommend effect ran with `userRole = newRole` on the old role's baselines and pair/lane tables and rendered both lists, the bucket badge row and the minimal note as a normal ranking for the new role.
- Environment: code path; the pure helper is unit-tested (macOS, Node 26). How long the wrong lists stayed visible needs runtime.
- Suspected cause: `PickData` carries no role; the load effect reset only `matchupConfig`.
- Fix (commit/ticket): new `pick/pick-data-role.ts` (`LoadedPickData`, `pickDataForRole`); `PickScreen` stores the dataset with the role it was loaded for and derives `pickData` for the current role (a mismatch reads as loading; a same-role `dataReadyNonce` reload keeps the current lists); the recommend effect clears the four lists and the error when no data matches. Side effect: during a switch the screen takes the "Loading…" branch, so `PickRecommendations` unmounts (its "Hide my pool" toggle resets) and `DraftEntryBar` remounts; the draft state lives in `PickScreen` and survives. Regression test: `apps/desktop/ui/src/pick/pick-data-role.test.ts`. Owner to verify in the desktop program: switch roles on the pick screen and confirm the lists show "Loading…" then the new role's ranking.

### B-112 — Same-patch refresh was not atomic — FIXED

- Severity / Area: S2 / desktop (`apps/desktop/ui/src/data/aggregates.ts` `downloadAggregates`/`readConsistentMeta`, `export-data.ts` `loadCachedRelease`; D-124, SPECS §20)
- Steps to reproduce: cache holds 16.22 generated at T1; the next launch downloads 16.22 generated at T2 and `data_cache_write` fails (or the window closes) at entry k.
- Expected / Actual: expected the previous consistent cache or a detectable inconsistency (D-124); actual entries before k were T2, the rest T1, pointer and meta T1 (same patch, so "consistent"): the pick screen scored from two ETL runs under the older date, or failed with `cached aggregate missing` when the new manifest had landed.
- Environment: code path; reproduced by the new unit tests (macOS, Node 26).
- Suspected cause: the only check compared patch labels; nothing marked a write in progress.
- Fix (commit/ticket): after verification the download blanks `latest.json`, writes patch files, then the other root files, then `latest.json`, then `cache-meta.json`, then prunes; `loadCachedRelease` returns null for a blank pointer; `readConsistentMeta` also requires equal `generatedAt`; an unchanged release (same patch, `generatedAt` and manifest text) skips the write phase, which also ends the accidental self-repair of a damaged cache file by an identical re-download. Trade-off (recorded under D-124): a failure during the write phase discards the previous cache until the next successful download. Offline launches are unaffected (the fetch fails before any write). D-124 Update line, SPECS §20 and the module comment updated. Regression tests: `aggregates.test.ts` ("invalidates the pointer first and restores it last", "leaves the pointer invalid when a data write fails", "skips the write phase when the same release is already cached", guard "an interrupted same-patch refresh reads as no cache") and `export-data.test.ts` ("treats an empty latest.json as nothing cached").

### B-111 — Download timeout covered only the response headers — FIXED

- Severity / Area: S3 / desktop (`apps/desktop/ui/src/data/aggregates.ts` `withTimeout`, `fetchWithTimeout`, `downloadAggregates`)
- Steps to reproduce: the release host sends headers, then the body stalls.
- Expected / Actual: expected a timeout and the cache fallback; actual the 15 s limit was raced against `fetch` only (the browser branch even cleared its abort timer when `fetch` resolved), `response.arrayBuffer()` never settled, the header showed "No data loaded yet" for the whole session and no stale notice appeared.
- Environment: code path; reproduced by the new unit test with fake timers (macOS, Node 26). That the Tauri HTTP plugin resolves at headers and has no body timeout was not verified at runtime.
- Suspected cause: deadline scoped to the headers.
- Fix (commit/ticket): new `fetchArchive(url)` runs the fetch, the HTTP status check and the body read under one deadline in both branches (the browser branch also aborts its request on timeout); the deadline is the new UI constant `DOWNLOAD_TIMEOUT_MS = 60_000` (was `FETCH_TIMEOUT_MS = 15_000` for the headers only; not a tuned engine parameter). The message stays `download timed out` and is classified `network` (B-110). Regression test: `aggregates.test.ts` "falls back when the body never arrives" (cold cache gives `none`, warm cache gives `stale: true`).

### B-110 — Every download failure was reported as "(offline)" — FIXED

- Severity / Area: S2 / desktop (`apps/desktop/ui/src/data/aggregates.ts` `downloadAggregates`/`ensureData`, `data-status.ts`, `strings.ts`)
- Steps to reproduce: publish an archive whose manifest `schemaVersion` this build does not accept (or a corrupt archive, or a 404) and launch the program online.
- Expected / Actual: expected the header to say why fresh data is missing (SPECS §20 requires a stale-data notice); actual a bare `catch {}` turned every failure into `stale: true` or `none`, the header said "Cached data generated ... (offline)" and the pick screen told the user to check the connection.
- Environment: code path; reproduced by the new unit tests (macOS, Node 26).
- Suspected cause: the failure cause was discarded.
- Fix (commit/ticket): new `DataFailure` (`network`, `http`, `invalid-archive`, `incompatible`, `cache-write`) and `AggregateDownloadError`; `downloadAggregates` tags each phase (fetch, HTTP status, archive parsing/verification, cache writes) and reports a manifest `schemaVersion` other than `MANIFEST_SCHEMA_VERSION` as `incompatible`; `ensureData` attaches the failure to both fallback results, never on success. The header text comes from `strings.dataFailureReason` (new strings: "offline", "download failed", "download failed verification", "newer data format: update DraftOrb", "download could not be saved", and `dataNoneFailed` "No data loaded (<reason>)"); `pickNoData` now reads "No aggregate data cached yet — the header shows why; restart DraftOrb to retry." Fallback behaviour unchanged; no URL or body is logged. SPECS §20 updated. Regression tests: `aggregates.test.ts` (one case per failure, stale fallback keeps the failure; the two `{ kind: 'none' }` assertions now include the failure) and `data-status.test.ts` (stale + incompatible has no "offline", stale + network has it, failed first download differs from the empty state). Owner to verify in the desktop program: first launch with no cache offline, and an offline launch with a cache.

### B-109 — `check-secrets` could not detect the documented key format — FIXED

- Severity / Area: S2 / scripts + CI (`scripts/check-secrets.mjs` `secretNeedles`, `isProbablyBinary`; `.github/workflows/ci.yml`, `etl.yml`)
- Steps to reproduce: commit a file containing a key in the format of `.env.example` (`RGAPI-` + dashed UUID) and run `node scripts/check-secrets.mjs`.
- Expected / Actual: expected a failure; actual the only key needle required 16 consecutive alphanumerics (a dashed UUID has at most 12), the literal-value needle needs `RIOT_API_KEY` in the environment and neither workflow step sets it, and files above 4 MiB were skipped silently.
- Environment: reproduced by the new unit tests (macOS, Node 26).
- Suspected cause: the needle was tuned to tolerate the B-010 redaction fixtures.
- Fix, script half (commit `fix(scripts): detect UUID-shaped Riot keys and oversized files in check-secrets`): new `RGAPI- UUID key` needle with an explicit allow-list for the documented dummy key; a NUL byte in the first 8 KiB still means binary (skipped) but a text file above the cap is reported as `path: exceeds scan cap`; the matched value is never printed. `docs/SETUP.md` and `docs/TESTING.md` describe the needle. Regression tests in `scripts/check-secrets.test.ts`: "fails on a planted UUID-shaped key", "reports a text file above the scan cap"; the placeholder test names the allow-list.
- Fix, workflow half (commit `chore(ci): pass the Riot key to the check-secrets steps`; approved by the owner on 2026-11-30): the `check-secrets` step of the `ci.yml` `lint` job and the "Scan exports for leaked secrets" step of `etl.yml` get `RIOT_API_KEY: ${{ secrets.RIOT_API_KEY }}` as step-level env (empty on fork pull requests: the literal-value needle is then skipped). Not run: no CI in the 2026-11-30 batch; the YAML was checked with Prettier and a YAML parser only. The edit was made on this checkout's `.github/`, which predates the reviewed snapshot (see B-095); the two edited steps match the reviewed lines.

### B-108 — `live-client-probe` dumps kept other players' identifiers — FIXED

- Severity / Area: S2 / scripts (`scripts/live-client-probe.ts` `redactPersonalData`, `.gitignore`; D-078 point 9)
- Steps to reproduce: run `pnpm exec tsx scripts/live-client-probe.ts` during a game and read `live-*.json`.
- Expected / Actual: expected no other player's identifier in the dumps; actual redaction covered five key names only, so `riotId`/`riotIdTagLine` (documented in Riot's Live Client Data API) and player names under event keys were written as received, the existing test pinned `riotId` passing through, and `live-probe-output/` was not ignored although the header said it was.
- Environment: code; reproduced by the unit tests (macOS, Node 26). Event key names `KillerName`, `VictimName`, `Assisters`, `Recipient`, `Acer` and the LCU `puuid`/`summonerId` are LIKELY (not verified against a real dump).
- Suspected cause: key-name-only redaction with a short list.
- Fix (commit/ticket): `REDACTED_KEYS` adds `riotId`, `riotIdTagLine`, `puuid`, `summonerId`, `accountId`, `KillerName`, `VictimName`, `Assisters`, `Recipient`, `Acer` (an array value becomes one `'[redacted]'`); a second pass blanks every removed string of 3+ characters wherever it reappears inside other string values (non-mutating, same signature). `live-probe-output/` is gitignored; the header and the final console message no longer ask to attach the dumps unreviewed. No dependency, nothing new fetched. Regression tests in `scripts/live-client-probe.test.ts`: "redacts player identifiers at any depth" (now expects `riotId` redacted; it pinned the leak) and "redacts names repeated under other keys".

### B-107 — `prune` left orphan rows in `participant_challenges` and `lane_snapshots` — FIXED

- Severity / Area: S3 / etl (`prune.ts` `pruneMatches`, `matches-process.ts` reject paths, `matches-persist.ts`; D-122)
- Steps to reproduce: store matches with challenges and lane snapshots, run `pnpm etl prune` past their patch.
- Expected / Actual: expected every raw row of a pruned match gone (D-122 bounds the puuid surface with the retention window); actual only tables with `ON DELETE CASCADE` were cleaned, so challenges JSON (10 puuid rows per match) and snapshots stayed forever. The same happened when `matches` rejected a repaired incomplete match.
- Environment: code path; reproduced by the new unit tests (macOS, Node 26).
- Suspected cause: migrations 019/020 created the two tables without a foreign key.
- Fix (commit/ticket): `pruneMatches` deletes both tables' rows for each pruned match inside the prune transaction and sweeps orphan rows (no `matches` row) on every run, even when nothing is prunable (`--dry-run` only counts them); new optional `PruneResult` fields `orphanChallenges`/`orphanSnapshots`, logged by `commands/prune.ts`. The two reject paths of `processMatch` delete both tables' rows with the match (new `deleteLaneSnapshots` statement). No migration. D-122 Update (class B approval) and `docs/DATA_MODEL.md` updated. Regression tests: `prune.test.ts` (extended cutoff test, new "sweeps pre-existing orphan rows even when nothing is prunable"), `matches.test.ts` "rejecting a repaired incomplete match removes its challenges and snapshot rows". Owner follow-up: the next `prune` removes existing orphans.

### B-106 — Item-build aggregation had no participant-id fallback for stale `match_participant_ids` — FIXED

- Severity / Area: S3 / etl (`aggregate-items.ts` `aggregateItemBuilds`; reader-side hardening of review finding TS-07)
- Steps to reproduce: a database rekeyed before B-105 (`match_participant_ids.puuid` stale, `participants`/`item_events` remapped); run `pnpm etl aggregate`.
- Expected / Actual: expected the same item builds and starter bundles as with a correct map; actual both the SQL join and the fallback map came from the stale table, so every affected participant was skipped silently.
- Environment: code path; reproduced by the new unit test (macOS, Node 26).
- Suspected cause: no second source for the participant id.
- Fix (commit/ticket): after loading the per-match participant map, missing puuids are filled from the `item_events` rows already loaded (each carries `participant_id` and `puuid`); the SQL join stays the primary source. D-060 Update line mentions it. Regression test: `aggregate-items.test.ts` "resolves participant ids from item_events when match_participant_ids is stale" (asserts the stale case equals the correct-map case).

### B-105 — `rekey` did not remap the timeline-era puuid tables — FIXED

- Severity / Area: S2 / etl (`rekey.ts` `rekeyPuuids` apply transaction; D-060)
- Steps to reproduce: change `RIOT_API_KEY`, run `pnpm etl rekey`, then `pnpm etl aggregate`.
- Expected / Actual: expected item builds and starter bundles from every timelined match; actual `aggregateItemBuilds` joins `participants` to `match_participant_ids` by puuid, the join missed for every match timelined before the rekey, and those participants were skipped without a message (`extractor_runs` still marks the matches done, so nothing is refetched).
- Environment: code path; reproduced by the new unit test (macOS, Node 26).
- Suspected cause: the three tables were added after D-060 and never added to the rekey.
- Fix (commit/ticket): the apply transaction updates `match_participant_ids`, `participant_starters` and `participant_challenges` with the same per-match old->new pairs as `participants`/`item_events` (plain `UPDATE`, no `OR REPLACE`). D-060 has an Update line; the module header lists the tables. Regression test: `rekey.test.ts` "remaps match_participant_ids, participant_starters and participant_challenges". The optional reader-side fallback is its own work item.

### B-103 — Sale-undo events were dropped at extraction — FIXED

- Severity / Area: S2 / etl + engine (`timeline-events.ts` `extractTimelineEvents`, `aggregate-items.ts` replay, engine `item-context.ts` `netPurchasedItems`)
- Steps to reproduce: a timeline with `ITEM_PURCHASED 3078`, `ITEM_SOLD 3078`, `ITEM_UNDO {beforeId: 0, afterId: 3078}` (the sale-undo shape recorded in `docs/reports/d082-audit.md`).
- Expected / Actual: expected three `item_events` rows, the item owned again; actual `event.itemId ?? event.beforeId ?? event.afterId` stopped at `0` and the event was discarded, so the item stayed sold: later completed items were written one slot too low, enemy threat profiles under-counted items and starter bundles could miss an item. The replays also removed `item_id` for a sale undo, which is only harmless while a single copy is owned.
- Environment: code path; reproduced by the new unit tests (macOS, Node 26).
- Suspected cause: `??` does not skip `0`; replay fallback order.
- Fix (commit/ticket): extraction picks the first positive id; both replays (aggregator and engine) remove `before_id` when present, remove `item_id` only when both ids are absent, then add `after_id`. The `beforeId 0 / afterId > 0` shape stays a sale undo (the trinket purchase-undo ambiguity, audit open question 4, is not resolved here). Header comment of `timeline-events.ts` and `docs/DATA_MODEL.md` updated. Regression tests: `timeline.test.ts` "keeps an ITEM_UNDO that reverts a sale", `packages/engine/test/item-context.test.ts` "netPurchasedItems restores a sold copy on a sale undo (before_id null)", `aggregate-items.test.ts` "restores the slot after a sale undo". Stored matches recover only after the owner resets their `item-events` extractor runs, refetches the timelines and re-aggregates (batch it with the TS-14 refetch).

### B-102 — `loadItemClasses()` swallowed every failure — FIXED

- Severity / Area: S2 / etl (`item-classes.ts` `loadItemClasses`, `aggregate-items.ts`, `packages/shared` item schemas)
- Steps to reproduce: corrupt `data/item-classes.generated.json` (invalid JSON or a wrong shape) and run `pnpm etl aggregate`.
- Expected / Actual: expected a clear error (the B-047 pattern for the tags loader); actual both reads were in a bare `try/catch` with `as` casts, the map came back empty, every purchase defaulted to `component` (emits nothing), `item_build` was rewritten with only quest-slot rows and the command reported success. Item ids added by later patches were also classified `component` without notice.
- Environment: code path; reproduced by the new unit tests (macOS, Node 26).
- Suspected cause: optional-at-load-time design of the loader.
- Fix (commit/ticket): new shared `itemClassEntrySchema` and `itemClassesFileSchema` (`patch`/`version` optional), reused by `itemClassesExportSchema`; `ItemClassEntry` now comes from the schema (the duplicated `ItemClass` union is gone). `loadItemClasses(paths?)` validates both files and throws `Cannot load item classes from <path>: <reason>`; only a missing overrides file (`ENOENT`) is accepted. `aggregateItemBuilds` warns once with the count and up to five purchased item ids that have no class (the `component` default is unchanged). `export` now fails on a broken generated file instead of omitting `item-classes.json`. Regression tests: `item-classes.test.ts` (`loadItemClasses` describe: invalid JSON, wrong shape, unknown cls, broken overrides, missing generated file, missing overrides accepted), `packages/shared/test/index.test.ts` (`itemClassesFileSchema`), `aggregate-items.test.ts` "warns about purchased items without a class".

### B-101 — Unenriched-match retry pass ignored the run budgets — FIXED

- Severity / Area: S2 / etl (`matches.ts` `ingestMatches`, `matches-reprocess.ts`, `matches-store.ts` `listUnenrichedMatches`, `enrichment.ts`)
- Steps to reproduce: league-v4 or champion-mastery endpoints fail while match-v5 works; run `matches --refresh --time-budget 240` (as `etl.yml` does).
- Expected / Actual: expected the step to exit near its budget (B-071); actual after the player loop the pass retried up to 1000 unenriched matches with no deadline, call budget or failure limit (each failing call costs 5 attempts), so the step could exceed the job timeout and lose the run's snapshot (B-070/B-071 failure mode). It also ran after an early stop, and a rejected key was counted as a failure instead of aborting.
- Environment: code path; reproduced by the new unit tests (macOS, Node 26).
- Suspected cause: budgets were checked at player boundaries only; the pass took no limits.
- Fix (commit/ticket): `reprocessUnenrichedMatches` takes `{ deadline, callBudget }` and checks them before each match, stops after 3 consecutive matches with failures, and rethrows `RiotAuthError`; `ingestMatches` passes the run's limits and skips the pass after an early stop (still awaited, B-044); `enrichment.ts` and `tryEnrich` rethrow `RiotAuthError` so the CLI exits with code 3; `listUnenrichedMatches` orders by `created_at DESC, match_id`. Regression tests in `matches.test.ts`: "does not reprocess unenriched matches beyond the call budget", "skips the reprocess pass after an early stop", "stops at the time budget before starting another player", "stops the reprocess pass after 3 consecutive matches with failures", "aborts when enrichment hits RiotAuthError in the reprocess pass"; the B-044 test still passes.

### B-100 — One permanent timeline error blocked timeline ingestion — FIXED

- Severity / Area: S2 / etl (`timeline.ts` `runTimelinePipelineInner`; refactor R1)
- Steps to reproduce: a stored match whose timeline returns 404 or fails `riotMatchTimelineSchema`; run `pnpm etl timeline`.
- Expected / Actual: expected that match to be recorded and skipped; actual the error was rethrown, nothing was written to `extractor_runs`, and because pending matches are ordered newest first every later run reached the same match and aborted again (the workflow step only warns), so `item_events`, `kill_events`, `participant_starters`, `starter_ctx` and `item_build` stopped growing.
- Environment: code path; reproduced by the new unit tests (macOS, Node 26).
- Suspected cause: no permanent branch in the catch block.
- Fix (commit/ticket): new `isPermanentMatchError` in `matches-process.ts` (`RiotSchemaError`, or `RiotApiError` 400/404: the set `processMatch` already rejects; R1). The timeline catch tests auth (rethrow), transient (unchanged), permanent (mark every pending extractor done plus the reserved marker row `error:permanent` in one immediate transaction, count `invalid`, reset the consecutive-failure counter, log the class name only), then rethrows anything else. `invalid` is in the result, the pipeline log and both command summaries; `docs/DATA_MODEL.md` mentions the marker. Regression tests in `timeline.test.ts`: "skips a match whose timeline returns 404 and continues with older matches", the schema variant, and "rethrows an unknown error without marking the match".

### B-099 — Riot client read the response body outside the retry block — FIXED

- Severity / Area: S2 / etl (`riot/client.ts` `RiotClient.request`)
- Steps to reproduce: a Riot response whose connection closes after the headers (`response.text()` rejects with `TypeError: terminated`, or a `TimeoutError` during the body).
- Expected / Actual: expected the network retry path (backoff, then `RiotApiError` with status 0); actual the raw error escaped: `matches`, `timeline` and `backfill-summoners` ended with "Fatal error: terminated" (exit 1), while `backfill-challenges`, `backfill-profile-starters` and `profile-sync` recorded the match as permanently without data.
- Environment: code path; reproduced by the new unit tests (macOS, Node 26).
- Suspected cause: `updateFromHeaders` and `response.text()` ran after the `try` that wraps the fetch.
- Fix (commit/ticket): the header update and the body read moved inside the existing `try`, so they share the network retry count, backoff and final `RiotApiError(..., 0, ...)`. The 401/403, 429 and 5xx branches, retry counts and backoff values are unchanged. Regression tests in `riot/client.test.ts`: "retries a response whose body read fails, then succeeds" and "throws RiotApiError status 0 when the body read keeps failing".

### B-097 — Lockfile process probe opened visible console windows — FIXED

- Severity / Area: S3 / desktop (`apps/desktop/src-tauri/src/lcu.rs` `lockfile_from_process`; review finding F-02)
- Steps to reproduce: Windows 11 release build, League client closed, pick screen open (LCU reading is on by default): the process probe runs every 30 s.
- Expected / Actual: expected no window; actual (code path, LIKELY) `std::process::Command::output()` started a console program from a `windows_subsystem = "windows"` process without `CREATE_NO_WINDOW`, so Windows opened a console window for each child; when `powershell` ran and printed nothing (client not running) the loop spawned `pwsh` too.
- Environment: code path only; the agent did not run on Windows.
- Suspected cause: missing creation flag; loop fell through on an empty successful answer.
- Fix (commit/ticket): the probe sets `CREATE_NO_WINDOW` (`0x0800_0000`) through `CommandExt::creation_flags`, returns after the first shell that ran successfully (even with empty output), and parses stdout with the new pure `lockfile_next_to_exe`. Script text unchanged; the output-encoding part is B-098 (OPEN). Regression test: `lockfile_next_to_exe_handles_empty_and_real_output`. No automated test can assert that no window appears. The `#[cfg(windows)]` lines were type-checked on macOS with `cargo check --target x86_64-pc-windows-gnu --tests` (mingw-w64), not built with MSVC or run on Windows. Owner to verify on a Windows 11 release build: with the League client closed, keep the pick screen open for two minutes, confirm no console window appears; then start the client and confirm the status line reaches "waiting" or "connected".

### B-096 — `load_app_file` reported every read failure as a missing file — FIXED

- Severity / Area: S2 / desktop (`apps/desktop/src-tauri/src/app_files.rs` `load_from`, review finding F-01)
- Steps to reproduce: make `pool.json` in the program's config directory unreadable (a directory at that path, non-UTF-8 bytes, a permission error) and open the pool editor.
- Expected / Actual: expected the existing "Your pool was reset: the file was unreadable" notice (SPECS §2.1: corrupted storage gives an empty pool plus a visible notice); actual `load_from` returned `""` (the first-launch value), so the pool loaded empty with no notice and the next edit overwrote the real file. Same for `settings.json`.
- Environment: code path; reproduced by the Rust unit tests on macOS 26 arm64.
- Suspected cause: `fs::read_to_string(..).unwrap_or_default()`.
- Fix (commit/ticket): `load_from` returns `""` only for `ErrorKind::NotFound` and `Err("cannot read <name>: ...")` for every other error, so the frontend `catch` branches of `loadPool`/`loadSettings` show their existing notices. No TypeScript change. Regression tests: `load_fails_when_the_path_is_not_a_file` (replaces `load_returns_empty_when_the_path_is_not_a_file`, which pinned the defect: a deliberate behaviour change, not a loosened test) and `load_fails_for_non_utf8_content`; `load_returns_empty_for_a_missing_file` keeps the first-launch path. Not verified on Windows (no CI in this batch).

### B-094 — `pull --db` left stale `-wal`/`-shm` sidecars next to the restored database — FIXED

- Severity / Area: S2 / etl (`commands/pull.ts`, `gunzip-file.ts`)
- Steps to reproduce: stop `pnpm etl matches` with Ctrl+C (the connection is not closed, `DraftOrb.sqlite-wal` survives), then run `pnpm etl pull --db`.
- Expected / Actual: expected the local database to be the downloaded snapshot; actual SQLite recovered the old WAL against the new main file on the next open, so pages of the old database masked the snapshot (`integrity_check` still `ok`).
- Environment: reproduced with better-sqlite3 by the new regression test (macOS, Node 26).
- Suspected cause: `gunzipFile` renames only the main file; sidecars are left in place.
- Fix (commit/ticket): `gunzipFile` takes an optional `beforeReplace` hook called after a successful decompress and before the rename; the new `restoreDatabase` in `commands/pull.ts` uses it to remove `<db>-wal` and `<db>-shm`, so a failed download still leaves the old database usable. Regression tests: `pull.test.ts` "restored database is not shadowed by a stale WAL" (red before: the old table was visible) and `gunzip-file.test.ts` "calls beforeReplace after a successful decompress and before the rename" / "does not call beforeReplace when the decompress fails". B-090 stays OPEN (its documented workaround, `pull --db`, is now safe).

### B-093 — `rekey` deleted players and cursors for matches it did not scan — FIXED

- Severity / Area: S2 / etl (`rekey.ts` `rekeyPuuids`, D-060)
- Steps to reproduce: run `pnpm etl rekey` with an expired key (every `getMatch` throws `RiotAuthError`), or with `--limit 10`, or with any failed match fetch.
- Expected / Actual: expected players and cursors that no scanned match could vouch for to be kept; actual every `players` row and `match-ingest:` cursor outside the successfully scanned matches was deleted as "stale", the command exited 0, and the next `matches --refresh` selected nobody.
- Environment: code path; reproduced by the new unit tests (macOS, Node 26).
- Suspected cause: the stale sets were derived from the puuids of successfully scanned matches only; the fetch `catch` swallowed `RiotAuthError` and `--limit` truncated the scan.
- Fix (commit/ticket): `rekeyPuuids` rethrows `RiotAuthError` before any write, counts fetch failures in the new `matchesFetchFailed` stat (still included in `matchesFailed`), and deletes stale players and cursors only when the scan was complete (no `--limit`, no failed fetch); otherwise it logs how many rows it kept. Renames and merges are unchanged. Regression tests in `rekey.test.ts`: "keeps players and cursors when match fetches fail", "keeps unscanned players and cursors with --limit", "aborts on RiotAuthError without writing". D-060 has an Update line.

### B-089 — Header "Baseline ranking" pill ignored the matchup flag — FIXED

- Severity / Area: S3 / desktop (header pill, D-133, follow-up of B-080/PR #194)
- Steps to reproduce: ship a validated `backtest-draft.json` (D-133 `matchup.enabled` for the drafted role); the header kept showing "Baseline ranking" while `PickScreen` scored with matchup layers.
- Expected / Actual: expected the pill to disappear once matchup layers are active (D-133: the label "disappears only when `matchup.enabled`"); actual it was unconditional.
- Fix (commit/ticket): `PickScreen` reports `matchupConfig !== null` through `onMatchupEnabledChange` (state lives in `App`, forwarded via `AppShell` — AppShell stays hook-free); `Header` renders the pill only when `matchupEnabled !== true`. Fail-safe: unresolved/absent report reports baseline. Regression test: `AppShell.test.ts` covers enabled/disabled/default.

### B-080 — Matchup layers pinned off: backtest report missing from aggregate archive — FIXED

- Severity / Area: S3 / etl + desktop (BL-014, D-133, PR #194)
- Steps to reproduce: run the desktop app on a published aggregate release; `PickScreen` always computed `matchupEnabled: false` because `backtest-draft.json` was never packed into `public-exports.tar.gz` / the state release assets.
- Expected / Actual: expected the report-driven matchup flag (D-133) to activate once a validating report exists; actual the file never reached the desktop data cache.
- Fix (commit/ticket): `publish-public` packs `backtest-draft.json` at the archive root when present and adds a conditional `/backtest-draft.json` manifest entry; desktop `aggregates.ts` keeps it in `ROOT_FILES`; new `data/backtest-report.ts` ports the web `matchupConfigFromReport` gate (validationStatus/roles/holdoutPatch/shrinkageK) with a manifest-gated loader that refuses stale cached copies; `PickScreen` passes `matchupEnabled`/`matchupShrinkK` to `recommend`. Regression tests: `publish-public.test.ts` (+3) and `backtest-report.test.ts` (10). Follow-up logged as B-089 (header pill not yet report-driven).

### B-083 — `etl pull --db` crashed on the ~5.6 GB database (gunzipSync buffer limit) — FIXED

- Severity / Area: S2 / etl (`commands/pull.ts`, PR #193)
- Steps to reproduce: `pnpm etl pull --db` against a state release whose `DraftOrb.sqlite.gz` decompresses to ~5.6 GB.
- Expected / Actual: expected the database to download and decompress; actual `gunzipSync(readFileSync(asset))` exceeded the Node Buffer limit (2,147,483,647 bytes) and threw `ERR_OUT_OF_RANGE`/`length` out of range.
- Fix (commit/ticket): new `gunzip-file.ts` streams `createReadStream` → `createGunzip` → `pipeline` → `createWriteStream` into a sibling `.partial-<pid>-<counter>` temp file, then `renameSync` into place (atomic, same filesystem); failures remove the temp file so a corrupt asset never lands at the destination. `pull.ts` awaits `gunzipFile(dbAsset, dbPath)` inside a `CliError` with release-tag context. Regression tests: `gunzip-file.test.ts` — SQLite round-trip opened via better-sqlite3, 64 MiB sha256-verified multi-chunk payload, overwrite, corrupt-gzip cleanup, missing-source cleanup.

### B-081 — Pool editor repo-file actions gave no visible feedback — FIXED

- Severity / Area: S3 / desktop (pool editor modal)
- Steps to reproduce: open the champion pool editor with a repo folder set, click "Export to repo file" (or Import).
- Expected / Actual: expected a visible confirmation next to the buttons; actual the single status line rendered at the top of the modal while the transfer buttons sit at the bottom, so a successful export looked like a no-op.
- Fix (commit/ticket): `PoolEditorMessage` gained a `scope` (`form` | `transfer` | `footer`) so each message renders next to the action that produced it: capacity warnings under `PoolAddForm`, repo/JSON feedback inside `PoolTransferSection` (new `message` prop + shared `PoolMessage` component), save errors above the footer buttons. Regression tests: `pool-editor-state.test.ts` (full-role rejection is scoped `form`) and `pool-transfer-section.test.ts` (message renders next to the repo actions).

### B-082 — Thin expert rune pages suppressed the D-103 fallback; legacy rune exports trusted — FIXED

- Severity / Area: S3 / engine + desktop (`setup.ts`, `setup-runes.ts`, BL-030a, PR #173 review)
- Steps to reproduce: pick a champion whose rune export has only thin pages (every page `lowData` or below `evidenceMinDistinctPlayers`), or run the desktop app on a manifest-v5 offline cache whose rune files predate the D-102 evidence mechanism.
- Expected / Actual: expected thin pages to be labeled `insufficientData` with the labeled D-103 champion-role-win-rate fallback when nothing is sufficient, and pre-evidence exports to degrade honestly; actual `expertPages` hardcoded `insufficientData: false` and `recommendRunes.dataAvailable` stayed true whenever any context matched, while `loadRuneExport` accepted v5-cache figures that cannot satisfy the reported `minDistinctPlayers`/`playerWeightCap` rules.
- Suspected cause: the setup path normalized `recommendRunes` output without honoring its `lowData` flag or the per-page `players` count, and the desktop loader had no evidence-era gate on the cached manifest.
- Fix (commit/ticket): `expertPages` marks a page insufficient when `lowData`, when `players` is absent, or when `players < evidenceMinDistinctPlayers` (fail-closed); `dataAvailable` now requires at least one sufficient page and the D-103 `broaderStatistic` surfaces otherwise. `loadRuneExport` returns null for manifests below schema v6 (first D-102 layout, BL-013a), so legacy figures degrade to the labeled fallback. SPECS §18.5 corrected: expert pages carry `nEff`/`players`/`pickShare`, `games` is profile-only.

### B-081 — Profile setup functions ignored non-SUPPORT games — FIXED

- Severity / Area: S3 / engine (`profile-setup.ts`, BL-030a)
- Steps to reproduce: call `recommendProfileRunes`/`recommendProfileSpells` for a TOP or JUNGLE champion with profile games recorded in that role.
- Expected / Actual: expected the profile's own games in the picked role to count; actual both `buildWeightedGames` and `aggregateSetup` hardcoded `game.role !== 'SUPPORT'`, so every non-SUPPORT game was dropped and the picks came back empty/insufficient.
- Suspected cause: T-097 implemented the profile setup path while profile scope was still Support-only (pre-D-097).
- Fix (commit/ticket): both functions take an explicit `role: Role` parameter (callers pass `input.userRole`); `SetupRunesData`/profile fallback levels unchanged — TOP/JUNGLE matchup contexts remain support-shaped, logged as D-135 PROPOSED.

### B-076 — `publish-public` shipped files the manifest does not cover — FIXED

- Severity / Area: S2 / etl + desktop (public aggregates download, D-111)
- Steps to reproduce: `pnpm etl publish-public`, then launch the desktop app with an empty data cache (`ensureData` -> `downloadAggregates` -> `verifyArchive` in `apps/desktop/ui/src/data/aggregates.ts`).
- Expected / Actual: expected the archive to contain exactly the manifest-covered files; actual `collectPublishFiles` walked the whole patch dir, so internal role-derivation snapshots (`champions.bootstrap.json`, `champions.derived.json` — internal state, not listed per DATA_MODEL.md) were packed, and `verifyArchive` failed closed with `archive file not covered by the manifest: 16.22/champions.bootstrap.json`. Fresh installs showed "Failed to load data: No aggregate data cached yet".
- Environment (OS, Node version, patch): macOS, Tauri/WebView, patch 16.22, `data-latest` asset generatedAt 2026-11-19.
- Suspected cause: `collectPublishFiles` packed the patch tree instead of the manifest-covered set.
- Fix (commit/ticket): `collectPublishFiles` now packs `latest.json`, the patch `manifest.json` and only the `manifest.files` entries, and fails when a listed file is missing; regression tests in `publish-public.test.ts`; issue #149.

### B-074 — Pick screen "Blind pick" switch could never change recommendations — FIXED

- Severity / Area: S3 / desktop (BL-009, PR #142 review)
- Steps to reproduce: open the Pick tab, toggle "Blind pick" with all enemy lane roles known, then with some unknown.
- Expected / Actual: expected the switch to change scores/reasons; actual `recommend.ts` computes `blindApplies = input.blindPick || !laneEnemiesKnown`, so the flag is already implied when it could matter and contributes an empty opponent map (term 0) when all lane roles are known — the toggle was unobservable. SPECS §5 sanctions the same OR semantics, so the gap is spec-level; recorded as D-125 PROPOSED.
- Fix (commit/ticket): the dead control was removed from `PickScreen` and `DraftInput.blindPick` is sent as `false`; `apps/web` keeps its identical dead toggle (frozen, D-121). Engine semantics await the D-125 owner decision.

### B-073 — Aggregate download failed in the webview: release assets have no CORS headers — FIXED

- Severity / Area: S2 / desktop (BL-010b)
- Steps to reproduce: launch the desktop app with network access; `ensureData()` in `apps/desktop/ui/src/data/aggregates.ts` fetches `https://github.com/kiritoc/draftorb/releases/download/data-latest/aggregates.tar.gz`.
- Expected / Actual: expected the tarball to download; actual `TypeError: Failed to fetch`. Probes showed `api.github.com` reachable (it sends `Access-Control-Allow-Origin: *`) while the release-asset host `release-assets.githubusercontent.com` sends none, so Chromium blocks the response. Node-based tests could not catch it because Node `fetch` ignores CORS.
- Environment (OS, Node version, patch): Windows 11, Tauri/WebView2, patch 16.22.
- Suspected cause: GitHub release asset downloads redirect to a host without CORS headers; CSP was already correct.
- Fix (commit/ticket): requests inside the webview now go through `tauri-plugin-http` (Rust-side fetch, no CORS), scoped by `src-tauri/capabilities/default.json` to the release hosts; decision D-124. The plain-browser path keeps native `fetch`.

### B-072 — Riot API error redaction kept an 8-character PUUID prefix — FIXED

- Severity / Area: S3 / etl (privacy, D-078 point 9)
- Steps to reproduce: any ETL run whose Riot API error body contains a PUUID (e.g. a 400 "Player not found") prints the error to the public `etl.yml` workflow logs.
- Expected / Actual: expected no PUUID material in public logs; actual `redactSensitiveText` in `packages/etl/src/riot/types.ts` shortened the 78-character PUUID to its first 8 characters plus an ellipsis.
- Environment (OS, Node version, patch): any; visible in scheduled ETL logs.
- Suspected cause: `shortenPuuids` kept a prefix for debuggability, but D-078 point 9 forbids PUUIDs in public logs; owner decision 2026-11-17 requires full redaction like match ids.
- Fix (commit/ticket): `redactPuuids` replaces the whole token with `[REDACTED]`; regression test `packages/etl/src/riot/client.test.ts` ("fully redacts 78-character PUUIDs in error bodies"). Decision recorded as a D-078 update in `docs/DECISIONS.md`.

### B-067 — `check-key` prints `undefined` for the league name — FIXED

- Severity / Area: S4 / etl
- Steps to reproduce: `pnpm etl check-key euw1` with a valid key.
- Expected / Actual: expected a success line without missing values; actual `... Challenger league ("undefined").` because league-v4 no longer always returns `name` (already `optional()` in `riotLeagueListSchema`).
- Environment (OS, Node version, patch): any; seen in the scheduled ETL logs.
- Logs / screenshot: `Riot API key is valid! Successfully reached euw1 Challenger league ("undefined").`
- Suspected cause: the message interpolated `challenger.name` unconditionally.
- Fix (commit/ticket): `formatKeyCheckSuccess` omits the name when absent; regression test `packages/etl/src/commands/check-key.test.ts`.

### B-071 — Scheduled ETL refresh never saves progress (timeout livelock) — FIXED

- Severity / Area: S1 / etl (CI state pipeline, D-094, D-110)
- Steps to reproduce: any scheduled `etl.yml` run after the B-070 fix, starting from `state-20261112T1035Z`. Runs 43750407943 (2026-11-15), 43822257667 and 43970458153 (2026-11-16) all ran `pnpm etl matches euw1 --refresh` (or the following `--limit 100` step) until the 360-minute job timeout.
- Expected / Actual: expected each run to ingest what it can and save the database state; actual the timeout cancelled the ingest step, its writer process stayed alive, the "Compact and check database" step failed with `Database still held by another process; refusing to snapshot` (B-070 guard), and nothing was uploaded. Each run restarted from the same 2026-11-12 snapshot with a larger backlog (run 43970458153 reached player 1408/1650 of the refresh), so no data was published after 2026-11-12 10:35 UTC.
- Environment (OS, Node version, patch): GitHub `ubuntu-latest` runner, Node 22, patch 16.22.
- Logs / screenshot: run 43970458153 log — `[ETL] [1408/1650] ...` then `##[error]The operation was canceled.` at 04:29:08, then `Database still held by another process; refusing to snapshot` at 04:30:35.
- Suspected cause: `etl.yml` never passed the `--time-budget` / `--call-budget` options that `etl matches` supports since commit b8c6e86 (the local runbook `docs/proposed-etl-schedule.md` uses them). With a multi-day backlog the unbounded refresh outlives the job.
- Fix (commit/ticket): `etl.yml` passes `--time-budget 240` to the refresh step and `--time-budget 60` to the pending-player step, so both exit cleanly (budgets are checked at player boundaries, cursors saved) before the job timeout and the compact/upload steps save progress. Verification pending: the first scheduled run after merge must upload a new `state-*` release; the backlog may need several runs to drain. Follow-up idea (not done): make the CLI close the DB on SIGINT/SIGTERM so a cancelled step cannot leave a live writer.

### B-070 — Corrupt `DraftOrb.sqlite.gz` published by a timeout-cancelled run broke every ETL refresh — FIXED

- Severity / Area: S1 / etl (CI state pipeline, D-078)
- Steps to reproduce: run 43497354082 exceeded `timeout-minutes: 300` while `pnpm etl matches euw1 --limit 100` was still writing; the `if: always()` "Compact and check database" step then ran `wal_checkpoint`/`integrity_check`/`VACUUM` while the killed step's writer process was still alive, and `gzip` streamed the file mid-write.
- Expected / Actual: expected only integrity-checked snapshots to reach the state repo; actual `gzip` logged `file size changed while zipping` (warning, exit 0), the upload step (`if: always()`) published the torn snapshot as `state-20261114T0101Z`, and every later run failed `PRAGMA integrity_check` on restore (exit 3, nothing uploaded).
- Environment (OS, Node version, patch): GitHub `ubuntu-latest` runner, better-sqlite3, gzip 1.12.
- Logs / screenshot: run 43497354082 log — `gzip: .../DraftOrb.sqlite: file size changed while zipping` at 01:01:12, then `Published state-20261114T0101Z`; runs 43568889087/43626745340/43688584213 fail with `Tree 59 page 59 cell 130: Rowid 54083 out of order`, `invalid page number 385647`, etc.
- Suspected cause: two gaps — (1) no guard against snapshotting while a cancelled step's writer process still holds the DB, and (2) the upload step uploaded whatever `$RUNNER_TEMP/DraftOrb.sqlite.gz` existed even when the compact step failed or gzip warned.
- Fix (commit/ticket): deleted the corrupt `state-20261114T0101Z` release (verified `state-20261112T1035Z` passes `integrity_check`); `etl.yml` compact step now checks `wal_checkpoint` busy, waits up to 60s for `lsof` to show no holder, and treats gzip's "file size changed" warning as fatal; upload step is gated on `steps.compact.outcome == 'success'`; `timeout-minutes` raised to 360. See D-110.

### B-066 — `etl pull` aborted on tar directory entries ending with `/` — FIXED

- Severity / Area: S2 / etl (`pnpm etl pull`, T-108)
- Steps to reproduce: run `pnpm etl pull` against a real `public-exports.tar.gz` produced by `tar -czf` (as `.github/workflows/etl.yml` does).
- Expected / Actual: expected directory entries like `public/profiles/` to extract cleanly; actual `resolveEntryTarget` split the inner name on `/` and rejected the empty trailing segment as unsafe (`Unsafe tar entry name: "public/profiles/"`), so pull always failed on archives containing explicit directory entries.
- Environment (OS, Node version, patch): macOS, Node 22, gh 2.103.3, state release `state-20261111T0957Z`.
- Logs / screenshot: `[ETL] Fatal error: Unsafe tar entry name: "public/profiles/"`.
- Suspected cause: unit tests only covered the `public/` root entry (inner name empty → skipped); nested directory entries with a trailing slash were never exercised.
- Fix (commit/ticket): `resolveEntryTarget` strips trailing slashes during normalization; regression coverage adds a `public/profiles/` type-`5` entry to the `extractTarGz` test.

### B-065 — `etl pull` release listing used a `gh release list --json` field that does not exist — FIXED

- Severity / Area: S2 / etl (`pnpm etl pull`, T-108)
- Steps to reproduce: run `pnpm etl pull` on a machine with the gh CLI authenticated.
- Expected / Actual: expected the newest `state-*` release carrying `public-exports.tar.gz` to be selected; actual `listStateReleases` called `gh release list --json tagName,assets`, and `assets` is not a valid field for `release list` (only for `release view`), so every pull failed with `gh CLI call failed ... Unknown JSON field: "assets"`.
- Environment (OS, Node version, patch): macOS, gh 2.103.3.
- Logs / screenshot: `Unknown JSON field: "assets"` / `Available fields: createdAt, isDraft, isImmutable, isLatest, isPrerelease, name, publishedAt, tagName`.
- Suspected cause: `listStateReleases` assumed `release list` exposes asset names; it does not. Never exercised end-to-end locally before merge.
- Fix (commit/ticket): `listStateReleases` now calls `gh api repos/<repo>/releases --method GET -f per_page=<limit>` (one call, assets inline, drafts filtered out). Note `gh api` defaults to POST when `-f` is passed — `--method GET` is required.

### B-064 — `.gitignore` does not cover the legacy `data/users/` path — FIXED

- Severity / Area: S3 / docs (git hygiene)
- Steps to reproduce: the superseded D-063 plan stored synced user profiles in `data/users/<puuid>.json` "gitignored by default", but `.gitignore` only covers `data/raw/` and `*.sqlite*` — `data/users/` was never ignored.
- Expected / Actual: expected personal profile exports to be uncommittable; actual a `data/users/` directory would be tracked by git.
- Environment (OS, Node version, patch): repo root, 2026-11-06.
- Logs / screenshot: `git check-ignore data/users/x.json` returns nothing.
- Suspected cause: D-063 documented the ignore rule but no ticket added the `.gitignore` entry before the plan was superseded (D-067..D-075).
- Fix (commit/ticket): T-090 (`269d48b`) adds `data/users/` to `.gitignore` and updates `.env.example` comments. Under the new plan profiles export to `data/public/profiles/` (intentionally committed, anonymized per D-069), so the legacy path should never exist — the ignore entry is defense in depth.
- Note: security audit 2026-11-06 found NO real secrets or personal data in committed files — only placeholders (`.env.example`, `RGAPI-xxxx...`) and test fixtures (`RGAPI-test-api-key-12345`, UUID-shaped redaction fixtures).

### B-063 — Merged rune pages overstated sample sizes (`n_eff` summed per row instead of recomputed) — FIXED

- Severity / Area: S2 / engine (runes, T-040)
- Steps to reproduce: an exported rune context contains two rows with identical exported page fields (same primary/sub style, keystone, perks, shards) but different perk hashes and different game weights — e.g. ten weight-1 games plus ten weight-0.1 games for the same displayed page.
- Expected / Actual: expected the merged page's `n_eff` to be recomputed from combined weights, `(Σw)² / Σw² = 11² / 10.1 ≈ 11.98`; actual `aggregateContextPages` summed each row's individual equivalent counts (`toEquivalentCounts` per row), reporting `n_eff` 20 — enough to clear the 15/25-game low-data threshold and shift page rankings. The same inflation fed `totalGamesE`/`totalWinsE`, the context prior in `recommendRunes`.
- Environment (OS, Node version, patch): reported 2026-11-06 against `packages/engine/src/runes-context.ts`.
- Suspected cause: `aggregateContextPages` called `toEquivalentCounts` per row and added the results, but `n_eff` is nonlinear in the weights — it must be computed once on the merged `winsW`/`gamesW`/`gamesW2`.
- Fix (commit/ticket): `aggregateContextPages` now accumulates `winsW`, `gamesW`, `gamesW2` per page key first, then calls `toEquivalentCounts` once per merged page; context totals are summed from those merged counts. Regression test: duplicate pages with unequal game weights assert `n_eff ≈ 11.98` and `lowData` true.

### B-062 — All stored PUUIDs undecryptable after `RIOT_API_KEY` change (`400 Exception decrypting`) — FIXED

- Severity / Area: S1 / etl (ops)
- Steps to reproduce: swap `.env`/`RIOT_API_KEY` to a different Riot key, then run `pnpm etl matches euw1 --refresh` (or any by-puuid call).
- Expected / Actual: expected match listing to work; actual every by-puuid endpoint returns `400 Bad Request - Exception decrypting <puuid>` for all ~3k stored puuids, while league entries by rank and fresh puuids work.
- Environment (OS, Node version, patch): GitHub Actions `etl.yml` run + local repro, 2026-11-06.
- Logs / screenshot: `[ETL] Fatal error: Riot API request failed with status 400 ... "Exception decrypting -x2yA_sa…"`.
- Suspected cause: Riot encrypts PUUIDs per API key (DevRel: developer-relations#759, #471, #20). Puuids stored under the previous key cannot be decrypted by the new key; match IDs are unaffected.
- Fix (commit/ticket): new `pnpm etl rekey` command (`packages/etl/src/rekey.ts`) re-fetches every stored match by match ID and rewrites `participants`, `item_events`, `players` and `match-ingest:` cursors to the current key's puuids (old->new pairing via team/champion/KDA fingerprint). Pending owner run on `data/DraftOrb.sqlite` + `etl-db` reseed. See D-060.

### B-061 — `docs/PROMPTS.md` fails `pnpm format:check` on a clean checkout — FIXED

- Severity / Area: S4 / docs
- Steps to reproduce: run `pnpm check` on `improvements-bugs` after commit 7c592c9.
- Expected / Actual: expected the format check to pass; actual `prettier --check` flagged `docs/PROMPTS.md`, failing `pnpm check` before tests ran.
- Environment (OS, Node version, patch): macOS, Node >=22, branch `improvements-bugs`.
- Fix: `prettier --write docs/PROMPTS.md` (formatting only, no content change).

### B-060 — `champion-tags.json` missing Ekko/Sylas SUPPORT after role re-derivation — FIXED

- Severity / Area: S2 / etl (data)
- Steps to reproduce: run `pnpm test` (or `validateChampionTagsFile`) against the committed `data/manual/champion-tags.json` and the latest `data/public/*/champions.json`.
- Expected / Actual: every champion whose `champions.json.roles` includes SUPPORT has a tag entry; actual validation reported missing tags for Ekko (245) and Sylas (517), so `packages/etl/src/tags.test.ts` failed and `pnpm check` could not go green.
- Environment (OS, Node version, patch): macOS, Node v26.12.1 (repo requires >=22), patch 16.22 export.
- Suspected cause: `derive-roles` marked Ekko/Sylas as SUPPORT in `champions.json`, but `data/manual/champion-tags.json` was not updated with tag entries for them.
- Fix (commit/ticket): added manual tag entries for Ekko (245: AP assassin, MELEE, waveclear, early/mid scaling) and Sylas (517: AP diver, MELEE, poke, mid/late scaling) in `data/manual/champion-tags.json`; updated `packages/etl/src/tags.test.ts` to assert full support coverage dynamically instead of hard-coded counts that went stale as `derive-roles` expanded SUPPORT membership.
- Verification: `pnpm validate:tags` reports 72 tagged champions and 52/52 SUPPORT coverage (100%) and PASSED; `pnpm vitest run packages/etl/src/tags.test.ts` green (6 tests); `pnpm check` green (79 files, 873 tests).

### B-059 — All-unscored backtest report dropped evaluated fallback counts — FIXED

- Severity / Area: S3 / etl
- Steps to reproduce: run `pnpm etl backtest draft` when every holdout pick is an unscored baseline fallback; the insufficient-data report showed `predictions: 0` and `unscored: 0` even though fallback points were evaluated.
- Expected / Actual: an insufficient report may keep loss metrics null, but it should preserve the evaluated sample size (`predictions`/`unscored`, and per-role counts) so the JSON still shows how many fallback evaluations happened; the shared `insufficient()` helper zeroed those counts for every early exit.
- Environment (OS, Node version, patch): any; patch-independent.
- Suspected cause: the all-unscored branch reused `insufficient()`, which is correct before evaluation but resets counts after `points` were collected.
- Fix (commit/ticket): added `insufficientWithFallbackCounts()` for the all-unscored branch; it keeps metrics null and `insufficientData: true` while setting `predictions`/`unscored` to `points.length` and populating `perRole` prediction/unscored counts.
- Verification: `backtest/draft.test.ts` all-unscored case now asserts `predictions: 24`, `unscored: 24`, and TOP/SUPPORT per-role counts of 12/12 with null loss metrics. `pnpm check` green (75 files, 855 tests).

### B-057 — Draft backtest evaluated holdout players at participant rank, not match rank — FIXED

- Severity / Area: S2 / etl
- Steps to reproduce: run `pnpm etl backtest draft` on matches whose participants have `rank_score NULL` while `matches.avg_rank_score` is known; the holdout evaluation bucketed those players as IRON.
- Expected / Actual: per D-023 the holdout `userRank` is the game's rank bucket, and every aggregate table is keyed by `matches.avg_rank_score`; the backtest selected `participants.rank_score`, so NULL became bucket index 0 through `gameBucketIndex` and the engine/baseline lookup used the wrong rank context.
- Environment (OS, Node version, patch): any; patch-independent.
- Suspected cause: the holdout query selected `p.rank_score` while `DraftRow.rankScore` was typed as non-nullable `number`.
- Fix (commit/ticket): the query now selects `m.avg_rank_score AS matchRankScore` for every participant row, and `DraftRow.rankScore` was renamed to `matchRankScore` to match the aggregate rank context.
- Verification: new `commands/backtest.test.ts` case seeds low-rank training matches plus Diamond holdout matches with NULL participant ranks; before the fix the NULL ranks evaluated as IRON and scored, after the fix the Diamond bucket has no training evidence and the report is insufficient. `pnpm check` green (75 files, 855 tests).

### B-058 — Draft backtest published metrics when every pick was an unscored fallback — FIXED

- Severity / Area: S3 / etl
- Steps to reproduce: run `pnpm etl backtest draft` with enough matches to pass the training-count gate but too little evidence for any champion to be engine-scored; every holdout point used the champion-baseline fallback while `insufficientData` stayed false.
- Expected / Actual: a report with zero engine-scored picks is not a completed backtest; it should return the insufficient-data report. Paired fallback points remain valid when at least one pick is scored.
- Environment (OS, Node version, patch): any; patch-independent.
- Suspected cause: `runBacktestDraft` only checked `points.length === 0` and never counted `point.scored` before publishing metrics.
- Fix (commit/ticket): `runBacktestDraft` returns an insufficient-data report when every holdout point is unscored; the existing `predictions`/`unscored` paired-fallback behavior is unchanged for mixed reports.
- Verification: new `backtest/draft.test.ts` case covers the all-unscored report; the command seed was expanded to 30 training matches because the old 5-match seed was itself an all-unscored scenario. `pnpm check` green (75 files, 855 tests).

### B-052 — Sample `data/public` export below `minGames`, every draft empty — FIXED

- Severity / Area: S2 / data
- Steps to reproduce: run `recommend` (or open the app) against the committed `data/public/16.21` export: `roles/SUPPORT/baseline.json` held a single row `[412,"IRON",6,10,10,3]` (n_eff 10 < `minGames` 25) and `role-prob.json` a single champion, so every candidate failed the baseline gate and `recommendations` was empty for every draft.
- Expected / Actual: the published sample must be exported from real aggregates so drafts return recommendations; it had been produced from a nearly empty database.
- Environment (OS, Node version, patch): any; data bug, patch-independent.
- Suspected cause: `pnpm etl export` ran before real match ingestion/aggregation, publishing the degenerate tables.
- Fix (commit/ticket): ran `pnpm etl aggregate` on `data/DraftOrb.sqlite` (883 matches, euw1, patches 16.19–16.22; role_prob 430 rows/173 champions, baseline 3440 rows, pair tables, rune_ctx 42816 rows) then `pnpm etl export` (patch 16.22) and `pnpm etl export 16.21`. `latest.json` now points to 16.22 (the D-051 newer-pointer guard kept it); both committed patch dirs carry real aggregates plus `pick-rate.json` and rune files.
- Verification: new `packages/etl/src/export/sample-export.test.ts` loads the published export through the same schemas as the web loader and asserts `recommend` returns a non-empty "Best overall" list per exported role at Diamond — failed before the re-export (0 recommendations), passes now. `pnpm check` green (75 files, 853 tests).

### B-026 — `blindSafety` approximates `pickShare(e)` with roleProb — FIXED

- Severity / Area: S3 / engine (+ etl, shared, web)
- Steps to reproduce: pick-rate export absent, so `blindSafety` used `roleProb[e][role]` — the share of champion `e`'s own games played in `role` — as the opponent distribution instead of the share of `role`'s picks won by `e`.
- Expected / Actual: `pickShare(e)` must be the per-role pick share; until now it was approximated by normalized roleProb, which ranks dedicated one-trick picks differently from real pick rates (e.g. a 0.04-roleProb flex picked in 90% of ADC games was filtered out by `blindOpponentMinShare`).
- Environment (OS, Node version, patch): any; engine-level bug, patch-independent.
- Suspected cause: no pick-rate export existed (D-030 item 1 recorded the approximation).
- Fix (commit/ticket): new global `pick-rate.json` export (`export/pick-rate.ts`): per-role shares computed from `role_prob.games_w`, gated per cell by `n_eff >= exportMinGames`, renormalized per role to sum 1 (round6, largest share absorbs residual — B-049 rule). New `pickRateSchema`/`PickRate` in `@draftorb/shared`; `RecommendData.pickRate` is optional so pre-existing exports keep working. `blindOpponents`/`computeBlindSafety` take an optional `pickRate` and use `pickRate[role][e]` when present, falling back to `roleProb[e][role]` otherwise; `recommend` passes `data.pickRate`. The web loader reads `pick-rate.json` when the manifest lists it; the draft backtest's `RecommendData` always carries real pick rates. Semantics recorded as D-052 (PROPOSED).
- Verification: `recommend-terms.test.ts` "blind opponent pick share (B-026)" (pickRate precedence, roleProb fallback, changed blindSafety value — failed before the fix), `recommend-blind-comp.test.ts` recommend-level regression, `export/pick-rate.test.ts` (gate, renormalization, residual, unknown role, manifest listing), `apps/web` loader tests, `shared` schema tests.

### B-053 — Draft backtest scored a per-champion win-rate model, not `recommend` — FIXED

- Severity / Area: S2 / etl
- Steps to reproduce: `pnpm etl backtest draft` on a database with at least 5 training matches and a holdout patch; inspect the written `backtest-draft.json`.
- Expected / Actual: per D-023 the report must measure the deployed engine (`recommend` from `@draftorb/engine`); instead T-027.a trained a private per-champion win-rate model on raw participant rows and predicted blue-team win probability, so its log-loss said nothing about the shipped scorer.
- Environment (OS, Node version, patch): any; patch-independent.
- Suspected cause: the baseline harness implemented a standalone win-rate model instead of wiring the pure engine.
- Fix (commit/ticket): `runBacktestDraft(rows, engine)` now runs `recommend` once per holdout participant on the full draft (all nine other picks known with fixed roles, `blindPick: false`) and reads the score of the champion actually picked; picks the engine cannot score fall back to the champion's baseline-only prior so the comparison stays paired. New `backtest/recommend-data.ts` rebuilds per-role `RecommendData` from aggregates computed in a throwaway in-memory database holding only matches before the holdout patch (same aggregators, `exportMinGames` gate and role-prob renormalization as the JSON export), wired by `commands/backtest.ts`. The report gains `predictions`/`unscored` and per-role log-loss/Brier/mean-prediction metrics; the old `perRole` matchup effects were specific to the win-rate model and are replaced. Masked drafts, rolling validation, fixed-Diamond report, layer/slot ablation and the paired-bootstrap gate remain outstanding — the report stays `unvalidated` (T-027.a).
- Verification: `backtest/draft.test.ts` rewritten — engine evaluation, matchup-layer regression (an enemy-pair term beats the champion baseline, impossible for a win-rate model), unscored fallback and insufficient-data cases; `backtest/recommend-data.test.ts` covers gating, role-prob renormalization and loud tags failure; `commands/backtest.test.ts` covers the seeded-DB report path.

### B-056 — Web production build fails on clean checkout (TS6305) and PR CI never ran it — FIXED

- Severity / Area: S2 / web+ci
- Steps to reproduce: from a clean checkout (no `packages/*/dist`, no `*.tsbuildinfo`), run `pnpm --filter @draftorb/web build`.
- Expected / Actual: the production build should succeed; instead `tsc --noEmit` failed with TS6305 ("Output file '.../packages/{shared,engine}/dist/index.d.ts' has not been built from source file") plus cascading type errors, so the deploy workflow failed after merge even though PR checks were green.
- Environment (OS, Node version, patch): any; Node.js 22, pnpm workspace.
- Suspected cause: `apps/web/tsconfig.json` references the composite `packages/shared` and `packages/engine` projects, so module resolution redirects their `src/index.ts` entry points to `dist/*.d.ts`; `tsc --noEmit` (non-build mode) requires those outputs to exist. Root `pnpm typecheck` (`tsc --build`) builds them, which is why local checks passed, and CI never ran the web build command.
- Fix (commit/ticket): `apps/web` `build` and `typecheck` scripts now run `tsc -b .` (build mode builds the referenced projects' declarations, then type-checks the app with `noEmit` preserved); `.github/workflows/ci.yml` runs `pnpm --filter @draftorb/web build` so the production build is gated on PRs (T-036).
- Verification: reproduced the TS6305 cascade on a clean state before the fix; `pnpm --filter @draftorb/web build` succeeds after; regression test `apps/web/src/build-script.test.ts` pins the build-mode ordering.

### B-021 — `types: []` does not isolate the engine type-checker from Node globals — FIXED

- `types: []` in `packages/engine/tsconfig.json` and `packages/shared/tsconfig.json` only disables `@types` auto-inclusion; it does not stop type inclusion that arrives via a module-import chain. Test files living in `src/` imported `vitest`, whose declarations import `node:*` modules, pulling all of `@types/node` (including the ambient `process`/`Buffer` globals) into the production program — so `process.cwd()` in engine sources passed `pnpm typecheck` (S3, engine).
- Fixed: every engine/shared unit test moved from `src/` to `packages/engine/test/` and `packages/shared/test/` (vitest types transitively require Node types, so all of them are "Node-dependent" per CONVENTIONS.md), relative imports rewritten to `../src/...`, a new `packages/shared/test/tsconfig.json` added, and `pnpm typecheck` now runs `tsc -p packages/shared/test` next to `tsc -p packages/engine/test`. Both production tsconfigs keep `"exclude": ["src/**/*.test.ts"]` as a guard so a stray test file cannot silently reintroduce the leak (the ESLint project service would also reject it as not belonging to any project).
- Verification: reproduced with `export const probe = process.cwd();` in `packages/engine/src/` — `pnpm typecheck` exited 0 before the fix and fails with TS2591 after. New regression test `packages/engine/test/typecheck-isolation.test.ts` builds both production programs through the TypeScript API and asserts no `@types/node` file is loaded; it failed before the move and passes now.

### B-055 — PR #46 third-pass review findings — FIXED

- `exportJson` guarded the `latest.json` pointer only against the database's latest patch, so after a database reset or restore an explicit older `--patch` export could overwrite a newer published pointer and move the web app backwards (S3, etl). Follow-up: the published pointer is protected only while intact — a dangling pointer (missing or mismatched manifest, e.g. after a partial restore) does not block an eligible export from replacing it.
- `ChampionPicker` Escape dismissal unmounted the autofocused search input without returning focus to the trigger button, so keyboard navigation restarted from the document (S4, web).
- Fixed on `feature/t-029-to-t-034`: the exporter reads and validates the existing `latest.json` in `publicDir` (pointer plus referenced manifest) and preserves it (with a warning) when it references a newer intact patch; the picker refocuses its button on Escape. Regression coverage in `export/atomic.test.ts`.

### B-054 — Draft flow second-pass review findings — FIXED

- `pnpm etl backtest draft --out=<path>` was unreachable: strict `parseArgs` rejected the flag before the manual scan ran (S2, etl).
- `exportJson` wrote `latest.json` for any exported patch, so re-exporting an older patch moved the web pointer backwards (S2, etl).
- Web: rank selector emitted the invalid `MASTER_PLUS` bucket as a `Rank`; duplicate champion picks across slots were allowed; the user slot showed a dead role select; pool champions in "Best overall" lacked the "In your pool" tag (SPECS §7.1); `poolUnavailable` reasons rendered as raw codes; `ChampionPicker` had a dangling `aria-controls` id and no dismiss handling; list titles were duplicated; pool import validation was untested.
- Fixed on `feature/t-029-to-t-034` with regression coverage (`parsePoolImport`, `championsForSlot`, `--out` and `latest.json` guard tests, card pool-tag render tests).

### B-051 — Draft flow data and validation review findings — FIXED

- The web loader used incorrect paths for patch-relative manifest files and did not publish manual champion tags in all runtime/deploy paths.
- Recommendation data was not schema-validated or fully wired; pool edits were not persisted, all role pools could affect Support, and storage/engine failures were not clearly surfaced.
- Pagination did not reset with draft changes, and unavailable pool entries did not display their effective sample size.
- The unvalidated-model banner could disappear based on a raw loss comparison before the D-023 paired-bootstrap gate passed.
- The backtest baseline included holdout information and its game thresholds/counts used participant rows rather than matches.
- Fixed in T-035 with regression coverage. Backtest reports remain `unvalidated` until the paired-bootstrap gate is implemented.

### B-050 — Reserved-role ally reappears through an unfixed duplicate slot — FIXED

- Severity / Area: S3 / engine
- Steps to reproduce: `userRole = SUPPORT`, allies `[{ championId: 235 }, { championId: 235, role: 'SUPPORT' }]` (either order) with roleProb `{SUPPORT: 0.6, ADC: 0.4}`, then call `resolveKnownSlots(..., ['SUPPORT'])`.
- Expected / Actual: the champion is fixed to the user's role, so it must give no pair or lane effect; instead the unfixed copy survived and was inferred ADC.
- Environment (OS, Node version, patch): any; engine-level bug, patch-independent.
- Suspected cause: the B-043 fix filtered reserved-role fixed slots before `dedupeTeamSlots`, which reversed its fixed-role-wins priority.
- Fix (commit/ticket): `resolveKnownSlots` dedupes first, then drops slots fixed to a reserved role (D-050).
- Verification: `packages/engine/src/recommend-slots.test.ts` — "drops a reserved-role ally even when an unfixed duplicate exists" (both orders); fails with the old filter order and passes now.

### B-049 — Role-prob export residual can go to a tiny role; duplicate validation; name clash — FIXED

- Severity / Area: S4 / etl
- Steps to reproduce: export role probabilities for a champion whose last surviving role (row order) is tiny while rounding produces a nonzero residual, e.g. `{SUPPORT: 0.7, TOP: 0.1500005, ADC: 0.1499995}`.
- Expected / Actual: the largest surviving role should absorb the rounding residual; instead the residual always went to the last surviving role, which could push a marginal role to <= 0 or make a tiny role the residual target. `computeRoleProb` also clashed by name with `aggregate.ts`'s `computeRoleProb`, and `roleProbFile` re-validated the map a second time.
- Environment (OS, Node version, patch): any; export-layer bug.
- Suspected cause: the residual was assigned positionally (`index === entries.length - 1`) instead of by magnitude.
- Fix (commit/ticket): renamed to `exportRoleProbabilities`; the largest surviving probability (first in row order on ties) absorbs the residual; removed the duplicate schema validation in `roleProbFile`.
- Verification: `region-and-config.test.ts` — "assigns the rounding residual to the largest surviving role (B-049)" fails with the old positional rule and passes now; the equal-thirds rounding test updated to the largest-role residual.

### B-048 — DB-reading commands bypass `openDb` and duplicate path logic — FIXED

- Severity / Area: S3 / etl
- Steps to reproduce: run `pnpm etl aggregate` or `pnpm etl derive-roles` on a database whose `_migrations` table is behind the migration files.
- Expected / Actual: the command should refuse and tell the user to migrate first; instead it ran on a stale schema. Each DB-reading command also re-implemented path resolution instead of using `config/paths.ts`.
- Environment (OS, Node version, patch): any.
- Suspected cause: local `resolveDbPath()` copies and ad-hoc `new Database(...)` calls in `commands/aggregate.ts`, `commands/derive-roles.ts`, `commands/export.ts`, `commands/status.ts`.
- Fix (commit/ticket): `config/paths.ts` gained `DB_ENV_VAR`, `DEFAULT_DB_FILENAME` and `dbPathFromEnv()`; commands share it. `aggregate` opens via `openDb` and `derive-roles` opens read-only; both throw a `CliError` when `getMigrationStatus(db).pending > 0` ("Database schema is out of date (N pending migration(s)); run `pnpm etl migrate` first."). The aggregate output prints one summary line `Aggregated role probabilities: X row(s) for Y champion(s) written to role_prob.` instead of per-row lines.
- Verification: `commands/aggregate.test.ts` — "refuses to run on a database with pending migrations (B-048)" fails before (resolved instead of rejecting) and passes now.

### B-047 — Rune aggregation silently ignores a missing/invalid tags file — FIXED

- Severity / Area: S3 / etl
- Steps to reproduce: run `pnpm etl aggregate` with `data/manual/champion-tags.json` missing, unparseable, or failing `championTagsMapSchema`.
- Expected / Actual: the aggregation should fail loudly; instead `loadChampionTags()` swallowed every error and returned an empty map, degrading every enemy damage mix to `mixed` silently.
- Environment (OS, Node version, patch): any.
- Suspected cause: a bare `try { JSON.parse(readFileSync(...)) } catch { return new Map(); }`.
- Fix (commit/ticket): `AggregateRunesOptions.tagsPath` (default `data/manual/champion-tags.json`); the file is parsed and validated with `championTagsMapSchema`, and any failure throws `Cannot load champion tags from <path>: <reason>`.
- Verification: `aggregate-runes.test.ts` — "champion tags loading (B-047)": nonexistent path, invalid JSON and schema-invalid content all threw nothing before and throw now.

### B-046 — `derive-roles` keeps any role with probability > 0 — FIXED

- Severity / Area: S3 / etl
- Steps to reproduce: `deriveChampionRoles({ '412': { SUPPORT: 0.97, TOP: 0.03 } })`.
- Expected / Actual: roles should match the engine's candidate threshold; instead any probability > 0 kept the role (`['TOP', 'SUPPORT']` for a 3% TOP pick).
- Environment (OS, Node version, patch): any.
- Suspected cause: the derivation used `> 0` instead of the shared `roleProbThreshold`.
- Fix (commit/ticket): `deriveChampionRoles`/`applyDerivedRoles` keep roles with `prob >= minProb` (default `DEFAULT_RECOMMEND_CONFIG.roleProbThreshold`), canonical order; a champion with no qualifying role keeps its single highest-probability role.
- Verification: `derive-roles.test.ts` — "drops roles below the role-probability threshold (B-046)", "keeps the single highest-probability role when none reaches the threshold", "honors an explicit minimum probability"; all failed before and pass now.

### B-045 — CLI help lists `export` as planned and pads to ~117 chars — FIXED

- Severity / Area: S3 / etl
- Steps to reproduce: `pnpm etl help`.
- Expected / Actual: implemented commands should not appear under "Target state commands"; instead `export` (already implemented) was listed as planned, and the single-line layout padded every row to the longest usage (~117 chars).
- Environment (OS, Node version, patch): any.
- Suspected cause: stale `PLANNED_COMMANDS` entry and width-computed `padEnd` layout.
- Fix (commit/ticket): `PLANNED_COMMANDS` now lists only `backtest`; `formatHelp` uses a two-line layout (usage line, then a 6-space-indented description line) with no width computation. Stale `cli.ts` header: `DRAFTORB_DB_PATH` overrides the SQLite path for every database command.
- Verification: `commands/shared.test.ts` (new) — planned section lists `backtest` and not `export`, every implemented command appears, and each description sits on its own indented line.

### B-044 — Retry pass for unenriched matches is not awaited — FIXED

- Severity / Area: S2 / etl
- Steps to reproduce: seed a stored match with `enriched = 0` and 10 participants, call `await ingestMatches(...)`, and check `enriched` immediately after it resolves.
- Expected / Actual: the retry pass should finish before `ingestMatches` returns; instead `void reprocessUnenrichedMatches(...)` floated, so the match was still `enriched = 0` right after the await — and when `ingestMatches` owns the DB, the `finally` closes the connection under the running pass after its first network await.
- Environment (OS, Node version, patch): any.
- Suspected cause: fire-and-forget `void` on the async retry pass inside the `try`/`finally`.
- Fix (commit/ticket): `await reprocessUnenrichedMatches(...)` inside the `try`. Hard-coded `minChampGames` defaults (`30` in two places in `matches.ts`, `DEFAULT_MIN_CHAMP_GAMES` in `enrichment.ts`) now use `DEFAULT_CONFIG.minChampGames` from `@draftorb/engine`.
- Verification: `matches.test.ts` — "awaits the unenriched-match reprocess pass before returning (B-044)": `expected +0 to be 1` before the fix, passes now.

### B-043 — Ally role inference can assign the user's own role — FIXED

- Severity / Area: S2 / engine
- Steps to reproduce: `userRole = SUPPORT`, an unfixed ally whose roleProb prefers SUPPORT (e.g. Senna, `{SUPPORT: 0.6, ADC: 0.4}`), then call `recommend` and inspect the candidate's reasons.
- Expected / Actual: the ally must be inferred to its best non-user role (ADC) and produce its synergy reason; instead it was inferred SUPPORT, the ally self-role influence is `null` -> 0, and the synergy vanished (verified ~+9.26pp lost).
- Environment (OS, Node version, patch): any; engine-level bug, patch-independent.
- Suspected cause: `recommend` called `resolveKnownSlots(input.allies, ...)` -> `inferRoles` with all 5 roles available, so the user's occupied role was assignable to allies.
- Fix (commit/ticket): `inferRoles`/`resolveViableSubset`/`resolveKnownSlots` accept excluded/reserved roles; `recommend` passes `[userRole]` for the ally team (D-050). An ally fixed to `userRole` is dropped from role-dependent layers but still counts for comp and stays excluded from candidates.
- Verification: new unit tests in `roles.test.ts` and `recommend-slots.test.ts`, a recommend-level regression in `recommend-pairs.test.ts`, and golden fixture `support_ally_flex_reserved_role.json`; all failed before the fix and pass after.

### B-042 — Explicit patch exports can mislabel aggregates — FIXED

- Severity / Area: S3 / etl
- Expected / Actual: an explicit patch different from the latest stored match patch must warn that the aggregate data may not represent the requested patch; the exporter previously accepted the label silently.
- Fix (commit/ticket): exporter warns on the mismatch (T-019 review).

### B-041 — Backup cleanup failure reports a successful publish as failure — FIXED

- Severity / Area: S2 / etl
- Expected / Actual: once the new patch directory is published, a failure deleting the previous backup must not make the export appear unpublished; the backup must be retained and the cleanup issue surfaced as a warning.
- Fix (commit/ticket): `publishTempDir` returns a warning and keeps the backup; deterministic failure-injection test (T-019 review).

### B-040 — Explicit region suppresses mixed-platform warning — FIXED

- Severity / Area: S3 / etl
- Expected / Actual: aggregates combine all platforms regardless of the manifest region label, so the exporter must warn about mixed-platform data even when `--region` is explicit.
- Fix (commit/ticket): mixed-platform warning now explains that region labels do not filter data (T-019 review).

### B-039 — Role probability rounding can violate the sum invariant — FIXED

- Severity / Area: S3 / etl
- Expected / Actual: independently rounding each probability to six decimals could produce a sum outside the schema tolerance.
- Fix (commit/ticket): rounding residual is applied to the largest probability and the result is validated against the shared schema (T-019 review).

### B-038 — Rune exports merge rank buckets — FIXED

- Severity / Area: S2 / etl
- Expected / Actual: rank-weighted rune contexts must retain their source bucket; grouping only by context key and level combined distinct populations.
- Fix (commit/ticket): `rankBucket` is included in each context and its grouping key; manifest schema version is 3 (T-019 review, D-049 PROPOSED).

### B-037 — Pair exports serialize the row owner's role — FIXED

- Severity / Area: S2 / etl
- Expected / Actual: pair tuple role means the paired champion's role, but the exporter previously serialized `my_role`.
- Fix (commit/ticket): pair SQL selects and serializes `other_role` for ally and enemy tuples (T-019 review).

### B-036 — Catalog updates leave stale manifest checksums — FIXED

- Severity / Area: S2 / etl
- Steps to reproduce: export a patch, then run `pnpm etl static` or `pnpm etl derive-roles` for that patch.
- Expected / Actual: consumers must not see a manifest whose catalog hashes describe older content; catalog writers previously changed listed files without updating or invalidating the manifest.
- Environment (OS, Node version, patch): any, Node.js 22.
- Logs / screenshot: regression tests assert that static import and role derivation remove the existing manifest before updating catalogs.
- Suspected cause: catalog writers operated independently of the manifest created by export.
- Fix (commit/ticket): both catalog-writing paths now invalidate the patch manifest before changing catalog files (T-019 review).

### B-035 — Export removes static catalogs and role-derivation snapshots — FIXED

- Severity / Area: S2 / etl
- Steps to reproduce: import static data, run `derive-roles`, then export the same patch.
- Expected / Actual: exports must retain the Data Dragon catalogs and derivation snapshots; atomic publication previously replaced the whole patch directory with only statistical export files.
- Environment (OS, Node version, patch): any, Node.js 22.
- Logs / screenshot: exporter regression verifies catalog retention, catalog checksums, and preservation of bootstrap/derived snapshots.
- Suspected cause: staged export contents omitted pre-existing catalog and derivation files.
- Fix (commit/ticket): export copies available `champions.json`, `items.json`, and `runes.json` into the published tree and hashes them in the manifest; role snapshots are retained but are not manifest entries (T-019 review).

### B-034 — Export stale-file test assumes POSIX recursive path separators — FIXED

- Severity / Area: S3 / etl
- Steps to reproduce: run `pnpm vitest run packages/etl/src/export/atomic.test.ts` on Windows.
- Expected / Actual: the stale-file regression should compare the same relative file paths on every platform; Windows `readdirSync(..., { recursive: true })` returns backslash-separated relative paths, so the POSIX expected paths did not match.
- Environment (OS, Node version, patch): Windows, Node.js 22.
- Suspected cause: the test compared recursive `readdirSync` paths directly to slash-separated literals.
- Fix (commit/ticket): normalize recursive relative paths to forward slashes before asserting the exported file layout (T-019 verification follow-up).
- Verification: focused `atomic.test.ts` and `pnpm check`.

### B-035 — Export review findings (role-prob rounding, empty builds, publish cleanup, static catalogs) — FIXED

- Severity / Area: S2 / etl
- Steps to reproduce: export a champion with three equal role probabilities; export a champion whose build items all fail `exportMinGames`; make backup removal fail after publish; run `pnpm etl static <patch>` then `pnpm etl export <patch>`.
- Expected / Actual: probabilities should sum to 1 within 1e-6 (three `0.333333` values failed the shared schema); no build file for unqualified champions (an empty `contexts` file was emitted); a live publish should not be reported as failed (backup `rmSync` errors propagated); static catalogs should survive and be listed in the manifest (publishing replaced the patch directory and deleted them).
- Environment (OS, Node version, patch): any OS, Node.js 22.
- Suspected cause: independent rounding per role; no empty-contexts check in builds; backup removal inside `finally`; whole-directory publish ignored files owned by `pnpm etl static`.
- Fix (commit/ticket): residual assignment + schema validation in `role-prob.ts`; skip empty build files; post-publish cleanup returns a warning; static catalogs carried into the temp tree. Also added warnings for mixed-platform data with `--region` and for exporting a patch other than the database's latest (T-019 review follow-up).
- Verification: new tests in `atomic.test.ts`, `builds.test.ts`, `region-and-config.test.ts`; `pnpm check`.

### B-033 — Baseline `games` column not populated by ETL aggregation — FIXED

- Severity / Area: S3 / engine
- Steps to reproduce: run `pnpm etl aggregate` and inspect `baseline.games` — defaults to 0, `insufficientData.rawGames` never reported.
- Expected / Actual: the raw match count per baseline row should be populated so `insufficientData` can report sample size (SPECS §7, D-030 item 9).
- Fix (commit/ticket): T-016 — `aggregateBaseline` populates `wins_w`, `games_w`, `games_w2` and `games` (raw contributing match count) per (champion, my_role, rank_bucket) row; `games` defaults to 0 on empty tables and is exported as the 6th baseline column (migration 008).
- Verification: `packages/etl/src/aggregate-baseline.test.ts` asserts weighted counts and `n_eff` on toy data.

### B-032 — Reason level mapping drops strong positive effects and badges empty samples — FIXED

- Severity / Area: S3 / engine
- Steps to reproduce: call `mapDeltaPpToLevel(4.5, 50)` and `mapDeltaPpToLevel(1.1, 0)`.
- Expected / Actual:
  - Expected: `4.5@50` falls back to L1 (L2/L3 need `n_eff >= 100`); `1.1@0` is lowData and maps to 0 (SPECS §5).
  - Actual: `4.5@50` returned 0 (the L2/L3 branches exited before the L1 check); `1.1@0` returned +1 (the positive L1 branch ignored `n_eff`).
- Environment (OS, Node version, patch): any.
- Logs / screenshot: regression tests in `packages/engine/src/levels.test.ts` (`mapDeltaPpToLevel`).
- Suspected cause: early returns on the L2/L3 thresholds; no `minGames` input to the mapper.
- Fix (commit/ticket): T-022 review — `mapDeltaPpToLevel(deltaPp, nEff, minGames)` returns 0 for lowData (both signs), and positive deltas below 100 `n_eff` fall back to L1.

### B-031 — Pair and lane terms below `minGames` still alter scores — FIXED

- Severity / Area: S2 / engine
- Steps to reproduce: call `pairTerm(10, 10, 40, 0.5, eps)` with `minGames = 25`.
- Expected / Actual:
  - Expected: 0 (SPECS §5 low-data rule: a term with `n_eff < minGames` is 0).
  - Actual: a positive correction; only `gamesE <= 0` was gated.
- Environment (OS, Node version, patch): any.
- Logs / screenshot: regression tests in `packages/engine/src/levels.test.ts` (`pairTerm` at `minGames - 1` / `minGames`, TOP chain lowData fallback).
- Suspected cause: `pairTerm` had no `minGames` parameter; no gated lane-term helper existed.
- Fix (commit/ticket): T-022 review — added `isLowData`, a `minGames` parameter on `pairTerm`, and a gated `laneTerm`.

### B-030 — Enriched ranks not persisted to participant rows — FIXED

- Severity / Area: S2 / etl
- Steps to reproduce: run enrichment on a match with an unknown bot-lane participant whose rank is fetched via league-v4.
- Expected / Actual:
  - Expected: `participants.rank_score` for the fetched player is updated to the new rank_score.
  - Actual: only `players.rank_score` was updated; the `participants` row stayed NULL, leaving match-level rank averages inconsistent with per-participant rank data.
- Fix (commit/ticket): T-014 — added `updateParticipantRank` statement in `enrichment.ts`; `enrichBotLaneRanks` now writes the fetched rank_score (or NULL for unranked) into the corresponding participant row.

### B-029 — Champion game counts not refreshed on earlier match rows — FIXED

- Severity / Area: S3 / etl
- Steps to reproduce: ingest two matches with the same (puuid, champion) pair.
- Expected / Actual:
  - Expected: both participant rows for that (puuid, champion_id) have `champion_games` = 2 after the second match is stored.
  - Actual: the first row kept its stale count (1) because only the current match's row was updated.
- Fix (commit/ticket): T-014 — added `updateChampionGamesAll` statement; after the mastery loop, `enrichMasteryForParticipants` refreshes `champion_games` on every row for each (puuid, champion_id) pair.

### B-028 — Unranked players selected as ingestion seeds corrupt rank averages — FIXED

- Severity / Area: S2 / etl
- Steps to reproduce: cache an unranked bot-lane player (rank_score NULL in `players`), then run match ingestion.
- Expected / Actual:
  - Expected: unranked players are excluded from the seed list for match listing and their NULL score is never used in `rankSummary`.
  - Actual: the seed query selected all players regardless of NULL rank_score; a NULL score flowing into `rankSummary` was treated as 0, skewing `avg_rank_score` and inflating `rank_known_count` (and listing matches for players outside the ranked pool).
- Fix (commit/ticket): T-014 — the seed query in `matches.ts` now filters `rank_score IS NOT NULL`; `createRankLoader` (already in `matches-store.ts`) skips NULL entries when building the rank map, and `rankSummary` only counts known ranks.

### B-027 — Recommendation constants injectable via `RecommendConfig` — FIXED

- Severity / Area: S3 / engine
- Expected / Actual: `W_COMP`, `W_BLIND`, `BLIND_WORST_CASE_FACTOR`, `HARD_COUNTER_DELTA_PP` and `LANE_GROUPS` were module constants; they must be injectable via `RecommendConfig` for T-027.a tuning.
- Fix (commit/ticket): T-023 — all five moved to `RecommendConfig`/`DEFAULT_RECOMMEND_CONFIG`. (Moved here from the Open table where it was already marked FIXED; see the duplicate-ID note above.)

### B-027 — Transient enrichment failures become permanent gaps (no retry on duplicates) — FIXED

- Severity / Area: S2 / etl
- Steps to reproduce: store a match, then have a mastery or rank HTTP call fail transiently (429/5xx) during `enrichParticipants`.
- Expected / Actual:
  - Expected: the next ingestion run re-attempts enrichment for the stored match.
  - Actual: `persistAcceptedMatch` committed the match and cursor before enrichment; on retry the match hit the duplicate branch which skipped enrichment entirely, so NULL `mastery_points`/`rank_score` were never recovered.
- Fix (commit/ticket): T-014 — migration 007 adds an `enriched` flag to `matches` (default 0); `processMatch` runs enrichment after storing and marks the match enriched only when `summary.failures === 0`; the duplicate path checks `enriched` and re-runs enrichment (loading participants from storage) for any match that was not fully enriched.

### B-026 — Engine `shrink()` returns NaN for empty contexts with zero prior strength — FIXED

- Severity / Area: S3 / engine
- Steps to reproduce: call `shrink(0, 0, 0, 0.55)` (or any zero-prior-strength empty context).
- Expected / Actual:
  - Expected: returns the prior `q` (0.55), the sensible fallback when there is no evidence and no prior strength.
  - Actual: `shrink` computed `(0 + 0 * 0.55) / (0 + 0) = 0 / 0 = NaN`; a valid zero-strength config could poison predictions for empty contexts.
- Environment (OS, Node version, patch): any.
- Logs / screenshot: regression test added in `packages/engine/src/weighting.test.ts` — "returns the prior q when both evidence and prior strength are zero".
- Fix (commit/ticket): T-020 — `shrink` now returns `q` when `gamesE + k <= 0` before dividing. No other bugs were identified during T-020 session.

### B-016 — Bug ID B-007 is used for two different fixed bugs — FIXED

- Severity / Area: S4 / docs
- Steps to reproduce: search `docs/BUGS.md` for `### B-007`.
- Expected / Actual:
  - Expected: every bug has a unique ID.
  - Actual: "Seed rank was excluded from rank reliability counts" and "Invalid match responses left the ingestion cursor stuck" both used B-007.
- Environment (OS, Node version, patch): n/a.
- Logs / screenshot: n/a.
- Suspected cause: two parallel branches (PR B and PR C) each picked the next free ID.
- Fix (commit/ticket): B-016 — kept B-007 for "Seed rank was excluded from rank reliability counts"; renumbered the duplicate to B-025 ("Invalid match responses left the ingestion cursor stuck") with the title note "(formerly a duplicate B-007)"; removed B-016 from the Open table and Open detailed section. `pnpm check` not affected (docs-only change).

### B-011 — Shared reason and rank-bucket schemas diverge from SPECS §3/§7 (T-002.b scope expanded to include them) — FIXED

- Severity / Area: S2 / shared
- Steps to reproduce: compare `reasonSchema`, `manifestSchema.rankBuckets` and `supportPairEntrySchema` in `packages/shared/src/index.ts` with SPECS §3 and §7, then with the T-002.b ticket scope (retired backlog, history: see git log).
- Expected / Actual:
  - SPECS §7: `Reason.with` should be `ChampionId[]` (a `lane` reason references the lane-group champions, two for `lane_vs` and three for `lane_full`) and `Reason.lowData: boolean` should be present; the schema has a single optional `with: ChampionId` and no `lowData`.
  - SPECS §3: rank buckets merge MASTER, GRANDMASTER and CHALLENGER into one bucket; `rankBuckets` and the pair-entry bucket use the 10-value `rankSchema` instead of the 8 buckets.
  - T-002.b adds the `lane` reason type, `games_w2`, `insufficientData` and the pool fields, but none of the above, so the engine (T-023) cannot emit a valid `lane` reason even after T-002.b.
  - To clarify in SPECS: `Reason.n` and `reliability.games` are integers in the schema, while every threshold uses a real-valued `n_eff`; state whether these fields carry raw games or `n_eff`.
- Environment (OS, Node version, patch): n/a (contract).
- Logs / screenshot: n/a.
- Suspected cause: T-002 predates D-021; the T-002.b parity list (D-011) was written from the new export layout, not from SPECS §7.
- Fix (commit/ticket): spec + T-002.b scope; implementation in T-002.b. Resolved three owner choices (D-027): `Reason.n` and `Recommendation.reliability.games` carry `n_eff` (a real number); the merged apex bucket is `MASTER_PLUS`; `role-prob.json` is sparse (`z.partialRecord` in zod 4) with probabilities summing to 1 per champion (tolerance 1e-6). SPECS §3 now defines the 8 buckets and states exports + manifest use them; SPECS §7 states `n`/`games` carry `n_eff`; DATA_MODEL documents the sparse role-prob shape, zod-4 `z.partialRecord` requirement, and the sum-to-1 invariant; T-002.b scope and acceptance now include `Reason.with: ChampionId[]`, `Reason.lowData`, `rankBucketSchema`, the role-prob shape, and the sum check.

### B-015 — Node 20 is documented as supported but better-sqlite3 segfaults on Node 20 — FIXED

- Severity / Area: S3 / etl
- Steps to reproduce: on Node 20, run `pnpm test` (any test that opens SQLite) or directly load `better-sqlite3`: `node -e "require('better-sqlite3')"` from the `packages/etl` directory.
- Expected / Actual: before this fix, the project documents Node 20 as supported (AGENTS.md "Node.js 20+", SETUP.md "Node.js 20 LTS+", root `engines` `>=20.0.0`) / on Node 20.20.2, loading `better-sqlite3@13.0.3` segfaults with exit code 139 (`SIGSEGV`). The `better-sqlite3` 13.x release declares `engines.node: >=22` and ships no prebuilt binary compatible with Node 20. Node 22 works correctly: `pnpm check` passes all 141 tests.
- Environment (OS, Node version, patch): macOS, Node 20.20.2 and Node 22.23.4, `better-sqlite3` 13.0.3.
- Logs / screenshot: direct `node -e "require('better-sqlite3')"` from `packages/etl` exits with code 139 on Node 20; `pnpm check` passes on Node 22 (15 test files, 141 tests passed).
- Suspected cause: `better-sqlite3` 13.x prebuilt binary / N-API mismatch for Node 20.
- Fix (commit/ticket): B-015 — Applied the owner's Node policy [B] (require Node 22): raised `engines.node` to `>=22.0.0` in `package.json`; updated AGENTS.md rule 2 to "Node.js 22+"; updated docs/SETUP.md (Prerequisites, Troubleshooting) and docs/ARCHITECTURE.md (Stack); aligned `@types/node` from `^26.x` to `^22.x` to match the Node 22 minimum; kept CI on Node 22 only with `node-version: ${{ matrix.node-version }}`; recorded D-026 and the D-025 correction in DECISIONS.md. Verified `pnpm check` passes on Node 22. Node 20 is no longer a supported runtime.

### B-024 — Engine purity ESLint guard has no regression test — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S4 / engine, docs
- Steps to reproduce: remove a restricted global (e.g. `process`) from the `no-restricted-globals` rule in `eslint.config.mjs`, then run `pnpm lint` and `pnpm test`.
- Expected / Actual:
  - Expected: an automated test catches the regression and fails CI.
  - Actual: no test exercised the ESLint purity guards, so CI stayed green even after the temporary `process.cwd()` probe was removed during the B-017 fix session.
- Environment (OS, Node version, patch): any.
- Logs / screenshot: none prior to this fix.
- Suspected cause: the B-017 fix verified purity by hand with a throwaway probe in `packages/engine/src/hello.ts` that was deleted before commit, leaving no automated regression test.
- Fix (commit/ticket): B-024 — added `packages/engine/src/lint-regression.test.ts`, a vitest suite that writes fixture files into `packages/engine/src/__lint_test__/`, lints them via the ESLint Node API, and asserts the specific `ruleId` of each error: `no-restricted-imports` for bare `crypto`/`net`/`node:crypto` imports (B-022, with the imported symbols used to avoid false positives from `no-unused-vars`); `no-restricted-syntax` for `Date()` and `new Date()` (B-023); `no-restricted-globals` for `process.cwd()` and `no-restricted-properties` for `Math.random()` (B-017); and a pure `add(a, b)` function produces zero errors (guards against overblocking). Added ESLint test-file overrides so `*.test.ts` files in engine/shared are not subject to the production purity rules. `pnpm check` — 15 test files, 141 tests passed.

### B-023 — Unseeded `Date()` call escapes the engine lint guard — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S3 / engine
- Steps to reproduce: add `export const probe = Date();` to a file in `packages/engine/src`, then run `pnpm lint`.
- Expected / Actual:
  - Expected: `Date()` (a call expression returning the current time as a string) is rejected by the engine purity rules.
  - Actual: the `no-restricted-syntax` rule only matched `NewExpression[callee.name='Date'][arguments.length=0]` (i.e. `new Date()`), so the zero-argument `Date()` call passed both lint and typecheck, allowing non-deterministic time access in an engine that must produce identical outputs for identical inputs.
- Environment (OS, Node version, patch): any.
- Logs / screenshot: before the fix, `Date()` produced no lint error; `new Date()` was already rejected.
- Suspected cause: the selector only covered the `new Date()` form, not the `Date()` call form.
- Fix (commit/ticket): B-023 — added a `CallExpression[callee.name='Date'][arguments.length=0]` selector with the same purity message to the `no-restricted-syntax` rule in `eslint.config.mjs`. Verified by the regression test in B-024. `pnpm check` — green.

### B-022 — Bare Node built-in imports escape the engine guard — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S2 / engine
- Steps to reproduce: add `import { createHash } from "crypto";` to a file in `packages/engine/src`, then run `pnpm lint`.
- Expected / Actual:
  - Expected: any bare Node built-in import specifier (e.g. `crypto`, `net`, `tls`, `events`) and any `node:*` import is rejected by `no-restricted-imports`.
  - Actual: the pattern list only covered `node:*` (the `node:` prefix form) plus a handful of manually listed bare names (`fs`, `fs/*`, `path`, `os`, `child_process`, `http`, `https`, `better-sqlite3`). A bare `crypto` import was not in the list, so `import { createHash } from "crypto"` passed lint while also type-checking (Node typings reach the engine through Vitest, see B-021).
- Environment (OS, Node version, patch): any.
- Logs / screenshot: before the fix, `import { createHash } from "crypto"` produced no lint error; after the fix it reports `no-restricted-imports`.
- Suspected cause: the pattern list was a manual subset, not the complete set of Node built-in modules.
- Fix (commit/ticket): B-022 — replaced the manual subset with a comprehensive list of every Node built-in module specifier in both forms (`module` and `module/*` for subpaths, plus `node:*` for the prefix form) in the `no-restricted-imports` rule for both `packages/engine/**/*.ts` and `packages/shared/**/*.ts`. The list covers `assert`, `async_hooks`, `buffer`, `child_process`, `cluster`, `console`, `constants`, `crypto`, `dgram`, `diagnostics_channel`, `dns`, `domain`, `events`, `fs`, `http`, `http2`, `https`, `inspector`, `module`, `net`, `os`, `path`, `perf_hooks`, `process`, `punycode`, `querystring`, `readline`, `repl`, `stream`, `string_decoder`, `sys`, `timers`, `tls`, `trace_events`, `tty`, `url`, `util`, `v8`, `vm`, `wasi`, `worker_threads`, `zlib`, and `better-sqlite3`. Verified by the regression test in B-024. `pnpm check` — green.

### B-017 — Node type definitions are visible to the pure engine and shared packages — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S3 / engine
- Steps to reproduce: add `process.cwd()` or `Buffer.from('x')` to a file in `packages/engine/src`, then run `pnpm typecheck` and `pnpm lint`.
- Expected / Actual: AGENTS.md rule 3 (no Node APIs in the engine) is enforced by tooling / the root devDependency `@types/node` was visible to every package because `packages/engine/tsconfig.json` and `packages/shared/tsconfig.json` did not set `"types": []`, and `eslint.config.mjs` had no `no-restricted-imports`, `no-restricted-globals` or `no-restricted-properties` rules for the engine. Such code type-checked and linted cleanly (not run).
- Environment (OS, Node version, patch): any.
- Logs / screenshot: `node_modules/@types/node` exists at the repository root.
- Suspected cause: D-014 assumed that `"types": ["node"]` in `packages/etl` keeps Node types out of the engine; TypeScript loads every visible `@types` package when `types` is not set.
- Fix (commit/ticket): B-017 — added `"types": []` to the `compilerOptions` of `packages/engine/tsconfig.json` and `packages/shared/tsconfig.json` (disabling `@types` auto-inclusion, the mechanism described in the suspected cause), and added ESLint blocks in `eslint.config.mjs` for `packages/engine/**/*.ts` (`no-restricted-imports` for `node:*`, `fs`, `fs/*`, `path`, `os`, `child_process`, `http`, `https`, `better-sqlite3`; `no-restricted-globals` for `process`, `Buffer`, `__dirname`, `__filename`, `require`, `window`, `document`, `localStorage`, `fetch`; `no-restricted-properties` for `Date.now` and `Math.random` with message "engine must be pure: pass time and seeds in through config"; `no-restricted-syntax` for `new Date()`). A second block covers `packages/shared/**/*.ts` with the same `no-restricted-imports` rule. Verification: `process.cwd()` and `Math.random()` in `packages/engine/src/hello.ts` are both rejected by `pnpm lint` (`no-restricted-globals` / `no-restricted-properties`); the probe was then removed and `pnpm check` is green. Note: `pnpm typecheck` does not itself reject `process.cwd()` in engine production files because the engine test file (`hello.test.ts`) imports `vitest`, whose type declarations import `node:vm` and load `@types/node` globals into the same `tsc` program — see B-021 for this residual limitation; ESLint is the comprehensive enforcement. `pnpm check` — 14 test files, 133 tests passed.

### B-018 — B-014 was still listed in the Open section and table while its fix was complete — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S4 / docs
- Steps to reproduce: search `docs/BUGS.md` for `### B-014` and for `B-014` in the Open table.
- Expected / Actual:
  - Expected: a FIXED bug has its detailed entry under `## Fixed` and is absent from the Open table and `## Open` detailed section.
  - Actual: B-014 appeared in the Open table with status FIXED and retained a detailed entry under `## Open`, with no entry under `## Fixed`.
- Environment (OS, Node version, patch): n/a.
- Logs / screenshot: line 13 of the Open table and the detailed entry under `## Open`.
- Suspected cause: B-014 was fixed in the 2026-10-28 session (commit `5160711`) but was never moved from `## Open` to `## Fixed`; only its status flag in the Open table and header was changed to FIXED.
- Fix (commit/ticket): B-018 — removed B-014 from the Open table and the `## Open` detailed section, and moved its detailed entry into `## Fixed` at the top of the fixed list. Verified B-014 appears only once in BUGS.md (under `## Fixed`).

### B-014 — CLI accepts malformed numeric options and unknown tier names — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S3 / etl
- Steps to reproduce:
  1. `pnpm etl matches --per-player=20abc --limit=1.5 --queue=420x`
  2. `pnpm etl players --tiers=DIAMND --quota=DIAMND:100`
- Expected / Actual: malformed ingestion options fail as usage errors (exit 2)
- Environment (OS, Node version, patch): any.
- Logs / screenshot: moved parsing to `packages/etl/src/cli-args.ts` with strict validation.
- Suspected cause: only `--quota` values got strict validation in T-013.b; the `matches` numeric flags and the tier names were not covered.
- Fix (commit/ticket): B-014 — added `cli-args.ts` with `parseStrictPositiveInt` (only `/^\d+$/`, safe integers > 0), `parseTierList` (upper-cased, deduplicated, validated against `rankSchema.options`), `parseQuotaList` (nonnegative integers, tier must be in `rankSchema.options`); all errors are `UsageError` naming the flag/bad value. Wired into `cli.ts`. Added tests in `cli-args.test.ts`. Smoke tests confirm exit code 2 before network calls. (T-013.b follow-up)

### B-020 — cappedHasRejected checks unselected entries, falsely blocking tier completion — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S2 / etl
- Steps to reproduce: call `discoverPlayersByTier` for an EMERALD tier (quota 250) where Division I page 1 returns 100 entries — the first 63 all `EMERALD` (valid) and the remaining 37 all `GOLD` (wrong tier); Divisions II–IV return empty pages. Inspect `tierResults[0].status` and whether the second run re-fetches.
- Expected / Actual:
  - Expected: the tier is `complete` with `fetched: 63` (all selected entries are valid EMERALD), and the second run skips the tier without re-fetching.
  - Actual: `cappedHasRejected` scanned the entire `divisionEntries` array (all 100 entries) instead of only `divisionEntries.slice(0, perDivision)` (the 63 that are actually selected), so the 37 trailing GOLD entries set `cappedHasRejected = true`. This made `completed = false` → `status: 'partial'`, causing the tier to be re-fetched on every run despite collecting the full set of valid entries available.
- Environment (OS, Node version, patch): any.
- Logs / screenshot: `packages/etl/src/players.ts` — the `cappedHasRejected` check used `divisionEntries.some(...)` instead of `divisionEntries.slice(0, perDivision).some(...)`.
- Suspected cause: the B-019 fix checked all collected entries per division rather than only the `perDivision` slice that feeds into the tier filter and the final `entries` array.
- Fix (commit/ticket): B-020 — changed the `cappedHasRejected` check to `divisionEntries.slice(0, perDivision).some((e) => (e.tier ?? '').toUpperCase() !== normalizedTier)`, matching the entries that are actually retained. Regression test: mixed page with valid EMERALD entries followed by wrong-tier GOLD entries in a capped division, plus empty pages in the other divisions → `complete` with `fetched: 63` on the first run, `skipped` on the second run with no re-fetch. `pnpm check` — 14 test files, 133 tests passed.

### B-019 — Wrong-tier entries in a capped division still mark the tier complete — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S2 / etl
- Steps to reproduce: call `discoverPlayersByTier` for an EMERALD tier (quota 250) where Division I page 1 returns 100 entries all labeled `GOLD` (wrong tier) and Divisions II–IV return empty pages; inspect `tierResults[0].status`.
- Expected / Actual:
  - Expected: the tier is `partial` because a capped division (stopped at `perDivision` after a full page) returned entries that were rejected by the tier filter, so more valid entries may exist on subsequent pages and the tier must be retried.
  - Actual: `exhausted = divisionsExhausted > 0` was `true` (III–IV are exhausted), so `completed = rankedEntries.length >= quota || exhausted` was `true` even though `rankedEntries` was 0 after tier filtering. The tier was persisted as `complete` and skipped for `maxAgeDays` (7) despite collecting zero valid players.
- Environment (OS, Node version, patch): any.
- Logs / screenshot: `packages/etl/src/players.ts` — `getTierEntries` returned `exhausted: divisionsExhausted > 0` (line 190), and `discoverPlayersByTier` computed `completed = rankedEntries.length >= quota || exhausted` (line 298).
- Suspected cause: the B-013 fix changed `exhausted` from `divisionsExhausted === DIVISION_ORDER.length` to `divisionsExhausted > 0` to avoid endless retries when some divisions are exhausted and others are capped, but this did not account for capped divisions that returned entries later rejected by the tier/PUUID filter.
- Fix (commit/ticket): B-019 — `getTierEntries` now returns `cappedHasRejected: boolean` (true when any capped division—stopped at `perDivision`, not by an empty/short page—contributed entries later rejected by the tier filter or missing a puuid). `completed` becomes `rankedEntries.length >= quota || (exhausted && !cappedHasRejected)`, so a tier with rejected capped-division entries stays `partial` and is re-fetched on the next run. Regression test: wrong-tier full page in one division + empty pages in the rest → `partial` with `fetched: 0` on the first run, then `complete` with `fetched: 63` after the division returns right-tier entries. `pnpm check` — 14 test files, 132 tests passed.

### B-013 — Player discovery marks every fetched tier as completed — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S4 / etl
- Steps to reproduce: call `discoverPlayersByTier` for a tier whose pages return fewer players than its quota (for example an early empty page) and inspect `ingest_state`.
- Expected / Actual:
  - Expected: `completed` reflects whether the quota was reached or the league was exhausted, and `status: 'partial'` is reachable.
  - Actual: `completed = rankedEntries.length >= quota || pageCount > 0` is always true because `pageCount` is at least 1 after any fetch, so `partial` is dead code and the tier is skipped for `maxAgeDays` whatever was collected.
- Environment (OS, Node version, patch): any.
- Logs / screenshot: `packages/etl/src/players.ts` (`const completed = ...`).
- Suspected cause: tautological condition; reported in the PR B review ("player-discovery completion is marked after any page") but never logged here.
- Fix (commit/ticket): B-013 — `getTierEntries` now returns `{ entries, pageCount, exhausted }`; for apex tiers `exhausted` is always true, and for non-apex tiers `exhausted` is true when any division stopped on an empty or short page (the existing `< 100` rule) — meaning the league is exhausted for that division while other divisions are capped at `perDivision` and cannot contribute more. A tier is complete when its quota is reached OR any division is exhausted; otherwise it is `partial` and is re-fetched on the next run (not skipped for `maxAgeDays`). The `partial` path requires that all divisions received full pages (no exhaustion), so a tier whose pages return wrong-tier entries is still re-fetched. Added regression tests for quota reached (full pages, not exhausted), league exhausted below quota (short pages), all-divisions-capped with wrong tier → partial + re-fetch, and mixed exhausted/capped divisions → complete with no endless retries. `pnpm check` — 14 test files, 131 tests passed.

### B-012 — ETL file paths depend on the current working directory — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S3 / etl
- Steps to reproduce: see above.
- Expected / Actual: every default path resolves from resolveRepoRoot().
- Environment (OS, Node version, patch): any.
- Logs / screenshot: n/a.
- Suspected cause: CLI duplicated path logic; modules defaulted to process.cwd().
- Fix (commit/ticket): B-012 — route defaults through config/paths.ts.

### B-010 — API key redaction leaks most of a real `RGAPI-<uuid>` key — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S2 / etl (security)
- Steps to reproduce: `new RiotApiError('x', 400, 'https://euw1.api.riotgames.com/x', 'Invalid request: RGAPI-1a2b3c4d-1234-5678-9abc-def012345678')`, then inspect `message` and `responseBody`.
- Expected / Actual:
  - Expected: the whole key is replaced by `[REDACTED]`.
  - Actual: `redactSensitiveText()` first runs `redactPuuid()`, which truncates every run of 8+ hex characters and appends `…`. The key regex `/RGAPI-[A-Za-z0-9_-]+/` then stops at the inserted `…`, so the result is `[REDACTED]…-1234-5678-9abc-def01234…`: 20 of the 32 hex characters of the key leak. The 401/403 path (`redactPuuid(bodyText)` in `client.ts`) has the same problem.
- Environment (OS, Node version, patch): any; key format as in `.env.example` (`RGAPI-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`).
- Logs / screenshot: `packages/etl/src/riot/types.ts` (`redactSensitiveText`). The regression tests use `RGAPI-test-api-key-12345`, which has no 8-character hex run, so they cannot detect this.
- Suspected cause: the redaction order. Also, `redactPuuid()` only matched hex runs, while Riot PUUIDs are base64url-like strings, so it did not redact PUUIDs and mangled unrelated hex values.
- Fix (commit/ticket): B-010 — redact key patterns before any other transformation, renamed `redactPuuid` to `shortenPuuids` and fixed it to match whole 78-character base64url tokens (the verified PUUID length from fixture data), removed the redundant `redactPuuid()` call from the 401/403 path in `client.ts`, and added regression tests with a UUID-shaped key and a 78-character PUUID.

### B-006 — ETL review hardening gaps — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S2 / etl
- Steps to reproduce:
  1. Return an error response that echoes a Riot API key.
  2. Run an ingestion command with a misspelled option, malformed quota, or unsupported CLI platform.
  3. Call match or player ingestion directly without supplying a database handle.
- Expected / Actual:
  - Expected: credentials are redacted, transient per-player listing failures do not block later players, invalid CLI input stops before ingestion, and internally owned SQLite connections close on every exit path.
  - Actual: untrusted error bodies could retain credentials; CLI validation duplicated the platform list and accepted unknown flags/partial numeric quotas; direct ETL calls retained their database handles.
- Environment (OS, Node version, patch): macOS, Node 22, review follow-up to T-013.
- Logs / screenshot: `pnpm check` passed (10 files, 90 tests); CLI smoke tests returned usage exit code 2 for unknown flags, excess positionals, unsupported platforms, and malformed quotas.
- Suspected cause:
  - Error serialization, command argument validation, and database ownership were not consistently enforced at their boundaries.
- Fix (commit/ticket): T-013.b — recursively redact Riot key patterns in error fields, reuse the shared platform list, make ingestion argument parsing strict, validate quotas completely, isolate transient ID-listing failures, and close only internally owned SQLite connections in `finally`. Updated the documented schema-error policy and ignore coverage for raw ETL data.
- Follow-up (2026-10-26): redaction is incomplete for real UUID-shaped keys (B-010). The malformed `matches` and `players` options issue was fixed as B-014.

### B-007 — Seed rank was excluded from rank reliability counts — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S2 / etl
- Steps to reproduce:
  1. Ingest a match whose participant ranks are absent from `players`.
  2. Inspect `matches.rank_known_count`.
  3. Observe the seed player's rank is used for `avg_rank_score` but the count is zero.
- Expected / Actual:
  - Expected: the seed rank is included, so a stored match has `rank_known_count >= 1`; 1 means only the seed rank is known.
  - Actual: the fallback rank was omitted from the count, making the `unknownRankFactor` rule unreachable under the documented meaning.
- Environment (OS, Node version, patch): macOS, Node 20+, ETL ingestion.
- Logs / screenshot: `pnpm exec vitest run packages/etl/src/matches.test.ts` passes.
- Suspected cause:
  - The rank summary counted only database rows returned for match participants and reported zero when the fallback seed rank was used.
- Fix (commit/ticket): C3 — include the seed player's PUUID and fallback rank in `rankSummary`; regression coverage asserts every ingested match has at least one known rank.

### B-025 — Invalid match responses left the ingestion cursor stuck (formerly a duplicate B-007) — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S2 / etl
- Steps to reproduce:
  1. Return a persistent HTTP 404 for a match id in a player's snapshot.
  2. Rerun ingestion and inspect the player's cursor.
- Expected / Actual:
  - Expected: record the missing match as invalid, advance the cursor, and continue to later ids.
  - Actual: the failed id could remain at the cursor and block subsequent matches on every rerun.
- Environment (OS, Node version, patch): macOS, Node 20+, match ingestion.
- Logs / screenshot: `packages/etl/src/matches.test.ts` — “rejects persistent 404 match responses and continues to the next match”.
- Suspected cause:
  - Match fetch exceptions were not handled as permanent invalid responses in the cursor transaction.
- Fix (commit/ticket): B2 — classify HTTP 400/404 as invalid and transactionally persist the rejection with cursor advancement.

### B-008 — Riot schema failures returned untyped raw payloads — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S2 / etl
- Steps to reproduce:
  1. Provide a successful HTTP response with a payload that fails the supplied Zod schema.
  2. Call `RiotClient.request()` with that schema.
- Expected / Actual:
  - Expected: throw `RiotSchemaError` with the response URL and bounded issue details.
  - Actual: return the unvalidated payload through a generic type assertion.
- Environment (OS, Node version, patch): macOS, Node 20+, Riot client.
- Logs / screenshot: `packages/etl/src/riot/client.test.ts` — “throws RiotSchemaError when schema validation fails”.
- Suspected cause:
  - The response parser treated schema validation failure as a reason to return the original payload.
- Fix (commit/ticket): B1 — remove the raw-payload fallback and throw `RiotSchemaError` for schema mismatches.

### B-009 — Match participant payloads were discarded after ingestion — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S2 / etl
- Steps to reproduce:
  1. Ingest a valid ranked match.
  2. Inspect `participants` for that match.
- Expected / Actual:
  - Expected: persist all ten role-valid participant rows with the match.
  - Actual: the match row was stored but the participant payload was discarded.
- Environment (OS, Node version, patch): macOS, Node 20+, match ingestion.
- Logs / screenshot: `packages/etl/src/participants.test.ts` and `packages/etl/src/matches.test.ts` cover extracted rows, wins, transaction rollback, incomplete-match repair, and invalid layouts.
- Suspected cause:
  - Match ingestion stored summary metadata without extracting participant details.
- Fix (commit/ticket): C4 — extract participants and insert them atomically with the match.

### B-005 — ETL workspace build regression — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S1 / etl
- Steps to reproduce:
  1. Run `pnpm typecheck` on branch B.
  2. Observe unresolved ETL imports, missing exports, and a CLI import targeting absent `src/cli/main`.
- Expected / Actual:
  - Expected: the ETL package typechecks and the CLI starts.
  - Actual: the Riot client, match ingestion, and player discovery implementations were in the wrong source modules, and the CLI entrypoint targeted a missing module.
- Environment (OS, Node version, patch): macOS, branch B.
- Logs / screenshot: `pnpm check` passes after the repair (9 files, 85 tests).
- Suspected cause:
  - ETL source files were displaced during the recent refactor; match payloads also needed to be revalidated after the Riot client returned an unrecognized raw payload.
- Fix (commit/ticket): T-005 — restored the CLI and module placement, fixed relative imports, revalidated match payloads, and kept tier quotas distributed across divisions.

### B-004 — Migration transaction safety & lock hygiene — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S2 / etl
- Steps to reproduce:
  1. Run `migrate(db)` against a database with multiple migration files.
  2. Observe the old loop pattern that wrapped every migration in `BEGIN IMMEDIATE` even when already applied.
  3. Trigger a failure inside a migration or let a database error occur while a transaction is active.
- Expected / Actual:
  - Expected: pending migrations are checked under a write lock only when needed, original errors are preserved, and already-applied migrations do not cause needless write contention.
  - Actual: the old code could trigger `ROLLBACK` after the real error had already been lost, and it spent a write lock on every migration in the normal no-op path.
- Environment (OS, Node version, patch): macOS, Node 20+, repo baseline after T-011 work.
- Logs / screenshot: `pnpm test -- --run && pnpm typecheck && pnpm lint` passes.
- Suspected cause:
  - Transaction management was done with explicit `BEGIN IMMEDIATE` / `ROLLBACK` around every migration, including applied ones, and the catch path attempted a rollback even after the transaction had already closed.
- Fix (commit/ticket): T-011 — migrated the runner to a `db.transaction()` guard with a single re-check under lock, removed the useless `INSERT OR IGNORE` + `result.changes` pattern, centralized `_migrations` table creation, and moved `busy_timeout` to `openDb()`.

### B-003 — Migration status incorrectly counted pending versions — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S2 / etl
- Steps to reproduce:
  1. Apply a migration version to the SQLite `_migrations` table.
  2. Remove or rename the corresponding `.sql` file from `packages/etl/migrations/`.
  3. Call `getMigrationStatus(db)` and inspect `pending`.
- Expected / Actual:
  - Expected: `pending` should be computed from the migration files actually on disk, and applied versions missing from disk should be reported clearly.
  - Actual: `migrations.length - applied.length` produced a false result and could go negative if the disk set was smaller than the database set.
- Environment (OS, Node version, patch): macOS, Node 20+, repo baseline after T-011 work.
- Logs / screenshot: `pnpm vitest run packages/etl/src/db/migrate.test.ts` passed after the fix.
- Suspected cause:
  - The implementation assumed that every applied migration still existed on disk, which is not true when migrations are deleted or renamed during rollout.
- Fix (commit/ticket): T-011 — `getMigrationStatus()` now computes `pending` as the set difference between disk migrations and applied versions, and exposes `missingVersions` for database entries with no corresponding SQL file on disk.

### B-002 — Incomplete shared schemas vs DATA_MODEL.md contract — FIXED

- Severity / Area (engine|etl|web|desktop|vision|docs): S1 / shared
- Steps to reproduce:
  1. Compare the exported schemas in `packages/shared/src/index.ts` to the contract in `docs/DATA_MODEL.md`.
  2. Check the acceptance criteria for `T-002` and the expected static JSON files for ETL.
  3. Note that the package tests pass even though the required model shapes for ETL/export are absent.
- Expected / Actual:
  - Expected: shared package exports schemas for all data files and tables referenced by `DATA_MODEL.md`, including aggregate JSON contracts and manual-data schemas.
  - Actual: a subset of models exists, but the required schemas for role probabilities, pair aggregates, rune contexts, builds/item tags, and manifest semantics are absent or only partially represented.
- Environment (OS, Node version, patch): macOS, Node >=20, repo baseline after T-001/T-002 scaffolding.
- Logs / screenshot: `pnpm test && pnpm typecheck && pnpm lint` passed, but the validation suite was incomplete relative to the data contract.
- Suspected cause:
  - The ticket closed on happy-path unit tests without an explicit diff against `DATA_MODEL.md`.
  - The validation suite validated only a narrow subset of the public API, not the full contract required by `T-003` and downstream ETL.
- Fix (commit/ticket): T-002 — added schemas and types for `ItemId`, `Item`, `ItemsMap`, `ItemTags`, `ItemTagsMap`, `RuneTree`, `RunePerk`, `RunePage`, `SupportBaselineEntry`, `SupportBaselineTable`, `SupportPairTable`; fixed `PlayerState.items` to use `itemIdSchema`; removed loose `.rest()` from `supportPairEntrySchema`. All 12 unit tests passing.

### B-001 — Shared schema package validation dependency — FIXED

- Severity / Area: docs|shared
- Steps to reproduce: install the workspace and attempt to import `zod`-based shared schemas without a dependency declaration.
- Expected / Actual: valid compile-time schemas and tests should run; actual issue was a missing `zod` dependency in the shared package.
- Environment (OS, Node version, patch): macOS, Node 20+, repo baseline.
- Logs / screenshot: not applicable
- Suspected cause: the required validation library was not added when the schema file was created.
- Fix (commit/ticket): T-002 — added `zod` to `packages/shared/package.json` and implemented the shared schema suite.

## Review history

Review notes moved verbatim from the top of this file (docs audit cleanup, 2026-11-04).

T-023 review (2026-10-30) fixed in-PR: blind safety firing on every 1v1 role, blind safety re-scoring known enemies, unknown pool ids being scored, role-inference failure dropping a whole team, raw-winrate hard-counter warning, missing `W_comp`/`W_blind`, engine magic numbers outside `config.ts`, missing level 0 for lowData reasons (`reasonLevelSchema` now includes 0, SPECS §7), board-picked pool champions now reported as `poolUnavailable` `picked`, hard-counter warnings emitted as codes (`counteredBy:<ROLE>:<id>`), `rawGames` optional (omitted when unknown instead of a fake 0).

T-018 review (2026-11-01) fixed in-PR: lane `context_level` now depends only on the slot count (TOP 1-slot and partial-lane keys get level 3, same as 1-slot back-offs; no match-order dependence); migration 010 backfills `context_level` from `context_key` for existing rows. Mastery fallback (`minMasteryPoints`) and rank-based `expertWeight` per user rank bucket (migration 011 adds `rune_ctx.rank_bucket`) are now applied (D-036 update).

T-017 review (2026-11-01) fixed in-PR: `aggregatePairTables` buffered every stored match's participants before aggregating; it now streams rows ordered by `match_id` and aggregates each match as soon as it is complete. A ten-player match test was added. No other new bugs were identified during T-017.

T-015 review (2026-10-31) fixed in-PR: `role_prob` mixed participants from all stored patches; aggregation now filters by a target patch (default: the patch of the most recent match). No other new bugs were identified during T-015.

No new bugs were identified during the D-016 formula confirmation; player discovery remains within the current ETL scope.

No new bugs were identified during T-013 (match ingestion); rejected match ids are tracked by design in `match_rejects`, not as bug candidates.

No new bugs were identified while revising T-013 patch-window and rank-known-count behavior.

T-019 review follow-up found export regressions in paired-role serialization, rank-specific rune grouping, probability rounding, warnings, and post-publish backup cleanup; these are recorded as B-037 through B-042 below and fixed in this pass.

No new bugs were identified during T-019.c (retention prune, `pruned` tombstones, default ingestion window).
