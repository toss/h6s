import { useId } from "react";
import type { SequenceLayout } from "../../index";

export function SequencePreview({ layout }: { layout: SequenceLayout }) {
  const arrowId = useId();

  return (
    <svg
      className="diagram-sequence-canvas"
      width={layout.width}
      height={layout.height}
      role="img"
      aria-label="Checkout request and response sequence"
    >
      <defs>
        <marker id={arrowId} markerWidth="8" markerHeight="8" refX="7" refY="4" viewBox="0 0 8 8" orient="auto">
          <path d="M 0 0 L 8 4 L 0 8 Z" fill="#315682" />
        </marker>
      </defs>
      {layout.participants.map(({ id, label, x, y, width, height, lifeline }) => (
        <g key={id} data-participant-id={id}>
          <rect x={x} y={y} width={width} height={height} rx="8" fill="#e8effa" stroke="#acbdd5" />
          <text x={lifeline.x} y={y + height / 2} dominantBaseline="central" textAnchor="middle" fontWeight="700">
            <title>{label}</title>
            {label.length > 18 ? `${label.slice(0, 17)}…` : label}
          </text>
          <line
            x1={lifeline.x}
            x2={lifeline.x}
            y1={lifeline.startY}
            y2={lifeline.endY}
            stroke="#a8b6c9"
            strokeDasharray="5 4"
          />
        </g>
      ))}
      {layout.messages.map(({ id, kind, from, to, label, points, labelPosition }) => (
        <g key={id} data-message-id={id} data-message-kind={kind} className="diagram-sequence-message">
          <title>{`${kind}: ${from} → ${to} · ${label}`}</title>
          <polyline
            points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray={kind === "response" ? "5 4" : undefined}
            markerEnd={`url(#${arrowId})`}
          />
          <text x={labelPosition.x} y={labelPosition.y} textAnchor="middle" fill="currentColor">
            {label.length > 32 ? `${label.slice(0, 31)}…` : label}
          </text>
        </g>
      ))}
    </svg>
  );
}
