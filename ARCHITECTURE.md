# Idea Curator - Architecture & Implementation Guide

## Project Vision

**Idea Curator** is a Multi-Model PRD (Product Requirements Document) Generation System that converts vague product ideas into structured, reviewable PRDs using multiple LLM perspectives with human-in-the-loop control.

### Core Value Proposition

> "Turn vague product ideas into structured PRDs by generating multiple interpretations, self-reviewing model outputs, and letting the user curate the final product flow."

---

## Design Principles

1. **AI is a collaborator, not authority** - All AI output is structured and validated
2. **User always has final control** - Human-in-the-loop curation
3. **Single-review pass** - No infinite loops, no hallucination amplification
4. **Provider-agnostic** - Easy to swap or add new LLM providers
5. **API-first** - Core logic lives in orchestration, UI is optional

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Client (Future)                         │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                      REST API (Express)                         │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐           │
│  │ /sessions│ │ /generate│ │ /compare │ │ /curate  │           │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘           │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Orchestration Engine                         │
│  ┌────────────────┐  ┌────────────────┐  ┌────────────────┐    │
│  │  runSession    │  │  reviewOutputs │  │   mergePRD     │    │
│  │ (parallel gen) │  │ (primary only) │  │ (deterministic)│    │
│  └────────────────┘  └────────────────┘  └────────────────┘    │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                     Model Adapter Layer                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   Gemini     │  │    LLaMA     │  │   Mistral    │          │
│  │  (Primary)   │  │ (Alternative)│  │ (Alternative)│          │
│  │  + Review    │  │              │  │              │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                      LLM Providers                              │
│         Google Gemini API    │    OpenRouter API                │
└─────────────────────────────────────────────────────────────────┘
```

---

## End-to-End Flow

### Phase 1: Session Creation

```
User Input                          System
    │                                  │
    │  POST /sessions                  │
    │  {                               │
    │    idea: "vague idea...",        │
    │    mode: "structured",      ───► │ Validate input
    │    models: ["gemini", "llama"]   │ Create session
    │  }                               │ Initialize outputs
    │                                  │
    │ ◄─────────────────────────────── │ Return sessionId
```

### Phase 2: Parallel Generation

```
                    ┌─────────────────────────────────────┐
                    │         Orchestrator                │
                    │                                     │
                    │  POST /sessions/:id/generate        │
                    └─────────────────────────────────────┘
                                    │
                    ┌───────────────┼───────────────┐
                    ▼               ▼               ▼
            ┌───────────┐   ┌───────────┐   ┌───────────┐
            │  Gemini   │   │   LLaMA   │   │  Mistral  │
            │           │   │           │   │           │
            │ Generate  │   │ Generate  │   │ Generate  │
            │   PRD     │   │   PRD     │   │   PRD     │
            └───────────┘   └───────────┘   └───────────┘
                    │               │               │
                    └───────────────┼───────────────┘
                                    ▼
                    ┌─────────────────────────────────────┐
                    │     All PRDs Generated (Parallel)   │
                    └─────────────────────────────────────┘
```

### Phase 3: Review Layer (Primary Model Only)

```
┌─────────────────────────────────────────────────────────────────┐
│                    Review Pipeline                              │
│                                                                 │
│   ┌──────────┐      ┌──────────┐      ┌──────────┐             │
│   │ Gemini   │      │  LLaMA   │      │ Mistral  │             │
│   │   PRD    │      │   PRD    │      │   PRD    │             │
│   └────┬─────┘      └────┬─────┘      └────┬─────┘             │
│        │                 │                 │                    │
│        └─────────────────┼─────────────────┘                    │
│                          ▼                                      │
│              ┌─────────────────────┐                           │
│              │   Gemini Reviewer   │                           │
│              │                     │                           │
│              │  • Validate schema  │                           │
│              │  • Remove fluff     │                           │
│              │  • Flag risks       │                           │
│              │  • Check alignment  │                           │
│              │                     │                           │
│              │  ❌ NO new features │                           │
│              │  ❌ NO new flows    │                           │
│              │  ❌ NO new diagrams │                           │
│              └─────────────────────┘                           │
│                          │                                      │
│        ┌─────────────────┼─────────────────┐                    │
│        ▼                 ▼                 ▼                    │
│   ┌──────────┐      ┌──────────┐      ┌──────────┐             │
│   │ Reviewed │      │ Reviewed │      │ Reviewed │             │
│   │ Gemini   │      │  LLaMA   │      │ Mistral  │             │
│   └──────────┘      └──────────┘      └──────────┘             │
└─────────────────────────────────────────────────────────────────┘
```

### Phase 4: User Curation

```
┌─────────────────────────────────────────────────────────────────┐
│                   Comparison View                               │
│                                                                 │
│  GET /sessions/:id/compare                                      │
│                                                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │
│  │   Gemini    │  │    LLaMA    │  │   Mistral   │             │
│  ├─────────────┤  ├─────────────┤  ├─────────────┤             │
│  │ Feature A ✓ │  │ Feature A   │  │ Feature A   │             │
│  │ Feature B   │  │ Feature B ✓ │  │ Feature B   │             │
│  │ Feature C   │  │ Feature C   │  │ Feature C ✓ │             │
│  ├─────────────┤  ├─────────────┤  ├─────────────┤             │
│  │ Flow 1    ✓ │  │ Flow 1      │  │ Flow 1      │             │
│  │ Flow 2      │  │ Flow 2    ✓ │  │ Flow 2      │             │
│  ├─────────────┤  ├─────────────┤  ├─────────────┤             │
│  │ Diagram 1 ✓ │  │             │  │ Diagram 2 ✓ │             │
│  └─────────────┘  └─────────────┘  └─────────────┘             │
│                                                                 │
│  User selects best parts from each model                        │
└─────────────────────────────────────────────────────────────────┘
```

### Phase 5: Deterministic Merge

```
POST /sessions/:id/curate
{
  "primaryModel": "gemini-2.0-flash",
  "selectedFeatures": [
    { "id": "uuid-1", "fromModel": "gemini-2.0-flash" },
    { "id": "uuid-2", "fromModel": "llama-3-instruct" }
  ],
  "selectedFlows": [...],
  "selectedDiagrams": [...]
}

                    │
                    ▼
        ┌─────────────────────┐
        │   Merge Engine      │
        │   (No AI involved)  │
        │                     │
        │ • Collect sections  │
        │ • Deduplicate       │
        │ • Assign new IDs    │
        │ • Build final PRD   │
        └─────────────────────┘
                    │
                    ▼
        ┌─────────────────────┐
        │    Final PRD        │
        │   (JSON + Markdown) │
        └─────────────────────┘
```

---

## Model Responsibilities

| Model | Role | Can Generate | Can Review |
|-------|------|--------------|------------|
| **Gemini 2.0 Flash** | Primary | ✅ | ✅ |
| **LLaMA 3 Instruct** | Alternative | ✅ | ❌ |
| **Mistral Instruct** | Alternative | ✅ | ❌ |

### Why Primary + Alternatives?

1. **Consistent review quality** - One authoritative evaluator
2. **Apples-to-apples comparison** - Same checklist for all PRDs
3. **Simpler architecture** - No N×N review paths
4. **Avoids hallucination amplification** - Reviewer has no "ego" in generation

---

## Ideation Modes

### Structured Mode
- Low randomness, strict scope
- Conservative features, strong alignment
- Focus on "must-have" priority
- Best for: MVP planning, internal tools, enterprise

### Exploration Mode
- Higher variability, more feature diversity
- Multiple interpretations allowed
- Includes "future" priority features
- Best for: Brainstorming, startups, early ideation

---

## PRD Schema (Non-Negotiable Contract)

```typescript
interface PRD {
  meta: {
    model: string;
    mode: "structured" | "exploration";
    generatedAt: string; // ISO 8601
  };
  problem: string;           // Min 20 chars
  targetUsers: string[];     // Min 1 item
  goals: string[];           // Min 1 item
  nonGoals: string[];
  features: Feature[];       // Min 1 item
  userFlows: UserFlow[];     // Min 1 item
  diagrams: Diagram[];       // Mermaid format
  assumptions: string[];
  risks: string[];
}

interface Feature {
  id: string;                // UUID v4
  name: string;
  description: string;
  priority: "must-have" | "nice-to-have" | "future";
}

interface Diagram {
  id: string;
  type: "user-flow" | "system-context" | "sequence";
  title: string;
  mermaid: string;           // Must start with flowchart/graph/sequenceDiagram
}
```

---

## Review Layer Rules

### Reviewer CAN:
- ✅ Remove items (with documented reason)
- ✅ Reword for clarity
- ✅ Downgrade priority
- ✅ Flag risks/assumptions

### Reviewer CANNOT:
- ❌ Add new features
- ❌ Add new user flows
- ❌ Add new diagrams
- ❌ Expand scope

### Integrity Check (Code-Enforced)
```typescript
function validateReviewIntegrity(original: PRD, reviewed: PRD): void {
  const originalIds = new Set(original.features.map(f => f.id));
  for (const feature of reviewed.features) {
    if (!originalIds.has(feature.id)) {
      throw new Error("Reviewer violation: Added new feature");
    }
  }
  // Same for flows and diagrams
}
```

---

## Session Lifecycle

```
created ──► generating ──► reviewing ──► ready ──► curating ──► completed
    │            │              │           │           │
    └────────────┴──────────────┴───────────┴───────────┴──────► failed
```

| Status | Description |
|--------|-------------|
| `created` | Session initialized, awaiting generation |
| `generating` | Models are generating PRDs in parallel |
| `reviewing` | Primary model is reviewing all outputs |
| `ready` | PRDs ready for user comparison/curation |
| `curating` | User is selecting sections |
| `completed` | Final PRD assembled |
| `failed` | Unrecoverable error occurred |

---

## API Reference

### Create Session
```bash
POST /sessions
{
  "idea": "A tool that helps developers track coding habits",
  "mode": "structured",
  "models": ["gemini-2.0-flash", "llama-3-instruct"],
  "context": {
    "targetPlatform": "web",
    "targetAudience": "developers",
    "constraints": "Must work offline"
  }
}
```

### Start Generation
```bash
POST /sessions/:id/generate
# Returns immediately, runs async
```

### Poll Status
```bash
GET /sessions/:id
# Returns full session with status and outputs
```

### Compare PRDs
```bash
GET /sessions/:id/compare
# Returns all reviewed PRDs side-by-side
```

### Curate Final PRD
```bash
POST /sessions/:id/curate
{
  "primaryModel": "gemini-2.0-flash",
  "selectedFeatures": [
    { "id": "feat-uuid-1", "fromModel": "gemini-2.0-flash" },
    { "id": "feat-uuid-2", "fromModel": "llama-3-instruct" }
  ],
  "selectedFlows": [...],
  "selectedDiagrams": [...]
}
```

### Get Final PRD
```bash
GET /sessions/:id/prd              # JSON
GET /sessions/:id/prd?format=markdown  # Markdown with Mermaid
```

---

## Fallback Strategy

| Failure | Behavior |
|---------|----------|
| Alternative model fails | Skip, don't block session |
| Review fails | Use original PRD + warning |
| Primary model fails | Fail session (explicit error) |
| All models fail | Fail session |

---

## Future Enhancements (Not V1)

- [ ] Streaming responses
- [ ] WebSocket status updates
- [ ] Persistent storage (Redis/PostgreSQL)
- [ ] Authentication & teams
- [ ] Model fine-tuning
- [ ] CLI tool
- [ ] VS Code extension
- [ ] State diagrams & ER diagrams support

---

## Why This Architecture Matters

This is not "yet another AI chat app". This system demonstrates:

1. **AI orchestration** - Not just prompt hacking
2. **Human-in-the-loop** - User maintains control
3. **Deterministic merging** - No AI in final assembly
4. **Separation of concerns** - Clear module boundaries
5. **Fail-safe design** - Graceful degradation
6. **Provider abstraction** - Easy to swap models

> "We use a primary LLM to generate a stable PRD, and optional alternative models to provide different perspectives."

This is production-grade thinking for an open-source internal dev tool.
