/**
 * Prices used for cost accounting, in microdollars per million tokens.
 * Workers AI bills in neurons; these are the published per-token
 * equivalents, rounded up so the budget errs on the safe side. Unknown
 * models fall back to the most expensive row so a typo never runs free.
 */
export type Price = { inputPerM: number; outputPerM: number };

export const PRICES: Record<string, Price> = {
  '@cf/baai/bge-m3': { inputPerM: 12_000, outputPerM: 0 },
  '@cf/baai/bge-reranker-base': { inputPerM: 3_100, outputPerM: 0 },
  '@cf/qwen/qwen3.8-27b': { inputPerM: 300_000, outputPerM: 2_400_000 },
  '@cf/zai-org/glm-5.2': { inputPerM: 600_000, outputPerM: 2_200_000 },
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast': { inputPerM: 293_000, outputPerM: 2_253_000 },
  'gpt-5-mini': { inputPerM: 250_000, outputPerM: 2_000_000 },
  'local/extractive': { inputPerM: 0, outputPerM: 0 },
  'local/hash-embed': { inputPerM: 0, outputPerM: 0 },
};

const FALLBACK: Price = { inputPerM: 3_000_000, outputPerM: 15_000_000 };

export function costMicros(model: string, inputTokens: number, outputTokens = 0): number {
  const p = PRICES[model] ?? FALLBACK;
  return Math.ceil((inputTokens * p.inputPerM + outputTokens * p.outputPerM) / 1_000_000);
}

/** Model routing: which chat model each workspace profile uses. */
export const PROFILE_MODELS = {
  economy: '@cf/qwen/qwen3.8-27b',
  balanced: '@cf/qwen/qwen3.8-27b',
  quality: '@cf/zai-org/glm-5.2',
} as const;

/**
 * Balanced routes long or open-ended questions to the larger model and keeps
 * short yes/no questions on the small one. Economy never escalates.
 */
export function routeModel(
  profile: keyof typeof PROFILE_MODELS,
  question: string,
  responseType: 'yes_no' | 'text',
): string {
  if (profile !== 'balanced') return PROFILE_MODELS[profile];
  const complex = responseType === 'text' && (question.length > 160 || /\b(describe|explain|outline|how)\b/i.test(question));
  return complex ? PROFILE_MODELS.quality : PROFILE_MODELS.balanced;
}
