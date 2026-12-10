import type { ErdLayout } from "../../index";

export function ErdPreview({ layout }: { layout: ErdLayout }) {
  const foreignKeys = new Map<string, Set<string>>();
  for (const { source } of layout.relations) {
    const fields = foreignKeys.get(source.tableId) ?? new Set<string>();
    fields.add(source.columnId);
    foreignKeys.set(source.tableId, fields);
  }

  return (
    <svg
      className="diagram-erd-canvas"
      width={layout.width}
      height={layout.height}
      role="img"
      aria-label="Entity relationship diagram"
    >
      {layout.tables.map(({ id, name, x, y, width, height, headerHeight, columns }) => (
        <g key={id} data-table-id={id}>
          <rect x={x} y={y} width={width} height={height} rx="9" fill="#fff" stroke="#9fadc3" />
          <rect x={x + 1} y={y + 1} width={width - 2} height={headerHeight - 1} rx="8" fill="#e9effa" />
          <text x={x + 12} y={y + headerHeight / 2} dominantBaseline="central" className="diagram-erd-title">
            <title>{name}</title>
            {name.length > 23 ? `${name.slice(0, 22)}…` : name}
          </text>
          {columns.map((column) => (
            <g key={column.id} data-column-id={column.id}>
              <title>{`${column.name} · ${column.dataType}${column.nullable ? " · nullable" : ""}`}</title>
              <path d={`M${x},${column.y}h${width}`} stroke="#e2e8f2" />
              <text x={x + 10} y={column.y + column.height / 2} dominantBaseline="central" className="diagram-erd-key">
                {column.primaryKey ? "PK" : foreignKeys.get(id)?.has(column.id) ? "FK" : ""}
              </text>
              <text x={x + 34} y={column.y + column.height / 2} dominantBaseline="central">
                {column.name.length > 16 ? `${column.name.slice(0, 15)}…` : column.name}
              </text>
              <text
                x={x + width - 10}
                y={column.y + column.height / 2}
                textAnchor="end"
                dominantBaseline="central"
                className="diagram-erd-type"
              >
                {column.dataType.length > 8 ? `${column.dataType.slice(0, 7)}…` : column.dataType}
                {column.nullable ? "?" : ""}
              </text>
            </g>
          ))}
        </g>
      ))}
      {layout.relations.map(({ id, source, target, points, cardinality }) => {
        const ends = [points[0], points[points.length - 1]];
        const sides = [points[1], points[points.length - 2]];

        return (
          <g key={id} data-relation-id={id}>
            <title>{`${source.tableId}.${source.columnId} → ${target.tableId}.${target.columnId} (${cardinality})`}</title>
            <polyline
              points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
              fill="none"
              stroke="#55769d"
              strokeWidth="1.5"
            />
            {ends.map(({ x, y }, index) => {
              const offset = sides[index].x < x ? -8 : 8;
              return (
                <g key={index === 0 ? "source" : "target"}>
                  <circle cx={x} cy={y} r="2.8" fill="#55769d" />
                  <text x={x + offset} y={y - 6} textAnchor="middle" className="diagram-erd-cardinality">
                    {index === 0 && cardinality === "many-to-one" ? "N" : "1"}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
