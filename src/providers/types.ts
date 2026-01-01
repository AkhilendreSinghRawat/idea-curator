import type { PRD, IdeationMode } from "../schema/prd.schema.js";
import type { ReviewOutput, ReviewChecklist } from "../schema/review.schema.js";
import type { ModelId } from "../schema/session.schema.js";

/**
 * ===== Generation Input =====
 * What gets sent to a model for PRD generation
 */
export interface GenerateInput {
  idea: string;
  mode: IdeationMode;
  context?: {
    targetPlatform?: "web" | "mobile" | "desktop" | "internal-tool";
    targetAudience?: string;
    constraints?: string;
  };
}

/**
 * ===== Review Input =====
 * What gets sent to the primary model for review
 */
export interface ReviewInput {
  prd: PRD;
  checklist: ReviewChecklist;
}

/**
 * ===== LLM Adapter Interface =====
 * All providers must implement this interface
 */
export interface LLMAdapter {
  /**
   * Unique identifier for this model
   */
  readonly modelId: ModelId;

  /**
   * Human-readable name
   */
  readonly displayName: string;

  /**
   * Whether this is the primary model (can review)
   */
  readonly isPrimary: boolean;

  /**
   * Generate a PRD from a vague idea
   */
  generatePRD(input: GenerateInput): Promise<PRD>;

  /**
   * Review a PRD (only primary models implement this)
   * Returns null if this model doesn't support review
   */
  reviewPRD?(input: ReviewInput): Promise<ReviewOutput>;
}

/**
 * ===== Adapter Config =====
 * Configuration for initializing adapters
 */
export interface AdapterConfig {
  apiKey: string;
  baseUrl?: string;
  timeout?: number;
}

/**
 * ===== Model Registry =====
 * Maps model IDs to their adapters
 */
export type ModelRegistry = Map<ModelId, LLMAdapter>;
