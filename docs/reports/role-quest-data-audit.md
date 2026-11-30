# Role-quest data audit — BL-043a (issue #101)

> Correction (2026-11-30, B-119, D-148): this audit labels item 3340 "Control Ward". Item 3340 is the Stealth Ward trinket (free at game start, which explains the minute-0 timing reported below); Control Ward is item 2055. The SUPPORT counts below measure trinket pickups, not Control Ward purchases. The SUPPORT purchase volume of item 2055 was not measured by this audit. `participant_starters` bundles containing `3340:1` are correct raw facts (the trinket); only this label is wrong. The rest of the report is unchanged.

Research spike. No schema, migration or pipeline changes. Goal: inventory which
role-quest facts (public patch 26.1 = internal 16.1, D-106/D-108; feeds the
folded PROPOSED decisions D-082/D-083) already exist in
the stored data before BL-043b writes extraction code.

## Data source and method

- The local `data/DraftOrb.sqlite` was a **0-byte file** at audit time (2026-11-28);
  the audit therefore ran against a read-only copy of the newest state release,
  `state-20261128T1349Z` → `DraftOrb.sqlite.gz` (722,140,841 bytes gzipped,
  4,524,261,376 bytes decompressed, `PRAGMA integrity_check` = `ok`), opened with
  `better-sqlite3 { readonly: true }`. No writes were made to any database.
- Item classes come from `data/item-classes.generated.json` (generated for patch
  16.22.1; classes are treated as patch-stable per `item-classes.ts`). Boots-class
  ids used: 1001, 2422, 3006, 3008, 3009, 3010, 3013, 3020, 3047, 3111, 3117,
  3158, 3168, 3170, 3171, 3173, 3174, 3175, 3176. Control Ward = item 3340
  (class `consumable`). Support quest-line ids 3865–3867, quest rewards
  3869–3871/3876–3877, jungle pets 1101–1107.
- No PUUIDs are reproduced below (D-096 / CI secret rules); participant keys were
  truncated to 20 chars where an example was needed.

## Coverage snapshot

| Table                    | Rows      | Notes                                                                             |
| ------------------------ | --------- | --------------------------------------------------------------------------------- |
| `matches`                | 84,564    | patches 16.4–16.23 (= public 26.4–26.23, all post-quest)                          |
| `participants`           | 845,640   |                                                                                   |
| `match_participant_ids`  | 34,000    | timeline coverage = 3,400 matches, **all patch 16.23**                            |
| `item_events`            | 1,524,908 | `purchase`/`undo`/`sold`/`destroyed`, ts_ms + seq                                 |
| `kill_events`            | 201,798   |                                                                                   |
| `lane_snapshots`         | 154,900   | position/level/gold/xp/cs per minute                                              |
| `participant_challenges` | 577,990   | raw match-v5 `challenges` JSON                                                    |
| `participant_starters`   | 33,941    | net starter-window bundles                                                        |
| `extractor_runs`         | 13,600    | `item-events`, `kill-events`, `lane-snapshots`, `participant-ids` × 3,400 matches |

Timeline-derived tables are populated **only for patch 16.23** (3,400 matches,
34,000 participants = 6,800 per role). Every stored patch postdates the quest
introduction, so all timeline evidence is post-quest; there is no pre-quest
baseline anywhere.

Role join used throughout: `item_events(match_id, puuid)` →
`participants(match_id, puuid).role`.

---

## 1. ADC boots as a 7th slot (patch 26.1 role quest)

**Facts present**

- Boots purchases are recorded as ordinary `purchase` events in `item_events` for
  ADC participants:

  ```sql
  SELECT count(*) purchases, count(DISTINCT e.match_id||'|'||e.puuid) participants
  FROM item_events e JOIN participants p
    ON p.match_id=e.match_id AND p.puuid=e.puuid
  WHERE p.role='ADC' AND e.event_type='purchase' AND e.item_id IN (<19 boots ids>);
  -- purchases=11,963, participants=6,727 of 6,800 ADC timeline participants (98.9%)
  ```

- Per-participant boots-purchase count (raw events, rebuys included):
  1×1,843 / 2×4,561 / 3×298 / 4×21 / 5×4.
- Boots purchase timestamps spread across minutes 1–46 (peak 10–14), i.e. they
  behave like normal timed purchases, not a game-start grant.
- Final inventory (`participants.items_json`) for ADC contains a boots-class id in
  only **23 of 6,800** participants, and `items_json` length never exceeds 6
  (dist: 2:13, 3:193, 4:803, 5:1,988, 6:3,801). Consistent with boots living in a
  **separate slot outside the 6-item array** — the 7th-slot structure is visible
  in the final-items payload.
- Net replay of `item_events` (`purchase`/`undo`/`sold`/`destroyed`, same semantics
  as `netPurchasedItems`) gives a maximum concurrent completed+boots count of
  **7 for 125 ADC participants**, vs max 6 for TOP/JUNGLE and 5 for SUPPORT:

  | role    | maxCb distribution (concurrent completed+boots owned)        |
  | ------- | ------------------------------------------------------------ |
  | ADC     | 0:4, 1:122, 2:1041, 3:1914, 4:1913, 5:1200, 6:481, **7:125** |
  | MID     | 1:250 … 6:227, **7:14**                                      |
  | TOP     | 0:5 … 6:281                                                  |
  | JUNGLE  | 1:214 … 6:723                                                |
  | SUPPORT | 0:2 … 5:237                                                  |

**Facts absent**

- No explicit quest/boots-slot flag anywhere: `item_events` has no slot column,
  no quest marker, no price/cost field. Which slot a boots purchase occupies is
  only derivable by replay + role, not stored.
- The aggregation pipeline does **not** model the 7th slot:
  `aggregate-items.ts` counts `completed`+`boots` classes into one shared
  completed-item index for every role (`slot_idx` is derived, never stored;
  `item_build.slot_idx` max observed = 5, expert-gated subset only). For ADC the
  current model would fold quest boots into the regular slot sequence.
- Caveat: the replay can double-count when two boots-class ids are owned at once
  (observed in MID examples below), so treat max-slot counts as approximate
  upper bounds, not exact slot proofs.

## 2. Mid free tier-3 boots

**Facts present**

- Boots purchases exist for MID at the same rate as other roles:
  12,689 purchase events / 6,785 of 6,800 MID participants (99.8%).
- Boots appear in MID final inventories: 6,173/6,800 `items_json` contain a
  boots-class id — i.e. for MID, boots sit **inside** the normal item array
  (unlike ADC).
- Purchase timestamps are spread organically across minutes 2–29, similar shape
  to TOP's boots distribution.
- The mid quest leaves **no quest-item trail**: MID has 0 purchase events for
  quest_line/quest_reward/jungle_path ids (3865–3867, 3869–3871/3876–3877,
  1101–1107), and MID `destroyed` events are ordinary items (1052, 2003, 1201,
  1001…). MID does buy consumables (2003×13,137, 2055×4,735, 2031×3,795, 3340×3,458)
  and classic starters (1056, 1055, 1054, 1086, 1083, 1120).

**Facts absent**

- **Free-vs-paid is not distinguishable.** `item_events` stores no price, no
  gold-cost delta per purchase (`team_gold_diff` is a game-state field, not the
  item cost). Whether a given boots event is the quest grant or a shop purchase
  cannot be proven from stored data.
- No flag marks the tier-3 upgrade or quest completion; there is no mid quest
  item id in the taxonomy at all.
- Minor anomaly: 14 MID participants replay to 7 concurrent completed+boots;
  inspected examples show **two boots-class ids owned simultaneously**
  (e.g. `3111`+`3158`, `3020`+`3111`) alongside 5 completed items — almost
  certainly event-stream artifacts (boots replacement not netted cleanly), not
  evidence of a mid quest slot. Flag for BL-043b replay logic.

## 3. Support control-ward slot (up to 2 control wards)

**Facts present**

- Control Ward (item 3340, class `consumable`) purchase events for SUPPORT:
  **4,434 events / 4,311 of 6,800 participants (63.4%)**.

  ```sql
  SELECT count(*) n, count(DISTINCT e.match_id||'|'||e.puuid) parts
  FROM item_events e JOIN participants p ON p.match_id=e.match_id AND p.puuid=e.puuid
  WHERE p.role='SUPPORT' AND e.event_type='purchase' AND e.item_id=3340;
  -- n=4,434, parts=4,311
  ```

- Per-participant purchase-count distribution (raw events):
  1×4,226 / 2×75 / 3×5 / 4×1 / 5×1 / 9×2 / 16×1 — consistent with "up to 2"
  plus rebuys; per-participant ward holdings over time are derivable by replay.
- Timing: 4,306 of 4,434 SUPPORT 3340 purchases occur at minute 0 (game start) —
  the support quest item (3865, purchased by all 6,800 SUPPORT participants)
  evidently grants an early control ward; later purchases are rare.
- `participant_starters.bundle_json` already captures early control-ward buys:
  bundles containing `3340` — SUPPORT 3,866 (top bundle `2003:2,3340:1,3865:1`
  ×3,652), and also ADC 3,528 / JUNGLE 3,926 / MID 3,324 / TOP 3,298 (all roles
  buy a control ward in the starter window).
- `participant_challenges.challenges_json` carries raw ward-related challenge
  fields per participant: `controlWardsPlaced`,
  `controlWardTimeCoverageInRiverOrEnemyHalf`, `twoWardsOneSweeperCount`,
  `stealthWardsPlaced`, `wardsGuarded`, `wardTakedowns`, plus the older support
  quest challenges `completeSupportQuestInTime` / `fasterSupportQuestCompletion`.
- Quest machinery is visible in `item_events`: quest_line 3865 purchased by all
  6,800 SUPPORT participants; quest_reward ids appear as 333 purchase events /
  312 participants and surface in `item_build` as `decision_kind='path'` rows
  (e.g. SUPPORT 3870, 3876 at slot_idx 2).

**Facts absent**

- 3340 is class `consumable` → it contributes **nothing** to `item_build` and
  never advances a slot; the "control-ward slot" exists only as raw purchase
  events, not as a modeled inventory slot.
- `participant_starters` bundles are sorted `itemId:count` sets — they record
  _that_ a control ward was bought in the window, not which slot/charge it filled.
- Ward **charges/uses** (placing, sweeping) are not in `item_events`; only the
  aggregate challenge counters approximate them.

## 4. Top Teleport quest upgrade

**Facts present**

- Pre-game summoner spells are stored in `participants.summoner1_id` /
  `summoner2_id` (migration 022), but coverage is partial: 52,030 of 845,640
  participants overall; among timeline-covered TOP participants only **800 of
  6,800 have spell ids** (6,000 NULL — `backfill-summoners` has not reached
  those matches).
- Of TOP participants with spells, Teleport (spell id 12) share ≈ 268/800 =
  33.5% — consistent with D-137's post-quest 27–40% band. Modal pair remains
  `4:14` (Flash+Ignite).
- `participant_challenges` carries `teleportTakedowns` (a stat, present in the
  challenges key set).

**Facts absent**

- **Nothing stores the in-game quest upgrade.** `item_events` covers items only;
  `lane_snapshots` has position/level/gold/xp/cs; `participant_challenges` has
  outcome stats, not quest state. Whether a given TOP player completed the quest
  or holds upgraded Teleport is not recorded anywhere.
- The `_Jade` spell variant (id 712, noted in D-137) appears **0 times** in the
  entire `participants` table — either the upgrade keeps spell id 12 or Riot does
  not expose it in match-v5 participant payloads; either way we store only the
  champion-select pair.
- Consequence already recorded in D-137: summoner advice needs no quest
  special-casing; this audit confirms the DB cannot measure quest uptake.

---

## Implications for BL-043b

1. **ADC 7th slot is derivable but not modeled.** Boots purchases are fully
   recorded with timestamps for ADC, and `items_json` confirms boots sit outside
   the 6-item array. Extraction can treat ADC `boots`-class acquisitions as a
   dedicated slot (e.g. `decision_kind='path'`-style row or a separate slot
   index) — but the current shared completed-index replay must be special-cased
   per role, and replay edge cases (simultaneous boots-class ids) need a rule.
2. **Mid free boots: proxy only.** Boots purchase events exist at ~100% rate, but
   free-vs-paid cannot be proven without an item-price lookup (Data Dragon
   `gold.purchasable`/`gold.total` exists in the item catalog the ETL already
   fetches) or acceptance that "boots event = quest boots" post-26.1. There is no
   mid quest item trail at all.
3. **Support control-ward slot is the best-covered quest.** Raw 3340 events +
   starter bundles + ward challenge counters exist; the missing piece is only a
   slot model (consumable class today) and possibly charge semantics.
4. **Top Teleport quest is unmeasurable from stored data.** Only the
   champion-select spell pair exists (and only for backfilled matches). If
   BL-043b needs quest-completion facts, they must come from a new source (e.g.
   Live Client / LCU, D-105/D-140 pending) — not from the current DB.
5. **Sample limits:** all timeline evidence is patch 16.23 only (3,400 matches);
   `participant_challenges` covers 577,990 participants (not all 845,640);
   `summoner*_id` coverage is backfill-limited. Conclusions are post-quest
   equilibrium observations, not causal proof.
