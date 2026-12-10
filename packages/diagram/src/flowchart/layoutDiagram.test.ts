import { describe, expect, it } from "vitest";
import type { FlowchartDocument } from "./flowchartSchema";
import { layoutDiagram } from "./layoutDiagram";

const document: FlowchartDocument = {
  kind: "flowchart",
  version: 1,
  nodes: [
    { id: "authorize", kind: "process", label: "Authorize" },
    { id: "approved", kind: "decision", label: "Approved?" },
    { id: "receipt", kind: "end", label: "Receipt" },
  ],
  edges: [
    { id: "check", source: "authorize", target: "approved" },
    { id: "yes", source: "approved", target: "receipt", label: "Yes" },
    { id: "retry", source: "approved", target: "authorize", label: "Retry" },
  ],
};

describe("layoutDiagram", () => {
  it("creates stable, serializable geometry for a branching flow with a retry cycle", () => {
    const original = JSON.stringify(document);
    const layout = layoutDiagram(document);

    expect(JSON.stringify(document)).toBe(original);
    expect(layoutDiagram(document)).toEqual(layout);
    expect(JSON.parse(JSON.stringify(layout))).toEqual(layout);
    expect(layout.nodes.map(({ id }) => id)).toEqual(document.nodes.map(({ id }) => id));
    expect(layout.edges.map(({ id }) => id)).toEqual(document.edges.map(({ id }) => id));

    for (const node of layout.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0);
      expect(node.y).toBeGreaterThanOrEqual(0);
      expect(node.x + node.width).toBeLessThanOrEqual(layout.width);
      expect(node.y + node.height).toBeLessThanOrEqual(layout.height);
    }

    for (const edge of layout.edges) {
      expect(edge.points.length).toBeGreaterThanOrEqual(2);
      expect(edge.points.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))).toBe(true);
      if (edge.label) expect(edge.labelPosition).toEqual({ x: expect.any(Number), y: expect.any(Number) });
      else expect(edge.labelPosition).toBeUndefined();
    }
  });

  it("keeps each parallel edge and self-loop distinct", () => {
    const extraEdges = [
      { id: "parallel", source: "approved", target: "receipt" },
      { id: "self", source: "authorize", target: "authorize" },
    ];
    const { edges } = layoutDiagram({ ...document, edges: [...document.edges, ...extraEdges] });

    expect(edges).toHaveLength(5);
    expect(edges[3].id).toBe("parallel");
    expect(edges[3].points).not.toEqual(edges[1].points);
    expect(edges[4].points.length).toBeGreaterThan(2);
  });

  it.each(["top-to-bottom", "left-to-right"] as const)("includes all self-loop bends in %s bounds", (direction) => {
    const { width, height, edges } = layoutDiagram(
      {
        ...document,
        nodes: [document.nodes[0]],
        edges: [
          { id: "loop-a", source: "authorize", target: "authorize" },
          { id: "loop-b", source: "authorize", target: "authorize" },
        ],
      },
      { direction },
    );

    for (const { points } of edges) {
      for (const { x, y } of points) {
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(width);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(height);
      }
    }
  });

  it("uses caller-provided dimensions and direction", () => {
    const { nodes } = layoutDiagram(
      { ...document, edges: document.edges.slice(0, 2) },
      {
        direction: "left-to-right",
        nodeSize: ({ kind }) => ({ width: kind === "decision" ? 240 : 110, height: 72 }),
      },
    );

    expect(nodes[0]).toMatchObject({ width: 110, height: 72 });
    expect(nodes[1]).toMatchObject({ width: 240, height: 72 });
    expect(nodes[1].x).toBeGreaterThan(nodes[0].x + nodes[0].width);
  });

  it("returns finite empty bounds and rejects invalid dimensions", () => {
    expect(layoutDiagram({ ...document, nodes: [], edges: [] })).toEqual({ width: 0, height: 0, nodes: [], edges: [] });
    expect(() => layoutDiagram(document, { nodeSize: () => ({ width: Number.NaN, height: 40 }) })).toThrow(RangeError);
  });
});
