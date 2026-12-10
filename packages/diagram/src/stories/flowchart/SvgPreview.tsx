import type { DiagramLayout } from "../../index";
import { Connectors } from "./Connectors";

export function SvgPreview({ layout }: { layout: DiagramLayout }) {
  return (
    <svg width={layout.width} height={layout.height} role="img" aria-label="Flowchart drawn as SVG shapes">
      <Connectors edges={layout.edges} />
      {layout.nodes.map(({ id, kind, label, x, y, width, height }) => (
        <svg key={id} x={x} y={y} width={width} height={height} data-kind={kind} className="diagram-shape">
          <title>{label}</title>
          <rect
            x="0.5"
            y="0.5"
            width={width - 1}
            height={height - 1}
            rx={kind === "start" || kind === "end" ? 30 : 8}
          />
          <text x={width / 2} y={height / 2} dy="0.35em" textAnchor="middle">
            {label}
          </text>
        </svg>
      ))}
    </svg>
  );
}
