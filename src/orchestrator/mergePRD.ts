import type { PRD, Feature, UserFlow, Diagram } from "../schema/prd.schema.js";
import type { Session, CurateInput, ModelId } from "../schema/session.schema.js";
import { v4 as uuidv4 } from "uuid";

/**
 * ===== PRD Merger =====
 * Deterministic merging of user-selected PRD sections
 *
 * IMPORTANT: This is NOT AI-powered
 * All decisions are made by the user, we just assemble
 */

export interface MergeResult {
  success: boolean;
  prd: PRD | null;
  errors: string[];
}

/**
 * Merge user-selected sections into a final PRD
 */
export function mergePRD(session: Session, curateInput: CurateInput): MergeResult {
  const errors: string[] = [];

  // Get the primary model's PRD for base content
  const primaryOutput = session.outputs.find(
    (o) => o.modelId === curateInput.primaryModel
  );

  if (!primaryOutput?.reviewedPRD) {
    return {
      success: false,
      prd: null,
      errors: [`Primary model ${curateInput.primaryModel} has no reviewed PRD`],
    };
  }

  const basePRD = primaryOutput.reviewedPRD;

  // Collect selected features
  const selectedFeatures: Feature[] = [];
  for (const selection of curateInput.selectedFeatures) {
    const feature = findFeature(session, selection.fromModel, selection.id);
    if (feature) {
      selectedFeatures.push(feature);
    } else {
      errors.push(`Feature ${selection.id} not found from ${selection.fromModel}`);
    }
  }

  // Collect selected flows
  const selectedFlows: UserFlow[] = [];
  for (const selection of curateInput.selectedFlows) {
    const flow = findFlow(session, selection.fromModel, selection.id);
    if (flow) {
      selectedFlows.push(flow);
    } else {
      errors.push(`Flow ${selection.id} not found from ${selection.fromModel}`);
    }
  }

  // Collect selected diagrams
  const selectedDiagrams: Diagram[] = [];
  for (const selection of curateInput.selectedDiagrams) {
    const diagram = findDiagram(session, selection.fromModel, selection.id);
    if (diagram) {
      selectedDiagrams.push(diagram);
    } else {
      errors.push(`Diagram ${selection.id} not found from ${selection.fromModel}`);
    }
  }

  // Validate we have at least one feature and flow
  if (selectedFeatures.length === 0) {
    return {
      success: false,
      prd: null,
      errors: ["At least one feature must be selected", ...errors],
    };
  }

  if (selectedFlows.length === 0) {
    return {
      success: false,
      prd: null,
      errors: ["At least one user flow must be selected", ...errors],
    };
  }

  // Build merged PRD
  const mergedPRD: PRD = {
    meta: {
      model: "curated",
      mode: session.input.mode,
      generatedAt: new Date().toISOString(),
    },
    problem: basePRD.problem,
    targetUsers: basePRD.targetUsers,
    goals: basePRD.goals,
    nonGoals: basePRD.nonGoals,
    features: deduplicateFeatures(selectedFeatures),
    userFlows: deduplicateFlows(selectedFlows),
    diagrams: deduplicateDiagrams(selectedDiagrams),
    assumptions: basePRD.assumptions,
    risks: basePRD.risks,
  };

  return {
    success: true,
    prd: mergedPRD,
    errors,
  };
}

/**
 * Find a feature by ID from a specific model's output
 */
function findFeature(
  session: Session,
  modelId: ModelId,
  featureId: string
): Feature | null {
  const output = session.outputs.find((o) => o.modelId === modelId);
  if (!output?.reviewedPRD) return null;

  return output.reviewedPRD.features.find((f) => f.id === featureId) || null;
}

/**
 * Find a flow by ID from a specific model's output
 */
function findFlow(
  session: Session,
  modelId: ModelId,
  flowId: string
): UserFlow | null {
  const output = session.outputs.find((o) => o.modelId === modelId);
  if (!output?.reviewedPRD) return null;

  return output.reviewedPRD.userFlows.find((f) => f.id === flowId) || null;
}

/**
 * Find a diagram by ID from a specific model's output
 */
function findDiagram(
  session: Session,
  modelId: ModelId,
  diagramId: string
): Diagram | null {
  const output = session.outputs.find((o) => o.modelId === modelId);
  if (!output?.reviewedPRD) return null;

  return output.reviewedPRD.diagrams.find((d) => d.id === diagramId) || null;
}

/**
 * Deduplicate features by name similarity
 * Generates new IDs to avoid conflicts
 */
function deduplicateFeatures(features: Feature[]): Feature[] {
  const seen = new Map<string, Feature>();

  for (const feature of features) {
    const key = feature.name.toLowerCase().trim();
    if (!seen.has(key)) {
      seen.set(key, {
        ...feature,
        id: uuidv4(), // New ID for merged PRD
      });
    }
  }

  return Array.from(seen.values());
}

/**
 * Deduplicate flows by name similarity
 */
function deduplicateFlows(flows: UserFlow[]): UserFlow[] {
  const seen = new Map<string, UserFlow>();

  for (const flow of flows) {
    const key = flow.name.toLowerCase().trim();
    if (!seen.has(key)) {
      seen.set(key, {
        ...flow,
        id: uuidv4(),
      });
    }
  }

  return Array.from(seen.values());
}

/**
 * Deduplicate diagrams by title similarity
 */
function deduplicateDiagrams(diagrams: Diagram[]): Diagram[] {
  const seen = new Map<string, Diagram>();

  for (const diagram of diagrams) {
    const key = diagram.title.toLowerCase().trim();
    if (!seen.has(key)) {
      seen.set(key, {
        ...diagram,
        id: uuidv4(),
      });
    }
  }

  return Array.from(seen.values());
}

/**
 * Export PRD as markdown
 */
export function prdToMarkdown(prd: PRD): string {
  const lines: string[] = [];

  lines.push("# Product Requirements Document\n");
  lines.push(`Generated: ${prd.meta.generatedAt}`);
  lines.push(`Mode: ${prd.meta.mode}\n`);

  lines.push("## Problem Statement\n");
  lines.push(prd.problem + "\n");

  lines.push("## Target Users\n");
  for (const user of prd.targetUsers) {
    lines.push(`- ${user}`);
  }
  lines.push("");

  lines.push("## Goals\n");
  for (const goal of prd.goals) {
    lines.push(`- ${goal}`);
  }
  lines.push("");

  if (prd.nonGoals.length > 0) {
    lines.push("## Non-Goals\n");
    for (const nonGoal of prd.nonGoals) {
      lines.push(`- ${nonGoal}`);
    }
    lines.push("");
  }

  lines.push("## Features\n");
  const featuresByPriority = {
    "must-have": prd.features.filter((f) => f.priority === "must-have"),
    "nice-to-have": prd.features.filter((f) => f.priority === "nice-to-have"),
    future: prd.features.filter((f) => f.priority === "future"),
  };

  if (featuresByPriority["must-have"].length > 0) {
    lines.push("### Must-Have\n");
    for (const feature of featuresByPriority["must-have"]) {
      lines.push(`**${feature.name}**`);
      lines.push(feature.description + "\n");
    }
  }

  if (featuresByPriority["nice-to-have"].length > 0) {
    lines.push("### Nice-to-Have\n");
    for (const feature of featuresByPriority["nice-to-have"]) {
      lines.push(`**${feature.name}**`);
      lines.push(feature.description + "\n");
    }
  }

  if (featuresByPriority["future"].length > 0) {
    lines.push("### Future\n");
    for (const feature of featuresByPriority["future"]) {
      lines.push(`**${feature.name}**`);
      lines.push(feature.description + "\n");
    }
  }

  lines.push("## User Flows\n");
  for (const flow of prd.userFlows) {
    lines.push(`### ${flow.name}\n`);
    flow.steps.forEach((step, i) => {
      lines.push(`${i + 1}. ${step}`);
    });
    lines.push("");
  }

  if (prd.diagrams.length > 0) {
    lines.push("## Diagrams\n");
    for (const diagram of prd.diagrams) {
      lines.push(`### ${diagram.title}\n`);
      lines.push("```mermaid");
      lines.push(diagram.mermaid);
      lines.push("```\n");
    }
  }

  if (prd.assumptions.length > 0) {
    lines.push("## Assumptions\n");
    for (const assumption of prd.assumptions) {
      lines.push(`- ${assumption}`);
    }
    lines.push("");
  }

  if (prd.risks.length > 0) {
    lines.push("## Risks\n");
    for (const risk of prd.risks) {
      lines.push(`- ${risk}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}
