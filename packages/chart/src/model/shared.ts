import type { ChartRow, ChartValue, FieldBinding } from "../types";

export type Range = readonly [low: number, high: number];

export interface ChartState {
  readonly selectedRowIds: readonly string[];
  readonly selectedSeriesIds: readonly string[];
  readonly hiddenSeriesIds: readonly string[];
  /** Hidden slices of a pie or donut chart. */
  readonly hiddenRowIds: readonly string[];
  /** The node a treemap or sunburst chart is drilled into, or null for the root. */
  readonly drilldownNodeId: string | null;
}

export interface ChartAxis {
  readonly type: FieldBinding["type"];
  /** Every distinct value in axis order. */
  readonly domain: readonly ChartValue[];
}

/** Categories keep first-appearance order. Times and numbers sort ascending and leave out missing values. */
export function createAxis(rows: readonly ChartRow[], { field, type }: FieldBinding): ChartAxis {
  const values = [...new Set(rows.map((row) => row[field]))];
  if (type === "nominal" || type === "ordinal") {
    return { type, domain: values };
  }
  return { type, domain: values.filter((value) => typeof value === "number").sort((a, b) => a - b) };
}

/** Returns the position of a value on an axis, or undefined when the axis leaves it out. */
export function createOrder({ domain }: ChartAxis): (value: ChartValue) => number | undefined {
  const order = new Map(domain.map((value, index) => [value, index]));
  return (value) => order.get(value);
}

/** Returns [0, 0] when there are no values. */
export function createExtent(values: Iterable<number>): Range {
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const value of values) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  return low <= high ? [low, high] : [0, 0];
}

/** Reads fields that validation has already limited to numbers and null. Returns null when any is missing. */
export function readNumbers<Key extends string>(
  row: ChartRow,
  bindings: Readonly<Record<Key, { field: string }>>,
  keys: readonly Key[],
): Readonly<Record<Key, number>> | null {
  const entries = keys.map((key) => [key, row[bindings[key].field]] as const);
  return entries.some(([, value]) => value === null) ? null : (Object.fromEntries(entries) as Record<Key, number>);
}
