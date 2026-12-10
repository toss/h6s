import { useId } from "react";
import type { DiagramLayout } from "../../index";

export function Connectors({ edges }: { edges: DiagramLayout["edges"] }) {
  const arrow = useId();
  return (
    <>
      <defs>
        <marker id={arrow} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" viewBox="0 0 8 8">
          <path d="M 0 0 L 8 4 L 0 8 Z" fill="currentColor" />
        </marker>
      </defs>
      {edges.map(({ id, points, label }) => (
        <polyline
          key={id}
          points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          markerEnd={`url(#${arrow})`}
        >
          {label && <title>{label}</title>}
        </polyline>
      ))}
      {edges.map(
        ({ id, label, labelPosition }) =>
          label !== undefined &&
          labelPosition !== undefined && (
            <svg
              key={id}
              x={labelPosition.x - 48}
              y={labelPosition.y - 11}
              width="96"
              height="22"
              className="diagram-edge-label"
            >
              <title>{label}</title>
              <text x="48" y="11" dy="0.35em" textAnchor="middle">
                {label}
              </text>
            </svg>
          ),
      )}
    </>
  );
}
