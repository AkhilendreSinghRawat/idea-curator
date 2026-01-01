import { z } from "zod";
import { IdeationModeSchema, PRDSchema } from "./prd.schema.js";
import { ReviewOutputSchema } from "./review.schema.js";

/**
 * ===== Model Selection =====
 * Dynamic model IDs - any Gemini model that supports generateContent
 * Format: "gemini-2.0-flash", "gemini-2.5-flash-lite", etc.
 */
export const ModelIdSchema = z.string().min(1);
export type ModelId = z.infer<typeof ModelIdSchema>;

/**
 * ===== Session Status =====
 */
export const SessionStatusSchema = z.enum([
  "created",
  "generating",
  "reviewing",
  "ready",
  "curating",
  "completed",
  "failed",
]);
export type SessionStatus = z.infer<typeof SessionStatusSchema>;

/**
 * ===== Model Output Status =====
 * Tracks status per model
 */
export const ModelOutputStatusSchema = z.enum([
  "pending",
  "generating",
  "generated",
  "reviewing",
  "reviewed",
  "failed",
  "skipped",
]);
export type ModelOutputStatus = z.infer<typeof ModelOutputStatusSchema>;

/**
 * ===== Model Output =====
 * Output from a single model
 */
export const ModelOutputSchema = z.object({
  modelId: ModelIdSchema,
  status: ModelOutputStatusSchema,
  prd: PRDSchema.nullable(),
  reviewedPRD: PRDSchema.nullable(),
  reviewOutput: ReviewOutputSchema.nullable(),
  error: z.string().nullable(),
  generatedAt: z.string().datetime().nullable(),
  reviewedAt: z.string().datetime().nullable(),
});
export type ModelOutput = z.infer<typeof ModelOutputSchema>;

/**
 * ===== API Keys Schema (BYOK - Required) =====
 * User-provided API keys for session-scoped usage
 * At least one API key is required to use the service
 * These are stored separately and never returned to client
 */
export const ApiKeysSchema = z
  .object({
    geminiApiKey: z.string().min(1).optional(),
    openRouterApiKey: z.string().min(1).optional(),
  })
  .refine((data) => data.geminiApiKey || data.openRouterApiKey, {
    message: "At least one API key (Gemini or OpenRouter) is required",
  });
export type ApiKeys = z.infer<typeof ApiKeysSchema>;

/**
 * ===== Session Input (stored in session) =====
 * The session data stored without API keys
 */
export const SessionInputSchema = z.object({
  idea: z.string().min(10).max(2000),
  mode: IdeationModeSchema,
  models: z.array(ModelIdSchema).min(1).max(3),
  primaryModel: ModelIdSchema, // User-selected primary model for review
  context: z
    .object({
      targetPlatform: z.enum(["web", "mobile", "desktop", "internal-tool"]).optional(),
      targetAudience: z.string().optional(),
      constraints: z.string().optional(),
    })
    .optional(),
});
export type SessionInput = z.infer<typeof SessionInputSchema>;

/**
 * ===== Create Session Input =====
 * What the user provides to start a session (includes API keys)
 */
export const CreateSessionInputSchema = SessionInputSchema.extend({
  // BYOK: Required user-provided API keys (stored separately, never persisted)
  apiKeys: ApiKeysSchema,
}).refine((data) => data.models.includes(data.primaryModel), {
  message: "Primary model must be one of the selected models",
  path: ["primaryModel"],
});
export type CreateSessionInput = z.infer<typeof CreateSessionInputSchema>;

/**
 * ===== Curate Input =====
 * User selections for final PRD
 */
export const CurateInputSchema = z.object({
  selectedFeatures: z.array(
    z.object({
      id: z.string().uuid(),
      fromModel: ModelIdSchema,
    })
  ),
  selectedFlows: z.array(
    z.object({
      id: z.string().uuid(),
      fromModel: ModelIdSchema,
    })
  ),
  selectedDiagrams: z.array(
    z.object({
      id: z.string().uuid(),
      fromModel: ModelIdSchema,
    })
  ),
  // For sections that are single-select (problem, goals, etc.)
  primaryModel: ModelIdSchema,
});
export type CurateInput = z.infer<typeof CurateInputSchema>;

/**
 * ===== Session =====
 * Complete session state (without API keys - they're stored separately)
 */
export const SessionSchema = z.object({
  id: z.string().uuid(),
  status: SessionStatusSchema,
  input: SessionInputSchema,
  outputs: z.array(ModelOutputSchema),
  curatedPRD: PRDSchema.nullable(),
  curateInput: CurateInputSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
});
export type Session = z.infer<typeof SessionSchema>;

/**
 * ===== Session Summary =====
 * Lightweight version for list endpoints
 */
export const SessionSummarySchema = z.object({
  id: z.string().uuid(),
  status: SessionStatusSchema,
  idea: z.string(),
  mode: IdeationModeSchema,
  modelCount: z.number(),
  createdAt: z.string().datetime(),
});
export type SessionSummary = z.infer<typeof SessionSummarySchema>;
