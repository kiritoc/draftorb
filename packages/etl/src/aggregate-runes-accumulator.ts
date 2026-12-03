/**
 * @draftorb/etl — rune_ctx spill accumulator (B-176).
 *
 * `aggregateRunesByContext` used to keep one in-memory Map entry per
 * (champion, role, rank bucket, context key, perks hash) plus a per-player
 * weight map. With ~800k stored participants that exceeded the Node heap on
 * the scheduled runner (ETL refresh exit 134). Contributions are now
 * streamed into a dedicated spill database on a temp file — a separate
 * connection is required because better-sqlite3 refuses writes while an
 * `.iterate()` cursor is open on the same connection — and the D-102
 * per-player cap plus the distinct-player evidence gate run as SQL, so peak
 * memory stays proportional to the filtered result instead of the raw
 * contribution count. The spill file is disposable: it is deleted on
 * dispose and never touches the real database.
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import Database from 'better-sqlite3';

import type { RankBucket } from '@draftorb/shared';

export interface RuneCtxRow {
  championId: number;
  myRole: string;
  rankBucket: RankBucket;
  contextKey: string;
  contextLevel: number;
  perksHash: string;
  perksJson: string;
  winsW: number;
  gamesW: number;
  gamesW2: number;
  players: number;
}

/** One expert participant's weighted contribution to one rune context cell. */
export interface RuneCtxContribution {
  championId: number;
  myRole: string;
  rankBucket: RankBucket;
  contextKey: string;
  contextLevel: number;
  perksHash: string;
  puuid: string;
  winsW: number;
  gamesW: number;
  gamesW2: number;
}

const CREATE_TABLE = `CREATE TABLE rune_ctx_acc (
  champion_id INTEGER NOT NULL,
  my_role TEXT NOT NULL,
  rank_bucket TEXT NOT NULL,
  context_key TEXT NOT NULL,
  context_level INTEGER NOT NULL,
  perks_hash TEXT NOT NULL,
  puuid TEXT NOT NULL,
  wins_w REAL NOT NULL,
  games_w REAL NOT NULL,
  games_w2 REAL NOT NULL
)`;

const INSERT_ROW = `INSERT INTO rune_ctx_acc (
  champion_id, my_role, rank_bucket, context_key, context_level,
  perks_hash, puuid, wins_w, games_w, games_w2
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

/**
 * Per (key, puuid) sums, then the D-102 cap applied per player exactly like
 * `finalizeEvidenceCounts`: each player's games_w is capped at `cap` and
 * their wins_w / games_w2 are scaled by the same factor. `players` counts
 * distinct puuids per key; the evidence gate is a HAVING clause.
 */
const FINALIZE_ROWS = `WITH per_player AS (
  SELECT champion_id, my_role, rank_bucket, context_key, context_level, perks_hash, puuid,
         SUM(wins_w) AS pw_wins,
         SUM(games_w) AS pw_games,
         SUM(games_w2) AS pw_games2
  FROM rune_ctx_acc
  GROUP BY champion_id, my_role, rank_bucket, context_key, context_level, perks_hash, puuid
),
capped AS (
  SELECT champion_id, my_role, rank_bucket, context_key, context_level, perks_hash,
         CASE WHEN pw_games > 0 THEN MIN(pw_games, ?) / pw_games ELSE 0 END AS scale,
         pw_wins,
         MIN(pw_games, ?) AS capped_games,
         pw_games2
  FROM per_player
)
SELECT champion_id, my_role, rank_bucket, context_key, context_level, perks_hash,
       SUM(pw_wins * scale) AS wins_w,
       SUM(capped_games) AS games_w,
       SUM(pw_games2 * scale * scale) AS games_w2,
       COUNT(*) AS players
FROM capped
GROUP BY champion_id, my_role, rank_bucket, context_key, context_level, perks_hash
HAVING COUNT(*) >= ?`;

interface FinalizeRow {
  champion_id: number;
  my_role: string;
  rank_bucket: RankBucket;
  context_key: string;
  context_level: number;
  perks_hash: string;
  wins_w: number;
  games_w: number;
  games_w2: number;
  players: number;
}

export class RuneCtxAccumulator {
  private readonly spill: Database.Database;
  private readonly spillDir: string;
  private readonly insert: Database.Statement;

  constructor() {
    this.spillDir = mkdtempSync(join(tmpdir(), 'draftorb-rune-ctx-'));
    try {
      this.spill = new Database(join(this.spillDir, 'spill.sqlite'));
      // Disposable store: durability is irrelevant, write speed is not.
      this.spill.pragma('synchronous = OFF');
      this.spill.exec(CREATE_TABLE);
      this.insert = this.spill.prepare(INSERT_ROW);
    } catch (error) {
      rmSync(this.spillDir, { recursive: true, force: true });
      throw error;
    }
  }

  /** Runs `fn` inside one immediate transaction: millions of inserts must not autocommit. */
  runInTransaction(fn: () => void): void {
    this.spill.transaction(fn).immediate();
  }

  add(contribution: RuneCtxContribution): void {
    this.insert.run(
      contribution.championId,
      contribution.myRole,
      contribution.rankBucket,
      contribution.contextKey,
      contribution.contextLevel,
      contribution.perksHash,
      contribution.puuid,
      contribution.winsW,
      contribution.gamesW,
      contribution.gamesW2,
    );
  }

  /**
   * Applies the per-player cap and the distinct-player evidence gate,
   * returning the final rune_ctx rows. `perksJsonByHash` resolves each
   * perks_hash back to its canonical page JSON (collected during pass 1).
   */
  finalize(options: {
    cap: number;
    minPlayers: number;
    perksJsonByHash: ReadonlyMap<string, string>;
  }): RuneCtxRow[] {
    const rows = this.spill
      .prepare(FINALIZE_ROWS)
      .all(options.cap, options.cap, options.minPlayers) as FinalizeRow[];
    return rows.map((row) => {
      const perksJson = options.perksJsonByHash.get(row.perks_hash);
      if (perksJson === undefined) {
        throw new Error(`Missing canonical perks JSON for hash ${row.perks_hash}`);
      }
      return {
        championId: row.champion_id,
        myRole: row.my_role,
        rankBucket: row.rank_bucket,
        contextKey: row.context_key,
        contextLevel: row.context_level,
        perksHash: row.perks_hash,
        perksJson,
        winsW: row.wins_w,
        gamesW: row.games_w,
        gamesW2: row.games_w2,
        players: row.players,
      };
    });
  }

  /** Closes the spill connection and deletes the temp directory. */
  dispose(): void {
    try {
      this.spill.close();
    } finally {
      rmSync(this.spillDir, { recursive: true, force: true });
    }
  }
}
