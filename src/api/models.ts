import { Router, Request, Response } from "express";
import { z } from "zod";
import { getAvailableGeminiModels } from "../providers/gemini/models.js";
import { getAvailableOpenRouterModels } from "../providers/openrouter/models.js";
import type { ModelInfo } from "../providers/index.js";

export const modelsRouter = Router();

// Schema for Gemini API key validation
const GeminiApiKeySchema = z.object({
  geminiApiKey: z.string().min(1, "Gemini API key is required"),
});

/**
 * GET /models/openrouter
 * Fetch available OpenRouter models (PUBLIC - No API key required)
 *
 * OpenRouter's models API is public, so anyone can see available models.
 * However, users will still need an API key to actually use these models for generation.
 */
modelsRouter.get("/openrouter", async (_req: Request, res: Response) => {
  try {
    const openRouterModels = await getAvailableOpenRouterModels();

    const models: ModelInfo[] = openRouterModels.map((model) => ({
      id: model.id,
      displayName: model.name,
      description: model.description || "OpenRouter model",
      provider: "openrouter",
      inputTokenLimit: model.context_length || 4096,
      outputTokenLimit: model.top_provider?.max_completion_tokens || 4096,
    }));

    res.json({
      provider: "openrouter",
      models,
      count: models.length,
      note: "OpenRouter API key is required to use these models for generation. Get your key at: https://openrouter.ai/keys",
    });
  } catch (error) {
    console.error("Error fetching OpenRouter models:", error);
    res.status(500).json({
      error: "Failed to fetch OpenRouter models",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

/**
 * POST /models/gemini
 * Fetch available Gemini models using user-provided API key
 *
 * Gemini's models API requires authentication, so users must provide their API key.
 *
 * BYOK (Bring Your Own Key) Support:
 * - Users provide their Gemini API key
 * - Key is used ONLY to fetch models, never stored
 * - Key is never logged or persisted
 */
modelsRouter.post("/gemini", async (req: Request, res: Response) => {
  try {
    // Validate API key input
    const parseResult = GeminiApiKeySchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        error: "Invalid input",
        details: parseResult.error.flatten(),
        hint: "Gemini API key is required. Get your key at: https://aistudio.google.com/app/apikey",
      });
      return;
    }

    const { geminiApiKey } = parseResult.data;

    try {
      const geminiModels = await getAvailableGeminiModels(geminiApiKey);

      const models: ModelInfo[] = geminiModels.map((model) => {
        // Extract model ID from full name (e.g., "models/gemini-2.0-flash" -> "gemini-2.0-flash")
        const modelId = model.name.replace("models/", "");

        return {
          id: modelId,
          displayName: model.displayName,
          description: model.description,
          provider: "gemini",
          inputTokenLimit: model.inputTokenLimit,
          outputTokenLimit: model.outputTokenLimit,
        };
      });

      res.json({
        provider: "gemini",
        models,
        count: models.length,
      });
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : "Unknown error";
      res.status(401).json({
        error: "Failed to fetch Gemini models",
        message: errorMsg,
        hint: "Check your Gemini API key and try again. Get your key at: https://aistudio.google.com/app/apikey",
      });
    }
  } catch (error) {
    console.error("Error fetching Gemini models:", error);
    res.status(500).json({
      error: "Failed to fetch Gemini models",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
});
