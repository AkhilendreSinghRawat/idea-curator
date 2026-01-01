/**
 * OpenRouter Models API
 * Fetches available models from OpenRouter's API
 * https://openrouter.ai/api/v1/models
 */

export interface OpenRouterModelInfo {
  id: string; // e.g., "meta-llama/llama-3.1-8b-instruct"
  name: string;
  description: string;
  context_length: number;
  pricing: {
    prompt: string; // Cost per token (as string)
    completion: string;
  };
  top_provider?: {
    max_completion_tokens?: number;
    context_length?: number;
  };
  architecture?: {
    modality?: string; // "text->text", "text+image->text", etc.
    tokenizer?: string;
    instruct_type?: string | null;
    input_modalities?: string[];
    output_modalities?: string[];
  };
  supported_parameters?: string[];
}

interface ListModelsResponse {
  data: OpenRouterModelInfo[];
}

/**
 * Fetch all available OpenRouter models
 * Note: OpenRouter's models API is public and does not require an API key
 */
export async function fetchOpenRouterModels(): Promise<OpenRouterModelInfo[]> {
  const url = "https://openrouter.ai/api/v1/models";

  const response = await fetch(url);

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Failed to fetch OpenRouter models: ${response.status} - ${errorText}`
    );
  }

  const data = (await response.json()) as ListModelsResponse;
  return data.data || [];
}

/**
 * Filter models suitable for PRD generation
 * Requirements:
 * - Text input/output support
 * - Structured output capabilities
 * - Large enough context (16K+ tokens)
 * - Large enough completion (2K+ tokens)
 */
export function filterGenerativeModels(
  models: OpenRouterModelInfo[]
): OpenRouterModelInfo[] {
  return models.filter((model) => {
    const arch = model.architecture;
    const provider = model.top_provider;
    const pricing = model.pricing;

    if (!arch || !provider || !pricing) return false;

    // 1. Text in → text out
    const hasTextInput = arch.input_modalities?.includes("text") ?? false;
    const hasTextOutput = arch.output_modalities?.includes("text") ?? false;

    // 2. Supports generation / structured output
    const supportsGeneration = model.supported_parameters?.some((param) =>
      [
        "max_tokens",
        "temperature",
        "response_format",
        "structured_outputs",
      ].includes(param)
    ) ?? false;

    // 3. Large enough for PRDs (use provider context_length if available, fallback to model context_length)
    const contextLength = provider.context_length ?? model.context_length;
    const hasLargeContext = contextLength >= 16_000;
    const hasLargeCompletion = (provider.max_completion_tokens ?? 0) >= 2_000;

    return (
      hasTextInput &&
      hasTextOutput &&
      supportsGeneration &&
      hasLargeContext &&
      hasLargeCompletion
    );
  });
}

/**
 * Filter out Google/Gemini models from OpenRouter
 * (since we get those directly from Gemini API)
 */
export function filterOutGeminiModels(
  models: OpenRouterModelInfo[]
): OpenRouterModelInfo[] {
  return models.filter((model) => {
    const id = model.id.toLowerCase();
    // Exclude Google's models - we get these directly from Gemini API
    return !id.startsWith("google/");
  });
}

/**
 * Extract a display name from model ID
 * e.g., "meta-llama/llama-3.1-8b-instruct" -> "Llama 3.1 8B Instruct"
 */
export function extractDisplayName(model: OpenRouterModelInfo): string {
  // Use the name field if available, otherwise format the ID
  if (model.name) {
    return model.name;
  }

  // Format ID: remove provider prefix and format
  const parts = model.id.split("/");
  const modelName = parts[parts.length - 1];
  return modelName
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Cached models store
 */
let cachedModels: OpenRouterModelInfo[] | null = null;
let cacheTimestamp: number = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Get available generative models (with caching)
 * Excludes Google/Gemini models since we get those directly from Gemini API
 * Note: This is a public API and does not require an API key
 */
export async function getAvailableOpenRouterModels(): Promise<
  OpenRouterModelInfo[]
> {
  const now = Date.now();

  // Return cached if valid
  if (cachedModels && now - cacheTimestamp < CACHE_TTL_MS) {
    return cachedModels;
  }

  // Fetch fresh
  const allModels = await fetchOpenRouterModels();
  const generativeModels = filterGenerativeModels(allModels);

  // Filter out Gemini models (we get those directly)
  const nonGeminiModels = filterOutGeminiModels(generativeModels);

  // Sort by name for consistent ordering
  nonGeminiModels.sort((a, b) => {
    const nameA = extractDisplayName(a);
    const nameB = extractDisplayName(b);
    return nameA.localeCompare(nameB);
  });

  // Cache results
  cachedModels = nonGeminiModels;
  cacheTimestamp = now;

  return nonGeminiModels;
}
