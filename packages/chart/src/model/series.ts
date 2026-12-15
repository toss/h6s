import type { ChartData, ChartRow, ChartSpec, ChartValue, FieldBinding, Quantitative, SeriesBinding } from "../types";
import { type ChartAxis, type ChartState, type Range, createAxis, createExtent, createOrder } from "./shared";

type SpecOf<Type extends ChartSpec["type"]> = Extract<ChartSpec, { type: Type }>;
type CartesianSpec = SpecOf<"line"> | SpecOf<"bar" | "area">;

export interface ChartPoint<Row = ChartRow> {
  readonly rowId: string;
  readonly row: Readonly<Row>;
  readonly x: ChartValue;
  readonly y: number | null;
  /** The y values this point covers, or null when it has nothing to draw. */
  readonly range: Range | null;
  readonly selected: boolean;
}

export interface ChartSeries<Row = ChartRow, Point = ChartPoint<Row>> {
  readonly id: string;
  readonly visible: boolean;
  readonly selected: boolean;
  readonly points: readonly Point[];
}

export interface CartesianModel<Row = ChartRow> {
  readonly type: "line" | "bar" | "area";
  readonly x: ChartAxis;
  readonly y: { readonly domain: Range };
  readonly series: readonly ChartSeries<Row>[];
}

export interface ScatterPoint<Row = ChartRow> extends ChartPoint<Row> {
  /** Null when the value is missing or the spec has no size mapping. */
  readonly size: number | null;
}

export interface ScatterModel<Row = ChartRow> {
  readonly type: "scatter" | "bubble";
  readonly x: ChartAxis;
  readonly y: { readonly domain: Range };
  /** Null when the spec has no size mapping. */
  readonly size: { readonly domain: Range } | null;
  readonly series: readonly ChartSeries<Row, ScatterPoint<Row>>[];
}

export interface RadarPoint<Row = ChartRow> {
  readonly rowId: string;
  readonly row: Readonly<Row>;
  readonly category: ChartValue;
  readonly value: number | null;
  readonly selected: boolean;
}

export interface RadarModel<Row = ChartRow> {
  readonly type: "radar";
  readonly category: ChartAxis;
  readonly value: { readonly domain: Range };
  readonly series: readonly ChartSeries<Row, RadarPoint<Row>>[];
}

interface SeriesBindings {
  x: FieldBinding;
  y: Quantitative<ChartRow>;
  series?: SeriesBinding<ChartRow>;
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

function createSeries(
  { keyField, rows }: ChartData,
  bindings: SeriesBindings,
  axis: ChartAxis,
  state: Partial<ChartState>,
  createRange: (x: ChartValue, y: number) => Range,
): ChartSeries[] {
  const orderOf = createOrder(axis);
  const sortKey = (row: ChartRow) => orderOf(row[bindings.x.field]) ?? axis.domain.length;

  const rowsBySeries = new Map<string, ChartRow[]>();
  for (const row of rows) {
    const seriesId = bindings.series ? (row[bindings.series.field] as string) : bindings.y.field;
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

  return [...rowsBySeries].map(([id, seriesRows]) => {
    const visible = !hiddenSeriesIds.has(id);
    const points = seriesRows
      .sort((a, b) => sortKey(a) - sortKey(b))
      .map((row): ChartPoint => {
        const rowId = row[keyField] as string;
        const x = row[bindings.x.field];
        const y = row[bindings.y.field] as number | null;
        const drawable = visible && y !== null && orderOf(x) !== undefined;
        return { rowId, row, x, y, range: drawable ? createRange(x, y) : null, selected: selectedRowIds.has(rowId) };
      });
    return { id, visible, selected: selectedSeriesIds.has(id), points };
  });
}

function createRangeExtent(series: readonly ChartSeries[], includeZero: boolean): Range {
  const values = series.flatMap(({ points }) => points.flatMap(({ range }) => range ?? []));
  return createExtent(includeZero ? [0, ...values] : values);
}

function toSinglePoint(_: ChartValue, y: number): Range {
  return [y, y];
}

function fromZero(_: ChartValue, y: number): Range {
  return [Math.min(0, y), Math.max(0, y)];
}

export function createCartesianModel(data: ChartData, spec: CartesianSpec, state: Partial<ChartState>): CartesianModel {
  const x = createAxis(data.rows, spec.x);
  const isLine = spec.type === "line";
  const createRange = spec.stack === "stacked" ? createStack() : isLine ? toSinglePoint : fromZero;
  const series = createSeries(data, spec, x, state, createRange);
  return { type: spec.type, x, y: { domain: createRangeExtent(series, !isLine) }, series };
}

export function createScatterModel(
  data: ChartData,
  spec: SpecOf<"scatter" | "bubble">,
  state: Partial<ChartState>,
): ScatterModel {
  const x = createAxis(data.rows, spec.x);
  const base = createSeries(data, spec, x, state, toSinglePoint);
  const sizeField = spec.size?.field;
  const series = base.map(({ points, ...rest }) => ({
    ...rest,
    points: points.map((point) => ({
      ...point,
      size: sizeField === undefined ? null : (point.row[sizeField] as number | null),
    })),
  }));
  const sizes = series.flatMap(({ points }) =>
    points.flatMap(({ range, size }) => (range === null || size === null ? [] : size)),
  );
  return {
    type: spec.type,
    x,
    y: { domain: createRangeExtent(base, false) },
    size: sizeField === undefined ? null : { domain: createExtent(sizes) },
    series,
  };
}

export function createRadarModel(data: ChartData, spec: SpecOf<"radar">, state: Partial<ChartState>): RadarModel {
  const category = createAxis(data.rows, spec.category);
  const bindings = { x: spec.category, y: spec.value, series: spec.series };
  const base = createSeries(data, bindings, category, state, fromZero);
  const series = base.map(({ points, ...rest }) => ({
    ...rest,
    points: points.map(({ rowId, row, x, y, selected }) => ({ rowId, row, category: x, value: y, selected })),
  }));
  return { type: spec.type, category, value: { domain: createRangeExtent(base, true) }, series };
}
