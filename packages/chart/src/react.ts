"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";

import { assertChartInput } from "./assertChartInput";
import { carryState } from "./chartState";
import { type Chart, createChart } from "./createChart";
import type { ChartModel } from "./createChartModel";
import type { ChartInput, ChartRow, ChartSpec, ChartValue } from "./types";

export interface UseChartResult<
  Row extends Record<keyof Row, ChartValue> = ChartRow,
  Spec extends ChartSpec<Row> = ChartSpec<Row>,
> {
  readonly model: ChartModel<Row, Spec["type"]>;
  /** Use this to dispatch other commands or to save the snapshot and events. */
  readonly chart: Chart<Row, Spec>;
  /** Shows or hides a series. */
  readonly toggleSeries: (seriesId: string) => void;
  /** Selects or deselects a row. */
  readonly toggleRow: (rowId: string) => void;
  /** Shows or hides a slice of a pie or donut chart. */
  readonly toggleSlice: (rowId: string) => void;
  /** Opens a node of a treemap or sunburst chart. Null returns to the root. */
  readonly drillDown: (nodeId: string | null) => void;
}

/** Connects a chart created outside React. */
export function useChartStore<
  Row extends Record<keyof Row, ChartValue> = ChartRow,
  Spec extends ChartSpec<Row> = ChartSpec<Row>,
>(chart: Chart<Row, Spec>): UseChartResult<Row, Spec> {
  const model = useSyncExternalStore(chart.subscribe, chart.getModel, chart.getModel);

  return useMemo(
    () => ({
      model,
      chart,
      toggleSeries: (seriesId) => {
        chart.dispatch({ type: "series.visibility.toggle", seriesId });
      },
      toggleRow: (rowId) => {
        chart.dispatch({ type: "row.selection.toggle", rowId });
      },
      toggleSlice: (rowId) => {
        chart.dispatch({ type: "row.visibility.toggle", rowId });
      },
      drillDown: (nodeId) => {
        chart.dispatch({ type: "drilldown.set", nodeId });
      },
    }),
    [chart, model],
  );
}

/**
 * Creates a chart for this component. Throws a TypeError while rendering when the input is invalid.
 *
 * A new input object creates a new chart. Hidden and selected IDs that still exist carry over,
 * and the event log starts again.
 */
export function useChart<
  Row extends Record<keyof Row, ChartValue> = ChartRow,
  Spec extends ChartSpec<Row> = ChartSpec<Row>,
>(input: ChartInput<Row, Spec>): UseChartResult<Row, Spec> {
  const committedChart = useRef<Chart<Row, Spec> | null>(null);

  const chart = useMemo(() => {
    const previous = committedChart.current;
    if (previous === null) {
      return createChart(input);
    }
    const next: unknown = input;
    assertChartInput(next);
    return createChart(carryState(next, previous.getSnapshot().state)) as unknown as Chart<Row, Spec>;
  }, [input]);

  useEffect(() => {
    committedChart.current = chart;
  }, [chart]);

  return useChartStore(chart);
}
