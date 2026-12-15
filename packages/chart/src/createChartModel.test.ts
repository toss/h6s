import { describe, expect, test } from "vitest";

import { type ChartInput, type ChartRow, type ChartSpec, assertChartInput, createChartModel } from "./index";

const spec = {
  type: "bar",
  x: { field: "month", type: "ordinal" },
  y: { field: "revenue", type: "quantitative" },
  series: { field: "channel" },
  stack: "stacked",
} satisfies ChartSpec;

function row(id: string, month: ChartRow[string], channel: string, revenue: number | null): ChartRow {
  return { id, month, channel, revenue };
}

const sales = [
  row("jan-on", "1월", "online", 120),
  row("jan-off", "1월", "offline", 80),
  row("feb-on", "2월", "online", 150),
  row("feb-off", "2월", "offline", null),
];

function model(rows: readonly ChartRow[], chartSpec: ChartSpec = spec, state?: Parameters<typeof createChartModel>[1]) {
  const input: ChartInput = { data: { keyField: "id", rows }, spec: chartSpec };
  assertChartInput(input);
  return createChartModel(input, state);
}

function ranges(result: ReturnType<typeof model>) {
  return Object.fromEntries(result.series.flatMap(({ points }) => points.map(({ rowId, range }) => [rowId, range])));
}

describe("createChartModel", () => {
  test("stacks series and keeps the original rows", () => {
    const result = model(sales);

    expect(result.type).toBe("bar");
    expect(result.x).toEqual({ type: "ordinal", domain: ["1월", "2월"] });
    expect(result.y).toEqual({ domain: [0, 200] });
    expect(result.series.map(({ id }) => id)).toEqual(["online", "offline"]);
    expect(ranges(result)).toEqual({
      "jan-on": [0, 120],
      "jan-off": [120, 200],
      "feb-on": [0, 150],
      "feb-off": null,
    });
    expect(result.series[0].points[0].row).toBe(sales[0]);
  });

  test.each([undefined, "none"] as const)("starts every bar at zero when stack is %s", (stack) => {
    const { stack: _, ...unstacked } = spec;
    const result = model(sales, stack ? { ...spec, stack } : unstacked);

    expect(ranges(result)).toMatchObject({ "jan-on": [0, 120], "jan-off": [0, 80] });
    expect(result.y.domain).toEqual([0, 150]);
  });

  test("fits a line to its values while bars and areas include zero", () => {
    const rows = [row("a", "1월", "online", 120), row("b", "2월", "online", 150)];
    const { stack: _, ...unstacked } = spec;

    const line = model(rows, { ...unstacked, type: "line" });
    expect(line.y.domain).toEqual([120, 150]);
    expect(ranges(line)).toEqual({ a: [120, 120], b: [150, 150] });
    expect(model(rows, { ...unstacked, type: "area" }).y.domain).toEqual([0, 150]);
  });

  test("stacks positive and negative values away from zero", () => {
    const result = model([
      row("a", "1월", "a", 10),
      row("b", "1월", "b", -5),
      row("c", "1월", "c", 20),
      row("d", "1월", "d", -7),
      row("e", "1월", "e", 0),
    ]);

    expect(ranges(result)).toEqual({ a: [0, 10], b: [-5, 0], c: [10, 30], d: [-12, -5], e: [30, 30] });
    expect(result.y.domain).toEqual([-12, 30]);
  });

  test("distinguishes a missing value from zero", () => {
    const result = model([row("missing", "1월", "a", null), row("zero", "1월", "b", 0)]);

    expect(ranges(result)).toEqual({ missing: null, zero: [0, 0] });
    expect(result.series.flatMap(({ points }) => points.map(({ y }) => y))).toEqual([null, 0]);
  });

  test("orders categories by first appearance and aligns every series to that order", () => {
    const result = model([
      row("b1", "B", "online", 1),
      row("a1", "A", "online", 2),
      row("a2", "A", "offline", 3),
      row("b2", "B", "offline", 4),
    ]);

    expect(result.x.domain).toEqual(["B", "A"]);
    expect(result.series[1].points.map(({ rowId }) => rowId)).toEqual(["b2", "a2"]);
  });

  test("keeps category values of different types apart", () => {
    expect(model([1, "1", true, null].map((x, index) => row(String(index), x, "a", 1))).x.domain).toEqual([
      1,
      "1",
      true,
      null,
    ]);
  });

  test.each(["temporal", "quantitative"] as const)("sorts %s values and leaves missing ones off the axis", (type) => {
    const rows = [row("late", 10, "a", 1), row("missing", null, "a", 99), row("early", 2, "a", 3)];
    const result = model(rows, { ...spec, x: { field: "month", type } });

    expect(result.x.domain).toEqual([2, 10]);
    expect(result.series[0].points.map(({ rowId }) => rowId)).toEqual(["early", "late", "missing"]);
    expect(ranges(result).missing).toBeNull();
    expect(result.y.domain).toEqual([0, 3]);
  });

  test("keeps every row when an unstacked chart repeats a position", () => {
    const rows = [row("first", "1월", "online", 1), row("second", "1월", "online", 2)];
    const result = model(rows, { ...spec, stack: "none" });

    expect(result.series[0].points.map(({ rowId }) => rowId)).toEqual(["first", "second"]);
  });

  test("uses the y field as the series ID when there is no series mapping", () => {
    const { series: _, ...single } = spec;
    expect(model([sales[0], sales[2]], single).series.map(({ id }) => id)).toEqual(["revenue"]);
  });

  test("supports empty and all-missing data", () => {
    const empty = model([]);
    expect([empty.x.domain, empty.y.domain, empty.series]).toEqual([[], [0, 0], []]);
    expect(model([sales[3]]).y.domain).toEqual([0, 0]);
  });

  test("handles series IDs that match object prototype keys", () => {
    const ids = ["__proto__", "constructor"];
    expect(model(ids.map((id) => row(id, "1월", id, 1))).series.map(({ id }) => id)).toEqual(ids);
  });

  test("recalculates stacks and the y domain without hidden series but keeps the x axis", () => {
    const result = model(sales, spec, { hiddenSeriesIds: ["online"] });

    expect(result.series.map(({ id, visible }) => [id, visible])).toEqual([
      ["online", false],
      ["offline", true],
    ]);
    expect(ranges(result)["jan-off"]).toEqual([0, 80]);
    expect(ranges(result)["jan-on"]).toBeNull();
    expect(result.y.domain).toEqual([0, 80]);
    expect(result.x.domain).toEqual(["1월", "2월"]);
  });

  test("marks selected rows and series and ignores unknown IDs", () => {
    const result = model(sales, spec, {
      selectedRowIds: ["feb-on", "unknown"],
      selectedSeriesIds: ["offline"],
      hiddenSeriesIds: ["unknown"],
    });

    const selected = result.series.flatMap(({ points }) => points.filter((point) => point.selected));
    expect(selected.map(({ rowId }) => rowId)).toEqual(["feb-on"]);
    expect(result.series.map((series) => series.selected)).toEqual([false, true]);
    expect(result.series.every(({ visible }) => visible)).toBe(true);
  });

  test("does not reorder or change the input", () => {
    const rows = Object.freeze([row("late", 2, "a", 1), row("early", 1, "a", 1)].map((value) => Object.freeze(value)));
    model(rows, { ...spec, x: { field: "month", type: "temporal" } });
    expect(rows.map(({ id }) => id)).toEqual(["late", "early"]);
  });

  test("handles large data without exceeding the call stack", () => {
    const rows = Array.from({ length: 200_000 }, (_, index) => row(String(index), index, "a", index));
    expect(model(rows, { ...spec, x: { field: "month", type: "quantitative" } }).y.domain).toEqual([0, 199_999]);
  });

  test("rejects chart types without a model", () => {
    const category = { field: "month", type: "ordinal" } as const;
    expect(() => model(sales, { type: "pie", category, value: spec.y })).toThrow(/pie/);
  });
});
