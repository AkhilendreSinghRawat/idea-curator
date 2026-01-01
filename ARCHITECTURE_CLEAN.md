# Clean Architecture (BYOK Mode)

This document explains the cleaned-up architecture after removing unnecessary code and clarifying the BYOK (Bring Your Own Keys) flow.

## What Changed

### Before (Messy)
- `ProviderRegistry` tried to do too much (load models, cache adapters, manage keys)
- Models were supposed to be loaded on server startup
- Unclear separation between model fetching and adapter creation
- Mix of global keys and session keys
- Validation checked against pre-loaded models that didn't exist

### After (Clean)
- `BYOKAdapterFactory` - Simple factory that creates adapters on-demand
- No model pre-loading - models fetched via API endpoints
- Clear separation: API endpoints for models, factory for adapters
- BYOK-only: all adapters use session-specific keys
- Validation only checks API keys, trusts model IDs

---

## Core Components

### 1. Model Fetching (API Layer)

**Location:** `src/api/models.ts`

**Two Separate Endpoints:**

#### GET /models/openrouter (Public)
- No authentication required
- Returns all OpenRouter models
- Models are fetched from OpenRouter's public API
- Users can browse models before signing up

#### POST /models/gemini (Protected)
- Requires Gemini API key in request body
- Validates key and returns Gemini models
- Key is not stored - only used for this request

**Why Separate?**
- OpenRouter: Public API, users can explore models first
- Gemini: Private API, requires authentication to view models

---

### 2. Adapter Factory (Core Logic)

**Location:** `src/providers/index.ts`

**Class:** `BYOKAdapterFactory`

**Single Responsibility:** Create LLM adapters using session-specific API keys

**How it Works:**
```typescript
// Determines provider by model ID pattern
if (modelId.includes("/")) {
  // OpenRouter: "meta-llama/llama-3.1-8b"
  return new OpenRouterAdapter(apiKeys.openRouterApiKey, ...);
} else {
  // Gemini: "gemini-2.0-flash"
  return new GeminiAdapter(apiKeys.geminiApiKey, ...);
}
```

**Key Points:**
- No caching (prevents key leakage between sessions)
- No fallback to global keys (BYOK-only)
- Simple pattern matching to determine provider
- Creates adapters on-demand when needed

---

### 3. Session Management

**Location:** `src/store/`

**Two Stores:**

#### sessionStore
- Stores session data (idea, models, outputs, status)
- In-memory with TTL-based cleanup
- Contains PRDs and review results

#### sessionKeyStore
- Stores API keys separately (security isolation)
- Keys tied to session ID
- Keys automatically deleted when session expires
- Keys never returned in API responses

**Why Separate?**
- Security: Keys isolated from session data
- Privacy: Keys can be cleaned up independently
- Auditing: Easy to track which sessions have keys

---

### 4. Session Orchestration

**Location:** `src/orchestrator/runSession.ts`

**Simplified Flow:**

```typescript
function createSessionAdapter(sessionId, modelId, isPrimary) {
  // 1. Get session-specific API keys
  const keys = sessionKeyStore.get(sessionId);

  // 2. Create adapter on-demand
  return adapterFactory.createAdapter(modelId, keys, isPrimary);
}

async function runSession(sessionId) {
  // 1. Generate PRDs (parallel)
  for (model in selectedModels) {
    adapter = createSessionAdapter(sessionId, model);
    prd = await adapter.generatePRD(idea);
  }

  // 2. Review PRDs (parallel)
  primaryAdapter = createSessionAdapter(sessionId, primaryModel, true);
  for (prd in generatedPRDs) {
    reviewedPRD = await primaryAdapter.reviewPRD(prd);
  }

  // 3. Return session (ready for curation)
}
```

**Key Changes:**
- No registry lookup - direct adapter creation
- All adapters use session keys (BYOK)
- Clear, linear flow
- No caching complexity

---

## Request Flow Diagram

```
┌─────────────────────────────────────────────────────────────┐
│  1. FETCH MODELS                                            │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  GET /models/openrouter                                     │
│  ──────────────────────────► OpenRouter API (public)       │
│  ◄────────────────────────── Returns: All OR models        │
│                                                             │
│  POST /models/gemini + API key                              │
│  ──────────────────────────► Gemini API (auth required)    │
│  ◄────────────────────────── Returns: Gemini models        │
│                                                             │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  2. CREATE SESSION                                          │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  POST /sessions                                             │
│  {                                                          │
│    idea: "...",                                             │
│    models: ["gemini-2.0-flash", "meta-llama/..."],        │
│    apiKeys: { geminiApiKey, openRouterApiKey }             │
│  }                                                          │
│  │                                                          │
│  ├──► sessionStore.create(sessionData)                     │
│  │     └── Stores: idea, models, primaryModel              │
│  │                                                          │
│  └──► sessionKeyStore.store(sessionId, apiKeys)            │
│        └── Stores: keys separately for security            │
│                                                             │
│  Returns: { sessionId, status: "idle" }                    │
│                                                             │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  3. GENERATE PRDs                                           │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  POST /sessions/:id/generate                                │
│  │                                                          │
│  └──► runSession(sessionId)                                │
│        │                                                    │
│        ├─► Get session keys                                │
│        │   sessionKeyStore.get(sessionId)                  │
│        │                                                    │
│        ├─► Create adapters (parallel)                      │
│        │   for each model:                                 │
│        │     adapter = adapterFactory.createAdapter(       │
│        │       modelId, sessionKeys                        │
│        │     )                                             │
│        │                                                    │
│        ├─► Generate PRDs (parallel)                        │
│        │   adapter.generatePRD(idea)                       │
│        │   └──► Gemini API / OpenRouter API               │
│        │         (using session keys)                      │
│        │                                                    │
│        └─► Review PRDs (parallel)                          │
│            primaryAdapter.reviewPRD(prd)                   │
│            └──► Primary model API                          │
│                 (using session keys)                       │
│                                                             │
│  Session status: idle → generating → reviewing → ready     │
│                                                             │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  4. CURATE & GET PRD                                        │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  GET /sessions/:id/compare                                  │
│  ──────────► Returns side-by-side comparison               │
│                                                             │
│  POST /sessions/:id/curate                                  │
│  { selectedFeatures, selectedFlows, ... }                  │
│  ──────────► Merges selected items into final PRD          │
│                                                             │
│  GET /sessions/:id/prd                                      │
│  ──────────► Returns markdown PRD                          │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## File Structure

```
src/
├── api/
│   ├── models.ts          # Model fetching endpoints (NEW: separate OR/Gemini)
│   ├── sessions.ts        # Session CRUD + validation (UPDATED: key-only validation)
│   └── health.ts          # Health check (SIMPLIFIED: no model info)
│
├── providers/
│   ├── index.ts           # BYOKAdapterFactory (REPLACED: ProviderRegistry)
│   ├── types.ts           # LLM adapter interfaces
│   ├── prompts.ts         # Prompt templates
│   ├── gemini/
│   │   ├── adapter.ts     # Gemini implementation
│   │   └── models.ts      # Gemini models API client
│   └── openrouter/
│       ├── adapter.ts     # OpenRouter implementation
│       └── models.ts      # OpenRouter models API client (UPDATED: no auth)
│
├── orchestrator/
│   ├── runSession.ts      # PRD generation pipeline (UPDATED: direct adapter creation)
│   └── mergePRD.ts        # Curation logic
│
├── store/
│   ├── sessionStore.ts    # Session data storage
│   └── keyStore.ts        # API keys storage (separate)
│
├── schema/
│   ├── session.schema.ts  # Session & API key schemas
│   ├── prd.schema.ts      # PRD structure
│   └── review.schema.ts   # Review output structure
│
└── index.ts               # Express app (SIMPLIFIED: no registry init)
```

---

## Security Model

### API Keys Flow

1. **User Provides Keys**
   - Sent in POST /sessions request body
   - Required for selected model providers

2. **Keys Stored Separately**
   - `sessionKeyStore` (in-memory only)
   - Tied to session ID
   - Isolated from session data

3. **Keys Used for Adapters**
   - Retrieved when creating adapters
   - Passed directly to provider APIs
   - Never cached in adapters

4. **Keys Deleted Automatically**
   - When session expires (TTL)
   - When session is manually deleted
   - On server restart (in-memory)

### Security Guarantees

✅ Keys never persisted to disk
✅ Keys never logged
✅ Keys never returned in responses
✅ Keys tied to single session
✅ Keys automatically expire
✅ No key caching (prevents leakage)
✅ HTTPS recommended for production

---

## Model ID Patterns

The system uses model ID patterns to determine providers:

### OpenRouter Models
- **Pattern:** Contains `/` (e.g., `meta-llama/llama-3.1-8b`)
- **Format:** `provider/model-name`
- **Examples:**
  - `anthropic/claude-3-opus`
  - `meta-llama/llama-3.1-70b`
  - `google/gemini-pro` (via OpenRouter)

### Gemini Models
- **Pattern:** No `/` (e.g., `gemini-2.0-flash`)
- **Format:** `model-name` or `model-family-version`
- **Examples:**
  - `gemini-2.0-flash`
  - `gemini-1.5-pro`
  - `gemini-1.0-pro-vision`

This pattern matching is used in:
- `BYOKAdapterFactory.createAdapter()` - Choose provider
- Session validation - Determine which API key is needed

---

## Why This is Better

### Before (Problems)

1. **Confusing:** Registry tried to load models but never did in BYOK mode
2. **Unnecessary:** Model caching when models come from API
3. **Insecure:** Adapter caching could leak keys between sessions
4. **Complex:** Multiple code paths for global vs session keys
5. **Misleading:** Validation checked registry that was always empty

### After (Solutions)

1. **Clear:** Separate model fetching (API) from adapter creation (factory)
2. **Simple:** No caching, create adapters on-demand
3. **Secure:** No adapter caching, keys never leak
4. **BYOK-only:** Single code path, session keys only
5. **Honest:** Validation checks keys, trusts model IDs from our API

---

## Testing the Clean Architecture

```bash
# 1. Health check (no models info anymore)
curl http://localhost:3000/health

# 2. Fetch models separately
curl http://localhost:3000/models/openrouter
curl -X POST http://localhost:3000/models/gemini \
  -d '{"geminiApiKey": "..."}'

# 3. Create session (validates keys only)
curl -X POST http://localhost:3000/sessions \
  -d '{
    "idea": "test",
    "models": ["gemini-2.0-flash"],
    "primaryModel": "gemini-2.0-flash",
    "apiKeys": {"geminiApiKey": "..."}
  }'

# 4. Generate (creates adapters on-demand)
curl -X POST http://localhost:3000/sessions/sess_xxx/generate

# Adapters are created using:
# - Session keys from sessionKeyStore
# - Model IDs from session
# - BYOKAdapterFactory
```

---

## Summary

**The clean architecture is:**
- **Simpler:** Less code, clearer responsibility
- **Safer:** Better key isolation and handling
- **Honest:** Code matches actual behavior (BYOK-only)
- **Maintainable:** Easy to understand and modify
- **Performant:** No unnecessary caching or loading

**Key Principle:** In BYOK mode, users fetch models via API and provide their own keys. The backend is just an orchestrator that creates adapters on-demand and manages the generation pipeline.

---

**Version:** 1.0.0 (BYOK Mode)
**Last Updated:** 2025-12-19
