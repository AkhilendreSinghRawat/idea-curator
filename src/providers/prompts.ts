import type { IdeationMode } from "../schema/prd.schema.js";
import type { ReviewChecklist } from "../schema/review.schema.js";

/**
 * ===== PRD JSON Schema =====
 * Sent to models to ensure structured output
 */
export const PRD_JSON_SCHEMA = `{
  "meta": {
    "model": "string (your model name)",
    "mode": "structured | exploration",
    "generatedAt": "ISO 8601 datetime string"
  },
  "problem": "string (min 20 chars) - Clear problem statement",
  "targetUsers": ["string (min 3 chars)"] - At least one target user,
  "goals": ["string (min 5 chars)"] - At least one goal,
  "nonGoals": ["string (min 5 chars)"] - What this project will NOT do,
  "features": [
    {
      "id": "UUID v4",
      "name": "string (min 3 chars)",
      "description": "string (min 10 chars)",
      "priority": "must-have | nice-to-have | future"
    }
  ] - At least one feature,
  "userFlows": [
    {
      "id": "UUID v4",
      "name": "string (min 3 chars)",
      "steps": ["string (min 5 chars)"] - At least 2 steps
    }
  ] - At least one user flow,
  "diagrams": [
    {
      "id": "UUID v4",
      "type": "user-flow | system-context | sequence",
      "title": "string (min 3 chars)",
      "mermaid": "string - Must start with 'flowchart', 'graph', or 'sequenceDiagram'"
    }
  ],
  "assumptions": ["string (min 5 chars)"],
  "risks": ["string (min 5 chars)"]
}`;

/**
 * ===== Review Output JSON Schema =====
 */
export const REVIEW_OUTPUT_SCHEMA = `{
  "reviewedPRD": <same structure as PRD, with modifications>,
  "reviewNotes": ["string (min 5 chars)"] - Notes about what was changed/flagged,
  "removedItems": [
    {
      "type": "feature | flow | diagram",
      "id": "UUID of removed item",
      "reason": "string (min 5 chars) - Why it was removed"
    }
  ]
}`;

/**
 * ===== Generate PRD Prompt =====
 * Creates the prompt for PRD generation
 */
export function createGeneratePRDPrompt(
  idea: string,
  mode: IdeationMode,
  modelName: string,
  context?: {
    targetPlatform?: string;
    targetAudience?: string;
    constraints?: string;
  }
): string {
  const modeInstructions =
    mode === "structured"
      ? `You are in STRUCTURED mode. Generate a clear, safe, execution-ready PRD.
- Keep scope tight and realistic
- Focus on MVP features
- Be conservative with assumptions
- Prioritize "must-have" features`
      : `You are in EXPLORATION mode. Generate creative, diverse ideas.
- Explore bold feature ideas
- Consider multiple user segments
- Include some "future" priority features
- Be more exploratory with flows`;

  let contextSection = "";
  if (context) {
    const parts: string[] = [];
    if (context.targetPlatform) parts.push(`Target Platform: ${context.targetPlatform}`);
    if (context.targetAudience) parts.push(`Target Audience: ${context.targetAudience}`);
    if (context.constraints) parts.push(`Constraints: ${context.constraints}`);
    if (parts.length > 0) {
      contextSection = `\n\nAdditional Context:\n${parts.join("\n")}`;
    }
  }

  return `You are a senior product manager creating a Product Requirements Document (PRD).

${modeInstructions}

User's Idea:
"${idea}"${contextSection}

Generate a complete PRD as a JSON object following this EXACT schema:
${PRD_JSON_SCHEMA}

IMPORTANT RULES:
1. Return ONLY valid JSON, no markdown, no explanations
2. All UUIDs must be valid v4 format (e.g., "550e8400-e29b-41d4-a716-446655440000")
3. All Mermaid diagrams must start with "flowchart", "graph", or "sequenceDiagram"
4. Include at least 1 diagram for each mode
5. Your model name is "${modelName}"
6. Set generatedAt to the current ISO 8601 datetime
7. Features should be practical and achievable

Generate the PRD JSON now:`;
}

/**
 * ===== Review PRD Prompt =====
 * Creates the prompt for PRD review
 */
export function createReviewPRDPrompt(
  prdJson: string,
  checklist: ReviewChecklist
): string {
  const checklistItems: string[] = [];
  if (checklist.checkProblemClarity) {
    checklistItems.push("- Verify the problem statement is clear and actionable");
  }
  if (checklist.checkFeatureAlignment) {
    checklistItems.push("- Ensure all features directly address the stated problem");
  }
  if (checklist.checkScopeRealism) {
    checklistItems.push("- Flag any unrealistic or overly ambitious features");
  }
  if (checklist.checkDiagramValidity) {
    checklistItems.push("- Validate Mermaid syntax is correct");
  }
  if (checklist.checkDuplication) {
    checklistItems.push("- Remove duplicate or redundant features/flows");
  }

  return `You are a senior product reviewer conducting a PRD review.

STRICT RULES - VIOLATION WILL CAUSE REJECTION:
1. You MUST NOT add new features
2. You MUST NOT add new user flows
3. You MUST NOT add new diagrams
4. You MUST NOT expand scope

You MAY ONLY:
- Remove items (and document why)
- Reword for clarity
- Downgrade priority
- Flag risks or assumptions

Review Checklist:
${checklistItems.join("\n")}

Original PRD:
${prdJson}

Return a JSON object following this EXACT schema:
${REVIEW_OUTPUT_SCHEMA}

IMPORTANT:
1. Return ONLY valid JSON, no markdown, no explanations
2. The reviewedPRD must have the same or fewer items than the original
3. Document all removed items with reasons
4. Include review notes for any significant changes

Generate the review output JSON now:`;
}
