import dagre, { type EdgeLabel, type GraphLabel, type NodeLabel } from "@dagrejs/dagre";
import type { FlowchartDocument, FlowchartEdge, FlowchartNode } from "./flowchartSchema";

export interface DiagramPoint {
  readonly x: number;
  readonly y: number;
}

export interface DiagramSize {
  readonly width: number;
  readonly height: number;
}

export interface DiagramLayoutOptions {
  direction?: "top-to-bottom" | "left-to-right";
  nodeSize?: (node: FlowchartNode) => DiagramSize;
  edgeLabelSize?: (edge: FlowchartEdge) => DiagramSize;
}

export interface DiagramLayout extends DiagramSize {
  readonly nodes: readonly (FlowchartNode & DiagramPoint & DiagramSize)[];
  readonly edges: readonly (FlowchartEdge & {
    readonly points: readonly DiagramPoint[];
    readonly labelPosition?: DiagramPoint;
  })[];
}

const margin = 24;

function checkSize({ width, height }: DiagramSize, item: string) {
  if (![width, height].every((value) => Number.isFinite(value) && value > 0 && value <= 1_000_000)) {
    throw new RangeError(`${item} must have a width and height between 0 (exclusive) and 1,000,000 (inclusive).`);
  }
}

/** Computes geometry for a validated document. Node positions are top-left coordinates. */
export function layoutDiagram(document: FlowchartDocument, options: DiagramLayoutOptions = {}): DiagramLayout {
  if (document.nodes.length === 0) {
    return { width: 0, height: 0, nodes: [], edges: [] };
  }

  const graph = new dagre.graphlib.Graph<GraphLabel, NodeLabel, EdgeLabel>({ multigraph: true });
  graph.setGraph({
    rankdir: options.direction === "left-to-right" ? "LR" : "TB",
    ranksep: 56,
    nodesep: 32,
    marginx: margin,
    marginy: margin,
  });

  const nodeKeys = new Map<string, string>();
  document.nodes.forEach((node, index) => {
    const key = `node-${index}`;
    const { width, height } = options.nodeSize?.(node) ?? { width: 156, height: 64 };
    checkSize({ width, height }, `Node "${node.id}"`);
    nodeKeys.set(node.id, key);
    graph.setNode(key, { width, height });
  });

  const edgeKeys = document.edges.map((edge, index) => {
    const v = nodeKeys.get(edge.source);
    const w = nodeKeys.get(edge.target);
    if (v === undefined || w === undefined) {
      throw new Error(`Edge "${edge.id}" references an unknown node. Validate the document before layout.`);
    }

    const key = { v, w, name: `edge-${index}` };
    if (edge.label === undefined) {
      graph.setEdge(key, {});
    } else {
      const { width, height } = options.edgeLabelSize?.(edge) ?? { width: 96, height: 22 };
      checkSize({ width, height }, `Label of edge "${edge.id}"`);
      graph.setEdge(key, { width, height, labelpos: "c" });
    }
    return key;
  });

  dagre.layout(graph);

  const { width, height } = graph.graph();
  const nodes = document.nodes.map((node, index) => {
    const { x, y, width, height } = graph.node(`node-${index}`);
    if (x === undefined || y === undefined) throw new Error(`Layout did not position node "${node.id}".`);
    return { ...node, x: x - width / 2, y: y - height / 2, width, height };
  });
  const edges = document.edges.map((edge, index) => {
    const { points, x, y } = graph.edge(edgeKeys[index]);
    if (points === undefined) throw new Error(`Layout did not route edge "${edge.id}".`);
    return { ...edge, points, ...(x !== undefined && y !== undefined ? { labelPosition: { x, y } } : {}) };
  });

  return fitRoutedEdges({ width: width ?? 0, height: height ?? 0, nodes, edges });
}

function fitRoutedEdges({ width, height, nodes, edges }: DiagramLayout): DiagramLayout {
  let left = 0;
  let top = 0;
  let right = width;
  let bottom = height;

  // Dagre's graph bounds can omit bends that extend past the nodes and labels.
  for (const { points } of edges) {
    for (const { x, y } of points) {
      left = Math.min(left, x - margin);
      top = Math.min(top, y - margin);
      right = Math.max(right, x + margin);
      bottom = Math.max(bottom, y + margin);
    }
  }

  const size = { width: right - left, height: bottom - top };
  if (left === 0 && top === 0) return { ...size, nodes, edges };

  const translate = ({ x, y }: DiagramPoint) => ({ x: x - left, y: y - top });
  return {
    ...size,
    nodes: nodes.map((node) => ({ ...node, ...translate(node) })),
    edges: edges.map(({ points, labelPosition, ...edge }) => ({
      ...edge,
      points: points.map(translate),
      ...(labelPosition && { labelPosition: translate(labelPosition) }),
    })),
  };
}
