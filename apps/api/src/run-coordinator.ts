/**
 * RunCoordinator: one Durable Object per questionnaire.
 *
 * It owns the queue of items to draft, works through it from an alarm with
 * bounded concurrency (so a 900-question sheet never hits a request time
 * limit or a provider rate limit), and fans progress out to every open
 * browser tab over server-sent events. Events are kept in storage with a
 * sequence number, so a tab that reconnects with Last-Event-ID misses
 * nothing. A single object per questionnaire also means two people
 * pressing Run at once cannot draft the same item twice.
 */
import { DurableObject } from 'cloudflare:workers';
import type { RunEvent } from '@exhibit/shared';
import { and, eq, inArray } from 'drizzle-orm';
import { createDb, schema } from './db';
import type { Env } from './env';
import { Budget, draftItem, markItemFailed } from './lib/draft';

type Meta = {
  workspaceId: string;
  questionnaireId: string;
  queue: string[];
  total: number;
  done: number;
  costMicros: number;
  paused: boolean;
};

const CONCURRENCY = 4;
const SLICE_MS = 20_000;
const KEEP_EVENTS = 1500;

export class RunCoordinator extends DurableObject<Env> {
  private writers = new Set<WritableStreamDefaultWriter<Uint8Array>>();
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private encoder = new TextEncoder();

  /** In-memory copy shared by start, pause and the alarm, so none overwrites another's change. */
  private meta: Meta | null | undefined;

  private async load(): Promise<Meta | null> {
    if (this.meta === undefined) this.meta = (await this.ctx.storage.get<Meta>('meta')) ?? null;
    return this.meta;
  }

  private save() {
    return this.ctx.storage.put('meta', this.meta);
  }

  async start(workspaceId: string, questionnaireId: string, itemIds: string[]): Promise<number> {
    const meta = await this.load();
    const active = !!meta && !meta.paused && meta.queue.length > 0;
    if (active) {
      const queued = new Set(meta.queue);
      const fresh = itemIds.filter((id) => !queued.has(id));
      meta.queue.push(...fresh);
      meta.total += fresh.length;
    } else {
      this.meta = { workspaceId, questionnaireId, queue: [...itemIds], total: itemIds.length, done: 0, costMicros: 0, paused: false };
    }
    await this.save();
    const db = createDb(this.env.DB);
    await db.update(schema.questionnaires).set({ status: 'running', updatedAt: new Date() }).where(eq(schema.questionnaires.id, questionnaireId));
    for (let i = 0; i < itemIds.length; i += 90) {
      await db
        .update(schema.items)
        .set({ status: 'pending', updatedAt: new Date() })
        .where(and(inArray(schema.items.id, itemIds.slice(i, i + 90)), inArray(schema.items.status, ['drafted', 'needs_review', 'pending', 'drafting'])));
    }
    await this.emit({ type: 'run.started', total: this.meta!.total, at: new Date().toISOString() });
    if (!active) await this.ctx.storage.setAlarm(Date.now() + 10);
    return this.meta!.queue.length;
  }

  async pause(): Promise<void> {
    const meta = await this.load();
    if (!meta) return;
    meta.paused = true;
    await this.save();
    await this.ctx.storage.deleteAlarm();
    await this.settle(meta, 'paused');
    await this.emit({ type: 'run.paused', reason: 'user', at: new Date().toISOString() });
  }

  async status(): Promise<{ running: boolean; queued: number; done: number; total: number }> {
    const meta = await this.load();
    return { running: !!meta && !meta.paused && meta.queue.length > 0, queued: meta?.queue.length ?? 0, done: meta?.done ?? 0, total: meta?.total ?? 0 };
  }

  override async alarm(): Promise<void> {
    const meta = await this.load();
    if (!meta || meta.paused || !meta.queue.length) return;
    const db = createDb(this.env.DB);
    const workspace = await db.query.workspaces.findFirst({ where: eq(schema.workspaces.id, meta.workspaceId) });
    if (!workspace) return;
    const budget = await Budget.load(db, workspace);
    const deadline = Date.now() + SLICE_MS;

    const worker = async () => {
      while (Date.now() < deadline && meta.queue.length && !meta.paused) {
        if (budget.exhausted) return;
        const id = meta.queue.shift()!;
        const item = await db.query.items.findFirst({ where: eq(schema.items.id, id) });
        if (!item || item.questionnaireId !== meta.questionnaireId || item.status === 'approved' || item.status === 'rejected') {
          meta.done++;
          continue;
        }
        await this.emit({ type: 'item.started', itemId: id });
        try {
          const { view, result } = await draftItem(this.env, db, workspace, item, {
            budget,
            onStep: (step) => void this.emit({ type: 'item.step', itemId: id, step }),
          });
          meta.costMicros += result.costMicros;
          await this.emit({ type: 'item.done', item: view });
          if (result.flags.includes('budget_exceeded')) {
            budget.add(Number.MAX_SAFE_INTEGER / 4);
          }
        } catch (err) {
          console.error('draft failed', id, String(err));
          await this.emit({ type: 'item.done', item: await markItemFailed(db, item, 'provider error') });
        }
        meta.done++;
        await this.emit({ type: 'run.progress', done: meta.done, total: meta.total, costMicros: meta.costMicros });
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    await this.save();
    if (meta.paused) return;

    if (budget.exhausted && meta.queue.length) {
      meta.paused = true;
      await this.save();
      await this.settle(meta, 'paused');
      await this.emit({ type: 'run.paused', reason: 'budget', at: new Date().toISOString() });
      return;
    }
    if (meta.queue.length) {
      await this.ctx.storage.setAlarm(Date.now() + 10);
      return;
    }
    await this.settle(meta, 'review');
    await this.emit({ type: 'run.finished', at: new Date().toISOString(), costMicros: meta.costMicros });
  }

  /** Put items that were mid-draft back to pending and set the questionnaire status. */
  private async settle(meta: Meta, status: 'review' | 'paused') {
    const db = createDb(this.env.DB);
    await db
      .update(schema.items)
      .set({ status: 'pending' })
      .where(and(eq(schema.items.questionnaireId, meta.questionnaireId), eq(schema.items.status, 'drafting')));
    const rows = await db
      .select({ status: schema.items.status })
      .from(schema.items)
      .where(eq(schema.items.questionnaireId, meta.questionnaireId));
    const allReviewed = rows.length > 0 && rows.every((r) => r.status === 'approved' || r.status === 'rejected');
    await db
      .update(schema.questionnaires)
      .set({ status: allReviewed ? 'done' : status, updatedAt: new Date() })
      .where(eq(schema.questionnaires.id, meta.questionnaireId));
  }

  // ─── events ─────────────────────────────────────────────────────────────
  private async emit(event: RunEvent) {
    const seq = ((await this.ctx.storage.get<number>('seq')) ?? 0) + 1;
    await this.ctx.storage.put({ seq, [`ev:${pad(seq)}`]: event });
    if (seq > KEEP_EVENTS && seq % 100 === 0) {
      const old = await this.ctx.storage.list({ prefix: 'ev:', end: `ev:${pad(seq - KEEP_EVENTS)}` });
      await this.ctx.storage.delete([...old.keys()]);
    }
    this.broadcast(frame(seq, event));
  }

  private broadcast(text: string) {
    const bytes = this.encoder.encode(text);
    for (const w of this.writers) {
      w.write(bytes).catch(() => this.writers.delete(w));
    }
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/stream') return new Response('not found', { status: 404 });
    const after = Number(request.headers.get('last-event-id') ?? url.searchParams.get('after') ?? 0) || 0;

    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    const writer = writable.getWriter();
    // Replay what this tab missed, then go live.
    const missed = await this.ctx.storage.list<RunEvent>({ prefix: 'ev:', start: `ev:${pad(after + 1)}` });
    let backlog = 'retry: 3000\n\n';
    for (const [key, ev] of missed) backlog += frame(Number(key.slice(3)), ev);
    void writer.write(this.encoder.encode(backlog));
    this.writers.add(writer);
    this.startHeartbeat();
    request.signal.addEventListener('abort', () => {
      this.writers.delete(writer);
      writer.close().catch(() => {});
    });

    return new Response(readable, {
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        'x-accel-buffering': 'no',
      },
    });
  }

  private startHeartbeat() {
    if (this.heartbeat) return;
    this.heartbeat = setInterval(() => {
      if (!this.writers.size) {
        clearInterval(this.heartbeat!);
        this.heartbeat = null;
        return;
      }
      this.broadcast(': keep-alive\n\n');
    }, 15_000);
  }
}

const pad = (n: number) => n.toString().padStart(10, '0');
const frame = (seq: number, ev: RunEvent) => `id: ${seq}\ndata: ${JSON.stringify(ev)}\n\n`;
