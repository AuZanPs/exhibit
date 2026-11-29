-- Full-text index over evidence chunks (BM25 via FTS5). Drizzle does not
-- model virtual tables, so this migration is written by hand. chunk_id and
-- workspace_id are stored but not tokenised; heading and text are searched.
CREATE VIRTUAL TABLE `chunk_fts` USING fts5(
  chunk_id UNINDEXED,
  workspace_id UNINDEXED,
  heading,
  text,
  tokenize = 'porter unicode61'
);
