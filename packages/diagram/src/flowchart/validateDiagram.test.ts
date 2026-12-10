import { describe, expect, it } from "vitest";
import type { FlowchartDocument } from "./flowchartSchema";
import { validateDiagram } from "./validateDiagram";

const document: FlowchartDocument = {
  kind: "flowchart",
  version: 1,
  nodes: [
    { id: "checkout", kind: "start", label: "Checkout" },
    { id: "authorize", kind: "process", label: "Authorize" },
  ],
  edges: [{ id: "submit", source: "checkout", target: "authorize" }],
};

describe("validateDiagram", () => {
  it("accepts a JSON document with valid references", () => {
    expect(validateDiagram(JSON.parse(JSON.stringify(document)))).toEqual({ ok: true, document });
  });

  it("reports the path of an unsupported version or unknown field", () => {
    expect(
      validateDiagram({ ...document, version: 2, edges: [{ ...document.edges[0], colour: "red" }] }),
    ).toMatchObject({
      ok: false,
      diagnostics: [
        { code: "INVALID_DOCUMENT", path: ["version"] },
        { code: "INVALID_DOCUMENT", path: ["edges", 0, "colour"] },
      ],
    });
  });

  it("reports duplicate IDs and missing endpoints independently", () => {
    const [start] = document.nodes;
    const [edge] = document.edges;
    expect(
      validateDiagram({
        ...document,
        nodes: [...document.nodes, start],
        edges: [edge, { ...edge, source: "missing-start", target: "missing-end" }],
      }),
    ).toMatchObject({
      ok: false,
      diagnostics: [
        { code: "DUPLICATE_NODE_ID", path: ["nodes", 2, "id"] },
        { code: "DUPLICATE_EDGE_ID", path: ["edges", 1, "id"] },
        { code: "UNKNOWN_NODE", path: ["edges", 1, "source"] },
        { code: "UNKNOWN_NODE", path: ["edges", 1, "target"] },
      ],
    });
  });
});
