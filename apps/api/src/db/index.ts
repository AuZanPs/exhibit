/**
 * D1 through Drizzle. D1 has no interactive transactions, so writes that
 * must land together go through `db.batch([...])`, which is atomic.
 */
import { drizzle } from 'drizzle-orm/d1';
import * as schema from './schema';

export const createDb = (d1: D1Database) => drizzle(d1, { schema });
export type Db = ReturnType<typeof createDb>;
export { schema };
