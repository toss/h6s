import { describe, expect, test, vi } from "vitest";

import {
  type ChartInput,
  type ChartRow,
  type ChartSnapshot,
  type ChartSpecOf,
  createChart,
  replayChart,
} from "./index";

const input: ChartInput<ChartRow, ChartSpecOf<ChartRow, "bar">> = {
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

const emptyState = {
  selectedRowIds: [],
  selectedSeriesIds: [],
  hiddenSeriesIds: [],
  hiddenRowIds: [],
  drilldownNodeId: null,
};

function snapshot(state: unknown = emptyState) {
  return { schemaVersion: 1, ...input, state } as ChartSnapshot;
}

function json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

describe("createChart", () => {
  test("starts with an empty state", () => {
    const chart = createChart(input);

    expect(chart.getSnapshot()).toEqual(snapshot());
    expect(chart.getInitialSnapshot()).toBe(chart.getSnapshot());
    expect(chart.getEvents()).toEqual([]);
    expect(chart.getModel().y.domain).toEqual([0, 200]);
  });

  test("records a toggle as its confirmed result", () => {
    const chart = createChart(input);
    const toggle = { type: "series.visibility.toggle", seriesId: "online" } as const;

    expect(chart.dispatch(toggle)).toEqual({
      ok: true,
      event: { type: "series.visibility.set", seriesId: "online", visible: false },
    });
    expect(chart.getModel().y.domain).toEqual([0, 80]);
    chart.dispatch(toggle);

    expect(chart.getModel().y.domain).toEqual([0, 200]);
    expect(chart.getEvents()).toEqual([
      { type: "series.visibility.set", seriesId: "online", visible: false },
      { type: "series.visibility.set", seriesId: "online", visible: true },
    ]);
  });

  test("selects rows and series", () => {
    const chart = createChart(input);
    chart.dispatch({ type: "row.selection.toggle", rowId: "jan-on" });
    chart.dispatch({ type: "row.selection.set", rowId: "jan-off", selected: true });
    chart.dispatch({ type: "series.selection.toggle", seriesId: "offline" });
    chart.dispatch({ type: "row.selection.set", rowId: "jan-on", selected: false });

    expect(chart.getSnapshot().state).toEqual({
      ...emptyState,
      selectedRowIds: ["jan-off"],
      selectedSeriesIds: ["offline"],
    });
    expect(chart.getModel().series.map(({ selected, points }) => [selected, points[0].selected])).toEqual([
      [false, false],
      [true, true],
    ]);
  });

  test("does not record or announce a command that changes nothing", () => {
    const chart = createChart(input);
    const listener = vi.fn();
    const before = [chart.getSnapshot(), chart.getModel(), chart.getEvents()];
    chart.subscribe(listener);

    expect(chart.dispatch({ type: "series.visibility.set", seriesId: "online", visible: true })).toEqual({
      ok: true,
      event: null,
    });
    expect(listener).not.toHaveBeenCalled();
    expect([chart.getSnapshot(), chart.getModel(), chart.getEvents()]).toEqual(before);
    expect(chart.getModel()).toBe(before[1]);
  });

  test.each(
    [
      null,
      "series.visibility.toggle",
      {},
      { type: "unknown" },
      { type: "toString.set" },
      { type: "series.visibility.toggle" },
      { type: "series.visibility.toggle", seriesId: "unknown" },
      { type: "series.visibility.toggle", seriesId: 1 },
      { type: "series.visibility.toggle", seriesId: "online", visible: false },
      { type: "series.visibility.set", seriesId: "online" },
      { type: "series.visibility.set", seriesId: "online", visible: "false" },
      { type: "row.selection.toggle", rowId: "online" },
      { type: "row.visibility.toggle", rowId: "jan-on" },
      { type: "drilldown.set", nodeId: "jan-on" },
      { type: "drilldown.set", nodeId: null },
    ].map((command) => ({ command })),
  )("rejects $command without changing the chart", ({ command }) => {
    const chart = createChart(input);
    const listener = vi.fn();
    const before = chart.getSnapshot();
    chart.subscribe(listener);

    expect(chart.dispatch(command)).toEqual({ ok: false, message: expect.stringMatching(/^command/) });
    expect(chart.getSnapshot()).toBe(before);
    expect(chart.getEvents()).toEqual([]);
    expect(listener).not.toHaveBeenCalled();
  });

  test("notifies subscribers after the change until they unsubscribe", () => {
    const chart = createChart(input);
    const domains: unknown[] = [];
    const unsubscribe = chart.subscribe(() => domains.push(chart.getModel().y.domain));

    chart.dispatch({ type: "series.visibility.toggle", seriesId: "online" });
    unsubscribe();
    chart.dispatch({ type: "series.visibility.toggle", seriesId: "online" });

    expect(domains).toEqual([[0, 80]]);
  });

  test("restores a snapshot and starts a new event log", () => {
    const chart = createChart(input);
    chart.dispatch({ type: "series.visibility.toggle", seriesId: "online" });
    const restored = createChart(json(chart.getSnapshot()));

    expect(restored.getModel()).toEqual(chart.getModel());
    expect(restored.getEvents()).toEqual([]);
    expect(restored.getInitialSnapshot()).toEqual(chart.getSnapshot());
  });

  test("rejects invalid inputs and snapshots", () => {
    const state = snapshot().state;
    const invalid: unknown[] = [
      null,
      { ...input, data: { ...input.data, keyField: "missing" } },
      { ...snapshot(), schemaVersion: 2 },
      { ...snapshot(), extra: true },
      snapshot(null),
      snapshot({ ...state, hiddenSeriesIds: undefined }),
      snapshot({ ...state, hiddenSeriesIds: ["unknown"] }),
      snapshot({ ...state, selectedRowIds: ["jan-on", "jan-on"] }),
      snapshot({ ...state, selectedRowIds: [1] }),
      snapshot({ ...state, extra: [] }),
      snapshot({ ...state, hiddenRowIds: ["jan-on"] }),
      snapshot({ ...state, drilldownNodeId: "jan-on" }),
    ];
    for (const value of invalid) {
      expect(() => createChart(value as ChartSnapshot)).toThrow(TypeError);
    }
  });
});

describe("pie slices", () => {
  const chart = createChart({
    data: input.data,
    spec: {
      type: "pie",
      category: { field: "channel", type: "nominal" },
      value: { field: "revenue", type: "quantitative" },
    },
  });

  test("hides a slice and restores it from the log", () => {
    expect(chart.dispatch({ type: "row.visibility.toggle", rowId: "jan-on" })).toEqual({
      ok: true,
      event: { type: "row.visibility.set", rowId: "jan-on", visible: false },
    });
    expect(chart.getModel().slices.map(({ ratio }) => ratio)).toEqual([null, 1]);
    expect(replayChart(json(chart.getInitialSnapshot()), json(chart.getEvents()))).toEqual(chart.getSnapshot());
  });

  test("has no series to change", () => {
    expect(chart.dispatch({ type: "series.visibility.toggle", seriesId: "online" })).toMatchObject({ ok: false });
  });
});

describe("drilldown", () => {
  interface Node {
    id: string;
    parent: string | null;
    amount: number | null;
  }
  const chart = createChart<Node, ChartSpecOf<Node, "treemap">>({
    data: {
      keyField: "id",
      rows: [
        { id: "all", parent: null, amount: null },
        { id: "online", parent: "all", amount: null },
        { id: "app", parent: "online", amount: 3 },
      ],
    },
    spec: { type: "treemap", parent: { field: "parent" }, value: { field: "amount", type: "quantitative" } },
  });

  test("opens a node, returns to the root, and replays", () => {
    chart.dispatch({ type: "drilldown.set", nodeId: "online" });
    expect(chart.getModel().path.map(({ rowId }) => rowId)).toEqual(["all", "online"]);
    expect(chart.dispatch({ type: "drilldown.set", nodeId: "online" })).toEqual({ ok: true, event: null });
    expect(replayChart(json(chart.getInitialSnapshot()), json(chart.getEvents()))).toEqual(chart.getSnapshot());

    chart.dispatch({ type: "drilldown.set", nodeId: null });
    expect(chart.getModel().nodes).toHaveLength(3);
  });

  test("rejects an unknown or missing node", () => {
    expect(chart.dispatch({ type: "drilldown.set", nodeId: "unknown" })).toMatchObject({ ok: false });
    expect(chart.dispatch({ type: "drilldown.set" })).toMatchObject({ ok: false });
  });
});

describe("replayChart", () => {
  test("reaches the same state from a serialized snapshot and event log", () => {
    const chart = createChart(input);
    chart.dispatch({ type: "row.selection.toggle", rowId: "jan-off" });
    chart.dispatch({ type: "series.visibility.toggle", seriesId: "online" });
    chart.dispatch({ type: "row.selection.toggle", rowId: "jan-on" });
    chart.dispatch({ type: "row.selection.toggle", rowId: "jan-off" });

    const replayed = replayChart(json(chart.getInitialSnapshot()), json(chart.getEvents()));

    expect(replayed).toEqual(chart.getSnapshot());
    expect(createChart(replayed).getModel()).toEqual(chart.getModel());
  });

  test("continues from a snapshot that already has state", () => {
    const initial = snapshot({ ...emptyState, hiddenSeriesIds: ["online"] });
    const events = [{ type: "series.visibility.set", seriesId: "offline", visible: false }];
    expect(replayChart(initial, events).state.hiddenSeriesIds).toEqual(["online", "offline"]);
  });

  test("rejects requests and invalid events with their position", () => {
    const valid = { type: "row.selection.set", rowId: "jan-on", selected: true };
    expect(() => replayChart(snapshot(), [valid, { type: "row.selection.toggle", rowId: "jan-on" }])).toThrow(
      /events\[1\]/,
    );
    expect(() => replayChart(snapshot(), [{ ...valid, rowId: "unknown" }])).toThrow(/events\[0\]/);
    expect(() => replayChart(snapshot(), {})).toThrow(/events/);
    expect(() => replayChart(input as ChartSnapshot, [])).toThrow(TypeError);
  });
});
