/**
 * ===== Mermaid Validator =====
 * Validates Mermaid diagram syntax for V1 scope
 *
 * V1 Allowed Types:
 * - flowchart (flowchart TD, flowchart LR, etc.)
 * - graph (graph TD, graph LR, etc.)
 * - sequenceDiagram
 *
 * V1 NOT Allowed:
 * - stateDiagram
 * - erDiagram
 * - classDiagram
 * - pie
 * - gantt
 * - journey
 */

export interface MermaidValidationResult {
  isValid: boolean;
  diagramType: string | null;
  errors: string[];
}

/**
 * Allowed diagram types for V1
 */
const ALLOWED_DIAGRAM_TYPES = ["flowchart", "graph", "sequenceDiagram"];

/**
 * Common Mermaid syntax patterns
 */
const PATTERNS = {
  flowchart: /^flowchart\s+(TB|TD|BT|RL|LR)/,
  graph: /^graph\s+(TB|TD|BT|RL|LR)/,
  sequenceDiagram: /^sequenceDiagram/,
  nodeDefinition: /\w+(\[|\(|\{|\[\[|\(\()/,
  arrow: /-->|-->/,
};

/**
 * Validate Mermaid diagram syntax
 */
export function validateMermaid(code: string): MermaidValidationResult {
  const errors: string[] = [];
  const trimmed = code.trim();

  // Check if empty
  if (!trimmed) {
    return {
      isValid: false,
      diagramType: null,
      errors: ["Mermaid code is empty"],
    };
  }

  // Determine diagram type
  let diagramType: string | null = null;
  for (const type of ALLOWED_DIAGRAM_TYPES) {
    if (trimmed.startsWith(type)) {
      diagramType = type;
      break;
    }
  }

  if (!diagramType) {
    return {
      isValid: false,
      diagramType: null,
      errors: [
        `Diagram must start with one of: ${ALLOWED_DIAGRAM_TYPES.join(", ")}`,
        `Found: ${trimmed.slice(0, 30)}...`,
      ],
    };
  }

  // Type-specific validation
  switch (diagramType) {
    case "flowchart":
    case "graph":
      validateFlowchart(trimmed, errors);
      break;
    case "sequenceDiagram":
      validateSequenceDiagram(trimmed, errors);
      break;
  }

  return {
    isValid: errors.length === 0,
    diagramType,
    errors,
  };
}

/**
 * Validate flowchart/graph syntax
 */
function validateFlowchart(code: string, errors: string[]): void {
  const lines = code.split("\n").map((l) => l.trim());
  const firstLine = lines[0];

  // Check direction
  if (!PATTERNS.flowchart.test(firstLine) && !PATTERNS.graph.test(firstLine)) {
    errors.push(
      "Flowchart/graph must specify direction (TB, TD, BT, RL, or LR)"
    );
  }

  // Check for at least one node or connection
  const hasContent = lines.slice(1).some((line) => {
    return (
      line.length > 0 &&
      !line.startsWith("%%") && // Not a comment
      (PATTERNS.nodeDefinition.test(line) || PATTERNS.arrow.test(line))
    );
  });

  if (!hasContent) {
    errors.push("Flowchart must have at least one node or connection");
  }

  // Check for unbalanced brackets
  const fullCode = lines.join("\n");
  const brackets = { "[": 0, "(": 0, "{": 0 };
  for (const char of fullCode) {
    if (char === "[") brackets["["]++;
    if (char === "]") brackets["["]--;
    if (char === "(") brackets["("]++;
    if (char === ")") brackets["("]--;
    if (char === "{") brackets["{"]++;
    if (char === "}") brackets["{"]--;
  }

  if (brackets["["] !== 0) errors.push("Unbalanced square brackets []");
  if (brackets["("] !== 0) errors.push("Unbalanced parentheses ()");
  if (brackets["{"] !== 0) errors.push("Unbalanced curly braces {}");
}

/**
 * Validate sequence diagram syntax
 */
function validateSequenceDiagram(code: string, errors: string[]): void {
  const lines = code.split("\n").map((l) => l.trim());

  // Must have participants or actors
  const hasParticipants = lines.some(
    (line) =>
      line.startsWith("participant") ||
      line.startsWith("actor") ||
      line.includes("->>") ||
      line.includes("-->>")
  );

  if (!hasParticipants) {
    errors.push(
      "Sequence diagram must have at least one participant or message"
    );
  }

  // Check for valid message syntax
  const messageLines = lines.filter(
    (line) => line.includes("->>") || line.includes("-->>")
  );

  for (const line of messageLines) {
    // Basic check: should have something on both sides of arrow
    const arrowMatch = line.match(/(.*?)(->>|-->>)(.*)/);
    if (arrowMatch) {
      const [, sender, , receiver] = arrowMatch;
      if (!sender.trim()) {
        errors.push(`Missing sender in: ${line}`);
      }
      if (!receiver.trim()) {
        errors.push(`Missing receiver/message in: ${line}`);
      }
    }
  }
}

/**
 * Extract diagram type from Mermaid code
 */
export function getDiagramType(code: string): string | null {
  const trimmed = code.trim();
  for (const type of ALLOWED_DIAGRAM_TYPES) {
    if (trimmed.startsWith(type)) {
      return type;
    }
  }
  return null;
}

/**
 * Check if diagram type is allowed in V1
 */
export function isAllowedDiagramType(type: string): boolean {
  return ALLOWED_DIAGRAM_TYPES.includes(type);
}
