import type { PRD } from "../../schema/prd.schema.js";
import type { ReviewOutput } from "../../schema/review.schema.js";
import { PRDSchema } from "../../schema/prd.schema.js";
import { ReviewOutputSchema } from "../../schema/review.schema.js";
import type {
  LLMAdapter,
  GenerateInput,
  ReviewInput,
  AdapterConfig,
} from "../types.js";
import { createGeneratePRDPrompt, createReviewPRDPrompt } from "../prompts.js";

/**
 * ===== OpenRouter API Response Types =====
 * OpenRouter uses OpenAI-compatible API format
 */
interface OpenRouterResponse {
  id?: string;
  choices?: Array<{
    message?: {
      content?: string;
      role?: string;
    };
    finish_reason?: string;
  }>;
  error?: {
    code: string;
    message: string;
  };
}

/**
 * ===== Dynamic OpenRouter Adapter Config =====
 */
export interface DynamicOpenRouterConfig extends AdapterConfig {
  modelId: string; // e.g., "meta-llama/llama-3.1-8b-instruct"
  displayName: string;
  isPrimary?: boolean;
}

/**
 * ===== OpenRouter Adapter =====
 * Dynamic adapter that works with any OpenRouter model
 */
export class OpenRouterAdapter implements LLMAdapter {
  readonly modelId: string;
  readonly displayName: string;
  readonly isPrimary: boolean;
  readonly provider = "openrouter";

  private apiKey: string;
  private timeout: number;

  constructor(config: DynamicOpenRouterConfig) {
    this.modelId = config.modelId;
    this.displayName = config.displayName;
    this.isPrimary = config.isPrimary ?? false;
    this.apiKey = config.apiKey;
    this.timeout = config.timeout || 120000; // OpenRouter can be slower
  }

  /**
   * Generate a PRD from a vague idea
   */
  async generatePRD(input: GenerateInput): Promise<PRD> {
    const prompt = createGeneratePRDPrompt(
      input.idea,
      input.mode,
      this.displayName,
      input.context
    );

    const response = await this.callOpenRouter(prompt);
    const parsed = this.parseJsonResponse(response);

    // Validate against schema
    const result = PRDSchema.safeParse(parsed);
    if (!result.success) {
      throw new Error(`Invalid PRD from ${this.displayName}: ${result.error.message}`);
    }

    return result.data;
  }

  /**
   * Review a PRD for quality and coherence
   */
  async reviewPRD(input: ReviewInput): Promise<ReviewOutput> {
    const prompt = createReviewPRDPrompt(
      JSON.stringify(input.prd, null, 2),
      input.checklist
    );

    const response = await this.callOpenRouter(prompt);
    const parsed = this.parseJsonResponse(response);

    // Validate against schema
    const result = ReviewOutputSchema.safeParse(parsed);
    if (!result.success) {
      throw new Error(
        `Invalid review output from ${this.displayName}: ${result.error.message}`
      );
    }

    // Validate that reviewer didn't add new items
    this.validateReviewIntegrity(input.prd, result.data.reviewedPRD);

    return result.data;
  }

  /**
   * Call the OpenRouter API (OpenAI-compatible)
   */
  private async callOpenRouter(prompt: string): Promise<string> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
          "HTTP-Referer": "https://idea-curator.app", // Required by OpenRouter
          "X-Title": "Idea Curator", // Optional but recommended
        },
        body: JSON.stringify({
          model: this.modelId,
          messages: [
            {
              role: "user",
              content: prompt,
            },
          ],
          temperature: 0.7,
          max_tokens: 8192,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`${this.displayName} API error (${response.status}): ${errorText}`);
      }

      const data = (await response.json()) as OpenRouterResponse;

      if (data.error) {
        throw new Error(`${this.displayName} error: ${data.error.message}`);
      }

      const text = data.choices?.[0]?.message?.content;
      if (!text) {
        throw new Error(`No content in ${this.displayName} response`);
      }

      return text;
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(`${this.displayName} request timed out`);
      }
      throw error;
    }
  }

  /**
   * Parse JSON from model response
   */
  private parseJsonResponse(response: string): unknown {
    let cleaned = response.trim();

    // Remove markdown code blocks if present
    if (cleaned.startsWith("```json")) {
      cleaned = cleaned.slice(7);
    } else if (cleaned.startsWith("```")) {
      cleaned = cleaned.slice(3);
    }
    if (cleaned.endsWith("```")) {
      cleaned = cleaned.slice(0, -3);
    }

    cleaned = cleaned.trim();

    try {
      return JSON.parse(cleaned);
    } catch {
      throw new Error(
        `Failed to parse ${this.displayName} response as JSON: ${cleaned.slice(0, 200)}...`
      );
    }
  }

  /**
   * Validate that the reviewer didn't add new items
   */
  private validateReviewIntegrity(original: PRD, reviewed: PRD): void {
    const originalFeatureIds = new Set(original.features.map((f) => f.id));
    const originalFlowIds = new Set(original.userFlows.map((f) => f.id));
    const originalDiagramIds = new Set(original.diagrams.map((d) => d.id));

    for (const feature of reviewed.features) {
      if (!originalFeatureIds.has(feature.id)) {
        throw new Error(`Reviewer violation: Added new feature with ID ${feature.id}`);
      }
    }

    for (const flow of reviewed.userFlows) {
      if (!originalFlowIds.has(flow.id)) {
        throw new Error(`Reviewer violation: Added new flow with ID ${flow.id}`);
      }
    }

    for (const diagram of reviewed.diagrams) {
      if (!originalDiagramIds.has(diagram.id)) {
        throw new Error(`Reviewer violation: Added new diagram with ID ${diagram.id}`);
      }
    }
  }
}

/**
 * Factory function to create an OpenRouter adapter for a specific model
 */
export function createOpenRouterAdapter(
  apiKey: string,
  modelId: string,
  displayName: string,
  isPrimary: boolean = false
): OpenRouterAdapter {
  return new OpenRouterAdapter({
    apiKey,
    modelId,
    displayName,
    isPrimary,
  });
}
