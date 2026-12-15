import { type ReactNode, type SVGProps, useState } from "react";

import type {
  BoxplotModel,
  CandlestickModel,
  ChartAxis,
  ChartRow,
  ChartSeries,
  HeatmapModel,
  HierarchyModel,
  HierarchyNode,
  PieModel,
  RadarModel,
  ScatterModel,
} from "../index";
import "./chart.css";
import "./gallery.css";

type Extent = readonly [number, number];
type Select = (rowId: string) => void;
type Toggle = (id: string) => void;

const width = 480;
const height = 260;
const plot = { left: 56, right: 464, top: 16, bottom: 232 };

/** Maps the domain onto pixels, with a margin so marks do not touch the edge. */
function scale([low, high]: Extent, [start, end]: Extent, margin = 0.08) {
  const span = high - low || 1;
  const from = low - span * margin;
  const to = high + span * margin;
  return (value: number) => start + ((value - from) / (to - from)) * (end - start);
}

function bands({ domain }: ChartAxis, [start, end]: Extent) {
  const size = (end - start) / Math.max(domain.length, 1);
  const order = new Map(domain.map((value, index) => [value, index]));
  return { size, center: (value: ChartAxis["domain"][number]) => start + size * ((order.get(value) ?? 0) + 0.5) };
}

function seriesColor(index: number): string {
  return `var(--series-${(index % 4) + 1})`;
}

interface FrameProps {
  label: string;
  header?: ReactNode;
  children: (show: (text: string) => void) => ReactNode;
}

function Frame({ label, header, children }: FrameProps) {
  const [readout, setReadout] = useState("");
  return (
    <div className="chart-demo chart-gallery">
      {header}
      <svg viewBox={`0 0 ${width} ${height}`} role="group" aria-label={label}>
        {children(setReadout)}
      </svg>
      <output>{readout || "Hover or focus a mark to read its value."}</output>
    </div>
  );
}

interface LegendItem {
  id: string;
  name: string;
  visible: boolean;
}

function Legend({ items, onToggle }: { items: readonly LegendItem[]; onToggle: (id: string) => void }) {
  return (
    <div className="chart-demo-legend" role="group" aria-label="Visible items">
      {items.map(({ id, name, visible }, index) => (
        <button key={id} type="button" aria-pressed={visible} onClick={() => onToggle(id)}>
          <span className="chart-demo-swatch" style={{ background: seriesColor(index) }} />
          {name}
        </button>
      ))}
    </div>
  );
}

function SeriesLegend({ series, onToggle }: { series: readonly ChartSeries<ChartRow, unknown>[]; onToggle: Toggle }) {
  return <Legend items={series.map(({ id, visible }) => ({ id, name: id, visible }))} onToggle={onToggle} />;
}

interface MarkProps extends Omit<SVGProps<SVGGElement>, "onSelect"> {
  label: string;
  selected: boolean;
  onActivate: () => void;
  show: (text: string) => void;
}

function Mark({ label, selected, onActivate, show, children, ...rest }: MarkProps) {
  return (
    <g
      {...rest}
      className="chart-demo-mark"
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={selected}
      onClick={onActivate}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onActivate();
        }
      }}
      onFocus={() => show(label)}
      onBlur={() => show("")}
      onPointerEnter={() => show(label)}
      onPointerLeave={() => show("")}
    >
      {children}
    </g>
  );
}

function ValueAxis({ domain, toY }: { domain: Extent; toY: (value: number) => number }) {
  return [domain[0], (domain[0] + domain[1]) / 2, domain[1]].map((value) => (
    <g key={value}>
      <line x1={plot.left} x2={plot.right} y1={toY(value)} y2={toY(value)} stroke="var(--grid)" />
      <text x={plot.left - 8} y={toY(value) + 4} textAnchor="end">
        {Number(value.toFixed(1))}
      </text>
    </g>
  ));
}

function BandAxis({ axis, format = String }: { axis: ChartAxis; format?: (value: unknown) => string }) {
  const { center } = bands(axis, [plot.left, plot.right]);
  return axis.domain.map((value) => (
    <text key={String(value)} x={center(value)} y={height - 8} textAnchor="middle">
      {format(value)}
    </text>
  ));
}

export function Scatter({ model, onSelect, onToggle }: { model: ScatterModel; onSelect: Select; onToggle: Toggle }) {
  const xs = model.x.domain as readonly number[];
  const toX = scale([xs[0], xs[xs.length - 1]], [plot.left, plot.right]);
  const toY = scale(model.y.domain, [plot.bottom, plot.top]);
  // Area, not radius, should grow with the value.
  const toRadius = (size: number | null) =>
    model.size && size !== null ? 4 + 16 * Math.sqrt(size / (model.size.domain[1] || 1)) : 5;
  return (
    <Frame label="Spend by age" header={<SeriesLegend series={model.series} onToggle={onToggle} />}>
      {(show) => (
        <>
          <ValueAxis domain={model.y.domain} toY={toY} />
          {[xs[0], xs[xs.length - 1]].map((value) => (
            <text key={value} x={toX(value)} y={height - 8} textAnchor="middle">
              {value}
            </text>
          ))}
          {model.series.flatMap((series, index) =>
            series.points.map((point) =>
              point.range === null ? null : (
                <Mark
                  key={point.rowId}
                  label={`${series.id}: ${point.x}, ${point.y}${point.size === null ? "" : `, size ${point.size}`}`}
                  selected={point.selected}
                  onActivate={() => onSelect(point.rowId)}
                  show={show}
                >
                  <circle
                    className="chart-demo-shape"
                    cx={toX(point.x as number)}
                    cy={toY(point.range[1])}
                    r={toRadius(point.size)}
                    fill={seriesColor(index)}
                    stroke="var(--surface)"
                    strokeWidth={2}
                  />
                </Mark>
              ),
            ),
          )}
        </>
      )}
    </Frame>
  );
}

const circle = { x: width / 2, y: height / 2, radius: 112 };

function toPoint(radius: number, turn: number): string {
  const angle = turn * 2 * Math.PI - Math.PI / 2;
  return `${circle.x + radius * Math.cos(angle)},${circle.y + radius * Math.sin(angle)}`;
}

function arc(inner: number, outer: number, [start, end]: Extent): string {
  // An arc cannot start and end on the same point, so stop just short of a full turn.
  const stop = Math.min(end, start + 0.9999);
  const large = stop - start > 0.5 ? 1 : 0;
  return [
    `M${toPoint(outer, start)}`,
    `A${outer},${outer} 0 ${large} 1 ${toPoint(outer, stop)}`,
    `L${toPoint(inner, stop)}`,
    `A${inner},${inner} 0 ${large} 0 ${toPoint(inner, start)}Z`,
  ].join("");
}

export function Pie({ model, onSelect, onToggle }: { model: PieModel; onSelect: Select; onToggle: Toggle }) {
  const items = model.slices.map(({ rowId, category, visible }) => ({ id: rowId, name: String(category), visible }));
  const legend = <Legend items={items} onToggle={onToggle} />;
  return (
    <Frame label="Share by channel" header={legend}>
      {(show) => (
        <>
          {model.slices.map((slice, index) =>
            slice.range === null || slice.ratio === null ? null : (
              <Mark
                key={slice.rowId}
                label={`${slice.category}: ${slice.value} (${Math.round(slice.ratio * 100)}%)`}
                selected={slice.selected}
                onActivate={() => onSelect(slice.rowId)}
                show={show}
              >
                <path
                  className="chart-demo-shape"
                  d={arc(model.type === "donut" ? 68 : 0, circle.radius, slice.range)}
                  fill={seriesColor(index)}
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              </Mark>
            ),
          )}
          {model.type === "donut" && (
            <text className="chart-gallery-strong" x={circle.x} y={circle.y + 4} textAnchor="middle">
              {model.total}
            </text>
          )}
        </>
      )}
    </Frame>
  );
}

export function Radar({ model, onSelect, onToggle }: { model: RadarModel; onSelect: Select; onToggle: Toggle }) {
  const radius = 84;
  const toRadius = scale(model.value.domain, [0, radius], 0);
  const turnOf = new Map(model.category.domain.map((value, index) => [value, index / model.category.domain.length]));
  return (
    <Frame label="Scores by category" header={<SeriesLegend series={model.series} onToggle={onToggle} />}>
      {(show) => (
        <>
          {[0.5, 1].map((ring) => (
            <polygon
              key={ring}
              points={[...turnOf.values()].map((turn) => toPoint(radius * ring, turn)).join(" ")}
              fill="none"
              stroke="var(--grid)"
            />
          ))}
          {model.category.domain.map((category) => {
            const [x, y] = toPoint(radius + 28, turnOf.get(category)!).split(",");
            return (
              <text key={String(category)} x={x} y={Number(y) + 4} textAnchor="middle">
                {String(category)}
              </text>
            );
          })}
          {model.series.map((series, index) => {
            if (!series.visible) return null;
            const points = series.points.filter(({ value }) => value !== null);
            return (
              <g key={series.id} stroke={seriesColor(index)} strokeWidth={2}>
                <polygon
                  points={points
                    .map(({ category, value }) => toPoint(toRadius(value!), turnOf.get(category)!))
                    .join(" ")}
                  fill={seriesColor(index)}
                  fillOpacity={0.1}
                />
                {points.map((point) => {
                  const [cx, cy] = toPoint(toRadius(point.value!), turnOf.get(point.category)!).split(",");
                  return (
                    <Mark
                      key={point.rowId}
                      label={`${series.id}, ${point.category}: ${point.value}`}
                      selected={point.selected}
                      onActivate={() => onSelect(point.rowId)}
                      show={show}
                    >
                      <circle cx={cx} cy={cy} r={12} fill="transparent" stroke="none" />
                      <circle className="chart-demo-shape" cx={cx} cy={cy} r={4} fill={seriesColor(index)} />
                    </Mark>
                  );
                })}
              </g>
            );
          })}
        </>
      )}
    </Frame>
  );
}

export function Heatmap({ model, onSelect }: { model: HeatmapModel; onSelect: Select }) {
  const columns = bands(model.x, [plot.left, plot.right]);
  const rows = bands(model.y, [plot.top, plot.bottom]);
  const toShare = scale(model.value.domain, [0, 100], 0);
  return (
    <Frame label="Visits by day and hour">
      {(show) => (
        <>
          <BandAxis axis={model.x} />
          {model.y.domain.map((value) => (
            <text key={String(value)} x={plot.left - 8} y={rows.center(value) + 4} textAnchor="end">
              {String(value)}
            </text>
          ))}
          {model.cells.map((cell) => (
            <Mark
              key={cell.rowId}
              label={`${cell.y} ${cell.x}: ${cell.value ?? "No data"}`}
              selected={cell.selected}
              onActivate={() => onSelect(cell.rowId)}
              show={show}
            >
              <rect
                className="chart-demo-shape"
                x={columns.center(cell.x) - columns.size / 2 + 1}
                y={rows.center(cell.y) - rows.size / 2 + 1}
                width={columns.size - 2}
                height={rows.size - 2}
                fill={
                  cell.value === null
                    ? "var(--grid)"
                    : `color-mix(in oklab, var(--sequential-high) ${toShare(cell.value)}%, var(--sequential-low))`
                }
              />
            </Mark>
          ))}
        </>
      )}
    </Frame>
  );
}

export function Boxplot({ model, onSelect }: { model: BoxplotModel; onSelect: Select }) {
  const { center } = bands(model.category, [plot.left, plot.right]);
  const toY = scale(model.value.domain, [plot.bottom, plot.top]);
  return (
    <Frame label="Delivery time by region">
      {(show) => (
        <>
          <ValueAxis domain={model.value.domain} toY={toY} />
          <BandAxis axis={model.category} />
          {model.boxes.map(({ rowId, category, stats, selected }) => {
            if (stats === null) return null;
            const x = center(category);
            return (
              <Mark
                key={rowId}
                label={`${category}: ${stats.min}, ${stats.q1}, ${stats.median}, ${stats.q3}, ${stats.max}`}
                selected={selected}
                onActivate={() => onSelect(rowId)}
                show={show}
              >
                <line x1={x} x2={x} y1={toY(stats.min)} y2={toY(stats.max)} stroke="var(--series-1)" strokeWidth={2} />
                <rect
                  className="chart-demo-shape"
                  x={x - 12}
                  y={toY(stats.q3)}
                  width={24}
                  height={toY(stats.q1) - toY(stats.q3)}
                  fill="var(--series-1)"
                />
                <line
                  x1={x - 12}
                  x2={x + 12}
                  y1={toY(stats.median)}
                  y2={toY(stats.median)}
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              </Mark>
            );
          })}
        </>
      )}
    </Frame>
  );
}

function formatDay(value: unknown): string {
  return new Date(value as number).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function Candlestick({ model, onSelect }: { model: CandlestickModel; onSelect: Select }) {
  const { center } = bands(model.x, [plot.left, plot.right]);
  const toY = scale(model.y.domain, [plot.bottom, plot.top]);
  return (
    <Frame label="Daily prices">
      {(show) => (
        <>
          <ValueAxis domain={model.y.domain} toY={toY} />
          <BandAxis axis={model.x} format={formatDay} />
          {model.candles.map(({ rowId, x: day, prices, selected }) => {
            if (prices === null) return null;
            const { open, high, low, close } = prices;
            const x = center(day);
            const rising = close >= open;
            const color = rising ? "var(--series-1)" : "var(--series-2)";
            return (
              <Mark
                key={rowId}
                label={`${formatDay(day)}: open ${open}, high ${high}, low ${low}, close ${close}`}
                selected={selected}
                onActivate={() => onSelect(rowId)}
                show={show}
              >
                <line x1={x} x2={x} y1={toY(low)} y2={toY(high)} stroke={color} strokeWidth={2} />
                <rect
                  className="chart-demo-shape"
                  x={x - 8}
                  y={toY(Math.max(open, close))}
                  width={16}
                  height={Math.max(Math.abs(toY(open) - toY(close)), 1)}
                  fill={rising ? "var(--surface)" : color}
                  stroke={color}
                  strokeWidth={2}
                />
              </Mark>
            );
          })}
        </>
      )}
    </Frame>
  );
}

interface HierarchyProps {
  model: HierarchyModel;
  onDrillDown: (nodeId: string | null) => void;
}

/** Colors each branch under the current node, so a leaf shares its branch's color. */
function createBranchColors({ nodes }: HierarchyModel): (node: HierarchyNode) => string {
  const colors = new Map<string, string>();
  let branch = 0;
  for (const { rowId, parentId, depth } of nodes) {
    colors.set(rowId, depth === 0 ? "var(--grid)" : depth === 1 ? seriesColor(branch++) : colors.get(parentId!)!);
  }
  return ({ rowId }) => colors.get(rowId)!;
}

function Breadcrumb({ model, onDrillDown }: HierarchyProps) {
  return (
    <nav className="chart-demo-legend" aria-label="Current location">
      {model.path.map(({ rowId }, index) => (
        <button
          key={rowId}
          type="button"
          aria-current={index === model.path.length - 1 ? "location" : undefined}
          onClick={() => onDrillDown(index === 0 ? null : rowId)}
        >
          {rowId}
        </button>
      ))}
    </nav>
  );
}

/** Splits each parent's box along its longer side, using the share each child covers. */
function layoutTreemap({ nodes }: HierarchyModel) {
  const boxes = new Map<string, { x: number; y: number; width: number; height: number; range: Extent }>();
  for (const { rowId, parentId, depth, range } of nodes) {
    const parent = boxes.get(parentId ?? "");
    if (range === null) continue;
    if (depth === 0 || parent === undefined) {
      boxes.set(rowId, { x: 0, y: 0, width, height, range });
      continue;
    }
    const span = parent.range[1] - parent.range[0] || 1;
    const start = (range[0] - parent.range[0]) / span;
    const share = (range[1] - range[0]) / span;
    boxes.set(
      rowId,
      parent.width >= parent.height
        ? { ...parent, x: parent.x + parent.width * start, width: parent.width * share, range }
        : { ...parent, y: parent.y + parent.height * start, height: parent.height * share, range },
    );
  }
  return boxes;
}

export function Treemap({ model, onDrillDown }: HierarchyProps) {
  const boxes = layoutTreemap(model);
  const colorOf = createBranchColors(model);
  return (
    <Frame label="Revenue by category" header={<Breadcrumb model={model} onDrillDown={onDrillDown} />}>
      {(show) =>
        model.nodes.map((node) => {
          const box = boxes.get(node.rowId);
          if (!node.leaf || box === undefined) return null;
          return (
            <Mark
              key={node.rowId}
              label={`${node.rowId}: ${node.value}`}
              selected={node.selected}
              onActivate={() => onDrillDown(node.parentId)}
              show={show}
            >
              <rect
                className="chart-demo-shape"
                x={box.x + 1}
                y={box.y + 1}
                width={Math.max(box.width - 2, 0)}
                height={Math.max(box.height - 2, 0)}
                fill={colorOf(node)}
              />
              {box.width > 56 && box.height > 24 && (
                <text x={box.x + 8} y={box.y + 20} style={{ fill: "#191919" }}>
                  {node.rowId}
                </text>
              )}
            </Mark>
          );
        })
      }
    </Frame>
  );
}

export function Sunburst({ model, onDrillDown }: HierarchyProps) {
  const colorOf = createBranchColors(model);
  const depth = Math.max(0, ...model.nodes.map((node) => node.depth));
  const ring = circle.radius / (depth + 1);
  return (
    <Frame label="Revenue by category" header={<Breadcrumb model={model} onDrillDown={onDrillDown} />}>
      {(show) =>
        model.nodes.map((node) =>
          node.range === null ? null : (
            <Mark
              key={node.rowId}
              label={`${node.rowId}: ${node.value}`}
              selected={node.selected}
              onActivate={() => onDrillDown(node.depth === 0 ? node.parentId : node.rowId)}
              show={show}
            >
              <path
                className="chart-demo-shape"
                d={arc(ring * node.depth, ring * (node.depth + 1), node.range)}
                fill={colorOf(node)}
                stroke="var(--surface)"
                strokeWidth={2}
              />
            </Mark>
          ),
        )
      }
    </Frame>
  );
}
