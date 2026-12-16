import type { ChartData, ChartRow, ChartSpec, ChartValue } from "../types";
import type { ChartState, Range } from "./shared";

export interface PieSlice<Row = ChartRow> {
  readonly rowId: string;
  readonly row: Readonly<Row>;
  readonly category: ChartValue;
  readonly value: number | null;
  /** The share of the whole from 0 to 1, or null when there is nothing to draw. */
  readonly ratio: number | null;
  /** Where the slice starts and ends on the circle, from 0 to 1. */
  readonly range: Range | null;
  readonly visible: boolean;
  readonly selected: boolean;
}

export interface PieModel<Row = ChartRow> {
  readonly type: "pie" | "donut";
  /** The sum of the visible slices. */
  readonly total: number;
  readonly slices: readonly PieSlice<Row>[];
}

export function createPieModel(
  { keyField, rows }: ChartData,
  spec: Extract<ChartSpec, { type: "pie" | "donut" }>,
  state: Partial<ChartState>,
): PieModel {
  const selectedRowIds = new Set(state.selectedRowIds);
  const hiddenRowIds = new Set(state.hiddenRowIds);

  let total = 0;
  const slices = rows.map((row) => {
    const rowId = row[keyField] as string;
    const value = row[spec.value.field] as number | null;
    const visible = !hiddenRowIds.has(rowId);
    const start = total;
    total += visible && value !== null ? value : 0;
    return { rowId, row, category: row[spec.category.field], value, visible, start, end: total };
  });

  return {
    type: spec.type,
    total,
    slices: slices.map(({ start, end, ...slice }) => {
      const { rowId, value, visible } = slice;
      const drawable = visible && value !== null && total > 0;
      return {
        ...slice,
        ratio: drawable ? value / total : null,
        range: drawable ? [start / total, end / total] : null,
        selected: selectedRowIds.has(rowId),
      };
    }),
  };
}
