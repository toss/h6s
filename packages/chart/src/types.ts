export type ChartValue = string | number | boolean | null;

export type ChartRow = Readonly<Record<string, ChartValue>>;

export type FieldOf<Row, Value> = string extends keyof Row
  ? string
  : {
      [Key in Extract<keyof Row, string>]-?: [Row[Key]] extends [Value] ? Key : never;
    }[Extract<keyof Row, string>];

export interface ChartData<Row extends Record<keyof Row, ChartValue> = ChartRow> {
  readonly keyField: FieldOf<Row, string>;
  // Readonly<Row> would make TypeScript infer Row from the first row alone.
  readonly rows: readonly Row[];
}

export type FieldBinding<Row = ChartRow> = Readonly<
  | { type: "quantitative"; field: FieldOf<Row, number | null> }
  | { type: "temporal"; field: FieldOf<Row, number | null> }
  | { type: "nominal"; field: FieldOf<Row, ChartValue> }
  | { type: "ordinal"; field: FieldOf<Row, ChartValue> }
>;

export type Quantitative<Row> = Extract<FieldBinding<Row>, { type: "quantitative" }>;

export type Category<Row> = Extract<FieldBinding<Row>, { type: "nominal" | "ordinal" }>;

export type SeriesBinding<Row> = Readonly<{ field: FieldOf<Row, string> }>;

export type StackMode = "none" | "stacked";

export type ChartSpec<Row = ChartRow> = Readonly<
  | {
      type: "line";
      x: FieldBinding<Row>;
      y: Quantitative<Row>;
      series?: SeriesBinding<Row>;
      // Spreading a stacked bar spec into a line would otherwise type-check and then fail at runtime.
      stack?: never;
    }
  | {
      type: "bar" | "area";
      x: FieldBinding<Row>;
      y: Quantitative<Row>;
      series?: SeriesBinding<Row>;
      stack?: StackMode;
    }
  | {
      type: "scatter" | "bubble";
      x: FieldBinding<Row>;
      y: Quantitative<Row>;
      size?: Quantitative<Row>;
      series?: SeriesBinding<Row>;
    }
  | {
      type: "pie" | "donut";
      category: Category<Row>;
      value: Quantitative<Row>;
    }
  | {
      type: "radar";
      category: Category<Row>;
      value: Quantitative<Row>;
      series?: SeriesBinding<Row>;
    }
  | {
      type: "heatmap";
      x: FieldBinding<Row>;
      y: FieldBinding<Row>;
      value: Quantitative<Row>;
    }
  | {
      type: "boxplot";
      category: Category<Row>;
      min: Quantitative<Row>;
      q1: Quantitative<Row>;
      median: Quantitative<Row>;
      q3: Quantitative<Row>;
      max: Quantitative<Row>;
    }
  | {
      type: "candlestick";
      x: FieldBinding<Row>;
      open: Quantitative<Row>;
      high: Quantitative<Row>;
      low: Quantitative<Row>;
      close: Quantitative<Row>;
    }
  | {
      type: "treemap" | "sunburst";
      parent: Readonly<{ field: FieldOf<Row, string | null> }>;
      value: Quantitative<Row>;
    }
>;

/** The spec for specific chart types, such as `ChartSpecOf<SalesRow, "bar">`. */
export type ChartSpecOf<Row, Type extends ChartSpec["type"]> = ChartSpec<Row> & { readonly type: Type };

export interface ChartInput<
  Row extends Record<keyof Row, ChartValue> = ChartRow,
  Spec extends ChartSpec<Row> = ChartSpec<Row>,
> {
  readonly data: ChartData<Row>;
  readonly spec: Spec;
}
