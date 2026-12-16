import { describe, expect, test } from "vitest";

import {
  type ChartInput,
  type ChartRow,
  type ChartSpecOf,
  type ChartState,
  assertChartInput,
  createChartModel,
} from "./index";

const quantitative = (field: string) => ({ field, type: "quantitative" }) as const;
const nominal = (field: string) => ({ field, type: "nominal" }) as const;

function model<Type extends ChartInput["spec"]["type"]>(
  rows: readonly ChartRow[],
  spec: ChartSpecOf<ChartRow, Type>,
  state?: Partial<ChartState>,
) {
  const input: ChartInput<ChartRow, ChartSpecOf<ChartRow, Type>> = { data: { keyField: "id", rows }, spec };
  assertChartInput(input);
  return createChartModel(input, state);
}

describe("scatter and bubble", () => {
  const rows = [
    { id: "a", age: 30, spend: 10, visits: 4, group: "x" },
    { id: "b", age: 20, spend: -5, visits: null, group: "y" },
    { id: "c", age: 40, spend: null, visits: 100, group: "x" },
  ];
  const spec = {
    type: "bubble",
    x: quantitative("age"),
    y: quantitative("spend"),
    series: { field: "group" },
  } as const;

  test("fits both axes and the size to drawable points", () => {
    const result = model(rows, { ...spec, size: quantitative("visits") });
    expect([result.x.domain, result.y.domain, result.size?.domain]).toEqual([
      [20, 30, 40],
      [-5, 10],
      [4, 4],
    ]);
    expect(result.series.flatMap(({ points }) => points.map(({ rowId, size }) => [rowId, size]))).toEqual([
      ["a", 4],
      ["c", 100],
      ["b", null],
    ]);
  });

  test("leaves hidden series out of every domain and works without a size", () => {
    const hidden = { hiddenSeriesIds: ["x"] };
    expect(model(rows, { ...spec, size: quantitative("visits") }, hidden).size?.domain).toEqual([0, 0]);
    expect(model(rows, { ...spec, type: "scatter" }, hidden)).toMatchObject({ size: null, y: { domain: [-5, -5] } });
  });
});

describe("pie and donut", () => {
  const rows = [
    { id: "a", name: "A", value: 1 },
    { id: "b", name: "B", value: null },
    { id: "c", name: "C", value: 3 },
    { id: "d", name: "D", value: 0 },
  ];
  const spec = { type: "pie", category: nominal("name"), value: quantitative("value") } as const;

  test("splits the whole in row order and keeps missing values apart from zero", () => {
    const result = model(rows, spec, { selectedRowIds: ["c"] });
    expect(result.total).toBe(4);
    expect(result.slices.map(({ ratio, range, selected }) => [ratio, range, selected])).toEqual([
      [0.25, [0, 0.25], false],
      [null, null, false],
      [0.75, [0.25, 1], true],
      [0, [1, 1], false],
    ]);
  });

  test("recalculates shares without hidden slices", () => {
    const result = model(rows, { ...spec, type: "donut" }, { hiddenRowIds: ["a"] });
    expect(result.total).toBe(3);
    expect(result.slices.map(({ visible, ratio }) => [visible, ratio])).toEqual([
      [false, null],
      [true, null],
      [true, 1],
      [true, 0],
    ]);
  });

  test("has nothing to draw when the total is zero", () => {
    expect(model([rows[3]], spec)).toMatchObject({ total: 0, slices: [{ ratio: null, range: null }] });
    expect(model([], spec)).toMatchObject({ total: 0, slices: [] });
  });
});

test("radar aligns series to the categories and includes zero", () => {
  const rows = [
    { id: "a1", axis: "Speed", score: 4, team: "a" },
    { id: "a2", axis: "Power", score: 6, team: "a" },
    { id: "b2", axis: "Power", score: 9, team: "b" },
    { id: "b1", axis: "Speed", score: null, team: "b" },
  ];
  const spec = {
    type: "radar",
    category: nominal("axis"),
    value: quantitative("score"),
    series: { field: "team" },
  } as const;

  const result = model(rows, spec);
  expect(result.category.domain).toEqual(["Speed", "Power"]);
  expect(result.value.domain).toEqual([0, 9]);
  expect(result.series[1].points).toEqual([
    { rowId: "b1", row: rows[3], category: "Speed", value: null, selected: false },
    { rowId: "b2", row: rows[2], category: "Power", value: 9, selected: false },
  ]);
  expect(model(rows, spec, { hiddenSeriesIds: ["b"] }).value.domain).toEqual([0, 6]);
});

test("heatmap keeps missing cells and leaves out rows that are off an axis", () => {
  const result = model(
    [
      { id: "a", hour: 9, day: "Mon", count: 5 },
      { id: "b", hour: 8, day: "Tue", count: null },
      { id: "c", hour: null, day: "Wed", count: 99 },
    ],
    { type: "heatmap", x: quantitative("hour"), y: nominal("day"), value: quantitative("count") },
  );
  expect([result.x.domain, result.y.domain, result.value.domain]).toEqual([
    [8, 9],
    ["Mon", "Tue", "Wed"],
    [5, 5],
  ]);
  expect(result.cells.map(({ rowId, x, y, value }) => [rowId, x, y, value])).toEqual([
    ["a", 9, "Mon", 5],
    ["b", 8, "Tue", null],
  ]);
});

test("boxplot requires every statistic to draw a box", () => {
  const result = model(
    [
      { id: "a", name: "A", lo: 1, q1: 2, mid: 3, q3: 4, hi: 5 },
      { id: "b", name: "B", lo: -100, q1: 2, mid: null, q3: 4, hi: 100 },
    ],
    {
      type: "boxplot",
      category: nominal("name"),
      min: quantitative("lo"),
      q1: quantitative("q1"),
      median: quantitative("mid"),
      q3: quantitative("q3"),
      max: quantitative("hi"),
    },
  );
  expect(result.category.domain).toEqual(["A", "B"]);
  expect(result.value.domain).toEqual([1, 5]);
  expect(result.boxes.map(({ stats }) => stats)).toEqual([{ min: 1, q1: 2, median: 3, q3: 4, max: 5 }, null]);
});

test("candlestick sorts by x and fits the price range", () => {
  const rows = [
    { id: "late", time: 20, o: 5, h: 9, l: 4, c: 6 },
    { id: "missing", time: null, o: 0, h: 99, l: 0, c: 0 },
    { id: "early", time: 10, o: 3, h: 4, l: 2, c: 3 },
  ];
  const result = model(rows, {
    type: "candlestick",
    x: { field: "time", type: "temporal" },
    open: quantitative("o"),
    high: quantitative("h"),
    low: quantitative("l"),
    close: quantitative("c"),
  });
  expect(result.candles.map(({ rowId }) => rowId)).toEqual(["early", "late"]);
  expect(result.candles[1].prices).toEqual({ open: 5, high: 9, low: 4, close: 6 });
  expect(result.y.domain).toEqual([2, 9]);
  expect(rows.map(({ id }) => id)).toEqual(["late", "missing", "early"]);
});

describe("treemap and sunburst", () => {
  const rows = [
    { id: "web", parent: "online", amount: 1 },
    { id: "all", parent: null, amount: 999 },
    { id: "online", parent: "all", amount: null },
    { id: "store", parent: "all", amount: 4 },
    { id: "app", parent: "online", amount: 3 },
  ];
  const spec = { type: "treemap", parent: { field: "parent" }, value: quantitative("amount") } as const;

  test("sums leaves and places each child inside its parent", () => {
    const result = model(rows, spec);
    expect(result.path.map(({ rowId }) => rowId)).toEqual(["all"]);
    expect(result.nodes.map(({ rowId, depth, leaf, value, range }) => [rowId, depth, leaf, value, range])).toEqual([
      ["all", 0, false, 8, [0, 1]],
      ["online", 1, false, 4, [0, 0.5]],
      ["web", 2, true, 1, [0, 0.125]],
      ["app", 2, true, 3, [0.125, 0.5]],
      ["store", 1, true, 4, [0.5, 1]],
    ]);
    expect(result.nodes[0].row).toBe(rows[1]);
  });

  test("starts from the node that is drilled into", () => {
    const result = model(rows, { ...spec, type: "sunburst" }, { drilldownNodeId: "online", selectedRowIds: ["app"] });
    expect(result.path.map(({ rowId }) => rowId)).toEqual(["all", "online"]);
    expect(result.nodes.map(({ rowId, depth, range, selected }) => [rowId, depth, range, selected])).toEqual([
      ["online", 0, [0, 1], false],
      ["web", 1, [0, 0.25], false],
      ["app", 1, [0.25, 1], true],
    ]);
  });

  test("supports empty, single-node, and all-zero hierarchies", () => {
    expect(model([], spec)).toEqual({ type: "treemap", path: [], nodes: [] });
    expect(model([{ id: "all", parent: null, amount: 0 }], spec).nodes).toMatchObject([
      { leaf: true, value: 0, range: null },
    ]);
  });

  test("handles a deep hierarchy without exceeding the call stack", () => {
    const deep = Array.from({ length: 20_000 }, (_, index) => ({
      id: String(index),
      parent: index === 0 ? null : String(index - 1),
      amount: index === 19_999 ? 1 : null,
    }));
    const { nodes } = model(deep, spec);
    expect(nodes[nodes.length - 1]).toMatchObject({ depth: 19_999, range: [0, 1] });
  });
});
