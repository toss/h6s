---
sidebar_position: 1
---

# Get started

`@h6s/chart` is a headless chart library. You pass rows and a spec, and it returns a model with the axis order, stacks, and shares already calculated. You draw the model with SVG, Canvas, or any other renderer.

It does not provide chart components, pixel scales, colors, or tooltips.

## Install

```sh
npm install @h6s/chart
```

The React hooks need React 18 or later. The core has no dependencies and works without React.

## Draw a chart

This example draws a stacked bar chart. Select a channel to hide it, and the stacks and the y-axis range are recalculated.

```tsx
import type { ChartInput } from "@h6s/chart";
import { useChart } from "@h6s/chart/react";

interface SalesRow {
  id: string;
  month: string;
  channel: string;
  revenue: number | null;
}

const input = {
  data: {
    keyField: "id",
    rows: [
      { id: "jan-online", month: "Jan", channel: "online", revenue: 120 },
      { id: "jan-store", month: "Jan", channel: "store", revenue: 80 },
      { id: "feb-online", month: "Feb", channel: "online", revenue: 150 },
      { id: "feb-store", month: "Feb", channel: "store", revenue: null },
    ],
  },
  spec: {
    type: "bar",
    x: { field: "month", type: "ordinal" },
    y: { field: "revenue", type: "quantitative" },
    series: { field: "channel" },
    stack: "stacked",
  },
} satisfies ChartInput<SalesRow>;

const colors: Record<string, string> = { online: "#257de0", store: "#f47230" };

export function SalesChart() {
  const { model, toggleSeries } = useChart(input);
  const [min, max] = model.y.domain;
  const toY = (value: number) => 200 - ((value - min) / (max - min || 1)) * 200;

  return (
    <>
      {model.series.map((series) => (
        <button
          key={series.id}
          type="button"
          aria-pressed={series.visible}
          onClick={() => toggleSeries(series.id)}
        >
          {series.id}
        </button>
      ))}
      <svg width={300} height={200} role="img" aria-label="Revenue by month and channel">
        {model.series.flatMap((series) =>
          series.points.map(({ rowId, x, range }) =>
            range === null ? null : (
              <rect
                key={rowId}
                x={model.x.domain.indexOf(x) * 60}
                y={toY(range[1])}
                width={24}
                height={toY(range[0]) - toY(range[1])}
                fill={colors[series.id]}
              />
            ),
          ),
        )}
      </svg>
    </>
  );
}
```

`range` is the part of the y-axis a point covers, from low to high. It is `null` when the value is missing or the series is hidden.

Create `input` outside the component, or wrap it in `useMemo`. A new `input` object creates a new chart. State that is still valid carries over, and the event log starts again.

## Choose a chart type

`spec.type` decides which fields you map and what the model contains. Change `spec` to show the same rows another way.

| `spec.type` | Required | Optional | Draw from |
| --- | --- | --- | --- |
| `line` | `x`, `y` | `series` | `series[].points` |
| `bar`, `area` | `x`, `y` | `series`, `stack` | `series[].points` |
| `scatter`, `bubble` | `x`, `y` | `size`, `series` | `series[].points` |
| `pie`, `donut` | `category`, `value` | | `slices` |
| `radar` | `category`, `value` | `series` | `series[].points` |
| `heatmap` | `x`, `y`, `value` | | `cells` |
| `boxplot` | `category`, `min`, `q1`, `median`, `q3`, `max` | | `boxes` |
| `candlestick` | `x`, `open`, `high`, `low`, `close` | | `candles` |
| `treemap`, `sunburst` | `parent`, `value` | | `nodes` |

Each field has a type:

- `quantitative`: a number to measure, or `null`.
- `temporal`: a time as UTC epoch milliseconds, or `null`.
- `nominal` and `ordinal`: a category. Categories keep the order they first appear in.

## Prepare the data

- Give every row a unique string ID, and name that field in `keyField`.
- Use `null` for missing values. `null` and `0` are different.
- Combine rows before you pass them in. Stacked charts and heatmaps reject two rows in the same position.
- Use strings, finite numbers, booleans, and `null` only. Convert a `Date` with `getTime()`.

## Validate external data

TypeScript cannot check data from a server or an AI model. Call `assertChartInput` before you use it. It throws a `TypeError` that names the invalid field.

```ts
import { assertChartInput, createChartModel } from "@h6s/chart";

export function readChart(json: string) {
  const input: unknown = JSON.parse(json);
  assertChartInput(input);

  const model = createChartModel(input);
  if (model.type === "pie") {
    return model.slices;
  }
  return [];
}
```

Check `model.type` first when the chart type is not known in advance.

## Control a chart outside React

`createChart` holds the same state without React. Connect it to a component with `useChartStore`.

```ts
import { type ChartInput, createChart, replayChart } from "@h6s/chart";

export function saveAndRestore(input: ChartInput) {
  const chart = createChart(input);
  const result = chart.dispatch({ type: "series.visibility.toggle", seriesId: "online" });
  if (!result.ok) {
    console.error(result.message);
  }

  const saved = JSON.stringify({
    initial: chart.getInitialSnapshot(),
    events: chart.getEvents(),
  });

  const { initial, events } = JSON.parse(saved);
  return createChart(replayChart(initial, events));
}
```

A toggle is recorded as its result, such as `visible: false`, so replaying the log always reaches the same state.

| Command | Works with |
| --- | --- |
| `row.selection.toggle`, `row.selection.set` | All charts |
| `series.visibility.toggle`, `series.visibility.set` | Charts with series |
| `series.selection.toggle`, `series.selection.set` | Charts with series |
| `row.visibility.toggle`, `row.visibility.set` | `pie`, `donut` |
| `drilldown.set` | `treemap`, `sunburst` |

An invalid command returns `{ ok: false, message }` and leaves the chart unchanged.

## Examples

See every chart type drawn with SVG under **Chart** in [Storybook](https://storybook.h6s.dev).
