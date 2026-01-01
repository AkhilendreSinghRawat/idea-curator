# Idea Curator API - Complete User Flow (BYOK Mode)

This document provides a step-by-step guide on how to use the Idea Curator API in BYOK (Bring Your Own Keys) mode.

## Overview

In BYOK mode, users provide their own API keys for Gemini and/or OpenRouter. The system:
- Shows OpenRouter models publicly (no key needed to view)
- Requires Gemini API key to view Gemini models
- Requires appropriate API keys when creating sessions and generating PRDs

---

## Step-by-Step API Flow

### Step 1: Fetch OpenRouter Models (Public)

**Endpoint:** `GET /models/openrouter`

**Description:** Fetch available OpenRouter models. This is a public endpoint and does not require an API key.

**Request:**
```bash
curl -X GET http://localhost:3000/models/openrouter
```

**Response:**
```json
{
  "provider": "openrouter",
  "models": [
    {
      "id": "meta-llama/llama-3.1-8b-instruct",
      "displayName": "Llama 3.1 8B Instruct",
      "description": "Meta's Llama 3.1 8B instruction-tuned model",
      "provider": "openrouter",
      "inputTokenLimit": 131072,
      "outputTokenLimit": 8192
    },
    {
      "id": "anthropic/claude-3-opus",
      "displayName": "Claude 3 Opus",
      "description": "Anthropic's most capable model",
      "provider": "openrouter",
      "inputTokenLimit": 200000,
      "outputTokenLimit": 4096
    }
    // ... more models
  ],
  "count": 50,
  "note": "OpenRouter API key is required to use these models for generation. Get your key at: https://openrouter.ai/keys"
}
```

**Notes:**
- OpenRouter models have IDs with format `provider/model-name` (contains `/`)
- You can view all models without an API key
- You'll need an API key later to actually use these models for generation

---

### Step 2: (Optional) Fetch Gemini Models

**Endpoint:** `POST /models/gemini`

**Description:** Fetch available Gemini models. Requires a Gemini API key.

**Request:**
```bash
curl -X POST http://localhost:3000/models/gemini \
  -H "Content-Type: application/json" \
  -d '{
    "geminiApiKey": "YOUR_GEMINI_API_KEY"
  }'
```

**Response:**
```json
{
  "provider": "gemini",
  "models": [
    {
      "id": "gemini-2.0-flash",
      "displayName": "Gemini 2.0 Flash",
      "description": "Fast and efficient Gemini model",
      "provider": "gemini",
      "inputTokenLimit": 1000000,
      "outputTokenLimit": 8192
    },
    {
      "id": "gemini-1.5-pro",
      "displayName": "Gemini 1.5 Pro",
      "description": "Advanced Gemini model with long context",
      "provider": "gemini",
      "inputTokenLimit": 2000000,
      "outputTokenLimit": 8192
    }
    // ... more models
  ],
  "count": 5
}
```

**Error Response (Invalid API Key):**
```json
{
  "error": "Failed to fetch Gemini models",
  "message": "API key not valid. Please pass a valid API key.",
  "hint": "Check your Gemini API key and try again. Get your key at: https://aistudio.google.com/app/apikey"
}
```

**Notes:**
- Gemini models have simple IDs without `/` (e.g., `gemini-2.0-flash`)
- You must provide a valid Gemini API key to see models
- This key will also be used for generation

---

### Step 3: Create a Session

**Endpoint:** `POST /sessions`

**Description:** Create a new PRD generation session with selected models and API keys.

**Request:**
```bash
curl -X POST http://localhost:3000/sessions \
  -H "Content-Type: application/json" \
  -d '{
    "idea": "A mobile app for tracking daily water intake with gamification",
    "mode": "exploratory",
    "models": [
      "gemini-2.0-flash",
      "meta-llama/llama-3.1-8b-instruct",
      "anthropic/claude-3-opus"
    ],
    "primaryModel": "gemini-2.0-flash",
    "context": {
      "targetPlatform": "mobile",
      "targetAudience": "Health-conscious individuals aged 18-45",
      "constraints": "Must work offline, minimal battery usage"
    },
    "apiKeys": {
      "geminiApiKey": "YOUR_GEMINI_API_KEY",
      "openRouterApiKey": "YOUR_OPENROUTER_API_KEY"
    }
  }'
```

**Request Fields:**
- `idea` (required): Your product idea description
- `mode` (required): Either `"exploratory"` (creative exploration) or `"goal-oriented"` (focused on specific goals)
- `models` (required): Array of model IDs to use (from Steps 1 & 2)
- `primaryModel` (required): Model ID to use as the primary reviewer (must be in `models` array)
- `context` (optional): Additional context for better PRD generation
  - `targetPlatform`: "web", "mobile", "desktop", or "internal-tool"
  - `targetAudience`: Description of target users
  - `constraints`: Any technical or business constraints
- `apiKeys` (required): API keys for the selected models
  - `geminiApiKey`: Required if any Gemini model is selected
  - `openRouterApiKey`: Required if any OpenRouter model is selected

**Response:**
```json
{
  "sessionId": "sess_abc123",
  "status": "idle",
  "message": "Session created. Call POST /sessions/sess_abc123/generate to start."
}
```

**Error Responses:**

Missing API Keys:
```json
{
  "error": "Missing required API keys",
  "message": "You selected models but didn't provide the necessary API keys",
  "missingKeys": [
    "OpenRouter API key (get it at: https://openrouter.ai/keys)",
    "Gemini API key (get it at: https://aistudio.google.com/app/apikey)"
  ]
}
```

**Notes:**
- API keys are stored in memory only for this session
- Keys are never logged or returned in responses
- Keys are automatically deleted when session expires (default: 30 minutes)

---

### Step 4: Start PRD Generation

**Endpoint:** `POST /sessions/:id/generate`

**Description:** Start the PRD generation and review process.

**Request:**
```bash
curl -X POST http://localhost:3000/sessions/sess_abc123/generate
```

**Response:**
```json
{
  "message": "Generation started",
  "status": "generating"
}
```

**What Happens:**
1. All selected models generate PRDs in parallel using your idea
2. The primary model reviews all generated PRDs for quality and consistency
3. Session status progresses through: `idle` → `generating` → `reviewing` → `ready`

---

### Step 5: Poll Session Status

**Endpoint:** `GET /sessions/:id`

**Description:** Check the status of your session and see progress.

**Request:**
```bash
curl -X GET http://localhost:3000/sessions/sess_abc123
```

**Response (Generating):**
```json
{
  "id": "sess_abc123",
  "status": "generating",
  "input": {
    "idea": "A mobile app for tracking daily water intake...",
    "mode": "exploratory",
    "models": ["gemini-2.0-flash", "meta-llama/llama-3.1-8b-instruct"],
    "primaryModel": "gemini-2.0-flash"
  },
  "outputs": [
    {
      "modelId": "gemini-2.0-flash",
      "status": "generating",
      "prd": null
    },
    {
      "modelId": "meta-llama/llama-3.1-8b-instruct",
      "status": "generated",
      "prd": { /* PRD object */ },
      "generatedAt": "2025-12-19T10:30:00Z"
    }
  ],
  "createdAt": "2025-12-19T10:29:00Z"
}
```

**Response (Ready for Curation):**
```json
{
  "id": "sess_abc123",
  "status": "ready",
  "input": { /* ... */ },
  "outputs": [
    {
      "modelId": "gemini-2.0-flash",
      "status": "reviewed",
      "prd": { /* Original PRD */ },
      "reviewedPRD": { /* Reviewed and improved PRD */ },
      "reviewOutput": {
        "overallScore": 8.5,
        "strengths": ["Clear user flows", "Comprehensive features"],
        "improvements": ["Add more technical details"],
        "recommendations": ["Consider offline sync strategy"]
      },
      "generatedAt": "2025-12-19T10:30:00Z",
      "reviewedAt": "2025-12-19T10:31:00Z"
    },
    {
      "modelId": "meta-llama/llama-3.1-8b-instruct",
      "status": "reviewed",
      "prd": { /* Original PRD */ },
      "reviewedPRD": { /* Reviewed and improved PRD */ },
      "reviewOutput": { /* Review results */ },
      "generatedAt": "2025-12-19T10:30:00Z",
      "reviewedAt": "2025-12-19T10:31:00Z"
    }
  ],
  "createdAt": "2025-12-19T10:29:00Z"
}
```

**Status Values:**
- `idle`: Session created, waiting for generation to start
- `generating`: Models are creating PRDs
- `reviewing`: Primary model is reviewing all PRDs
- `ready`: Ready for curation - you can now compare and curate
- `curated`: Final PRD has been created
- `failed`: Generation failed (check error messages in outputs)

**Notes:**
- Poll this endpoint every 2-5 seconds until status is `ready`
- Each output includes the original `prd` and the `reviewedPRD` (improved version)

---

### Step 6: Compare PRDs (Optional)

**Endpoint:** `GET /sessions/:id/compare`

**Description:** Get a side-by-side comparison of all generated PRDs to help you choose which features to include.

**Request:**
```bash
curl -X GET http://localhost:3000/sessions/sess_abc123/compare
```

**Response:**
```json
{
  "sessionId": "sess_abc123",
  "models": [
    {
      "modelId": "gemini-2.0-flash",
      "displayName": "gemini-2.0-flash",
      "reviewScore": 8.5
    },
    {
      "modelId": "meta-llama/llama-3.1-8b-instruct",
      "displayName": "meta-llama/llama-3.1-8b-instruct",
      "reviewScore": 7.8
    }
  ],
  "comparison": {
    "productName": {
      "gemini-2.0-flash": "HydroTrack",
      "meta-llama/llama-3.1-8b-instruct": "WaterWise"
    },
    "features": [
      {
        "id": "water-logging",
        "sources": {
          "gemini-2.0-flash": {
            "name": "Quick Water Log",
            "description": "Tap to log water intake with preset amounts"
          },
          "meta-llama/llama-3.1-8b-instruct": {
            "name": "Smart Logging",
            "description": "Voice-activated water intake logging"
          }
        }
      }
      // ... more feature comparisons
    ],
    "userFlows": [ /* ... */ ],
    "diagrams": [ /* ... */ ]
  }
}
```

**Notes:**
- Use this to see how different models interpreted your idea
- Helps you decide which features to include in the final PRD
- Review scores show how well each PRD meets quality standards

---

### Step 7: Curate Final PRD

**Endpoint:** `POST /sessions/:id/curate`

**Description:** Create your final PRD by selecting which features, user flows, and diagrams to include from the reviewed PRDs.

**Request:**
```bash
curl -X POST http://localhost:3000/sessions/sess_abc123/curate \
  -H "Content-Type: application/json" \
  -d '{
    "productName": "HydroTrack",
    "tagline": "Stay hydrated, stay healthy",
    "selectedFeatures": [
      "water-logging-gemini",
      "gamification-llama",
      "offline-sync-gemini"
    ],
    "selectedUserFlows": [
      "onboarding-gemini",
      "daily-tracking-llama"
    ],
    "selectedDiagrams": [
      "architecture-gemini",
      "user-flow-llama"
    ]
  }'
```

**Request Fields:**
- `productName` (required): Your chosen product name
- `tagline` (optional): Product tagline
- `selectedFeatures` (required): Array of feature IDs to include (format: `featureId-modelId`)
- `selectedUserFlows` (required): Array of user flow IDs to include
- `selectedDiagrams` (required): Array of diagram IDs to include

**Response:**
```json
{
  "message": "PRD curated successfully",
  "sessionId": "sess_abc123",
  "status": "curated"
}
```

**Notes:**
- You can mix and match features from different models
- Feature IDs are in format: `original-id-modelId` (e.g., `water-logging-gemini`)
- After curation, the session status becomes `curated`

---

### Step 8: Get Final PRD

**Endpoint:** `GET /sessions/:id/prd`

**Description:** Retrieve your final curated PRD in markdown format.

**Request:**
```bash
curl -X GET http://localhost:3000/sessions/sess_abc123/prd
```

**Response:**
```markdown
# PRD: HydroTrack

**Tagline:** Stay hydrated, stay healthy

---

## Product Overview

A mobile app for tracking daily water intake with gamification elements...

## Features

### 1. Quick Water Log
**Priority:** High
**Description:** Tap to log water intake with preset amounts...

**User Stories:**
- As a user, I want to quickly log my water intake...

**Acceptance Criteria:**
- User can select from preset amounts (250ml, 500ml, 1L)
- Log is saved immediately with timestamp
- Visual feedback confirms logging

### 2. Gamification System
...

## User Flows

### Onboarding Flow
1. Welcome screen with benefits
2. Set daily water goal
...

## Technical Diagrams

### System Architecture
```mermaid
graph TD
    A[Mobile App] --> B[Local Storage]
    A --> C[Background Sync]
    B --> D[Cloud Backup]
```

---

*Generated with Idea Curator using Gemini 2.0 Flash, Llama 3.1 8B*
```

**Notes:**
- PRD is in clean markdown format
- Includes all selected features, flows, and diagrams
- Ready to copy into your documentation
- Can be downloaded or shared with your team

---

## Complete Example: Full Workflow

Here's a complete example using `curl`:

```bash
# 1. Fetch OpenRouter models
curl -X GET http://localhost:3000/models/openrouter

# 2. Fetch Gemini models
curl -X POST http://localhost:3000/models/gemini \
  -H "Content-Type: application/json" \
  -d '{"geminiApiKey": "YOUR_GEMINI_KEY"}'

# 3. Create session
SESSION_ID=$(curl -X POST http://localhost:3000/sessions \
  -H "Content-Type: application/json" \
  -d '{
    "idea": "A fitness app with AI personal trainer",
    "mode": "goal-oriented",
    "models": ["gemini-2.0-flash", "anthropic/claude-3-opus"],
    "primaryModel": "gemini-2.0-flash",
    "apiKeys": {
      "geminiApiKey": "YOUR_GEMINI_KEY",
      "openRouterApiKey": "YOUR_OPENROUTER_KEY"
    }
  }' | jq -r '.sessionId')

# 4. Start generation
curl -X POST http://localhost:3000/sessions/$SESSION_ID/generate

# 5. Poll for completion (repeat until status is "ready")
curl -X GET http://localhost:3000/sessions/$SESSION_ID

# 6. Compare PRDs
curl -X GET http://localhost:3000/sessions/$SESSION_ID/compare

# 7. Curate final PRD
curl -X POST http://localhost:3000/sessions/$SESSION_ID/curate \
  -H "Content-Type: application/json" \
  -d '{
    "productName": "FitAI",
    "tagline": "Your AI-powered fitness companion",
    "selectedFeatures": ["workout-plans-gemini", "progress-tracking-claude"],
    "selectedUserFlows": ["onboarding-gemini"],
    "selectedDiagrams": ["architecture-claude"]
  }'

# 8. Get final PRD
curl -X GET http://localhost:3000/sessions/$SESSION_ID/prd > my-prd.md
```

---

## API Keys Setup

### Get Gemini API Key
1. Go to https://aistudio.google.com/app/apikey
2. Sign in with your Google account
3. Click "Create API Key"
4. Copy your key

### Get OpenRouter API Key
1. Go to https://openrouter.ai/keys
2. Sign up or sign in
3. Click "Create Key"
4. Add credits to your account (pay-as-you-go)
5. Copy your key

---

## Security Notes

- API keys are stored in memory only (never persisted to disk)
- Keys are tied to a specific session
- Keys are automatically deleted when session expires (default: 30 minutes TTL)
- Keys are never logged or returned in API responses
- Use HTTPS in production to protect keys in transit

---

## Error Handling

### Common Errors

**404 - Session Not Found**
```json
{
  "error": "Session not found or expired"
}
```
- Session may have expired (default TTL: 30 minutes)
- Create a new session

**400 - Invalid Input**
```json
{
  "error": "Invalid input",
  "details": { /* Validation errors */ }
}
```
- Check request body against schema
- Ensure required fields are provided

**401 - Invalid API Key**
```json
{
  "error": "Failed to fetch Gemini models",
  "message": "API key not valid"
}
```
- Verify your API key is correct
- Check that the key has sufficient credits (OpenRouter)

**500 - Generation Failed**
```json
{
  "error": "All model generations failed",
  "details": ["Model 1 error", "Model 2 error"]
}
```
- Check error messages in session outputs
- Verify API keys are valid and have sufficient credits
- Try with fewer models or different models

---

## Rate Limits & Costs

### OpenRouter
- Rate limits depend on the specific model
- Costs vary by model (check https://openrouter.ai/models)
- You pay directly to OpenRouter (your account, your costs)

### Gemini
- Free tier: 15 requests per minute
- Paid tier: Higher limits
- Check current pricing at https://ai.google.dev/pricing

---

## Support

For issues or questions:
- Check the error message in the response
- Review this documentation
- Verify API keys are valid and have credits
- Check session hasn't expired

---

**Version:** 1.0.0 (BYOK Mode)
**Last Updated:** 2025-12-19
