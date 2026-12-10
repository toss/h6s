import type { DiagramDiagnostic } from "../diagramDiagnostic";
import { type FlowchartDocument, flowchartSchema } from "./flowchartSchema";

export type DiagramValidation =
  | { ok: true; document: FlowchartDocument }
  | { ok: false; diagnostics: readonly DiagramDiagnostic[] };

export function validateDiagram(input: unknown): DiagramValidation {
  const result = flowchartSchema.safeParse(input);
  if (!result.success) {
    return {
      ok: false,
      diagnostics: result.error.issues.flatMap((issue) => {
        const path = issue.path.map((segment) => (typeof segment === "number" ? segment : String(segment)));
        if (issue.code === "unrecognized_keys") {
          return issue.keys.map((key) => ({
            code: "INVALID_DOCUMENT" as const,
            path: [...path, key],
            message: `Unknown field "${key}".`,
          }));
        }

        return [{ code: "INVALID_DOCUMENT" as const, path, message: issue.message }];
      }),
    };
  }

  const diagnostics: DiagramDiagnostic[] = [];
  const nodeIds = new Set<string>();
  const edgeIds = new Set<string>();

  result.data.nodes.forEach(({ id }, index) => {
    if (nodeIds.has(id)) {
      diagnostics.push({
        code: "DUPLICATE_NODE_ID",
        path: ["nodes", index, "id"],
        message: `Duplicate node ID "${id}".`,
      });
    }
    nodeIds.add(id);
  });

  result.data.edges.forEach(({ id, source, target }, index) => {
    if (edgeIds.has(id)) {
      diagnostics.push({
        code: "DUPLICATE_EDGE_ID",
        path: ["edges", index, "id"],
        message: `Duplicate edge ID "${id}".`,
      });
    }
    edgeIds.add(id);

    for (const [field, nodeId] of [
      ["source", source],
      ["target", target],
    ] as const) {
      if (!nodeIds.has(nodeId)) {
        diagnostics.push({
          code: "UNKNOWN_NODE",
          path: ["edges", index, field],
          message: `No node has ID "${nodeId}".`,
        });
      }
    }
  });

  return diagnostics.length > 0 ? { ok: false, diagnostics } : { ok: true, document: result.data };
}
