/**
 * Drizzle Kit writes the D1 (SQLite) migrations into ./drizzle. Wrangler
 * applies them (`pnpm db:migrate`) and tracks what ran in D1 itself, so no
 * database credentials live here.
 */
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'sqlite',
  strict: true,
});
