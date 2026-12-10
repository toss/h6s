import type { DiagramDiagnostic } from "../diagramDiagnostic";
import { type ErdColumn, type ErdDocument, erdSchema } from "./erdSchema";

export type ErdValidation =
  | { ok: true; document: ErdDocument }
  | { ok: false; diagnostics: readonly DiagramDiagnostic[] };

export function validateErd(input: unknown): ErdValidation {
  const result = erdSchema.safeParse(input);
  if (!result.success) {
    return {
      ok: false,
      diagnostics: result.error.issues.flatMap((issue) => {
        const path = issue.path.map((part) => (typeof part === "number" ? part : String(part)));
        if (issue.code === "unrecognized_keys") {
          return issue.keys.map((key) => ({
            code: "INVALID_DOCUMENT" as const,
            path: [...path, key],
            message: `Unknown field "${key}".`,
          }));
        }
        return [{ code: "INVALID_DOCUMENT" as const, path, message: issue.message }];
      }),
    };
  }

  const diagnostics: DiagramDiagnostic[] = [];
  const tables = new Map<string, Map<string, ErdColumn>>();
  const relationIds = new Set<string>();

  for (const [tableIndex, table] of result.data.tables.entries()) {
    if (tables.has(table.id)) {
      diagnostics.push({
        code: "DUPLICATE_TABLE_ID",
        path: ["tables", tableIndex, "id"],
        message: `Duplicate table ID "${table.id}".`,
      });
    }

    const columns = new Map<string, ErdColumn>();
    for (const [columnIndex, column] of table.columns.entries()) {
      if (columns.has(column.id)) {
        diagnostics.push({
          code: "DUPLICATE_COLUMN_ID",
          path: ["tables", tableIndex, "columns", columnIndex, "id"],
          message: `Duplicate column ID "${column.id}" in "${table.id}".`,
        });
      }
      columns.set(column.id, column);
    }
    tables.set(table.id, columns);
  }

  for (const [index, relation] of result.data.relations.entries()) {
    if (relationIds.has(relation.id)) {
      diagnostics.push({
        code: "DUPLICATE_RELATION_ID",
        path: ["relations", index, "id"],
        message: `Duplicate relation ID "${relation.id}".`,
      });
    }
    relationIds.add(relation.id);

    for (const endpoint of ["source", "target"] as const) {
      const { tableId, columnId } = relation[endpoint];
      const path = ["relations", index, endpoint];
      const columns = tables.get(tableId);
      if (!columns) {
        diagnostics.push({
          code: "UNKNOWN_TABLE",
          path: [...path, "tableId"],
          message: `No table has ID "${tableId}".`,
        });
        continue;
      }
      const column = columns.get(columnId);
      if (!column) {
        diagnostics.push({
          code: "UNKNOWN_COLUMN",
          path: [...path, "columnId"],
          message: `No column "${columnId}" exists in "${tableId}".`,
        });
        continue;
      }
      if (endpoint === "target" && !column.primaryKey) {
        diagnostics.push({
          code: "INVALID_RELATION_TARGET",
          path: [...path, "columnId"],
          message: `The target "${tableId}.${columnId}" must be a primary key.`,
        });
      }
    }
  }

  return diagnostics.length ? { ok: false, diagnostics } : { ok: true, document: result.data };
}
