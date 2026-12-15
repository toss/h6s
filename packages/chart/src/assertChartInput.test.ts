import { describe, expect, test } from "vitest";

import { type ChartSpec, assertChartInput } from "./index";

const quantitative = { field: "revenue", type: "quantitative" } as const;
const category = { field: "month", type: "ordinal" } as const;
const lineSpec = {
  type: "line",
  x: category,
  y: quantitative,
  series: { field: "channel" },
} satisfies ChartSpec;
const row = { id: "jan-online", month: "2026-01", channel: "online", revenue: 120 };

function input(rows: unknown = [row], spec: unknown = lineSpec) {
  return { data: { keyField: "id", rows }, spec };
}

function hierarchy(rows: unknown, type: "treemap" | "sunburst" = "treemap") {
  return input(rows, { type, parent: { field: "parentId" }, value: quantitative });
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

describe("assertChartInput", () => {
  const specs: ChartSpec[] = [
    lineSpec,
    { ...lineSpec, type: "bar" },
    { ...lineSpec, type: "area" },
    { ...lineSpec, type: "scatter", size: quantitative },
    { ...lineSpec, type: "bubble" },
    { type: "pie", category, value: quantitative },
    { type: "donut", category, value: quantitative },
    { type: "radar", category, value: quantitative, series: { field: "channel" } },
    { type: "heatmap", x: category, y: category, value: quantitative },
    {
      type: "boxplot",
      category,
      min: quantitative,
      q1: quantitative,
      median: quantitative,
      q3: quantitative,
      max: quantitative,
    },
    {
      type: "candlestick",
      x: category,
      open: quantitative,
      high: quantitative,
      low: quantitative,
      close: quantitative,
    },
  ];

  test.each(specs)("accepts $type and survives JSON round-trip", (spec) => {
    const original = input([row, { ...row, id: "feb-online", month: "2026-02", revenue: null }], spec);
    const restored: unknown = JSON.parse(JSON.stringify(original));

    assertChartInput(original);
    assertChartInput(restored);
    expect(restored).toEqual(original);
  });

  test("accepts temporal numbers and categorical numbers and booleans", () => {
    const spec = { ...lineSpec, x: { field: "time", type: "temporal" } };
    expect(() => assertChartInput(input([{ ...row, time: 1767225600000 }], spec))).not.toThrow();
    for (const type of ["nominal", "ordinal"]) {
      for (const month of [1, false, null]) {
        expect(() =>
          assertChartInput(input([{ ...row, month }], { ...lineSpec, x: { field: "month", type } })),
        ).not.toThrow();
      }
    }
  });

  test("accepts empty data while still checking the spec", () => {
    expect(() => assertChartInput(input([]))).not.toThrow();
    expect(() => assertChartInput(hierarchy([]))).not.toThrow();
    expect(() => assertChartInput(input([], { type: "pie", category }))).toThrow(TypeError);
    expect(() => assertChartInput(input([], { ...lineSpec, y: { field: 123, type: "quantitative" } }))).toThrow(
      TypeError,
    );
  });

  test("preserves null, zero, row order, references and frozen inputs", () => {
    const original = deepFreeze(
      input([
        { ...row, revenue: null },
        { ...row, id: "zero", revenue: 0 },
      ]),
    );
    const before = JSON.stringify(original);
    const rows = original.data.rows;

    assertChartInput(original);
    expect(original.data.rows).toBe(rows);
    expect(JSON.stringify(original)).toBe(before);
  });

  test.each(
    [
      undefined,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      new Date(0),
      () => 1,
      [],
      {},
      BigInt(1),
      Symbol("value"),
    ].map((value) => ({ value })),
  )("rejects non-JSON row values: $value", ({ value }) => {
    expect(() => assertChartInput(input([{ ...row, extra: value }]))).toThrow(TypeError);
  });

  test.each(
    [null, undefined, [], 42, {}, { data: {} }, { data: { keyField: "id", rows: {} }, spec: lineSpec }].map(
      (value) => ({ value }),
    ),
  )("rejects malformed input: $value", ({ value }) => {
    expect(() => assertChartInput(value)).toThrow(TypeError);
  });

  test("rejects duplicate, missing, non-string and inherited row IDs", () => {
    for (const rows of [[row, row], [{ month: "2026-01" }], [{ ...row, id: 1 }], [{ ...row, id: null }]]) {
      expect(() => assertChartInput(input(rows))).toThrow(TypeError);
    }
    expect(() => assertChartInput(input([Object.assign(Object.create({ id: row.id }), { revenue: 120 })]))).toThrow(
      TypeError,
    );
    expect(() => assertChartInput({ ...input(), data: { keyField: "toString", rows: [row] } })).toThrow(TypeError);
  });

  test("validates every row and reports the invalid field", () => {
    expect(() => assertChartInput(input([row, { ...row, id: "bad", revenue: "120" }]))).toThrow(/revenue/);
    expect(() => assertChartInput(input([{ ...row, revenue: undefined }]))).toThrow(TypeError);
    expect(() => assertChartInput(input([{ id: "a", month: "2026-01", channel: "online" }]))).toThrow(TypeError);
    expect(() => assertChartInput(input([row], { ...lineSpec, x: { field: "month", type: "temporal" } }))).toThrow(
      TypeError,
    );
    for (const channel of [null, 1, true]) {
      expect(() => assertChartInput(input([{ ...row, channel }]))).toThrow(TypeError);
    }
  });

  test.each([
    { ...lineSpec, x: { field: "missing", type: "nominal" } },
    { ...lineSpec, x: { field: "month", type: "unknown" } },
    { ...lineSpec, y: { field: "month", type: "nominal" } },
    { ...lineSpec, series: null },
    { ...lineSpec, series: undefined },
    { type: "unknown" },
    { type: "pie", category },
    { type: "pie", category: quantitative, value: quantitative },
    { type: "candlestick", x: category, open: quantitative, high: quantitative, low: quantitative },
    { type: "scatter", x: category, y: quantitative, size: { field: "month", type: "nominal" } },
    { type: "bubble", x: category, y: quantitative, size: { field: "month", type: "quantitative" } },
  ])("rejects invalid or incomplete mappings: %j", (spec) => {
    expect(() => assertChartInput(input([row], spec))).toThrow(TypeError);
  });

  test.each(specs)("requires every binding in $type", (spec) => {
    for (const key of Object.keys(spec).filter((key) => !["type", "series", "size"].includes(key))) {
      const incomplete: Record<string, unknown> = { ...spec };
      delete incomplete[key];
      expect(() => assertChartInput(input([], incomplete))).toThrow(TypeError);
    }
  });

  test("rejects unsupported contract properties but allows additional row columns", () => {
    expect(() => assertChartInput({ ...input(), extra: true })).toThrow(TypeError);
    expect(() => assertChartInput({ ...input(), data: { keyField: "id", rows: [row], extra: true } })).toThrow(
      TypeError,
    );
    expect(() => assertChartInput(input([row], { ...lineSpec, extra: true }))).toThrow(TypeError);
    expect(() => assertChartInput(input([row], { ...lineSpec, x: { ...category, extra: true } }))).toThrow(TypeError);
    expect(() => assertChartInput(input([{ ...row, note: "metadata", enabled: true }]))).not.toThrow();
  });

  test("rejects rows whose properties cannot round-trip as plain JSON", () => {
    const hidden = Object.defineProperty({ ...row }, "hidden", { value: 1 });
    const symbol = { ...row, [Symbol("hidden")]: 1 };
    const getter = {
      ...row,
      get extra() {
        return 1;
      },
    };
    const toJSON = { ...row, toJSON: () => ({}) };
    const sparse = new Array(1);
    for (const rows of [[hidden], [symbol], [getter], [toJSON], sparse]) {
      expect(() => assertChartInput(input(rows))).toThrow(TypeError);
    }
  });
});

describe("stack validation", () => {
  const stacked = { ...lineSpec, type: "bar", stack: "stacked" };
  const offline = { ...row, id: "jan-offline", channel: "offline" };

  test.each(["bar", "area"])("accepts every stack mode in %s and survives JSON round-trip", (type) => {
    for (const stack of ["none", "stacked"]) {
      const original = input([row, offline], { ...lineSpec, type, stack });
      const restored: unknown = JSON.parse(JSON.stringify(original));
      assertChartInput(restored);
      expect(restored).toEqual(original);
    }
  });

  test.each(["line", "scatter", "bubble"])("rejects stack in %s", (type) => {
    expect(() => assertChartInput(input([], { ...lineSpec, type, stack: "none" }))).toThrow(/input\.spec\.stack/);
  });

  test.each([undefined, null, true, "", "percent"].map((stack) => ({ stack })))(
    "rejects unknown stack mode: $stack",
    ({ stack }) => {
      expect(() => assertChartInput(input([], { ...stacked, stack }))).toThrow(/input\.spec\.stack/);
    },
  );

  test("rejects rows that share a stack position and reports the later row", () => {
    const duplicate = { ...row, id: "jan-online-2" };
    expect(() => assertChartInput(input([row, offline, duplicate], stacked))).toThrow(/rows\[2\]/);

    const { series: _, ...withoutSeries } = stacked;
    expect(() => assertChartInput(input([row, offline], withoutSeries))).toThrow(/rows\[1\]/);
  });

  test("allows shared positions when the chart is not stacked", () => {
    const rows = [row, { ...row, id: "jan-online-2" }];
    expect(() => assertChartInput(input(rows, { ...stacked, stack: "none" }))).not.toThrow();
    expect(() => assertChartInput(input(rows, { ...lineSpec, type: "bar" }))).not.toThrow();
  });

  test("distinguishes category values by type and ignores missing times", () => {
    const categories = [1, "1", true, "true", null].map((month, index) => ({ ...row, id: String(index), month }));
    expect(() => assertChartInput(input(categories, stacked))).not.toThrow();

    const temporal = { ...stacked, x: { field: "time", type: "temporal" } };
    const missingTimes = ["a", "b"].map((id) => ({ ...row, id, time: null }));
    expect(() => assertChartInput(input(missingTimes, temporal))).not.toThrow();
  });
});

describe("proportion validation", () => {
  test.each(["pie", "donut"])("rejects negative values in %s but keeps null and zero", (type) => {
    const spec = { type, category, value: quantitative };
    expect(() => assertChartInput(input([row, { ...row, id: "negative", revenue: -1 }], spec))).toThrow(
      /rows\[1\]\["revenue"\]/,
    );
    for (const revenue of [null, 0]) {
      expect(() => assertChartInput(input([{ ...row, revenue }], spec))).not.toThrow();
    }
  });
});

describe("overlap and size validation", () => {
  const heatmap = { type: "heatmap", x: category, y: { field: "channel", type: "nominal" }, value: quantitative };

  test("rejects two rows in one heatmap cell", () => {
    const other = { ...row, id: "other", channel: "offline" };
    expect(() => assertChartInput(input([row, other], heatmap))).not.toThrow();
    expect(() => assertChartInput(input([row, other, { ...row, id: "same" }], heatmap))).toThrow(/rows\[2\]/);
  });

  test("ignores heatmap rows that are off either axis", () => {
    const temporal = { ...heatmap, y: { field: "time", type: "temporal" } };
    const rows = ["a", "b"].map((id) => ({ ...row, id, time: null }));
    expect(() => assertChartInput(input(rows, temporal))).not.toThrow();
  });

  test.each(["scatter", "bubble"])("rejects negative sizes in %s but keeps null and zero", (type) => {
    const spec = { type, x: category, y: quantitative, size: { field: "weight", type: "quantitative" } };
    for (const weight of [null, 0, 3]) {
      expect(() => assertChartInput(input([{ ...row, weight }], spec))).not.toThrow();
    }
    expect(() => assertChartInput(input([{ ...row, weight: -1 }], spec))).toThrow(/weight/);
  });
});

describe("hierarchy validation", () => {
  const root = { id: "root", parentId: null, revenue: null };
  const leaf = { id: "leaf", parentId: "root", revenue: 10 };

  test.each(["treemap", "sunburst"] as const)("accepts %s without rewriting parent values", (type) => {
    const original = deepFreeze(hierarchy([leaf, root, { ...leaf, id: "zero", revenue: 0 }], type));
    const restored: unknown = JSON.parse(JSON.stringify(original));
    assertChartInput(original);
    assertChartInput(restored);
    expect(restored).toEqual(original);
  });

  test("accepts a single numeric root, empty-string IDs and prototype-like IDs", () => {
    expect(() => assertChartInput(hierarchy([{ ...root, revenue: 0 }]))).not.toThrow();
    const rows = [
      { ...root, id: "" },
      { ...leaf, id: "__proto__", parentId: "", revenue: null },
      { ...leaf, id: "constructor", parentId: "__proto__" },
    ];
    expect(() => assertChartInput(hierarchy(rows))).not.toThrow();
  });

  test.each(
    [
      [root, { ...leaf, parentId: "absent" }],
      [root, { ...root, id: "root2" }],
      [{ ...root, parentId: "root" }],
      [root, { ...leaf, id: "a", parentId: "b" }, { ...leaf, id: "b", parentId: "a" }],
      [root, { ...leaf, parentId: 1 }],
      [root, { ...leaf, revenue: -1 }],
      [root, { ...leaf, revenue: null }],
      [root],
    ].map((rows) => ({ rows })),
  )("rejects invalid parents, roots, cycles or leaf values: $rows", ({ rows }) => {
    expect(() => assertChartInput(hierarchy(rows))).toThrow(TypeError);
  });

  test("validates a deep tree without using the call stack", () => {
    const rows = Array.from({ length: 10000 }, (_, index) => ({
      id: String(index),
      parentId: index === 0 ? null : String(index - 1),
      revenue: index === 9999 ? 1 : null,
    })).reverse();
    expect(() => assertChartInput(hierarchy(rows))).not.toThrow();
  });
});
