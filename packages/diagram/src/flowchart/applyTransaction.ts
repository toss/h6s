import type { TransactionResult } from "../applyTransaction";
import { diagramCommandsSchema } from "./diagramCommandSchema";
import type { FlowchartDocument } from "./flowchartSchema";
import { validateDiagram } from "./validateDiagram";

/** Applies an ordered command batch to a valid document and validates the final result. */
export function applyTransaction(document: FlowchartDocument, input: unknown): TransactionResult {
  const parsed = diagramCommandsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      diagnostics: parsed.error.issues.map((issue) => ({
        code: "INVALID_COMMAND",
        path: ["commands", ...issue.path.map((key) => (typeof key === "number" ? key : String(key)))],
        message: issue.message,
      })),
    };
  }

  const nodes = [...document.nodes];
  const edges = [...document.edges];
  const nodeIndices = new Map(nodes.map((node, index) => [node.id, index]));
  const edgeIds = new Set(edges.map((edge) => edge.id));
  const addedEdges = new Map<number, number>();

  for (const [index, command] of parsed.data.entries()) {
    const path = ["commands", index];
    switch (command.type) {
      case "addNode": {
        const { id } = command.node;
        if (nodeIndices.has(id)) {
          return {
            ok: false,
            diagnostics: [
              { code: "DUPLICATE_NODE_ID", path: [...path, "node", "id"], message: `Duplicate node ID "${id}".` },
            ],
          };
        }
        nodeIndices.set(id, nodes.length);
        nodes.push(command.node);
        break;
      }
      case "connect": {
        const { id } = command.edge;
        if (edgeIds.has(id)) {
          return {
            ok: false,
            diagnostics: [
              { code: "DUPLICATE_EDGE_ID", path: [...path, "edge", "id"], message: `Duplicate edge ID "${id}".` },
            ],
          };
        }
        edgeIds.add(id);
        addedEdges.set(edges.length, index);
        edges.push(command.edge);
        break;
      }
      case "renameNode": {
        const nodeIndex = nodeIndices.get(command.id);
        if (nodeIndex === undefined) {
          return {
            ok: false,
            diagnostics: [{ code: "UNKNOWN_NODE", path: [...path, "id"], message: `No node has ID "${command.id}".` }],
          };
        }
        nodes[nodeIndex] = { ...nodes[nodeIndex], label: command.label };
        break;
      }
    }
  }

  const result = validateDiagram({ ...document, nodes, edges });
  if (result.ok) return { ...result, commands: parsed.data };

  return {
    ok: false,
    diagnostics: result.diagnostics.map((diagnostic) => {
      const [collection, index, ...fields] = diagnostic.path;
      const commandIndex = collection === "edges" && typeof index === "number" ? addedEdges.get(index) : undefined;
      if (commandIndex === undefined) return diagnostic;
      return { ...diagnostic, path: ["commands", commandIndex, "edge", ...fields] };
    }),
  };
}
