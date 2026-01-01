import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { sessionsRouter, healthRouter, modelsRouter } from "./api/index.js";
import { sessionStore } from "./store/sessionStore.js";

// Load environment variables
dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Start session cleanup
const ttlMinutes = parseInt(process.env.SESSION_TTL_MINUTES || "30", 10);
sessionStore.startCleanup();
console.log(`✅ Session TTL: ${ttlMinutes} minutes`);

// Routes
app.use("/sessions", sessionsRouter);
app.use("/health", healthRouter);
app.use("/models", modelsRouter);

// Root endpoint
app.get("/", (_req, res) => {
  res.json({
    name: "Idea Curator API",
    version: "1.0.0",
    description: "Multi-Model PRD Generation System (BYOK)",
    mode: "BYOK - Bring Your Own Keys",
    endpoints: {
      health: "GET /health",
      fetchOpenRouterModels: "GET /models/openrouter - Public endpoint, no API key needed",
      fetchGeminiModels: "POST /models/gemini - Requires Gemini API key",
      createSession: "POST /sessions - Create session with your API keys",
      getSession: "GET /sessions/:id",
      generate: "POST /sessions/:id/generate",
      compare: "GET /sessions/:id/compare",
      curate: "POST /sessions/:id/curate",
      getPRD: "GET /sessions/:id/prd",
      deleteSession: "DELETE /sessions/:id",
    },
    documentation: {
      workflow: [
        "1. Fetch OpenRouter models (GET /models/openrouter) - No API key needed",
        "2. Optionally: Add Gemini API key and fetch Gemini models (POST /models/gemini)",
        "3. Create a session with your idea, selected models, and API keys (POST /sessions)",
        "4. Start generation with POST /sessions/:id/generate",
        "5. Poll GET /sessions/:id until status is 'ready'",
        "6. Compare PRDs from different models at GET /sessions/:id/compare",
        "7. Curate your final PRD with POST /sessions/:id/curate",
        "8. Get the final PRD at GET /sessions/:id/prd",
      ],
      byok: {
        description: "This API requires users to provide their own API keys for model usage",
        providers: ["Gemini", "OpenRouter"],
        modelsFetching: {
          openRouter: "Public API - models visible without key, but key required for generation",
          gemini: "Requires API key to view and use models",
        },
        links: {
          gemini: "https://aistudio.google.com/app/apikey",
          openRouter: "https://openrouter.ai/keys",
        },
        security:
          "API keys are stored in memory only for the session lifetime and are never persisted or logged",
      },
    },
  });
});

// Error handling
app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error("Unhandled error:", err);
    res.status(500).json({
      error: "Internal server error",
      message: process.env.NODE_ENV === "development" ? err.message : undefined,
    });
  }
);

// Start server
app.listen(port, () => {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║                                                           ║
║   🚀 Idea Curator API Server (BYOK Mode)                  ║
║                                                           ║
║   Server running at: http://localhost:${port}               ║
║                                                           ║
║   Endpoints:                                              ║
║   • GET  /                  - API documentation           ║
║   • GET  /health            - Health check                ║
║   • GET  /models/openrouter - Fetch OpenRouter models     ║
║   • POST /models/gemini     - Fetch Gemini models         ║
║   • POST /sessions          - Create new session          ║
║                                                           ║
╚═══════════════════════════════════════════════════════════╝
`);
});

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("Received SIGTERM, shutting down...");
  sessionStore.stopCleanup();
  process.exit(0);
});

process.on("SIGINT", () => {
  console.log("Received SIGINT, shutting down...");
  sessionStore.stopCleanup();
  process.exit(0);
});
