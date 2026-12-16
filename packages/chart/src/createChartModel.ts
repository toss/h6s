import {
  type BoxplotModel,
  type CandlestickModel,
  type HeatmapModel,
  createBoxplotModel,
  createCandlestickModel,
  createHeatmapModel,
} from "./model/cells";
import { type HierarchyModel, createHierarchyModel } from "./model/hierarchy";
import { type PieModel, createPieModel } from "./model/pie";
import {
  type CartesianModel,
  type RadarModel,
  type ScatterModel,
  createCartesianModel,
  createRadarModel,
  createScatterModel,
} from "./model/series";
import type { ChartState } from "./model/shared";
import type { ChartInput, ChartRow, ChartSpec, ChartValue } from "./types";

interface ChartModels<Row> {
  line: CartesianModel<Row>;
  bar: CartesianModel<Row>;
  area: CartesianModel<Row>;
  scatter: ScatterModel<Row>;
  bubble: ScatterModel<Row>;
  pie: PieModel<Row>;
  donut: PieModel<Row>;
  radar: RadarModel<Row>;
  heatmap: HeatmapModel<Row>;
  boxplot: BoxplotModel<Row>;
  candlestick: CandlestickModel<Row>;
  treemap: HierarchyModel<Row>;
  sunburst: HierarchyModel<Row>;
}

/** The model for one or more chart types. Narrow it with `model.type` when the type is not known in advance. */
export type ChartModel<Row = ChartRow, Type extends ChartSpec["type"] = ChartSpec["type"]> = ChartModels<Row>[Type];

function createModel({ data, spec }: ChartInput, state: Partial<ChartState>): ChartModel {
  switch (spec.type) {
    case "line":
    case "bar":
    case "area":
      return createCartesianModel(data, spec, state);
    case "scatter":
    case "bubble":
      return createScatterModel(data, spec, state);
    case "pie":
    case "donut":
      return createPieModel(data, spec, state);
    case "radar":
      return createRadarModel(data, spec, state);
    case "heatmap":
      return createHeatmapModel(data, spec, state);
    case "boxplot":
      return createBoxplotModel(data, spec, state);
    case "candlestick":
      return createCandlestickModel(data, spec, state);
    case "treemap":
    case "sunburst":
      return createHierarchyModel(data, spec, state);
  }
}

/**
 * Derives what a renderer needs to draw a chart.
 * Check untrusted input with `assertChartInput` first.
 */
export function createChartModel<
  Row extends Record<keyof Row, ChartValue> = ChartRow,
  Spec extends ChartSpec<Row> = ChartSpec<Row>,
>(input: ChartInput<Row, Spec>, state: Partial<ChartState> = {}): ChartModel<Row, Spec["type"]> {
  // Field names were checked against Row by ChartInput, so the calculation can read rows dynamically.
  return createModel(input as unknown as ChartInput, state) as unknown as ChartModel<Row, Spec["type"]>;
}
