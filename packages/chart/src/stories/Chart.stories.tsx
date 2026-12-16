import type { Meta, StoryObj } from "@storybook/react";
import { useMemo, useState } from "react";

import { type Chart, type ChartInput, createChart, replayChart } from "../index";
import { useChart, useChartStore } from "../react";
import { SalesChart, type SalesRow, type SalesSpec } from "./SalesChart";

const meta: Meta = {
  title: "Chart/useChart",
};

export default meta;

function createRows(revenue: Record<string, (number | null)[]>): SalesRow[] {
  return Object.entries(revenue).flatMap(([channel, values]) =>
    values.map((value, index) => {
      const month = ["Jan", "Feb", "Mar", "Apr"][index];
      return { id: `${month}-${channel}`, month, channel, revenue: value };
    }),
  );
}

const sales: ChartInput<SalesRow>["data"] = {
  keyField: "id",
  rows: createRows({ Online: [120, 150, 180, 210], Store: [80, null, 95, 70], Partner: [40, 55, 30, 65] }),
};

const profit: ChartInput<SalesRow>["data"] = {
  keyField: "id",
  rows: createRows({ Online: [60, -20, 45, 80], Store: [-30, -45, 20, null], Partner: [25, 15, -10, 30] }),
};

const bindings = {
  x: { field: "month", type: "ordinal" },
  y: { field: "revenue", type: "quantitative" },
  series: { field: "channel" },
} as const;

const specs = {
  "Stacked bar": { ...bindings, type: "bar", stack: "stacked" },
  "Grouped bar": { ...bindings, type: "bar" },
  Line: { ...bindings, type: "line" },
  "Stacked area": { ...bindings, type: "area", stack: "stacked" },
} satisfies Record<string, SalesSpec>;

type SpecName = keyof typeof specs;

function isStacked(name: SpecName): boolean {
  return name.startsWith("Stacked");
}

function RestoredChart({ chart, name }: { chart: Chart<SalesRow, SalesSpec>; name: SpecName }) {
  return <SalesChart title="Restored from log" stacked={isStacked(name)} result={useChartStore(chart)} />;
}

function Playground({ data }: { data: ChartInput<SalesRow>["data"] }) {
  const [name, setName] = useState<SpecName>("Stacked bar");
  const [restored, setRestored] = useState<Chart<SalesRow, SalesSpec> | null>(null);
  const input = useMemo<ChartInput<SalesRow, SalesSpec>>(() => ({ data, spec: specs[name] }), [data, name]);
  const result = useChart(input);

  function restoreFromLog() {
    const saved = JSON.stringify({
      initial: result.chart.getInitialSnapshot(),
      events: result.chart.getEvents(),
    });
    const { initial, events } = JSON.parse(saved);
    setRestored(createChart(replayChart<SalesRow, SalesSpec>(initial, events)));
  }

  return (
    <div className="chart-demo">
      <fieldset className="chart-demo-row">
        <legend>Chart type</legend>
        {(Object.keys(specs) as SpecName[]).map((option) => (
          <label key={option}>
            <input
              type="radio"
              name="chart-type"
              checked={option === name}
              onChange={() => {
                setName(option);
                setRestored(null);
              }}
            />{" "}
            {option}
          </label>
        ))}
      </fieldset>

      <SalesChart title="Revenue by channel" stacked={isStacked(name)} result={result} />

      <h3>Confirmed events</h3>
      <pre>{result.chart.getEvents().map((event) => `${JSON.stringify(event)}\n`)}</pre>
      <button type="button" onClick={restoreFromLog}>
        Restore from log
      </button>
      {restored && <RestoredChart chart={restored} name={name} />}
    </div>
  );
}

export const SwitchTypeAndReplay: StoryObj = {
  render: () => <Playground data={sales} />,
};

export const MissingAndNegativeValues: StoryObj = {
  render: () => <Playground data={profit} />,
};
