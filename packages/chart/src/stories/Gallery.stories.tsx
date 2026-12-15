import type { Meta, StoryObj } from "@storybook/react";

import type { ChartInput, ChartRow, ChartSpecOf } from "../index";
import { useChart } from "../react";
import { Boxplot, Candlestick, Heatmap, Pie, Radar, Scatter, Sunburst, Treemap } from "./Gallery";

const meta: Meta = {
  title: "Chart/Gallery",
};

export default meta;

type Input<Type extends ChartInput["spec"]["type"]> = ChartInput<ChartRow, ChartSpecOf<ChartRow, Type>>;

const quantitative = (field: string) => ({ field, type: "quantitative" }) as const;
const ordinal = (field: string) => ({ field, type: "ordinal" }) as const;

const customers: Input<"scatter" | "bubble">["data"] = {
  keyField: "id",
  rows: [
    { id: "c1", age: 21, spend: 12, visits: 3, plan: "Free" },
    { id: "c2", age: 28, spend: 35, visits: 12, plan: "Free" },
    { id: "c3", age: 34, spend: 62, visits: 25, plan: "Plus" },
    { id: "c4", age: 41, spend: 48, visits: 9, plan: "Plus" },
    { id: "c5", age: 47, spend: 88, visits: 40, plan: "Pro" },
    { id: "c6", age: 55, spend: null, visits: 18, plan: "Pro" },
    { id: "c7", age: 60, spend: 71, visits: 15, plan: "Pro" },
  ],
};

const scatterInput: Input<"scatter"> = {
  data: customers,
  spec: { type: "scatter", x: quantitative("age"), y: quantitative("spend"), series: { field: "plan" } },
};

const bubbleInput: Input<"bubble"> = {
  data: customers,
  spec: { ...scatterInput.spec, type: "bubble", size: quantitative("visits") },
};

const shares: Input<"pie" | "donut">["data"] = {
  keyField: "id",
  rows: [
    { id: "online", channel: "Online", revenue: 210 },
    { id: "store", channel: "Store", revenue: 120 },
    { id: "partner", channel: "Partner", revenue: 70 },
  ],
};

const pieInput: Input<"pie"> = {
  data: shares,
  spec: { type: "pie", category: ordinal("channel"), value: quantitative("revenue") },
};

const donutInput: Input<"donut"> = { data: shares, spec: { ...pieInput.spec, type: "donut" } };

const radarInput: Input<"radar"> = {
  data: {
    keyField: "id",
    rows: Object.entries({ Ours: [8, 6, 9, 7, 5], Theirs: [6, 8, 5, 6, 9] }).flatMap(([team, scores]) =>
      scores.map((score, index) => {
        const area = ["Speed", "Price", "Design", "Support", "Reach"][index];
        return { id: `${team}-${area}`, team, area, score };
      }),
    ),
  },
  spec: { type: "radar", category: ordinal("area"), value: quantitative("score"), series: { field: "team" } },
};

const heatmapInput: Input<"heatmap"> = {
  data: {
    keyField: "id",
    rows: Object.entries({ Mon: [12, 30, 48, 20], Tue: [8, 42, 60, 25], Wed: [15, null, 55, 33] }).flatMap(
      ([day, values]) =>
        values.map((visits, index) => {
          const hour = ["9 AM", "12 PM", "3 PM", "6 PM"][index];
          return { id: `${day}-${hour}`, day, hour, visits };
        }),
    ),
  },
  spec: { type: "heatmap", x: ordinal("hour"), y: ordinal("day"), value: quantitative("visits") },
};

const boxplotInput: Input<"boxplot"> = {
  data: {
    keyField: "id",
    rows: [
      { id: "north", region: "North", min: 10, q1: 18, median: 24, q3: 30, max: 44 },
      { id: "south", region: "South", min: 14, q1: 22, median: 26, q3: 38, max: 52 },
      { id: "west", region: "West", min: 8, q1: 12, median: 17, q3: 21, max: 29 },
    ],
  },
  spec: {
    type: "boxplot",
    category: ordinal("region"),
    min: quantitative("min"),
    q1: quantitative("q1"),
    median: quantitative("median"),
    q3: quantitative("q3"),
    max: quantitative("max"),
  },
};

const candlestickInput: Input<"candlestick"> = {
  data: {
    keyField: "id",
    rows: [
      [100, 112, 96, 108],
      [108, 115, 104, 105],
      [105, 109, 92, 95],
      [95, 106, 94, 104],
      [104, 120, 103, 118],
    ].map(([open, high, low, close], index) => ({
      id: `day-${index + 1}`,
      day: Date.UTC(2026, 0, 5 + index),
      open,
      high,
      low,
      close,
    })),
  },
  spec: {
    type: "candlestick",
    x: { field: "day", type: "temporal" },
    open: quantitative("open"),
    high: quantitative("high"),
    low: quantitative("low"),
    close: quantitative("close"),
  },
};

const categories: Input<"treemap" | "sunburst">["data"] = {
  keyField: "id",
  rows: [
    { id: "All", parent: null, revenue: null },
    { id: "Home", parent: "All", revenue: null },
    { id: "Kitchen", parent: "Home", revenue: 60 },
    { id: "Bedroom", parent: "Home", revenue: 40 },
    { id: "Tech", parent: "All", revenue: null },
    { id: "Phones", parent: "Tech", revenue: 90 },
    { id: "Audio", parent: "Tech", revenue: 30 },
    { id: "Books", parent: "All", revenue: 35 },
  ],
};

const treemapInput: Input<"treemap"> = {
  data: categories,
  spec: { type: "treemap", parent: { field: "parent" }, value: quantitative("revenue") },
};

const sunburstInput: Input<"sunburst"> = { data: categories, spec: { ...treemapInput.spec, type: "sunburst" } };

function ScatterDemo({ input }: { input: Input<"scatter" | "bubble"> }) {
  const { model, toggleRow, toggleSeries } = useChart(input);
  return <Scatter model={model} onSelect={toggleRow} onToggle={toggleSeries} />;
}

function PieDemo({ input }: { input: Input<"pie" | "donut"> }) {
  const { model, toggleRow, toggleSlice } = useChart(input);
  return <Pie model={model} onSelect={toggleRow} onToggle={toggleSlice} />;
}

function RadarDemo() {
  const { model, toggleRow, toggleSeries } = useChart(radarInput);
  return <Radar model={model} onSelect={toggleRow} onToggle={toggleSeries} />;
}

function HeatmapDemo() {
  const { model, toggleRow } = useChart(heatmapInput);
  return <Heatmap model={model} onSelect={toggleRow} />;
}

function BoxplotDemo() {
  const { model, toggleRow } = useChart(boxplotInput);
  return <Boxplot model={model} onSelect={toggleRow} />;
}

function CandlestickDemo() {
  const { model, toggleRow } = useChart(candlestickInput);
  return <Candlestick model={model} onSelect={toggleRow} />;
}

function HierarchyDemo({ input }: { input: Input<"treemap" | "sunburst"> }) {
  const { model, drillDown } = useChart(input);
  const View = model.type === "treemap" ? Treemap : Sunburst;
  return <View model={model} onDrillDown={drillDown} />;
}

export const ScatterPlot: StoryObj = { render: () => <ScatterDemo input={scatterInput} /> };
export const Bubble: StoryObj = { render: () => <ScatterDemo input={bubbleInput} /> };
export const PieChart: StoryObj = { render: () => <PieDemo input={pieInput} /> };
export const Donut: StoryObj = { render: () => <PieDemo input={donutInput} /> };
export const RadarChart: StoryObj = { render: () => <RadarDemo /> };
export const HeatmapChart: StoryObj = { render: () => <HeatmapDemo /> };
export const BoxplotChart: StoryObj = { render: () => <BoxplotDemo /> };
export const CandlestickChart: StoryObj = { render: () => <CandlestickDemo /> };
export const TreemapDrilldown: StoryObj = { render: () => <HierarchyDemo input={treemapInput} /> };
export const SunburstDrilldown: StoryObj = { render: () => <HierarchyDemo input={sunburstInput} /> };
