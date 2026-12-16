import { expectTypeOf, test } from "vitest";

import {
  type CartesianModel,
  type Category,
  type Chart,
  type ChartCommand,
  type ChartData,
  type ChartInput,
  type ChartRow,
  type ChartSpec,
  type ChartSpecOf,
  type ChartValue,
  type FieldBinding,
  type FieldOf,
  type PieModel,
  type Quantitative,
  type SeriesBinding,
  assertChartInput,
  createChart,
  createChartModel,
  replayChart,
} from "./index";

interface SalesRow {
  id: string;
  month: string;
  channel: "online" | "offline";
  revenue: number | null;
  time: number;
}

const input = {
  data: {
    keyField: "id",
    rows: [{ id: "jan-online", month: "2026-01", channel: "online", revenue: 120, time: 1767225600000 }],
  },
  spec: {
    type: "bar",
    x: { field: "month", type: "ordinal" },
    y: { field: "revenue", type: "quantitative" },
    series: { field: "channel" },
  },
} satisfies ChartInput<SalesRow>;

test("accepts interfaces without index signatures and preserves field types", () => {
  expectTypeOf(input).toMatchTypeOf<ChartInput<SalesRow>>();
  expectTypeOf<ChartValue>().toEqualTypeOf<string | number | boolean | null>();
  expectTypeOf<FieldOf<SalesRow, string>>().toEqualTypeOf<"id" | "month" | "channel">();
  expectTypeOf<FieldOf<SalesRow, number | null>>().toEqualTypeOf<"revenue" | "time">();
  expectTypeOf<ChartData<SalesRow>["rows"]>().toEqualTypeOf<readonly SalesRow[]>();
  expectTypeOf<FieldBinding<SalesRow>>().toMatchTypeOf<FieldBinding>();
  expectTypeOf<Category<SalesRow>["type"]>().toEqualTypeOf<"nominal" | "ordinal">();
  expectTypeOf<Quantitative<SalesRow>["field"]>().toEqualTypeOf<"revenue" | "time">();
});

test("accepts dynamic JSON after runtime validation without asserting an application row type", () => {
  expectTypeOf<FieldOf<ChartRow, number | null>>().toEqualTypeOf<string>();
  const candidate: unknown = JSON.parse(JSON.stringify(input));
  assertChartInput(candidate);
  expectTypeOf(candidate).toEqualTypeOf<ChartInput>();
  expectTypeOf(candidate.data.rows).toEqualTypeOf<readonly ChartRow[]>();
});

test("rejects invalid field names and primitive kinds at compile time", () => {
  // @ts-expect-error 필드 이름 오타
  const typo: FieldBinding<SalesRow> = { type: "quantitative", field: "reveneu" };
  // @ts-expect-error 문자열은 수치 필드가 될 수 없다.
  const textValue: FieldBinding<SalesRow> = { type: "quantitative", field: "channel" };
  // @ts-expect-error 시간 필드는 epoch milliseconds 숫자여야 한다.
  const textTime: FieldBinding<SalesRow> = { type: "temporal", field: "month" };
  // @ts-expect-error ID 필드는 문자열이어야 한다.
  const numericId: ChartData<SalesRow> = { keyField: "time", rows: [] };
  // @ts-expect-error 시리즈 필드는 문자열이어야 한다.
  const numericSeries: SeriesBinding<SalesRow> = { field: "time" };
  // @ts-expect-error null이 될 수 있는 ID는 허용하지 않는다.
  const nullableId: ChartData<{ id: string | null }> = { keyField: "id", rows: [] };
  // @ts-expect-error 문자열과 숫자가 혼합된 필드는 수치 필드가 될 수 없다.
  const mixed: FieldBinding<{ value: string | number }> = { type: "quantitative", field: "value" };
  expectTypeOf([typo, textValue, textTime, numericId, numericSeries, nullableId, mixed]).toBeArray();
});

test("rejects non-JSON and optional row fields at compile time", () => {
  // @ts-expect-error Date 값은 허용하지 않는다.
  expectTypeOf<ChartInput<{ id: string; time: Date }>>();
  // @ts-expect-error 생략 가능한 필드 대신 null을 사용해야 한다.
  expectTypeOf<ChartInput<{ id: string; revenue?: number }>>();
  // @ts-expect-error undefined 값은 허용하지 않는다.
  expectTypeOf<ChartInput<{ id: string; revenue: number | undefined }>>();
  // @ts-expect-error 중첩 객체는 행의 값으로 허용하지 않는다.
  expectTypeOf<ChartInput<{ id: string; nested: { amount: number } }>>();
  // @ts-expect-error 함수 값은 허용하지 않는다.
  expectTypeOf<ChartInput<{ id: string; calculate: () => number }>>();
});

test("requires the bindings for each chart kind", () => {
  // @ts-expect-error 파이 차트에는 value가 필요하다.
  const missingValue: ChartSpec<SalesRow> = { type: "pie", category: { field: "channel", type: "nominal" } };
  // @ts-expect-error 선 차트에는 y가 필요하다.
  const missingY: ChartSpec<SalesRow> = { type: "line", x: { field: "month", type: "ordinal" } };
  // @ts-expect-error 수치 필드를 범주 역할에 연결할 수 없다.
  const wrongCategory: Category<SalesRow> = { type: "quantitative", field: "revenue" };
  const bubble: ChartSpec<SalesRow> = { ...input.spec, type: "bubble" };
  const temporal: FieldBinding<SalesRow> = { type: "temporal", field: "time" };
  const numericCategory: Category<SalesRow> = { type: "nominal", field: "revenue" };
  const hierarchy: ChartInput<{ id: string; parentId: string | null; amount: number | null }> = {
    data: { keyField: "id", rows: [] },
    spec: { type: "treemap", parent: { field: "parentId" }, value: { field: "amount", type: "quantitative" } },
  };
  expectTypeOf([missingValue, missingY, wrongCategory, bubble, temporal, numericCategory, hierarchy]).toBeArray();
});

test("allows stack only in bar and area charts", () => {
  const bar: ChartSpec<SalesRow> = { ...input.spec, stack: "stacked" };
  const area: ChartSpec<SalesRow> = { ...input.spec, type: "area", stack: "none" };
  // @ts-expect-error 정의되지 않은 누적 방식이다.
  const unknownMode: ChartSpec<SalesRow> = { ...input.spec, stack: "percent" };
  const stackedSpec = { ...input.spec, stack: "stacked" as const };
  // @ts-expect-error 누적 막대를 선으로 바꿀 때는 stack을 제거해야 한다.
  const stackedLine: ChartSpec<SalesRow> = { ...stackedSpec, type: "line" };
  expectTypeOf([bar, area, unknownMode, stackedLine]).toBeArray();
});

test("keeps the application row type in the model", () => {
  const typedInput: ChartInput<SalesRow, ChartSpecOf<SalesRow, "bar">> = input;
  const model = createChartModel(typedInput);
  expectTypeOf(model.series[0].points[0].row).toEqualTypeOf<Readonly<SalesRow>>();

  const inferred = createChartModel(input);
  expectTypeOf(inferred.series[0].points[0].row.revenue).toEqualTypeOf<number>();
});

test("keeps the application row type in the chart", () => {
  const chart = createChart(input);
  expectTypeOf(chart.getModel().series[0].points[0].row.channel).toEqualTypeOf<"online">();
  const typed = createChart<SalesRow>(input);
  expectTypeOf(typed).toEqualTypeOf<Chart<SalesRow>>();
  expectTypeOf(chart.getModel()).toMatchTypeOf<CartesianModel>();
  expectTypeOf(createChart(replayChart(typed.getInitialSnapshot(), typed.getEvents()))).toEqualTypeOf(typed);

  // @ts-expect-error 이벤트에 없는 ID 속성이다.
  chart.dispatch({ type: "series.visibility.toggle", rowId: "jan-online" } satisfies ChartCommand);
});

test("narrows the model by chart type", () => {
  const pie = createChartModel({
    data: input.data,
    spec: {
      type: "pie",
      category: { field: "channel", type: "nominal" },
      value: { field: "revenue", type: "quantitative" },
    },
  });
  expectTypeOf(pie).toMatchTypeOf<PieModel>();

  const dynamic = createChartModel(input as ChartInput);
  if (dynamic.type === "pie") {
    expectTypeOf(dynamic).toEqualTypeOf<PieModel>();
  }
  // @ts-expect-error 종류를 확인하기 전에는 시리즈를 사용할 수 없다.
  expectTypeOf(dynamic.series);

  expectTypeOf(() =>
    createChartModel({
      data: input.data,
      // @ts-expect-error 존재하지 않는 필드 이름이다.
      spec: { type: "bar", x: { field: "month", type: "ordinal" }, y: { field: "reveneu", type: "quantitative" } },
    }),
  ).toBeFunction();
});

test("infers rows whose values have different types", () => {
  const mixed = {
    data: {
      keyField: "id",
      rows: [
        { id: "a", month: "Jan", channel: "online", revenue: 120, time: 1 },
        { id: "b", month: "Jan", channel: "offline", revenue: null, time: 1 },
      ],
    },
    spec: input.spec,
  } satisfies ChartInput<SalesRow>;

  const chart = createChart(mixed);
  expectTypeOf(chart.getModel()).toMatchTypeOf<CartesianModel>();
  expectTypeOf(chart.getModel().series[0].points[0].row.revenue).toEqualTypeOf<number | null>();
  expectTypeOf(createChartModel(mixed).series[0].points[0].row.channel).toEqualTypeOf<"online" | "offline">();

  const inline = createChartModel({
    data: {
      keyField: "id",
      rows: [
        { id: "all", parent: null, amount: null },
        { id: "app", parent: "all", amount: 3 },
      ],
    },
    spec: { type: "treemap", parent: { field: "parent" }, value: { field: "amount", type: "quantitative" } },
  });
  expectTypeOf(inline.nodes[0].row.amount).toEqualTypeOf<number | null>();
});
