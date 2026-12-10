import type { FlowchartDocument } from "../flowchart/flowchartSchema";
import { type DiagramPoint, type DiagramSize, layoutDiagram } from "../flowchart/layoutDiagram";
import type { ErdColumn, ErdDocument, ErdRelation, ErdTable } from "./erdSchema";

export interface ErdLayoutOptions {
  readonly tableWidth?: number;
  readonly headerHeight?: number;
  readonly rowHeight?: number;
}

type ColumnLayout = ErdColumn & { readonly y: number; readonly height: number };
type TableLayout = Omit<ErdTable, "columns"> &
  DiagramPoint &
  DiagramSize & { readonly columns: readonly ColumnLayout[]; readonly headerHeight: number };

export interface ErdLayout extends DiagramSize {
  readonly tables: readonly TableLayout[];
  readonly relations: readonly (ErdRelation & { readonly points: readonly DiagramPoint[] })[];
}

const gutter = 12;

function fieldCenterY(table: TableLayout, columnId: string) {
  const field = table.columns.find(({ id }) => id === columnId);
  if (!field) {
    throw new Error(`Unknown field "${columnId}" in table "${table.id}". Validate the ERD before layout.`);
  }
  return field.y + field.height / 2;
}

function fieldRoute(table: TableLayout, columnId: string, boundary: DiagramPoint): DiagramPoint[] {
  const left = boundary.x <= table.x + table.width / 2;
  const x = left ? table.x : table.x + table.width;
  const lane = x + (left ? -gutter : gutter);
  const y = fieldCenterY(table, columnId);
  const points = [
    { x, y },
    { x: lane, y },
  ];

  // Dagre may enter at the top or bottom. Approach that side from outside the table.
  if (Math.abs(boundary.x - x) > 0.001) {
    const outsideY = boundary.y < table.y + table.height / 2 ? table.y - gutter : table.y + table.height + gutter;
    points.push({ x: lane, y: outsideY }, { x: boundary.x, y: outsideY }, boundary);
  }

  return points;
}

function selfReferenceRoute(table: TableLayout, relation: ErdRelation, offset: number): DiagramPoint[] {
  const x = table.x + table.width;
  const outerX = x + offset;
  const sourceY = fieldCenterY(table, relation.source.columnId);
  const targetY = fieldCenterY(table, relation.target.columnId);

  if (sourceY === targetY) {
    const turnY = sourceY - gutter / 2;
    const innerX = x + offset / 2;
    return [
      { x, y: sourceY },
      { x: outerX, y: sourceY },
      { x: outerX, y: turnY },
      { x: innerX, y: turnY },
      { x: innerX, y: targetY },
      { x, y: targetY },
    ];
  }

  return [
    { x, y: sourceY },
    { x: outerX, y: sourceY },
    { x: outerX, y: targetY },
    { x, y: targetY },
  ];
}

export function layoutErd(document: ErdDocument, options: ErdLayoutOptions = {}): ErdLayout {
  const { tableWidth = 220, headerHeight = 38, rowHeight = 30 } = options;
  for (const size of [tableWidth, headerHeight, rowHeight]) {
    if (!Number.isFinite(size) || size <= 0) {
      throw new RangeError("ERD dimensions must be finite positive numbers.");
    }
  }

  // Reuse the existing directed graph placement and adapt the routes to column ports.
  const graph: FlowchartDocument = {
    kind: "flowchart",
    version: 1,
    nodes: document.tables.map(({ id, name }) => ({ id, kind: "process", label: name })),
    edges: document.relations
      .filter(({ source, target }) => source.tableId !== target.tableId)
      .map(({ id, source, target }) => ({ id, source: source.tableId, target: target.tableId })),
  };
  const tableDefinitions = new Map(document.tables.map((table) => [table.id, table]));
  const base = layoutDiagram(graph, {
    direction: "left-to-right",
    nodeSize: ({ id }) => ({
      width: tableWidth,
      height: headerHeight + tableDefinitions.get(id)!.columns.length * rowHeight,
    }),
  });
  const tables = base.nodes.map(({ id, x, y, width, height }) => {
    const table = tableDefinitions.get(id)!;
    const columns = table.columns.map((column, index) => ({
      ...column,
      y: y + headerHeight + index * rowHeight,
      height: rowHeight,
    }));
    return { ...table, x, y, width, height, headerHeight, columns };
  });
  const placed = new Map(tables.map((table) => [table.id, table]));
  const routed = new Map(base.edges.map((edge) => [edge.id, edge.points]));
  const selfReferenceCounts = new Map<string, number>();
  for (const { source, target } of document.relations) {
    if (source.tableId === target.tableId) {
      selfReferenceCounts.set(source.tableId, (selfReferenceCounts.get(source.tableId) ?? 0) + 1);
    }
  }

  const nextLane = new Map<string, number>();
  const relations = document.relations.map((relation) => {
    const { source, target } = relation;
    const sourceTable = placed.get(source.tableId)!;

    if (source.tableId === target.tableId) {
      const lane = (nextLane.get(source.tableId) ?? 0) + 1;
      nextLane.set(source.tableId, lane);
      const offset = gutter + (gutter * lane) / (selfReferenceCounts.get(source.tableId)! + 1);
      return { ...relation, points: selfReferenceRoute(sourceTable, relation, offset) };
    }

    const points = routed.get(relation.id)!;
    const start = fieldRoute(sourceTable, source.columnId, points[0]);
    const end = fieldRoute(placed.get(target.tableId)!, target.columnId, points[points.length - 1]);
    return { ...relation, points: [...start, ...points.slice(1, -1), ...end.reverse()] };
  });

  return { width: base.width, height: base.height, tables, relations };
}
