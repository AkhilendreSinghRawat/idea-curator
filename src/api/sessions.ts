import { Router, Request, Response } from "express";
import { sessionStore, sessionKeyStore } from "../store/index.js";
import { runSession } from "../orchestrator/runSession.js";
import { mergePRD, prdToMarkdown } from "../orchestrator/mergePRD.js";
import {
  CreateSessionInputSchema,
  CurateInputSchema,
} from "../schema/session.schema.js";

export const sessionsRouter = Router();

/**
 * POST /sessions
 * Create a new ideation session
 *
 * BYOK (Bring Your Own Key) Support:
 * - Users can optionally provide their own API keys in the apiKeys field
 * - Keys are stored in memory only for the session lifetime
 * - Keys are never logged, persisted, or returned in API responses
 * - Keys are automatically deleted when session expires
 */
sessionsRouter.post("/", async (req: Request, res: Response) => {
  try {
    // Validate input
    const parseResult = CreateSessionInputSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        error: "Invalid input",
        details: parseResult.error.flatten(),
      });
      return;
    }

    const input = parseResult.data;

    // Extract API keys before creating session (BYOK support)
    const { apiKeys, ...sessionInput } = input;

    // Validate that required API keys are provided for selected models
    // In BYOK mode, we trust model IDs are valid since they came from our API endpoints
    // (GET /models/openrouter or POST /models/gemini)
    let needsOpenRouterKey = false;
    let needsGeminiKey = false;

    for (const modelId of sessionInput.models) {
      // Check if it's an OpenRouter model (contains "/" like "meta-llama/llama-3.1-8b")
      if (modelId.includes("/")) {
        needsOpenRouterKey = true;
      } else {
        // Gemini models (format: "gemini-2.0-flash", no "/")
        needsGeminiKey = true;
      }
    }

    // Validate that required API keys are provided
    const missingKeys: string[] = [];

    if (needsOpenRouterKey && !apiKeys?.openRouterApiKey) {
      missingKeys.push("OpenRouter API key (get it at: https://openrouter.ai/keys)");
    }

    if (needsGeminiKey && !apiKeys?.geminiApiKey) {
      missingKeys.push("Gemini API key (get it at: https://aistudio.google.com/app/apikey)");
    }

    if (missingKeys.length > 0) {
      res.status(400).json({
        error: "Missing required API keys",
        message: "You selected models but didn't provide the necessary API keys",
        missingKeys,
      });
      return;
    }

    // Create session (without API keys - they're stored separately)
    const session = sessionStore.create(sessionInput);

    // Store API keys separately (BYOK - required)
    sessionKeyStore.store(session.id, apiKeys);

    res.status(201).json({
      sessionId: session.id,
      status: session.status,
      message: "Session created. Call POST /sessions/{id}/generate to start.",
    });
  } catch (error) {
    console.error("Error creating session:", error);
    res.status(500).json({
      error: "Failed to create session",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

/**
 * GET /sessions/:id
 * Get session status and data
 */
sessionsRouter.get("/:id", (req: Request, res: Response) => {
  const session = sessionStore.get(req.params.id);

  if (!session) {
    res.status(404).json({ error: "Session not found or expired" });
    return;
  }

  res.json(session);
});

/**
 * POST /sessions/:id/generate
 * Start PRD generation for a session
 */
sessionsRouter.post("/:id/generate", async (req: Request, res: Response) => {
  const session = sessionStore.get(req.params.id);

  if (!session) {
    res.status(404).json({ error: "Session not found or expired" });
    return;
  }

  if (session.status !== "created") {
    res.status(400).json({
      error: "Session already started",
      currentStatus: session.status,
    });
    return;
  }

  // Run generation asynchronously
  runSession(session.id)
    .then((result) => {
      console.log(
        `Testing this : Session ${session.id} completed: success=${result.success}, errors=${result.errors.length}, error=${result.errors}`
      );
    })
    .catch((error) => {
      console.error(`Session ${session.id} failed:`, error);
      sessionStore.updateStatus(session.id, "failed");
    });

  res.json({
    sessionId: session.id,
    status: "generating",
    message: "Generation started. Poll GET /sessions/{id} for status.",
  });
});

/**
 * POST /sessions/:id/curate
 * Curate and merge selected PRD sections
 */
sessionsRouter.post("/:id/curate", (req: Request, res: Response) => {
  const session = sessionStore.get(req.params.id);

  if (!session) {
    res.status(404).json({ error: "Session not found or expired" });
    return;
  }

  if (session.status !== "ready") {
    res.status(400).json({
      error: "Session not ready for curation",
      currentStatus: session.status,
      hint:
        session.status === "completed"
          ? "Session already curated"
          : "Wait for generation to complete",
    });
    return;
  }

  // Validate curate input
  const parseResult = CurateInputSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({
      error: "Invalid curation input",
      details: parseResult.error.flatten(),
    });
    return;
  }

  const curateInput = parseResult.data;

  // Merge PRD
  const mergeResult = mergePRD(session, curateInput);

  if (!mergeResult.success || !mergeResult.prd) {
    res.status(400).json({
      error: "Failed to merge PRD",
      details: mergeResult.errors,
    });
    return;
  }

  // Update session with curated PRD
  sessionStore.setCuratedPRD(session.id, mergeResult.prd, curateInput);

  res.json({
    sessionId: session.id,
    status: "completed",
    curatedPRD: mergeResult.prd,
    warnings: mergeResult.errors,
  });
});

/**
 * GET /sessions/:id/prd
 * Get the final curated PRD
 */
sessionsRouter.get("/:id/prd", (req: Request, res: Response) => {
  const session = sessionStore.get(req.params.id);

  if (!session) {
    res.status(404).json({ error: "Session not found or expired" });
    return;
  }

  if (!session.curatedPRD) {
    res.status(400).json({
      error: "No curated PRD available",
      currentStatus: session.status,
      hint: "Complete curation first with POST /sessions/{id}/curate",
    });
    return;
  }

  // Check format query param
  const format = req.query.format as string;

  if (format === "markdown") {
    res.set("Content-Type", "text/markdown");
    res.send(prdToMarkdown(session.curatedPRD));
    return;
  }

  res.json(session.curatedPRD);
});

/**
 * GET /sessions/:id/compare
 * Get all reviewed PRDs for comparison
 */
sessionsRouter.get("/:id/compare", (req: Request, res: Response) => {
  const session = sessionStore.get(req.params.id);

  if (!session) {
    res.status(404).json({ error: "Session not found or expired" });
    return;
  }

  if (session.status === "created" || session.status === "generating") {
    res.status(400).json({
      error: "PRDs not ready for comparison",
      currentStatus: session.status,
    });
    return;
  }

  // Return all reviewed PRDs for comparison
  const comparison = session.outputs.map((output) => ({
    modelId: output.modelId,
    status: output.status,
    prd: output.reviewedPRD || output.prd,
    reviewNotes: output.reviewOutput?.reviewNotes || [],
    removedItems: output.reviewOutput?.removedItems || [],
    error: output.error,
  }));

  res.json({
    sessionId: session.id,
    mode: session.input.mode,
    idea: session.input.idea,
    outputs: comparison,
  });
});

/**
 * DELETE /sessions/:id
 * Delete a session
 */
sessionsRouter.delete("/:id", (req: Request, res: Response) => {
  const deleted = sessionStore.delete(req.params.id);

  if (!deleted) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  res.json({ message: "Session deleted" });
});
