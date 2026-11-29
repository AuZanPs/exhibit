/**
 * Workspace membership. Roles nest: owner ⊃ editor ⊃ viewer.
 */
import { and, eq } from 'drizzle-orm';
import type { Context } from 'hono';
import type { Role } from '@exhibit/shared';
import { createDb, schema, type Db } from '../db';
import type { WorkspaceRow } from '../db/schema';
import type { AppEnv } from '../env';
import { fail, requireUser } from './http';

const RANK: Record<Role, number> = { viewer: 0, editor: 1, owner: 2 };

export type Access = { db: Db; workspace: WorkspaceRow; role: Role; userId: string; userName: string };

export async function requireWorkspace(c: Context<AppEnv>, min: Role = 'viewer'): Promise<Access> {
  const user = requireUser(c);
  const wid = c.req.param('wid');
  if (!wid) fail(404, 'not_found');
  const db = createDb(c.env.DB);
  const row = await db
    .select({ workspace: schema.workspaces, role: schema.members.role })
    .from(schema.members)
    .innerJoin(schema.workspaces, eq(schema.workspaces.id, schema.members.workspaceId))
    .where(and(eq(schema.members.workspaceId, wid), eq(schema.members.userId, user.id)))
    .get();
  if (!row) fail(404, 'not_found', 'Workspace not found.');
  if (RANK[row.role] < RANK[min]) fail(403, 'forbidden', `This needs the ${min} role.`);
  return { db, workspace: row.workspace, role: row.role, userId: user.id, userName: user.name };
}
