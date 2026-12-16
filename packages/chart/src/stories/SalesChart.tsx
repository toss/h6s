import { type ReactNode, useState } from "react";

import type { CartesianModel, ChartPoint, ChartSeries, ChartSpecOf } from "../index";
import type { UseChartResult } from "../react";
import "./chart.css";

export interface SalesRow {
  id: string;
  month: string;
  channel: string;
  revenue: number | null;
}

export type SalesSpec = ChartSpecOf<SalesRow, "line" | "bar" | "area">;

const size = { width: 552, height: 260, left: 44, right: 8, top: 36, bottom: 24 };
const maxBarWidth = 24;

/** Rounds the model's domain outward so the axis ends on readable numbers. */
function createTicks([low, high]: CartesianModel["y"]["domain"]): number[] {
  const span = high - low || Math.abs(high) || 1;
  const magnitude = 10 ** Math.floor(Math.log10(span / 4));
  const step = [1, 2, 5, 10].map((factor) => factor * magnitude).find((value) => span / value <= 5)!;
  const first = Math.floor(low / step);
  const last = Math.max(Math.ceil(high / step), first + 1);
  return Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step);
}

function createScales({ x, y }: CartesianModel<SalesRow>) {
  const ticks = createTicks(y.domain);
  const [low, high] = [ticks[0], ticks[ticks.length - 1]];
  const order = new Map(x.domain.map((value, index) => [value, index]));
  const band = (size.width - size.left - size.right) / Math.max(x.domain.length, 1);
  const plotHeight = size.height - size.top - size.bottom;
  return {
    ticks,
    band,
    toX: (value: ChartPoint["x"]) => size.left + band * ((order.get(value) ?? 0) + 0.5),
    toY: (value: number) => size.top + ((high - value) / (high - low)) * plotHeight,
  };
}

type DrawablePoint = ChartPoint<SalesRow> & { range: NonNullable<ChartPoint["range"]> };

function isDrawable(point: ChartPoint<SalesRow>): point is DrawablePoint {
  return point.range !== null;
}

/** Splits a series at missing values so a line does not connect across them. */
function splitAtGaps(points: readonly ChartPoint<SalesRow>[]): DrawablePoint[][] {
  const segments: DrawablePoint[][] = [[]];
  for (const point of points) {
    if (isDrawable(point)) {
      segments[segments.length - 1].push(point);
    } else {
      segments.push([]);
    }
  }
  return segments.filter((segment) => segment.length > 0);
}

function outerEdge({ y, range }: DrawablePoint): number {
  return y !== null && y < 0 ? range[0] : range[1];
}

function innerEdge({ y, range }: DrawablePoint): number {
  return y !== null && y < 0 ? range[1] : range[0];
}

function describePoint({ row }: ChartPoint<SalesRow>): string {
  return `${row.month} ${row.channel}: ${row.revenue ?? "No data"}`;
}

interface Mark {
  point: DrawablePoint;
  x: number;
  y: number;
  shape: ReactNode;
}

export function SalesChart({
  title,
  stacked,
  result: { model, toggleSeries, toggleRow },
}: { title: string; stacked: boolean; result: UseChartResult<SalesRow, SalesSpec> }) {
  const [activeRowId, setActiveRowId] = useState<string | null>(null);
  const { ticks, band, toX, toY } = createScales(model);
  const colorOf = (series: ChartSeries<SalesRow>) => `var(--series-${model.series.indexOf(series) + 1})`;
  const visibleSeries = model.series.filter(({ visible }) => visible);

  const columns = stacked ? 1 : Math.max(visibleSeries.length, 1);
  const barWidth = Math.min(maxBarWidth, (band * 0.8) / columns - 2);

  function createMark(series: ChartSeries<SalesRow>, column: number, point: DrawablePoint): Mark {
    const fill = colorOf(series);
    const center = toX(point.x);
    const y = toY(outerEdge(point));
    if (model.type !== "bar") {
      const shape = (
        <>
          <circle cx={center} cy={y} r={12} fill="transparent" />
          <circle className="chart-demo-shape" cx={center} cy={y} r={4} fill={fill} />
        </>
      );
      return { point, x: center, y, shape };
    }
    const left = center + (column - columns / 2) * (barWidth + 2) + 1;
    // Separate stacked segments from each other, but keep the first one on the baseline.
    const gap = innerEdge(point) === 0 ? 0 : 2;
    const top = Math.min(y, toY(innerEdge(point))) + (point.range[0] < 0 ? gap : 0);
    const height = Math.max(Math.abs(toY(innerEdge(point)) - y) - gap, 1);
    const shape = <rect className="chart-demo-shape" x={left} y={top} width={barWidth} height={height} fill={fill} />;
    return { point, x: left + barWidth / 2, y: top, shape };
  }

  const marks = visibleSeries.flatMap((series, index) =>
    series.points.filter(isDrawable).map((point) => createMark(series, stacked ? 0 : index, point)),
  );
  const active = marks.find(({ point }) => point.rowId === activeRowId);

  return (
    <section aria-label={title}>
      <h2>{title}</h2>
      <div className="chart-demo-legend" role="group" aria-label="Visible channels">
        {model.series.map((series) => (
          <button key={series.id} type="button" aria-pressed={series.visible} onClick={() => toggleSeries(series.id)}>
            <span className="chart-demo-swatch" style={{ background: colorOf(series) }} />
            {series.id}
          </button>
        ))}
      </div>

      <div className="chart-demo-plot">
        <svg viewBox={`0 0 ${size.width} ${size.height}`} role="group" aria-label="Revenue by month and channel">
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={size.left} x2={size.width - size.right} y1={toY(tick)} y2={toY(tick)} stroke="var(--grid)" />
              <text x={size.left - 8} y={toY(tick) + 4} textAnchor="end">
                {tick.toLocaleString("en-US")}
              </text>
            </g>
          ))}
          {model.x.domain.map((value) => (
            <text key={String(value)} x={toX(value)} y={size.height - 4} textAnchor="middle">
              {String(value)}
            </text>
          ))}

          {model.type !== "bar" &&
            visibleSeries.flatMap((series) =>
              splitAtGaps(series.points).map((segment) => {
                const outer = segment.map((point) => `${toX(point.x)},${toY(outerEdge(point))}`);
                const inner = segment.map((point) => `${toX(point.x)},${toY(innerEdge(point))}`).reverse();
                return (
                  <g key={segment[0].rowId}>
                    {model.type === "area" && (
                      <polygon points={[...outer, ...inner].join(" ")} fill={colorOf(series)} opacity={0.1} />
                    )}
                    <polyline
                      points={outer.join(" ")}
                      fill="none"
                      stroke={colorOf(series)}
                      strokeWidth={2}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  </g>
                );
              }),
            )}

          {marks.map(({ point, shape }) => (
            <g
              key={point.rowId}
              className="chart-demo-mark"
              role="button"
              tabIndex={0}
              aria-pressed={point.selected}
              aria-label={describePoint(point)}
              onClick={() => toggleRow(point.rowId)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  toggleRow(point.rowId);
                }
              }}
              onPointerEnter={() => setActiveRowId(point.rowId)}
              onPointerLeave={() => setActiveRowId(null)}
              onFocus={() => setActiveRowId(point.rowId)}
              onBlur={() => setActiveRowId(null)}
            >
              {shape}
            </g>
          ))}
        </svg>
        {active && (
          <div
            className="chart-demo-tooltip"
            aria-hidden="true"
            style={{ left: `${(active.x / size.width) * 100}%`, top: `${(active.y / size.height) * 100}%` }}
          >
            <strong>{active.point.y?.toLocaleString("en-US")}</strong> {active.point.row.channel},{" "}
            {active.point.row.month}
          </div>
        )}
      </div>

      <details>
        <summary>View as table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Month</th>
              {model.series.map(({ id }) => (
                <th key={id} scope="col">
                  {id}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {model.x.domain.map((month) => (
              <tr key={String(month)}>
                <th scope="row">{String(month)}</th>
                {model.series.map(({ id, points }) => (
                  <td key={id}>{points.find(({ x }) => x === month)?.y?.toLocaleString("en-US") ?? "No data"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
