"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";

import { assertChartInput } from "./assertChartInput";
import { carryState } from "./chartState";
import { type Chart, createChart } from "./createChart";
import type { ChartModel } from "./createChartModel";
import type { ChartInput, ChartRow, ChartValue } from "./types";

export interface UseChartResult<Row extends Record<keyof Row, ChartValue> = ChartRow> {
  readonly model: ChartModel<Row>;
  /** Use this to dispatch other commands or to save the snapshot and events. */
  readonly chart: Chart<Row>;
  /** Shows or hides a series. */
  readonly toggleSeries: (seriesId: string) => void;
  /** Selects or deselects a row. */
  readonly toggleRow: (rowId: string) => void;
}

/** Connects a chart created outside React. */
export function useChartStore<Row extends Record<keyof Row, ChartValue> = ChartRow>(
  chart: Chart<Row>,
): UseChartResult<Row> {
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
export function useChart<Row extends Record<keyof Row, ChartValue> = ChartRow>(
  input: ChartInput<Row>,
): UseChartResult<Row> {
  const committedChart = useRef<Chart<Row> | null>(null);

  const chart = useMemo(() => {
    const previous = committedChart.current;
    if (previous === null) {
      return createChart(input);
    }
    const next: unknown = input;
    assertChartInput(next);
    return createChart(carryState(next, previous.getSnapshot().state)) as unknown as Chart<Row>;
  }, [input]);

  useEffect(() => {
    committedChart.current = chart;
  }, [chart]);

  return useChartStore(chart);
}
