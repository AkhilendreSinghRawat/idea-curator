import type { LLMAdapter } from "./types.js";
import { GeminiAdapter, createGeminiAdapter } from "./gemini/adapter.js";
import {
  getAvailableGeminiModels,
  extractModelId as extractGeminiModelId,
  type GeminiModelInfo,
} from "./gemini/models.js";
import { OpenRouterAdapter, createOpenRouterAdapter } from "./openrouter/adapter.js";
import {
  getAvailableOpenRouterModels,
  extractDisplayName as extractOpenRouterDisplayName,
  type OpenRouterModelInfo,
} from "./openrouter/models.js";

export * from "./types.js";
export * from "./prompts.js";
export { GeminiAdapter, createGeminiAdapter } from "./gemini/adapter.js";
export { OpenRouterAdapter, createOpenRouterAdapter } from "./openrouter/adapter.js";
export {
  getAvailableGeminiModels,
  extractModelId as extractGeminiModelId,
  type GeminiModelInfo,
} from "./gemini/models.js";
export {
  getAvailableOpenRouterModels,
  type OpenRouterModelInfo,
} from "./openrouter/models.js";

/**
 * ===== Provider Type =====
 */
export type ProviderType = "gemini" | "openrouter";

/**
 * ===== Model Info for API Response =====
 */
export interface ModelInfo {
  id: string;
  displayName: string;
  description: string;
  provider: ProviderType;
  inputTokenLimit: number;
  outputTokenLimit: number;
}

/**
 * ===== Internal Model Store =====
 */
interface StoredModel {
  info: ModelInfo;
  rawGemini?: GeminiModelInfo;
  rawOpenRouter?: OpenRouterModelInfo;
}

/**
 * ===== BYOK Adapter Factory =====
 * Creates LLM adapters dynamically using session-specific API keys
 * In BYOK mode, users provide their own API keys and models are not pre-loaded
 */
export class BYOKAdapterFactory {
  /**
   * Create an adapter for a model using session-specific API keys
   * Determines provider by model ID pattern and creates adapter on-demand
   *
   * @param modelId - The model identifier (e.g., "gemini-2.0-flash" or "meta-llama/llama-3.1-8b")
   * @param apiKeys - Session-specific API keys provided by the user
   * @param isPrimary - Whether this model is the primary reviewer
   * @returns LLMAdapter instance or undefined if no matching key
   */
  createAdapter(
    modelId: string,
    apiKeys: { geminiApiKey?: string; openRouterApiKey?: string },
    isPrimary: boolean = false
  ): LLMAdapter | undefined {
    // Determine provider by model ID pattern
    if (modelId.includes("/")) {
      // OpenRouter models have format "provider/model-name" (e.g., "meta-llama/llama-3.1-8b")
      if (apiKeys.openRouterApiKey) {
        return createOpenRouterAdapter(
          apiKeys.openRouterApiKey,
          modelId,
          modelId, // Use model ID as display name
          isPrimary
        );
      }
    } else {
      // Gemini models have simple format (e.g., "gemini-2.0-flash")
      if (apiKeys.geminiApiKey) {
        return createGeminiAdapter(
          apiKeys.geminiApiKey,
          modelId,
          modelId, // Use model ID as display name
          isPrimary
        );
      }
    }

    return undefined;
  }
}

/**
 * Global BYOK adapter factory instance
 */
export const adapterFactory = new BYOKAdapterFactory();
