/**
 * Provider-neutral chat and embedding interfaces. The Worker has three
 * implementations: Workers AI through the AI binding, any OpenAI-compatible
 * endpoint through AI Gateway, and the local extractive model below, which
 * needs no account and keeps tests and evals deterministic.
 */
export type ToolSpec = {
  name: string;
  description: string;
  parameters: Record<string, unknown>; // JSON Schema
};

export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; toolCalls?: ToolCall[] }
  | { role: 'tool'; toolCallId: string; name: string; content: string };

export type ToolCall = { id: string; name: string; arguments: Record<string, unknown> };

export type ChatRequest = {
  messages: ChatMessage[];
  tools: ToolSpec[];
  maxTokens: number;
  temperature?: number;
  signal?: AbortSignal;
};

export type ChatResponse = {
  content: string | null;
  toolCalls: ToolCall[];
  usage: { inputTokens: number; outputTokens: number };
};

export interface ChatModel {
  readonly id: string;
  chat(req: ChatRequest): Promise<ChatResponse>;
}

export interface Embedder {
  readonly id: string;
  readonly dimensions: number;
  embed(texts: string[]): Promise<{ vectors: number[][]; tokens: number }>;
}
