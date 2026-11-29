/**
 * Model providers behind the core ChatModel / Embedder interfaces.
 *
 *   chat:  OpenAI-compatible endpoint (LLM_BASE_URL) > Workers AI binding > local extractive
 *   embed: Workers AI bge-m3 (1024 dims, multilingual) > local hashing
 *   rerank: Workers AI bge-reranker-base > lexical overlap
 *
 * Workers AI calls are routed through AI Gateway when AI_GATEWAY_ID is set,
 * which adds request logs, caching of identical prompts and rate limits.
 */
import {
  ExtractiveModel,
  HashEmbedder,
  lexicalRelevance,
  routeModel,
  type ChatMessage,
  type ChatModel,
  type ChatRequest,
  type ChatResponse,
  type Embedder,
  type ToolCall,
} from '@exhibit/core';
import type { ModelProfile, ResponseType } from '@exhibit/shared';
import { estimateTokens } from '@exhibit/shared';
import type { Env } from '../env';

export const EMBED_MODEL = '@cf/baai/bge-m3';
export const RERANK_MODEL = '@cf/baai/bge-reranker-base';

const useLocal = (env: Env) => env.MODEL_MODE === 'local' || !env.AI;

export function embedderFor(env: Env): Embedder {
  if (useLocal(env)) return new HashEmbedder(384);
  return new WorkersAiEmbedder(env.AI!, gateway(env));
}

export function chatModelFor(env: Env, profile: ModelProfile, question: string, responseType: ResponseType): ChatModel {
  if (env.MODEL_MODE === 'local') return new ExtractiveModel();
  if (env.LLM_BASE_URL && env.LLM_API_KEY) {
    return new OpenAiCompatibleModel(env.LLM_BASE_URL, env.LLM_API_KEY, env.LLM_MODEL ?? 'gpt-5-mini');
  }
  if (env.AI) return new WorkersAiChat(env.AI, routeModel(profile, question, responseType), gateway(env));
  return new ExtractiveModel();
}

const gateway = (env: Env) => (env.AI_GATEWAY_ID ? { gateway: { id: env.AI_GATEWAY_ID } } : undefined);

/** Cross-encoder rerank; returns a 0..1 relevance per text, in input order. */
export async function rerank(env: Env, query: string, texts: string[]): Promise<{ scores: number[]; model: string; tokens: number }> {
  const tokens = estimateTokens(query) * texts.length + texts.reduce((n, t) => n + estimateTokens(t), 0);
  if (useLocal(env) || !texts.length) {
    return { scores: texts.map((t) => lexicalRelevance(query, t)), model: 'local/lexical', tokens: 0 };
  }
  const res = (await env.AI!.run(
    RERANK_MODEL as never,
    { query, contexts: texts.map((text) => ({ text })), top_k: texts.length } as never,
    gateway(env) as never,
  )) as { response?: { id: number; score: number }[] };
  const scores = new Array<number>(texts.length).fill(0);
  for (const r of res.response ?? []) if (r.id >= 0 && r.id < texts.length) scores[r.id] = sigmoidIfLogit(r.score);
  return { scores, model: RERANK_MODEL, tokens };
}

const sigmoidIfLogit = (s: number) => (s >= 0 && s <= 1 ? s : 1 / (1 + Math.exp(-s)));

class WorkersAiEmbedder implements Embedder {
  readonly id = EMBED_MODEL;
  readonly dimensions = 1024;
  constructor(
    private ai: Ai,
    private opts: unknown,
  ) {}

  async embed(texts: string[]) {
    const vectors: number[][] = [];
    for (let i = 0; i < texts.length; i += 50) {
      const batch = texts.slice(i, i + 50).map((t) => t.slice(0, 8000));
      const res = (await this.ai.run(this.id as never, { text: batch } as never, this.opts as never)) as unknown as { data: number[][] };
      vectors.push(...res.data);
    }
    return { vectors, tokens: texts.reduce((n, t) => n + estimateTokens(t), 0) };
  }
}

/** OpenAI-style wire format, used by both the binding (new models) and gateways. */
type WireMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[] }
  | { role: 'tool'; tool_call_id: string; name: string; content: string };

function toWire(messages: ChatMessage[]): WireMessage[] {
  return messages.map((m) => {
    if (m.role === 'tool') return { role: 'tool', tool_call_id: m.toolCallId, name: m.name, content: m.content };
    if (m.role === 'assistant')
      return {
        role: 'assistant',
        content: m.content,
        ...(m.toolCalls?.length
          ? {
              tool_calls: m.toolCalls.map((t) => ({
                id: t.id,
                type: 'function' as const,
                function: { name: t.name, arguments: JSON.stringify(t.arguments) },
              })),
            }
          : {}),
      };
    return m;
  });
}

const wireTools = (req: ChatRequest) =>
  req.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));

type WireResponse = {
  response?: string | null;
  tool_calls?: { id?: string; name?: string; arguments?: unknown; function?: { name: string; arguments: unknown } }[];
  choices?: { message?: { content?: string | null; tool_calls?: { id: string; function: { name: string; arguments: string } }[] } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
};

/** Accept both the legacy Workers AI shape and the OpenAI chat-completions shape. */
export function fromWire(res: WireResponse, req: ChatRequest): ChatResponse {
  const msg = res.choices?.[0]?.message;
  const rawCalls = msg?.tool_calls ?? res.tool_calls ?? [];
  const toolCalls: ToolCall[] = rawCalls.map((c, i) => {
    const fn = 'function' in c && c.function ? c.function : (c as { name?: string; arguments?: unknown });
    const args = fn.arguments;
    let parsed: Record<string, unknown> = {};
    try {
      parsed = typeof args === 'string' ? (JSON.parse(args) as Record<string, unknown>) : ((args as Record<string, unknown>) ?? {});
    } catch {
      parsed = {};
    }
    return { id: c.id ?? `call-${i}`, name: fn.name ?? '', arguments: parsed };
  });
  const content = msg?.content ?? res.response ?? null;
  return {
    content: typeof content === 'string' ? content : content == null ? null : JSON.stringify(content),
    toolCalls: toolCalls.filter((t) => t.name),
    usage: {
      inputTokens: res.usage?.prompt_tokens ?? estimateTokens(JSON.stringify(req.messages)),
      outputTokens: res.usage?.completion_tokens ?? estimateTokens(JSON.stringify(content ?? '') + JSON.stringify(rawCalls)),
    },
  };
}

class WorkersAiChat implements ChatModel {
  constructor(
    private ai: Ai,
    readonly id: string,
    private opts: unknown,
  ) {}

  async chat(req: ChatRequest): Promise<ChatResponse> {
    const res = (await this.ai.run(
      this.id as never,
      { messages: toWire(req.messages), tools: wireTools(req), max_tokens: req.maxTokens, temperature: req.temperature ?? 0.1 } as never,
      this.opts as never,
    )) as WireResponse;
    return fromWire(res, req);
  }
}

class OpenAiCompatibleModel implements ChatModel {
  constructor(
    private baseUrl: string,
    private apiKey: string,
    readonly id: string,
  ) {}

  async chat(req: ChatRequest): Promise<ChatResponse> {
    const res = await fetch(`${this.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: this.id,
        messages: toWire(req.messages),
        tools: wireTools(req),
        tool_choice: 'auto',
        max_tokens: req.maxTokens,
        temperature: req.temperature ?? 0.1,
      }),
    });
    if (!res.ok) throw new Error(`model_http_${res.status}`);
    return fromWire((await res.json()) as WireResponse, req);
  }
}
