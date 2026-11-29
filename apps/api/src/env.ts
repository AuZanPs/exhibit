/** Worker bindings and configuration (wrangler.toml, .dev.vars, secrets). */
import type { RunCoordinator } from './run-coordinator';

export type Env = {
  DB: D1Database;
  FILES: R2Bucket;
  INGEST_QUEUE: Queue<IngestJob>;
  RUNS: DurableObjectNamespace<RunCoordinator>;
  /** Workers AI. Absent in plain `wrangler dev`: local models are used instead. */
  AI?: Ai;
  /** Vectorize index (1024 dims, cosine). Absent locally: vectors live in D1. */
  VECTORS?: VectorizeIndex;
  ASSETS?: Fetcher;
  PUBLIC_LIMIT?: RateLimit;
  AUTH_LIMIT?: RateLimit;

  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  CORS_ORIGINS?: string;

  /** AI Gateway id; when set, Workers AI calls go through it (logs, caching, rate limits). */
  AI_GATEWAY_ID?: string;
  /** Optional OpenAI-compatible endpoint (for example an AI Gateway provider URL). */
  LLM_BASE_URL?: string;
  LLM_API_KEY?: string;
  LLM_MODEL?: string;
  /** "local" forces the offline models even when AI is bound (demos, tests). */
  MODEL_MODE?: string;

  /** Dodo Payments (test mode unless DODO_LIVE is "true"). */
  DODO_API_KEY?: string;
  DODO_WEBHOOK_SECRET?: string;
  DODO_PRODUCT_STARTER?: string;
  DODO_PRODUCT_TEAM?: string;
  DODO_LIVE?: string;
  /** "true" only in local dev: allows the simulated checkout page. */
  ALLOW_DEV_BILLING?: string;
};

export type IngestJob = { documentId: string };

export type SessionUser = { id: string; name: string; email: string };

export type AppEnv = {
  Bindings: Env;
  Variables: { user: SessionUser | null };
};
