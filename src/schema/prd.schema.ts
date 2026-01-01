import { z } from "zod";

/**
 * ===== Ideation Mode =====
 * Controls how models generate PRDs
 */
export const IdeationModeSchema = z.enum(["structured", "exploration"]);
export type IdeationMode = z.infer<typeof IdeationModeSchema>;

/**
 * ===== Mermaid Diagram Schema =====
 * Strict, controlled, V1-safe
 * Only allows: flowchart, graph, sequenceDiagram
 */
export const DiagramSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(["user-flow", "system-context", "sequence"]),
  title: z.string().min(3),
  mermaid: z
    .string()
    .min(10)
    .refine(
      (code) => {
        const trimmed = code.trim();
        return (
          trimmed.startsWith("flowchart") ||
          trimmed.startsWith("graph") ||
          trimmed.startsWith("sequenceDiagram")
        );
      },
      {
        message: "Mermaid must start with flowchart, graph, or sequenceDiagram",
      }
    ),
});

/**
 * ===== Feature Schema =====
 */
export const FeatureSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(3),
  description: z.string().min(10),
  priority: z.enum(["must-have", "nice-to-have", "future"]),
});

/**
 * ===== User Flow Schema =====
 */
export const UserFlowSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(3),
  steps: z.array(z.string().min(5)).min(2),
});

/**
 * ===== Core PRD Schema =====
 * This is the NON-NEGOTIABLE contract for all models
 */
export const PRDSchema = z.object({
  meta: z.object({
    model: z.string(),
    mode: IdeationModeSchema,
    generatedAt: z.string().datetime(),
  }),

  problem: z.string().min(20),

  targetUsers: z.array(z.string().min(3)).min(1),

  goals: z.array(z.string().min(5)).min(1),

  nonGoals: z.array(z.string().min(5)),

  features: z.array(FeatureSchema).min(1),

  userFlows: z.array(UserFlowSchema).min(1),

  diagrams: z.array(DiagramSchema),

  assumptions: z.array(z.string().min(5)),

  risks: z.array(z.string().min(5)),
});

/**
 * ===== Types =====
 */
export type PRD = z.infer<typeof PRDSchema>;
export type Feature = z.infer<typeof FeatureSchema>;
export type UserFlow = z.infer<typeof UserFlowSchema>;
export type Diagram = z.infer<typeof DiagramSchema>;
