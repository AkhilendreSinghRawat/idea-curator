import { z } from "zod";
import { PRDSchema } from "./prd.schema.js";

/**
 * ===== Review Checklist =====
 * Controls reviewer behavior - what the reviewer checks
 */
export const ReviewChecklistSchema = z.object({
  checkProblemClarity: z.boolean(),
  checkFeatureAlignment: z.boolean(),
  checkScopeRealism: z.boolean(),
  checkDiagramValidity: z.boolean(),
  checkDuplication: z.boolean(),
});

/**
 * ===== Review Input =====
 * What gets sent to the reviewer model
 */
export const ReviewInputSchema = z.object({
  originalPRD: PRDSchema,
  checklist: ReviewChecklistSchema,
});

/**
 * ===== Removed Item =====
 * Tracks what the reviewer removed and why
 */
export const RemovedItemSchema = z.object({
  type: z.enum(["feature", "flow", "diagram"]),
  id: z.string().uuid(),
  reason: z.string().min(5),
});

/**
 * ===== Review Output =====
 * What the reviewer returns
 *
 * HARD RULES (enforced in code):
 * - reviewedPRD must still conform to PRDSchema
 * - reviewedPRD must NOT include new items (no new IDs)
 * - Reviewer can only: remove, reword, downgrade priority, flag issues
 */
export const ReviewOutputSchema = z.object({
  reviewedPRD: PRDSchema,
  reviewNotes: z.array(z.string().min(5)),
  removedItems: z.array(RemovedItemSchema),
});

/**
 * ===== Types =====
 */
export type ReviewChecklist = z.infer<typeof ReviewChecklistSchema>;
export type ReviewInput = z.infer<typeof ReviewInputSchema>;
export type ReviewOutput = z.infer<typeof ReviewOutputSchema>;
export type RemovedItem = z.infer<typeof RemovedItemSchema>;

/**
 * ===== Default Checklist =====
 * Used when user doesn't specify custom checklist
 */
export const defaultReviewChecklist: ReviewChecklist = {
  checkProblemClarity: true,
  checkFeatureAlignment: true,
  checkScopeRealism: true,
  checkDiagramValidity: true,
  checkDuplication: true,
};
