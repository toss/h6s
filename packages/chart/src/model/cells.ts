import type { ChartData, ChartRow, ChartSpec, ChartValue } from "../types";
import {
  type ChartAxis,
  type ChartState,
  type Range,
  createAxis,
  createExtent,
  createOrder,
  readNumbers,
} from "./shared";

type SpecOf<Type extends ChartSpec["type"]> = Extract<ChartSpec, { type: Type }>;

export interface HeatmapCell<Row = ChartRow> {
  readonly rowId: string;
  readonly row: Readonly<Row>;
  readonly x: ChartValue;
  readonly y: ChartValue;
  readonly value: number | null;
  readonly selected: boolean;
}

export interface HeatmapModel<Row = ChartRow> {
  readonly type: "heatmap";
  readonly x: ChartAxis;
  readonly y: ChartAxis;
  readonly value: { readonly domain: Range };
  /** Leaves out rows whose time or number is missing on either axis. */
  readonly cells: readonly HeatmapCell<Row>[];
}

const boxStats = ["min", "q1", "median", "q3", "max"] as const;

export interface BoxplotBox<Row = ChartRow> {
  readonly rowId: string;
  readonly row: Readonly<Row>;
  readonly category: ChartValue;
  /** Null when any statistic is missing. */
  readonly stats: Readonly<Record<(typeof boxStats)[number], number>> | null;
  readonly selected: boolean;
}

export interface BoxplotModel<Row = ChartRow> {
  readonly type: "boxplot";
  readonly category: ChartAxis;
  readonly value: { readonly domain: Range };
  readonly boxes: readonly BoxplotBox<Row>[];
}

const prices = ["open", "high", "low", "close"] as const;

export interface Candle<Row = ChartRow> {
  readonly rowId: string;
  readonly row: Readonly<Row>;
  readonly x: ChartValue;
  /** Null when any price is missing. */
  readonly prices: Readonly<Record<(typeof prices)[number], number>> | null;
  readonly selected: boolean;
}

export interface CandlestickModel<Row = ChartRow> {
  readonly type: "candlestick";
  readonly x: ChartAxis;
  readonly y: { readonly domain: Range };
  /** In x order. Leaves out rows whose time or number is missing on the x axis. */
  readonly candles: readonly Candle<Row>[];
}

export function createHeatmapModel(
  { keyField, rows }: ChartData,
  spec: SpecOf<"heatmap">,
  state: Partial<ChartState>,
): HeatmapModel {
  const selectedRowIds = new Set(state.selectedRowIds);
  const x = createAxis(rows, spec.x);
  const y = createAxis(rows, spec.y);
  const xOrderOf = createOrder(x);
  const yOrderOf = createOrder(y);
  const cells = rows
    .filter((row) => xOrderOf(row[spec.x.field]) !== undefined && yOrderOf(row[spec.y.field]) !== undefined)
    .map((row) => {
      const rowId = row[keyField] as string;
      return {
        rowId,
        row,
        x: row[spec.x.field],
        y: row[spec.y.field],
        value: row[spec.value.field] as number | null,
        selected: selectedRowIds.has(rowId),
      };
    });
  return {
    type: spec.type,
    x,
    y,
    value: { domain: createExtent(cells.flatMap(({ value }) => value ?? [])) },
    cells,
  };
}

export function createBoxplotModel(
  { keyField, rows }: ChartData,
  spec: SpecOf<"boxplot">,
  state: Partial<ChartState>,
): BoxplotModel {
  const selectedRowIds = new Set(state.selectedRowIds);
  const boxes = rows.map((row) => {
    const rowId = row[keyField] as string;
    return {
      rowId,
      row,
      category: row[spec.category.field],
      stats: readNumbers(row, spec, boxStats),
      selected: selectedRowIds.has(rowId),
    };
  });
  return {
    type: spec.type,
    category: createAxis(rows, spec.category),
    value: { domain: createExtent(boxes.flatMap(({ stats }) => (stats ? Object.values(stats) : []))) },
    boxes,
  };
}

export function createCandlestickModel(
  { keyField, rows }: ChartData,
  spec: SpecOf<"candlestick">,
  state: Partial<ChartState>,
): CandlestickModel {
  const selectedRowIds = new Set(state.selectedRowIds);
  const x = createAxis(rows, spec.x);
  const orderOf = createOrder(x);
  const candles = rows
    .filter((row) => orderOf(row[spec.x.field]) !== undefined)
    .sort((a, b) => orderOf(a[spec.x.field])! - orderOf(b[spec.x.field])!)
    .map((row) => {
      const rowId = row[keyField] as string;
      return {
        rowId,
        row,
        x: row[spec.x.field],
        prices: readNumbers(row, spec, prices),
        selected: selectedRowIds.has(rowId),
      };
    });
  return {
    type: spec.type,
    x,
    y: { domain: createExtent(candles.flatMap((candle) => (candle.prices ? Object.values(candle.prices) : []))) },
    candles,
  };
}
