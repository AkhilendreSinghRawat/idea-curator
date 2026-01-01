# UI Changes Required for BYOK Mode

This document outlines the changes needed in the `idea-curator-ui` repository to support the new BYOK (Bring Your Own Keys) workflow.

## Overview

The backend has a hybrid approach for model fetching:
1. **OpenRouter models** - Public API, no key needed to view models
2. **Gemini models** - Requires API key to view models

However, **API keys are required for both providers** when creating sessions and generating PRDs.

## Required Changes

### 1. Update Model Fetching Strategy

**New Model Fetching Approach:**

The UI should fetch models separately for each provider:

1. **OpenRouter Models (Initial Load)**
   - Fetch immediately on app load using `GET /models/openrouter`
   - No API key required
   - Display these models to users right away
   - Show a note: "OpenRouter API key required for generation"

2. **Gemini Models (On-Demand)**
   - Show a button/section "Add Gemini API Key to see Gemini models"
   - When user clicks and provides their Gemini API key:
     - Call `POST /models/gemini` with the API key
     - Display Gemini models alongside OpenRouter models
   - Keep models grouped by provider for clarity

### 2. Update App Flow

**Old Flow:**
1. User enters API keys
2. Fetch models with API keys
3. User enters idea
4. User selects models
5. Session created with API keys
6. Generation starts

**New Flow:**
1. **App loads → Automatically fetch OpenRouter models** (no user action needed)
2. **Display OpenRouter models** with note "API key required for generation"
3. **[Optional] User adds Gemini API key → Fetch and display Gemini models**
4. User enters idea
5. User selects models from available list
6. **If OpenRouter model selected → Prompt for OpenRouter API key** (if not provided)
7. Session created with required API keys
8. Generation starts

### 3. Update Model Fetching API Calls

**Two Separate Endpoints:**

#### A. Fetch OpenRouter Models (Public)

```typescript
// GET /models/openrouter - No authentication required

interface OpenRouterModelsResponse {
  provider: "openrouter";
  models: Model[];
  count: number;
  note: string; // Reminder that API key is needed for generation
}

interface Model {
  id: string;
  displayName: string;
  description: string;
  provider: "gemini" | "openrouter";
  inputTokenLimit: number;
  outputTokenLimit: number;
}

// Usage - Call on app load
const fetchOpenRouterModels = async () => {
  const response = await fetch('http://localhost:3000/models/openrouter', {
    method: 'GET',
  });
  return response.json();
};
```

#### B. Fetch Gemini Models (Requires API Key)

```typescript
// POST /models/gemini - Requires Gemini API key

interface GeminiModelsRequest {
  geminiApiKey: string;
}

interface GeminiModelsResponse {
  provider: "gemini";
  models: Model[];
  count: number;
}

// Usage - Call when user provides Gemini API key
const fetchGeminiModels = async (apiKey: string) => {
  const response = await fetch('http://localhost:3000/models/gemini', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ geminiApiKey: apiKey })
  });

  if (!response.ok) {
    throw new Error('Invalid Gemini API key or failed to fetch models');
  }

  return response.json();
};
```

### 4. Update Session Creation API Call

The session creation endpoint already supports API keys, but you need to include them in the request.

**Updated: `POST /sessions`**

```typescript
// Request (updated)
interface CreateSessionRequest {
  idea: string;
  mode: "exploratory" | "goal-oriented";
  models: string[]; // Model IDs from /models response
  primaryModel: string; // Must be one of the selected models
  context?: {
    targetPlatform?: "web" | "mobile" | "desktop" | "internal-tool";
    targetAudience?: string;
    constraints?: string;
  };
  // NEW: Required API keys
  apiKeys: {
    geminiApiKey?: string;
    openRouterApiKey?: string;
  };
}

// Usage
const createSession = async (sessionData: CreateSessionRequest) => {
  const response = await fetch('http://localhost:3000/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(sessionData)
  });
  return response.json();
};
```

### 5. State Management

You'll need to manage API keys and models separately based on the new flow.

**Security Considerations:**
- Store keys in memory only (state management)
- Consider storing in sessionStorage if you want them to persist across page refreshes
- DO NOT store in localStorage (persists after browser close)
- Clear keys when user logs out or closes the app

**Example State Structure:**
```typescript
interface AppState {
  // Models are now fetched separately
  openRouterModels: Model[]; // Fetched immediately on load
  geminiModels: Model[] | null; // Null until user provides API key

  // API keys stored separately
  apiKeys: {
    geminiApiKey?: string; // Stored after fetching Gemini models
    openRouterApiKey?: string; // Collected when user selects OpenRouter model
  };

  // UI state
  isLoadingOpenRouterModels: boolean;
  isLoadingGeminiModels: boolean;
  geminiApiKeyError: string | null;

  currentSession: Session | null;
  // ... other state
}

// Example actions
const actions = {
  // Called on app load
  async loadOpenRouterModels() {
    // Fetch from GET /models/openrouter
  },

  // Called when user provides Gemini API key
  async fetchGeminiModels(apiKey: string) {
    // Fetch from POST /models/gemini
    // Store apiKey in state on success
  },

  // Called when user selects OpenRouter model
  setOpenRouterApiKey(apiKey: string) {
    // Store for session creation
  },
};
```

### 6. UI/UX Recommendations

#### Initial Screen (On App Load)
- Immediately fetch and display OpenRouter models
- Show a loading state while fetching: "Loading available models..."
- Display models grouped by provider
- Show a prominent section: "Want to see Gemini models? Add your API key"
  - Input field for Gemini API key
  - Button: "Fetch Gemini Models"
  - Link to get API key: https://aistudio.google.com/app/apikey

#### Model Display
- **Group models by provider** with clear headers:
  ```
  OpenRouter Models (API key required for generation)
  - Model 1
  - Model 2

  Gemini Models (Available after adding API key)
  - [Show "Add API key" button if not fetched]
  - [Show models if API key was provided]
  ```
- Show model metadata (token limits, description)
- Add visual indicator (badge/icon) showing which provider each model belongs to

#### API Key Management
- **OpenRouter API Key:**
  - Not required to VIEW models
  - Required to USE models for generation
  - Show input field when user selects an OpenRouter model
  - Display note: "Enter your OpenRouter API key to generate PRDs with this model"
  - Link: https://openrouter.ai/keys

- **Gemini API Key:**
  - Required to VIEW and USE models
  - Show input field with "Fetch Gemini Models" button
  - After successful fetch, store key for session creation
  - Display note: "Your Gemini API key is stored only in your browser session"

#### Error Handling
- Handle invalid Gemini API keys gracefully (401 response)
- Show specific error: "Invalid Gemini API key. Please check and try again."
- Handle network errors for OpenRouter models fetch
- Allow users to re-enter Gemini key if validation fails

#### Session Creation
- Collect OpenRouter API key only if user selected OpenRouter models
- Use stored Gemini API key if user selected Gemini models
- Validate that required API keys are provided before session creation
- Show clear error if user tries to create session without required keys
- Don't display API keys in any UI after entry

### 7. Example Component Structure

```
src/
  components/
    ModelSelection/
      ModelSelector.tsx         # Main model selection component
      ModelProviderSection.tsx  # Groups models by provider
      ModelCard.tsx            # Individual model display
      GeminiKeyInput.tsx       # Input for Gemini API key + fetch button
      OpenRouterKeyInput.tsx   # Input shown when OpenRouter model selected

  hooks/
    useOpenRouterModels.ts    # Hook for fetching OpenRouter models (on load)
    useGeminiModels.ts        # Hook for fetching Gemini models (on demand)
    useApiKeys.ts             # Hook for managing API keys

  contexts/
    ModelsContext.tsx         # Context for models state
    ApiKeysContext.tsx        # Context for API keys

  services/
    api.ts                    # Updated API client with separate endpoints
```

### 8. Example UI Flow

**Step 1: App Loads**
```
┌─────────────────────────────────────┐
│  Idea Curator                       │
├─────────────────────────────────────┤
│  Loading models...                  │
│  ⏳                                  │
└─────────────────────────────────────┘
```

**Step 2: OpenRouter Models Loaded**
```
┌─────────────────────────────────────┐
│  Select Models                      │
├─────────────────────────────────────┤
│  📦 OpenRouter Models               │
│  ⚠️  API key required for generation │
│  ☐ GPT-4 Turbo                     │
│  ☐ Claude 3 Opus                   │
│  ☐ Llama 3.1 70B                   │
│                                     │
│  🔑 Gemini Models                   │
│  [Add Gemini API Key] 🔍           │
└─────────────────────────────────────┘
```

**Step 3: User Adds Gemini API Key**
```
┌─────────────────────────────────────┐
│  📦 OpenRouter Models               │
│  ⚠️  API key required for generation │
│  ☐ GPT-4 Turbo                     │
│  ☐ Claude 3 Opus                   │
│                                     │
│  🔑 Gemini Models                   │
│  ✅ API key added                   │
│  ☐ Gemini 2.0 Flash                │
│  ☐ Gemini 1.5 Pro                  │
└─────────────────────────────────────┘
```

**Step 4: User Selects OpenRouter Model**
```
┌─────────────────────────────────────┐
│  Selected: GPT-4 Turbo (OpenRouter) │
│                                     │
│  ⚠️  OpenRouter API Key Required    │
│  [Enter API Key]                   │
│  Get key: openrouter.ai/keys       │
│                                     │
│  [Continue] ➡️                      │
└─────────────────────────────────────┘
```

### 9. Testing Checklist

#### Model Fetching
- [ ] OpenRouter models load automatically on app start
- [ ] Loading state shows while fetching OpenRouter models
- [ ] Error handling works if OpenRouter API is down
- [ ] Gemini API key input is visible and functional
- [ ] Gemini models fetch successfully with valid key
- [ ] Error messages display for invalid Gemini API keys
- [ ] Models are grouped by provider correctly

#### API Key Management
- [ ] OpenRouter API key is NOT required to view models
- [ ] OpenRouter API key IS required to use models (session creation)
- [ ] Gemini API key IS required to view and use models
- [ ] API keys are not displayed in UI after entry
- [ ] Keys are cleared when appropriate
- [ ] Keys persist in sessionStorage (optional)

#### Session Creation
- [ ] Session creation works with OpenRouter models + OpenRouter API key
- [ ] Session creation works with Gemini models + Gemini API key
- [ ] Session creation works with mixed models + both API keys
- [ ] Validation prevents session creation without required keys
- [ ] Error messages are clear when keys are missing

#### Full Workflow
- [ ] Can view OpenRouter models without any API key
- [ ] Can add Gemini API key and see Gemini models
- [ ] Can select models from either provider
- [ ] Can enter idea and configure session
- [ ] Can generate PRD with correct API keys
- [ ] Full workflow works end-to-end

## Migration Notes

If you have existing users or saved states, make sure to:
1. Clear any cached model lists (they're now dynamic)
2. Prompt users to enter their API keys on first load
3. Update any documentation or help text

## Security Best Practices

1. **Never log API keys** - Don't console.log or debug with keys
2. **Use HTTPS** - Always use HTTPS in production
3. **Clear keys on logout** - Clear from state/storage when done
4. **No persistence** - Don't store in localStorage or cookies
5. **Input sanitization** - Sanitize key inputs to prevent XSS

## Questions?

If you have questions about the backend implementation, refer to:
- `src/api/models.ts` - Model fetching endpoint
- `src/api/sessions.ts` - Session creation (lines 23-74)
- `src/schema/session.schema.ts` - API key schema (lines 59-72)
- `src/store/keyStore.ts` - Key storage implementation
