import type { ChartData, ChartRow, ChartSpec } from "../types";
import type { ChartState, Range } from "./shared";

export interface HierarchyNode<Row = ChartRow> {
  readonly rowId: string;
  readonly row: Readonly<Row>;
  readonly parentId: string | null;
  /** The distance from the current node, which is 0. */
  readonly depth: number;
  readonly leaf: boolean;
  /** A leaf's own value, or the sum of a branch's leaves. The branch's original value stays in `row`. */
  readonly value: number;
  /** The share of the current node this node covers, from 0 to 1. Null when every leaf is zero. */
  readonly range: Range | null;
  readonly selected: boolean;
}

export interface HierarchyModel<Row = ChartRow> {
  readonly type: "treemap" | "sunburst";
  /** The rows from the root to the current node. */
  readonly path: readonly { readonly rowId: string; readonly row: Readonly<Row> }[];
  /** The current node and its descendants. Each parent comes before its children. */
  readonly nodes: readonly HierarchyNode<Row>[];
}

export function createHierarchyModel(
  { keyField, rows }: ChartData,
  spec: Extract<ChartSpec, { type: "treemap" | "sunburst" }>,
  state: Partial<ChartState>,
): HierarchyModel {
  const idOf = (row: ChartRow) => row[keyField] as string;
  const parentOf = (row: ChartRow) => row[spec.parent.field] as string | null;

  const rowsById = new Map(rows.map((row) => [idOf(row), row]));
  const childrenById = new Map<string | null, ChartRow[]>();
  for (const row of rows) {
    const siblings = childrenById.get(parentOf(row));
    if (siblings) {
      siblings.push(row);
    } else {
      childrenById.set(parentOf(row), [row]);
    }
  }

  const current = state.drilldownNodeId == null ? childrenById.get(null)?.[0] : rowsById.get(state.drilldownNodeId);
  if (current === undefined) {
    return { type: spec.type, path: [], nodes: [] };
  }

  const path: { rowId: string; row: ChartRow }[] = [];
  for (let row: ChartRow | undefined = current; row !== undefined; ) {
    path.push({ rowId: idOf(row), row });
    const parentId = parentOf(row);
    row = parentId === null ? undefined : rowsById.get(parentId);
  }

  // Walk with an explicit stack so a deep hierarchy cannot overflow the call stack.
  const ordered: { row: ChartRow; depth: number }[] = [];
  const pending = [{ row: current, depth: 0 }];
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    const { row, depth } = next;
    ordered.push(next);
    const children = childrenById.get(idOf(row)) ?? [];
    for (let index = children.length - 1; index >= 0; index--) {
      pending.push({ row: children[index], depth: depth + 1 });
    }
  }

  const currentId = idOf(current);
  const values = new Map<string, number>();
  for (const { row } of [...ordered].reverse()) {
    const id = idOf(row);
    const value = childrenById.has(id) ? values.get(id)! : (row[spec.value.field] as number);
    values.set(id, value);
    const parentId = parentOf(row);
    if (id !== currentId && parentId !== null) {
      values.set(parentId, (values.get(parentId) ?? 0) + value);
    }
  }

  const total = values.get(currentId)!;
  const selectedRowIds = new Set(state.selectedRowIds);
  // The start of the next child under each parent, measured in leaf values.
  const offsets = new Map<string | null, number>();
  const nodes = ordered.map(({ row, depth }): HierarchyNode => {
    const rowId = idOf(row);
    const parentId = parentOf(row);
    const value = values.get(rowId)!;
    const start = depth === 0 ? 0 : offsets.get(parentId)!;
    offsets.set(rowId, start);
    offsets.set(parentId, start + value);
    return {
      rowId,
      row,
      parentId,
      depth,
      leaf: !childrenById.has(rowId),
      value,
      range: total > 0 ? [start / total, (start + value) / total] : null,
      selected: selectedRowIds.has(rowId),
    };
  });
  return { type: spec.type, path: path.reverse(), nodes };
}
