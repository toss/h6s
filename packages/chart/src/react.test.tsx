// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, test } from "vitest";

import { type ChartInput, type ChartRow, type ChartSpecOf, createChart, replayChart } from "./index";
import { useChart, useChartStore } from "./react";

type SeriesInput = ChartInput<ChartRow, ChartSpecOf<ChartRow, "line" | "bar">>;

const input: SeriesInput = {
  data: {
    keyField: "id",
    rows: [
      { id: "jan-on", month: "1월", channel: "online", revenue: 120 },
      { id: "jan-off", month: "1월", channel: "offline", revenue: 80 },
    ],
  },
  spec: {
    type: "bar",
    x: { field: "month", type: "ordinal" },
    y: { field: "revenue", type: "quantitative" },
    series: { field: "channel" },
    stack: "stacked",
  },
};

afterEach(cleanup);

describe("useChart", () => {
  test("re-renders with the model of the new state", () => {
    const { result } = renderHook(() => useChart(input), { wrapper: StrictMode });
    expect(result.current.model.y.domain).toEqual([0, 200]);

    act(() => result.current.toggleSeries("online"));
    act(() => result.current.toggleRow("jan-off"));

    expect(result.current.model.y.domain).toEqual([0, 80]);
    expect(result.current.model.series[1].points[0].selected).toBe(true);
    expect(result.current.chart.getEvents()).toHaveLength(2);
  });

  test("keeps the same result when nothing changed", () => {
    const { result, rerender } = renderHook(() => useChart(input));
    const before = result.current;
    rerender();
    expect(result.current).toBe(before);
  });

  test("keeps the state when only the spec changes and starts a new log", () => {
    const { result, rerender } = renderHook((props: SeriesInput) => useChart(props), { initialProps: input });
    act(() => result.current.toggleSeries("online"));
    act(() => result.current.toggleRow("jan-off"));

    const line: SeriesInput = {
      data: input.data,
      spec: {
        type: "line",
        x: { field: "month", type: "ordinal" },
        y: { field: "revenue", type: "quantitative" },
        series: { field: "channel" },
      },
    };
    rerender(line);

    expect(result.current.model.type).toBe("line");
    expect(result.current.model.series.map(({ visible }) => visible)).toEqual([false, true]);
    expect(result.current.chart.getSnapshot().state.selectedRowIds).toEqual(["jan-off"]);
    expect(result.current.chart.getEvents()).toEqual([]);
    expect(result.current.chart.getInitialSnapshot()).toBe(result.current.chart.getSnapshot());
  });

  test("drops state for rows and series that disappeared", () => {
    const { result, rerender } = renderHook((props: SeriesInput) => useChart(props), { initialProps: input });
    act(() => result.current.toggleSeries("online"));
    act(() => result.current.toggleRow("jan-on"));
    act(() => result.current.toggleRow("jan-off"));

    rerender({ ...input, data: { ...input.data, rows: [input.data.rows[1]] } });

    expect(result.current.chart.getSnapshot().state).toEqual({
      selectedRowIds: ["jan-off"],
      selectedSeriesIds: [],
      hiddenSeriesIds: [],
      hiddenRowIds: [],
      drilldownNodeId: null,
    });
  });

  test("drops state that the new chart type cannot show", () => {
    const { result, rerender } = renderHook((props: ChartInput) => useChart(props), {
      initialProps: {
        data: input.data,
        spec: {
          type: "pie",
          category: { field: "channel", type: "nominal" },
          value: { field: "revenue", type: "quantitative" },
        },
      },
    });
    act(() => result.current.toggleSlice("jan-on"));
    act(() => result.current.toggleRow("jan-off"));
    expect(result.current.model).toMatchObject({ type: "pie", total: 80 });

    rerender(input);
    expect(result.current.chart.getSnapshot().state).toMatchObject({ hiddenRowIds: [], selectedRowIds: ["jan-off"] });
  });

  test("keeps the state when the input is recreated on every render", () => {
    const { result, rerender } = renderHook(() => useChart({ ...input }), { wrapper: StrictMode });
    act(() => result.current.toggleSeries("online"));
    rerender();
    act(() => result.current.toggleRow("jan-off"));

    expect(result.current.chart.getSnapshot().state).toMatchObject({
      hiddenSeriesIds: ["online"],
      selectedRowIds: ["jan-off"],
    });
  });

  test("renders on the server", () => {
    function Total() {
      return <p>{useChart(input).model.y.domain[1]}</p>;
    }
    expect(renderToString(<Total />)).toBe("<p>200</p>");
  });
});

describe("useChartStore", () => {
  test("follows commands dispatched outside React", () => {
    const chart = createChart(input);
    const { result } = renderHook(() => useChartStore(chart));

    act(() => {
      chart.dispatch({ type: "series.visibility.toggle", seriesId: "online" });
    });

    expect(result.current.model).toBe(chart.getModel());
    expect(result.current.model.y.domain).toEqual([0, 80]);
  });

  test("shows a chart restored from its log", () => {
    const chart = createChart(input);
    chart.dispatch({ type: "series.visibility.toggle", seriesId: "online" });
    const restored = createChart(replayChart(chart.getInitialSnapshot(), chart.getEvents()));

    expect(renderHook(() => useChartStore(restored)).result.current.model).toEqual(chart.getModel());
  });
});
