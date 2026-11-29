/**
 * Vector store: Vectorize in production, a D1 table locally. Namespaces keep
 * tenants apart (`c:<workspace>` for evidence chunks, `a:<workspace>` for
 * approved answers), so a query can never return another workspace's data.
 */
import { cosine } from '@exhibit/core';
import { and, eq, inArray } from 'drizzle-orm';
import { createDb, schema } from '../db';
import type { Env } from '../env';

export type VectorHit = { id: string; score: number };

export interface VectorStore {
  upsert(namespace: string, embedder: string, rows: { id: string; values: number[] }[]): Promise<void>;
  query(namespace: string, embedder: string, values: number[], topK: number): Promise<VectorHit[]>;
  remove(namespace: string, ids: string[]): Promise<void>;
}

export const chunkNs = (workspaceId: string) => `c:${workspaceId}`;
export const answerNs = (workspaceId: string) => `a:${workspaceId}`;

export function vectorStoreFor(env: Env): VectorStore {
  return env.VECTORS && env.MODEL_MODE !== 'local' ? new VectorizeStore(env.VECTORS) : new D1VectorStore(env);
}

class VectorizeStore implements VectorStore {
  constructor(private index: VectorizeIndex) {}

  async upsert(namespace: string, _embedder: string, rows: { id: string; values: number[] }[]) {
    for (let i = 0; i < rows.length; i += 500) {
      await this.index.upsert(rows.slice(i, i + 500).map((r) => ({ id: r.id, values: r.values, namespace })));
    }
  }

  async query(namespace: string, _embedder: string, values: number[], topK: number) {
    const res = await this.index.query(values, { topK, namespace, returnValues: false, returnMetadata: 'none' });
    return res.matches.map((m) => ({ id: m.id, score: m.score }));
  }

  async remove(_namespace: string, ids: string[]) {
    for (let i = 0; i < ids.length; i += 500) await this.index.deleteByIds(ids.slice(i, i + 500));
  }
}

class D1VectorStore implements VectorStore {
  constructor(private env: Env) {}

  async upsert(namespace: string, embedder: string, rows: { id: string; values: number[] }[]) {
    const db = createDb(this.env.DB);
    const stmts = rows.map((r) =>
      db
        .insert(schema.localVectors)
        .values({ id: r.id, namespace, embedder, vector: toBlob(r.values) })
        .onConflictDoUpdate({
          target: [schema.localVectors.namespace, schema.localVectors.id],
          set: { embedder, vector: toBlob(r.values) },
        }),
    );
    for (let i = 0; i < stmts.length; i += 50) {
      const batch = stmts.slice(i, i + 50);
      if (batch.length) await db.batch(batch as [(typeof batch)[0], ...typeof batch]);
    }
  }

  async query(namespace: string, embedder: string, values: number[], topK: number) {
    const db = createDb(this.env.DB);
    const rows = await db
      .select({ id: schema.localVectors.id, vector: schema.localVectors.vector })
      .from(schema.localVectors)
      .where(and(eq(schema.localVectors.namespace, namespace), eq(schema.localVectors.embedder, embedder)));
    return rows
      .map((r) => ({ id: r.id, score: cosine(values, fromBlob(r.vector)) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  async remove(namespace: string, ids: string[]) {
    if (!ids.length) return;
    const db = createDb(this.env.DB);
    for (let i = 0; i < ids.length; i += 90) {
      await db
        .delete(schema.localVectors)
        .where(and(eq(schema.localVectors.namespace, namespace), inArray(schema.localVectors.id, ids.slice(i, i + 90))));
    }
  }
}

const toBlob = (v: number[]) => new Uint8Array(new Float32Array(v).buffer) as unknown as ArrayBuffer;
function fromBlob(b: unknown): Float32Array {
  const u8 = b instanceof Uint8Array ? b : new Uint8Array(b as ArrayBuffer);
  return new Float32Array(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength));
}
