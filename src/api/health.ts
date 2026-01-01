import { Router, Request, Response } from "express";
import { sessionStore } from "../store/sessionStore.js";
import { sessionKeyStore } from "../store/keyStore.js";

export const healthRouter = Router();

/**
 * GET /health
 * Health check endpoint for BYOK mode
 */
healthRouter.get("/", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    mode: "BYOK",
    timestamp: new Date().toISOString(),
    sessions: {
      active: sessionStore.size,
      withKeys: sessionKeyStore.size,
    },
    endpoints: {
      models: {
        openrouter: "GET /models/openrouter (public)",
        gemini: "POST /models/gemini (requires API key)",
      },
      sessions: "POST /sessions (requires API keys for selected models)",
    },
  });
});
