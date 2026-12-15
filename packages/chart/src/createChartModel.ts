import type { ChartInput, ChartRow, ChartSpec, ChartValue, FieldBinding } from "./types";

type CartesianSpec = Extract<ChartSpec, { type: "line" | "bar" | "area" }>;
type Range = readonly [low: number, high: number];

export interface ChartState {
  readonly selectedRowIds: readonly string[];
  readonly selectedSeriesIds: readonly string[];
  readonly hiddenSeriesIds: readonly string[];
}

export interface ChartPoint<Row = ChartRow> {
  readonly rowId: string;
  readonly row: Readonly<Row>;
  readonly x: ChartValue;
  readonly y: number | null;
  /** The y values this point covers, or null when it has nothing to draw. */
  readonly range: Range | null;
  readonly selected: boolean;
}

export interface ChartSeries<Row = ChartRow> {
  readonly id: string;
  readonly visible: boolean;
  readonly selected: boolean;
  readonly points: readonly ChartPoint<Row>[];
}

export interface ChartModel<Row = ChartRow> {
  readonly type: CartesianSpec["type"];
  readonly x: {
    readonly type: FieldBinding["type"];
    /** Every distinct x value in axis order. */
    readonly domain: readonly ChartValue[];
  };
  readonly y: { readonly domain: Range };
  readonly series: readonly ChartSeries<Row>[];
}

function isCartesian(spec: ChartSpec): spec is CartesianSpec {
  return spec.type === "line" || spec.type === "bar" || spec.type === "area";
}

function createXDomain(rows: readonly ChartRow[], { field, type }: FieldBinding): ChartValue[] {
  const values = new Set(rows.map((row) => row[field]));
  if (type === "nominal" || type === "ordinal") {
    return [...values];
  }
  return [...values].filter((value) => typeof value === "number").sort((a, b) => a - b);
}

/** Returns a function that places values in call order. Negative values stack below zero. */
function createStack(): (x: ChartValue, y: number) => Range {
  const extents = new Map<ChartValue, Range>();
  return (x, y) => {
    const [low, high] = extents.get(x) ?? [0, 0];
    const range: Range = y < 0 ? [low + y, low] : [high, high + y];
    extents.set(x, [Math.min(low, range[0]), Math.max(high, range[1])]);
    return range;
  };
}

function createYDomain(series: readonly ChartSeries[], includeZero: boolean): Range {
  let low = includeZero ? 0 : Number.POSITIVE_INFINITY;
  let high = includeZero ? 0 : Number.NEGATIVE_INFINITY;
  for (const { points } of series) {
    for (const { range } of points) {
      if (range !== null) {
        low = Math.min(low, range[0]);
        high = Math.max(high, range[1]);
      }
    }
  }
  return low <= high ? [low, high] : [0, 0];
}

function createCartesianModel(
  { keyField, rows }: ChartInput["data"],
  spec: CartesianSpec,
  state: Partial<ChartState>,
): ChartModel {
  const xDomain = createXDomain(rows, spec.x);
  const xOrder = new Map(xDomain.map((value, index) => [value, index]));
  const orderOf = (row: ChartRow) => xOrder.get(row[spec.x.field]) ?? xDomain.length;

  const rowsBySeries = new Map<string, ChartRow[]>();
  for (const row of rows) {
    const seriesId = spec.series ? (row[spec.series.field] as string) : spec.y.field;
    const seriesRows = rowsBySeries.get(seriesId);
    if (seriesRows) {
      seriesRows.push(row);
    } else {
      rowsBySeries.set(seriesId, [row]);
    }
  }

  const selectedRowIds = new Set(state.selectedRowIds);
  const selectedSeriesIds = new Set(state.selectedSeriesIds);
  const hiddenSeriesIds = new Set(state.hiddenSeriesIds);
  const stack = spec.stack === "stacked" ? createStack() : undefined;

  function createRange(x: ChartValue, y: number): Range {
    if (stack) {
      return stack(x, y);
    }
    return spec.type === "line" ? [y, y] : [Math.min(0, y), Math.max(0, y)];
  }

  const series = [...rowsBySeries].map(([id, seriesRows]): ChartSeries => {
    const visible = !hiddenSeriesIds.has(id);
    const points = seriesRows
      .sort((a, b) => orderOf(a) - orderOf(b))
      .map((row): ChartPoint => {
        const rowId = row[keyField] as string;
        const x = row[spec.x.field];
        const y = row[spec.y.field] as number | null;
        const drawable = visible && y !== null && xOrder.has(x);
        return { rowId, row, x, y, range: drawable ? createRange(x, y) : null, selected: selectedRowIds.has(rowId) };
      });
    return { id, visible, selected: selectedSeriesIds.has(id), points };
  });

  return {
    type: spec.type,
    x: { type: spec.x.type, domain: xDomain },
    y: { domain: createYDomain(series, spec.type !== "line") },
    series,
  };
}

/**
 * Derives what a renderer needs to draw a line, bar, or area chart.
 * Check untrusted input with `assertChartInput` first.
 */
export function createChartModel<Row extends Record<keyof Row, ChartValue> = ChartRow>(
  input: ChartInput<Row>,
  state: Partial<ChartState> = {},
): ChartModel<Row> {
  // Field names were checked against Row by ChartInput, so the calculation can read rows dynamically.
  const { data, spec } = input as unknown as ChartInput;
  if (!isCartesian(spec)) {
    throw new TypeError(`createChartModel does not support ${spec.type} charts yet`);
  }
  return createCartesianModel(data, spec, state) as unknown as ChartModel<Row>;
}
