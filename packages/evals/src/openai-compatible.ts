import type { ChatMessage, ChatModel, ChatRequest, ChatResponse, Embedder, ToolCall } from '@exhibit/core';

/**
 * Adapters for any OpenAI-compatible endpoint (OpenAI, Cloudflare AI
 * Gateway, OpenRouter, vLLM, Ollama, …), used by `eval --live`.
 * Configuration comes only from the environment; nothing is hardcoded.
 */

export type LiveConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Optional embedding model; when unset the offline hash embedder is kept. */
  embedModel: string | null;
};

export const ENV = {
  baseUrl: 'EXHIBIT_EVAL_BASE_URL',
  apiKey: 'EXHIBIT_EVAL_API_KEY',
  model: 'EXHIBIT_EVAL_MODEL',
  embedModel: 'EXHIBIT_EVAL_EMBED_MODEL',
} as const;

export function liveConfigFromEnv(env: Record<string, string | undefined> = process.env): LiveConfig {
  const missing = [ENV.baseUrl, ENV.apiKey, ENV.model].filter((k) => !env[k]?.trim());
  if (missing.length) {
    throw new Error(
      `Live mode needs ${missing.join(', ')}. Example:\n` +
        `  ${ENV.baseUrl}=https://api.openai.com/v1 ${ENV.apiKey}=... ${ENV.model}=gpt-5-mini pnpm -F @exhibit/evals eval --live`,
    );
  }
  return {
    baseUrl: env[ENV.baseUrl]!.trim().replace(/\/+$/, ''),
    apiKey: env[ENV.apiKey]!.trim(),
    model: env[ENV.model]!.trim(),
    embedModel: env[ENV.embedModel]?.trim() || null,
  };
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

type WireToolCall = { id?: string; type?: string; function?: { name?: string; arguments?: string | Record<string, unknown> } };
type WireMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: WireToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export function toWireMessages(messages: ChatMessage[]): WireMessage[] {
  return messages.map((m) => {
    if (m.role === 'tool') return { role: 'tool', tool_call_id: m.toolCallId, content: m.content };
    if (m.role === 'assistant') {
      return m.toolCalls?.length
        ? {
            role: 'assistant',
            content: m.content,
            tool_calls: m.toolCalls.map((c) => ({
              id: c.id,
              type: 'function',
              function: { name: c.name, arguments: JSON.stringify(c.arguments) },
            })),
          }
        : { role: 'assistant', content: m.content ?? '' };
    }
    return { role: m.role, content: m.content };
  });
}

export function fromWireToolCalls(calls: WireToolCall[] | undefined): ToolCall[] {
  return (calls ?? [])
    .filter((c) => c.function?.name)
    .map((c, i) => {
      const raw = c.function!.arguments;
      let args: Record<string, unknown> = {};
      if (raw && typeof raw === 'object') args = raw;
      else if (typeof raw === 'string' && raw.trim()) {
        try {
          const parsed: unknown = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) args = parsed as Record<string, unknown>;
        } catch {
          args = {};
        }
      }
      return { id: c.id || `call_${i}`, name: c.function!.name!, arguments: args };
    });
}

async function postJson(
  fetchImpl: FetchLike,
  url: string,
  apiKey: string,
  body: unknown,
  { retries = 3, timeoutMs = 90_000 } = {},
): Promise<unknown> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    let res: Response | null = null;
    try {
      res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      lastError = err; // network error or timeout: retry
    }
    if (res) {
      if (res.ok) return await res.json();
      const text = (await res.text()).slice(0, 500);
      lastError = new Error(`${url} returned ${res.status}: ${text}`);
      // Only rate limits and server errors are worth retrying.
      if (res.status !== 429 && res.status < 500) throw lastError;
    }
    if (attempt < retries) await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

export class OpenAICompatibleChatModel implements ChatModel {
  readonly id: string;
  private readonly fetchImpl: FetchLike;

  constructor(
    private readonly config: Pick<LiveConfig, 'baseUrl' | 'apiKey' | 'model'>,
    fetchImpl?: FetchLike,
  ) {
    this.id = config.model;
    this.fetchImpl = fetchImpl ?? ((url, init) => fetch(url, init));
  }

  async chat(req: ChatRequest): Promise<ChatResponse> {
    const body = {
      model: this.config.model,
      messages: toWireMessages(req.messages),
      tools: req.tools.map((t) => ({
        type: 'function',
        function: { name: t.name, description: t.description, parameters: t.parameters },
      })),
      tool_choice: req.tools.length ? 'auto' : undefined,
      max_tokens: req.maxTokens,
      temperature: req.temperature,
    };
    const json = (await postJson(this.fetchImpl, `${this.config.baseUrl}/chat/completions`, this.config.apiKey, body)) as {
      choices?: { message?: { content?: string | null; tool_calls?: WireToolCall[] } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const message = json.choices?.[0]?.message;
    return {
      content: message?.content ?? null,
      toolCalls: fromWireToolCalls(message?.tool_calls),
      usage: { inputTokens: json.usage?.prompt_tokens ?? 0, outputTokens: json.usage?.completion_tokens ?? 0 },
    };
  }
}

export class OpenAICompatibleEmbedder implements Embedder {
  readonly id: string;
  dimensions = 0;
  private readonly fetchImpl: FetchLike;

  constructor(
    private readonly config: Pick<LiveConfig, 'baseUrl' | 'apiKey'> & { model: string },
    fetchImpl?: FetchLike,
  ) {
    this.id = config.model;
    this.fetchImpl = fetchImpl ?? ((url, init) => fetch(url, init));
  }

  async embed(texts: string[]): Promise<{ vectors: number[][]; tokens: number }> {
    const json = (await postJson(this.fetchImpl, `${this.config.baseUrl}/embeddings`, this.config.apiKey, {
      model: this.config.model,
      input: texts,
    })) as { data?: { embedding: number[]; index?: number }[]; usage?: { prompt_tokens?: number } };
    const data = [...(json.data ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    if (data.length !== texts.length) throw new Error(`Embedding endpoint returned ${data.length} vectors for ${texts.length} inputs.`);
    this.dimensions = data[0]?.embedding.length ?? 0;
    return { vectors: data.map((d) => d.embedding), tokens: json.usage?.prompt_tokens ?? 0 };
  }
}
