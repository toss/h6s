import type { DiagramLayout } from "../../index";
import { Connectors } from "./Connectors";

export function HtmlPreview({ layout }: { layout: DiagramLayout }) {
  return (
    <div className="diagram-html-stage" style={{ width: layout.width, height: layout.height }}>
      <svg width={layout.width} height={layout.height} role="img" aria-label="Connections between flowchart nodes">
        <Connectors edges={layout.edges} />
      </svg>
      {layout.nodes.map(({ id, kind, label, x, y, width, height }) => (
        <div key={id} className="diagram-card" data-kind={kind} style={{ left: x, top: y, width, height }}>
          <span>{kind}</span>
          <strong title={label}>{label}</strong>
        </div>
      ))}
    </div>
  );
}
