/**
 * Gemini Models API
 * Fetches available models from Google's API
 */

export interface GeminiModelInfo {
  name: string; // e.g., "models/gemini-2.0-flash"
  version: string;
  displayName: string;
  description: string;
  inputTokenLimit: number;
  outputTokenLimit: number;
  supportedGenerationMethods: string[];
  temperature?: number;
  topP?: number;
  topK?: number;
  maxTemperature?: number;
}

interface ListModelsResponse {
  models: GeminiModelInfo[];
}

/**
 * Fetch all available Gemini models
 */
export async function fetchGeminiModels(
  apiKey: string
): Promise<GeminiModelInfo[]> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;

  const response = await fetch(url);

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Failed to fetch Gemini models: ${response.status} - ${errorText}`
    );
  }

  const data = (await response.json()) as ListModelsResponse;
  return data.models || [];
}

/**
 * Filter models that support text generation
 */
export function filterGenerativeModels(
  models: GeminiModelInfo[]
): GeminiModelInfo[] {
  return models.filter((model) =>
    model.supportedGenerationMethods?.includes("generateContent")
  );
}

/**
 * Extract model ID from full name
 * e.g., "models/gemini-2.0-flash" -> "gemini-2.0-flash"
 */
export function extractModelId(fullName: string): string {
  return fullName.replace("models/", "");
}

/**
 * Get full model name from ID
 * e.g., "gemini-2.0-flash" -> "models/gemini-2.0-flash"
 */
export function getFullModelName(modelId: string): string {
  if (modelId.startsWith("models/")) {
    return modelId;
  }
  return `models/${modelId}`;
}

/**
 * Get available generative models
 */
export async function getAvailableGeminiModels(
  apiKey: string
): Promise<GeminiModelInfo[]> {
  const now = Date.now();

  // Fetch fresh
  const allModels = await fetchGeminiModels(apiKey);
  const generativeModels = filterGenerativeModels(allModels);

  // Sort by name for consistent ordering
  generativeModels.sort((a, b) => a.displayName.localeCompare(b.displayName));

  return generativeModels;
}
