import { z } from 'zod';

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .nullable()
  .optional();

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  companyProfile: z.string().trim().max(2000).optional().default(''),
});

export const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  companyProfile: z.string().trim().max(2000).optional(),
  modelProfile: z.enum(['economy', 'balanced', 'quality']).optional(),
  monthlyBudgetCents: z.number().int().min(0).max(1_000_000).optional(),
  reuseThreshold: z.number().min(0.8).max(0.99).optional(),
});

export const updateDocumentSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  kind: z.enum(['policy', 'report', 'architecture', 'contract', 'other']).optional(),
  reviewBy: isoDate,
});

export const searchSchema = z.object({
  query: z.string().trim().min(2).max(500),
  rerank: z.boolean().optional().default(true),
});

export const MAX_ITEMS = 1500;

export const createQuestionnaireSchema = z.object({
  title: z.string().trim().min(2).max(160),
  customer: z.string().trim().max(120).nullable().optional(),
  dueDate: isoDate,
  sourceFormat: z.enum(['csv', 'xlsx', 'paste']),
  columns: z.array(z.string().max(200)).max(60),
  mapping: z.object({
    question: z.string(),
    section: z.string().nullable(),
    answer: z.string().nullable(),
    yesNo: z.string().nullable(),
    notes: z.string().nullable(),
  }),
  items: z
    .array(
      z.object({
        section: z.string().trim().max(200).nullable(),
        question: z.string().trim().min(3).max(4000),
        responseType: z.enum(['yes_no', 'text']),
        row: z.record(z.string(), z.string().max(8000)),
      }),
    )
    .min(1)
    .max(MAX_ITEMS),
});

export const runSchema = z.object({
  itemIds: z.array(z.string()).max(MAX_ITEMS).optional(),
  /** Redraft items that already have a draft (approved ones are never touched). */
  redraft: z.boolean().optional().default(false),
});

export const citationInput = z.object({
  chunkId: z.string(),
  quote: z.string().min(1).max(2000),
});

export const updateItemSchema = z.object({
  answer: z.string().trim().max(8000).nullable().optional(),
  yesNo: z.enum(['yes', 'no', 'partial', 'na']).nullable().optional(),
  status: z.enum(['approved', 'rejected', 'drafted']).optional(),
  /** Replace the citations (a reviewer may remove one, or add one from search). */
  citations: z.array(citationInput).max(10).optional(),
  /** Save the approved answer to the library for reuse. Default true. */
  saveToLibrary: z.boolean().optional(),
});

export const redraftSchema = z.object({
  hint: z.string().trim().max(1000).optional(),
});

export const updateAnswerSchema = z.object({
  question: z.string().trim().min(3).max(4000).optional(),
  answer: z.string().trim().min(1).max(8000).optional(),
  yesNo: z.enum(['yes', 'no', 'partial', 'na']).nullable().optional(),
});

export type CreateQuestionnaireInput = z.infer<typeof createQuestionnaireSchema>;
export type UpdateItemInput = z.infer<typeof updateItemSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
