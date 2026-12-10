-- Migration 024: how collection reached each stored match (D-169 item 1).
-- 'seed'  = the match was first stored through a player selected by the
--           default rank-ordered selection.
-- 'pool'  = the match was first stored through a player already seen playing
--           one of the configured pool champion x role pairs (D-102, D-114).
-- NULL    = stored before this column existed: unknown, never guessed.
-- The first source wins: a later player listing the same match leaves it as
-- is. Population tables and priors will use 'seed' matches only (D-170
-- item 6); this column is not exported.
ALTER TABLE matches ADD COLUMN collection_source TEXT
  CHECK (collection_source IS NULL OR collection_source IN ('seed', 'pool'));
