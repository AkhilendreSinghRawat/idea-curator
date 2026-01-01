import type { Session, ApiKeys } from "../schema/session.schema.js";
import type { PRD } from "../schema/prd.schema.js";
import { sessionStore, sessionKeyStore } from "../store/index.js";
import { adapterFactory } from "../providers/index.js";
import { defaultReviewChecklist } from "../schema/review.schema.js";
import type { GeminiAdapter } from "../providers/gemini/adapter.js";
import type { LLMAdapter } from "../providers/types.js";

/**
 * ===== Session Runner =====
 * Orchestrates the PRD generation pipeline for BYOK mode
 *
 * Flow:
 * 1. Generate PRDs from all selected models (parallel) using user-provided API keys
 * 2. Review all PRDs using primary model
 * 3. Return session with all outputs ready for curation
 */

export interface RunSessionResult {
  success: boolean;
  session: Session;
  errors: string[];
}

/**
 * Create an adapter for a model using session-specific API keys (BYOK mode)
 */
function createSessionAdapter(
  sessionId: string,
  modelId: string,
  isPrimary: boolean = false
): LLMAdapter | undefined {
  const sessionKeys = sessionKeyStore.get(sessionId);
  if (!sessionKeys) {
    return undefined; // BYOK mode requires session keys
  }
  return adapterFactory.createAdapter(modelId, sessionKeys, isPrimary);
}

/**
 * Run a session through the full generation + review pipeline
 */
export async function runSession(sessionId: string): Promise<RunSessionResult> {
  const errors: string[] = [];

  // Get session
  const session = sessionStore.get(sessionId);
  if (!session) {
    return {
      success: false,
      session: null as unknown as Session,
      errors: ["Session not found"],
    };
  }

  // Update status to generating
  sessionStore.updateStatus(sessionId, "generating");

  // Step 1: Generate PRDs in parallel
  const generationResults = await generatePRDs(session);
  errors.push(...generationResults.errors);

  // Check if we have at least one successful generation
  const successfulOutputs = session.outputs.filter(
    (o) => o.status === "generated" && o.prd !== null
  );

  if (successfulOutputs.length === 0) {
    sessionStore.updateStatus(sessionId, "failed");
    return {
      success: false,
      session: sessionStore.get(sessionId)!,
      errors: ["All model generations failed", ...errors],
    };
  }

  // Step 2: Review all PRDs using primary model
  sessionStore.updateStatus(sessionId, "reviewing");
  const reviewResults = await reviewPRDs(session);
  errors.push(...reviewResults.errors);

  // Step 3: Mark session as ready for curation
  sessionStore.updateStatus(sessionId, "ready");

  return {
    success: true,
    session: sessionStore.get(sessionId)!,
    errors,
  };
}

/**
 * Generate PRDs from all selected models in parallel
 */
async function generatePRDs(
  session: Session
): Promise<{ errors: string[] }> {
  const errors: string[] = [];

  const generationPromises = session.outputs.map(async (output) => {
    const adapter = createSessionAdapter(session.id, output.modelId);

    if (!adapter) {
      sessionStore.updateModelOutput(session.id, output.modelId, {
        status: "failed",
        error: `Adapter not found for ${output.modelId}`,
      });
      errors.push(`Adapter not found for ${output.modelId}`);
      return;
    }

    // Mark as generating
    sessionStore.updateModelOutput(session.id, output.modelId, {
      status: "generating",
    });

    try {
      const prd = await adapter.generatePRD({
        idea: session.input.idea,
        mode: session.input.mode,
        context: session.input.context,
      });

      sessionStore.updateModelOutput(session.id, output.modelId, {
        status: "generated",
        prd,
        generatedAt: new Date().toISOString(),
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      sessionStore.updateModelOutput(session.id, output.modelId, {
        status: "failed",
        error: errorMessage,
      });
      errors.push(`${output.modelId}: ${errorMessage}`);
    }
  });

  await Promise.allSettled(generationPromises);

  return { errors };
}

/**
 * Review all generated PRDs using the session's primary model
 */
async function reviewPRDs(
  session: Session
): Promise<{ errors: string[] }> {
  const errors: string[] = [];

  // Use session's primary model for review
  const primaryModelId = session.input.primaryModel;
  const primaryAdapter = createSessionAdapter(session.id, primaryModelId, true);

  if (!primaryAdapter || !primaryAdapter.reviewPRD) {
    errors.push(`Primary adapter not available for review: ${primaryModelId}`);
    // Skip review, keep original PRDs as reviewed
    for (const output of session.outputs) {
      if (output.status === "generated" && output.prd) {
        sessionStore.updateModelOutput(session.id, output.modelId, {
          reviewedPRD: output.prd,
          reviewedAt: new Date().toISOString(),
        });
      }
    }
    return { errors };
  }

  const reviewPromises = session.outputs.map(async (output) => {
    if (output.status !== "generated" || !output.prd) {
      return; // Skip failed or pending outputs
    }

    // Mark as reviewing
    sessionStore.updateModelOutput(session.id, output.modelId, {
      status: "reviewing",
    });

    try {
      const reviewOutput = await (primaryAdapter as GeminiAdapter).reviewPRD({
        prd: output.prd,
        checklist: defaultReviewChecklist,
      });

      sessionStore.updateModelOutput(session.id, output.modelId, {
        status: "reviewed",
        reviewedPRD: reviewOutput.reviewedPRD,
        reviewOutput,
        reviewedAt: new Date().toISOString(),
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";

      // On review failure, use original PRD but mark the error
      sessionStore.updateModelOutput(session.id, output.modelId, {
        status: "reviewed", // Still mark as reviewed so curation works
        reviewedPRD: output.prd, // Use original PRD
        error: `Review failed: ${errorMessage}`,
        reviewedAt: new Date().toISOString(),
      });
      errors.push(`Review failed for ${output.modelId}: ${errorMessage}`);
    }
  });

  await Promise.allSettled(reviewPromises);

  return { errors };
}
