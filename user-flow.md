Project Structure

  src/
  ├── api/
  │   ├── health.ts       # Health check endpoints
  │   ├── sessions.ts     # Session management API
  │   └── index.ts
  ├── orchestrator/
  │   ├── runSession.ts   # Parallel generation + review pipeline
  │   ├── mergePRD.ts     # Deterministic PRD merging + Markdown export
  │   └── index.ts
  ├── providers/
  │   ├── gemini/adapter.ts      # Google Gemini 2.0 Flash (Primary)
  │   ├── openrouter/adapter.ts  # LLaMA 3 + Mistral (Alternatives)
  │   ├── prompts.ts             # PRD & Review prompts
  │   ├── types.ts               # LLMAdapter interface
  │   └── index.ts
  ├── schema/
  │   ├── prd.schema.ts      # PRD data model (Zod)
  │   ├── review.schema.ts   # Review layer schemas
  │   ├── session.schema.ts  # Session management schemas
  │   └── index.ts
  ├── store/
  │   ├── sessionStore.ts   # In-memory session store with TTL
  │   └── index.ts
  ├── utils/
  │   ├── mermaidValidator.ts  # Mermaid diagram validation
  │   └── index.ts
  └── index.ts              # Express server entry point

  To Run the Project

  1. Copy .env.example to .env and add your API keys:
  cp .env.example .env
  2. Get API keys:
    - Gemini (free): https://aistudio.google.com/app/apikey
    - OpenRouter (free tiers available): https://openrouter.ai/keys
  3. Start the dev server:
  npm run dev

  API Endpoints

  | Method | Endpoint               | Description                       |
  |--------|------------------------|-----------------------------------|
  | POST   | /sessions              | Create session with idea + models |
  | POST   | /sessions/:id/generate | Start PRD generation              |
  | GET    | /sessions/:id          | Get session status                |
  | GET    | /sessions/:id/compare  | Compare PRDs from all models      |
  | POST   | /sessions/:id/curate   | Merge selected sections           |
  | GET    | /sessions/:id/prd      | Get final PRD (JSON or Markdown)  |

  Example Usage

  # Create a session
  curl -X POST http://localhost:3000/sessions \
    -H "Content-Type: application/json" \
    -d '{
      "idea": "A tool that helps developers track their daily coding habits",
      "mode": "structured",
      "models": ["gemini-2.0-flash", "llama-3-instruct"]
    }'

  # Start generation
  curl -X POST http://localhost:3000/sessions/{id}/generate

  # Compare outputs
  curl http://localhost:3000/sessions/{id}/compare

  The system follows exactly what was discussed in your ChatGPT conversation:
  - Primary model (Gemini) generates baseline + reviews all outputs
  - Alternative models provide different perspectives
  - User curates the final PRD from best parts
  - Session-based, API-first architecture

> also add a file having the idea implemetation and flow documentation 

⏺ Write(ARCHITECTURE.md)
  ⎿  Wrote 417 lines to ARCHITECTURE.md                                                                                  
     # Idea Curator - Architecture & Implementation Guide
     ## Project Vision
     **Idea Curator** is a Multi-Model PRD (Product Requirements Document) Generation System that converts vague product
     ideas into structured, reviewable PRDs using multiple LLM perspectives with human-in-the-loop control.
     ### Core Value Proposition
     > "Turn vague product ideas into structured PRDs by generating multiple interpretations, self-reviewing model
     outputs, and letting the user curate the final product flow."
     … +407 lines (ctrl+o to expand)

⏺ I've created ARCHITECTURE.md with comprehensive documentation covering:

  - Project Vision - Core value proposition
  - Design Principles - The 5 key architectural decisions
  - System Architecture - ASCII diagram showing all layers
  - End-to-End Flow - Visual walkthrough of all 5 phases:
    a. Session Creation
    b. Parallel Generation
    c. Review Layer (with rules)
    d. User Curation
    e. Deterministic Merge
  - Model Responsibilities - Primary vs Alternatives table
  - Ideation Modes - Structured vs Exploration explained
  - PRD Schema - The non-negotiable contract
  - Review Layer Rules - What reviewer CAN and CANNOT do
  - Session Lifecycle - State diagram
  - API Reference - All endpoints with examples
  - Fallback Strategy - How failures are handled
  - Future Enhancements - What's not in V1

  This document captures all the design decisions from your ChatGPT conversation and serves as both architecture documentation and onboarding guide for contributors.

> I have started the server how can i test what i built i know ui is not build yet but how can i test 
this using postman 

⏺ Here's a complete Postman testing guide for your API:

  Testing with Postman

  Step 1: Check Health & Available Models

  GET http://localhost:3000/health

  This confirms your API keys are working and shows available models.

  ---
  Step 2: Create a Session

  POST http://localhost:3000/sessions
  Content-Type: application/json

  {
    "idea": "A mobile app that helps people track their water intake and reminds them to stay hydrated throughout the day",
    "mode": "structured",
    "models": ["gemini-2.0-flash"]
  }

  Response:
  {
    "sessionId": "abc-123-...",
    "status": "created",
    "message": "Session created. Call POST /sessions/{id}/generate to start."
  }

  Copy the sessionId - you'll need it for all subsequent calls.

  ---
  Step 3: Start Generation

  POST http://localhost:3000/sessions/{sessionId}/generate

  Replace {sessionId} with your actual session ID.

  Response:
  {
    "sessionId": "abc-123-...",
    "status": "generating",
    "message": "Generation started. Poll GET /sessions/{id} for status."
  }

  ---
  Step 4: Poll for Status

  GET http://localhost:3000/sessions/{sessionId}

  Keep polling until status changes to "ready". This may take 30-60 seconds.

  Status progression: created → generating → reviewing → ready

  ---
  Step 5: Compare PRD Outputs

  GET http://localhost:3000/sessions/{sessionId}/compare

  This returns all generated PRDs for comparison. You'll see features, flows, and diagrams from each model.

  ---
  Step 6: Curate Final PRD

  From the compare response, pick the feature/flow/diagram IDs you want:

  POST http://localhost:3000/sessions/{sessionId}/curate
  Content-Type: application/json

  {
    "primaryModel": "gemini-2.0-flash",
    "selectedFeatures": [
      { "id": "uuid-from-compare-response", "fromModel": "gemini-2.0-flash" },
      { "id": "another-uuid", "fromModel": "gemini-2.0-flash" }
    ],
    "selectedFlows": [
      { "id": "flow-uuid", "fromModel": "gemini-2.0-flash" }
    ],
    "selectedDiagrams": [
      { "id": "diagram-uuid", "fromModel": "gemini-2.0-flash" }
    ]
  }

  ---
  Step 7: Get Final PRD

  JSON format:
  GET http://localhost:3000/sessions/{sessionId}/prd

  Markdown format:
  GET http://localhost:3000/sessions/{sessionId}/prd?format=markdown

  ---
  Quick Test Script (cURL)

  If you prefer terminal, here's a quick test:

  # 1. Create session
  curl -X POST http://localhost:3000/sessions \
    -H "Content-Type: application/json" \
    -d '{
      "idea": "A tool for developers to share code snippets with syntax highlighting",
      "mode": "structured",
      "models": ["gemini-2.0-flash"]
    }'

  # 2. Start generation (replace SESSION_ID)
  curl -X POST http://localhost:3000/sessions/SESSION_ID/generate

  # 3. Check status (repeat until ready)
  curl http://localhost:3000/sessions/SESSION_ID

  # 4. Compare outputs
  curl http://localhost:3000/sessions/SESSION_ID/compare

  ---
  Postman Collection Structure

  Create these requests in a folder:

  | #   | Method | URL                    | Description           |
  |-----|--------|------------------------|-----------------------|
  | 1   | GET    | /health                | Check server status   |
  | 2   | GET    | /health/models         | List available models |
  | 3   | POST   | /sessions              | Create new session    |
  | 4   | POST   | /sessions/:id/generate | Start generation      |
  | 5   | GET    | /sessions/:id          | Poll status           |
  | 6   | GET    | /sessions/:id/compare  | Compare all PRDs      |
  | 7   | POST   | /sessions/:id/curate   | Merge selections      |
  | 8   | GET    | /sessions/:id/prd      | Get final PRD         |

  Set a Postman variable {{sessionId}} after step 3 to reuse across requests.

  ---
  Troubleshooting

  "No models available" → Check your .env file has valid API keys

  Generation stuck → Check terminal for errors; Gemini free tier has rate limits

  Invalid PRD errors → The model returned malformed JSON; try again