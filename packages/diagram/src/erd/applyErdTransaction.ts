import type { TransactionResult } from "../applyTransaction";
import { type ErdCommand, erdCommandsSchema } from "./erdCommandSchema";
import type { ErdDocument } from "./erdSchema";
import { validateErd } from "./validateErd";

export function applyErdTransaction(document: ErdDocument, input: unknown): TransactionResult<ErdDocument, ErdCommand> {
  const parsed = erdCommandsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      diagnostics: parsed.error.issues.map((issue) => ({
        code: "INVALID_COMMAND",
        path: ["commands", ...issue.path.map((key) => (typeof key === "number" ? key : String(key)))],
        message: issue.message,
      })),
    };
  }

  const tables = [...document.tables];
  const relations = [...document.relations];
  const tableIndices = new Map(tables.map(({ id }, index) => [id, index]));
  const relationIds = new Set(relations.map(({ id }) => id));
  const relationCommands = new Map<number, number>();

  for (const [index, command] of parsed.data.entries()) {
    const path = ["commands", index];
    switch (command.type) {
      case "addTable": {
        const { id } = command.table;
        if (tableIndices.has(id)) {
          return {
            ok: false,
            diagnostics: [
              { code: "DUPLICATE_TABLE_ID", path: [...path, "table", "id"], message: `Duplicate table ID "${id}".` },
            ],
          };
        }
        tableIndices.set(id, tables.length);
        tables.push(command.table);
        break;
      }
      case "addColumn":
      case "renameTable": {
        const tableIndex = tableIndices.get(command.tableId);
        if (tableIndex === undefined) {
          return {
            ok: false,
            diagnostics: [
              { code: "UNKNOWN_TABLE", path: [...path, "tableId"], message: `No table has ID "${command.tableId}".` },
            ],
          };
        }
        const table = tables[tableIndex];

        if (command.type === "renameTable") {
          tables[tableIndex] = { ...table, name: command.name };
        } else {
          const { id } = command.column;
          if (table.columns.some((column) => column.id === id)) {
            return {
              ok: false,
              diagnostics: [
                {
                  code: "DUPLICATE_COLUMN_ID",
                  path: [...path, "column", "id"],
                  message: `Duplicate column ID "${id}" in "${table.id}".`,
                },
              ],
            };
          }
          tables[tableIndex] = { ...table, columns: [...table.columns, command.column] };
        }
        break;
      }
      case "addRelation": {
        const { id } = command.relation;
        if (relationIds.has(id)) {
          return {
            ok: false,
            diagnostics: [
              {
                code: "DUPLICATE_RELATION_ID",
                path: [...path, "relation", "id"],
                message: `Duplicate relation ID "${id}".`,
              },
            ],
          };
        }
        relationIds.add(id);
        relationCommands.set(relations.length, index);
        relations.push(command.relation);
        break;
      }
    }
  }

  const result = validateErd({ ...document, tables, relations });
  if (result.ok) return { ...result, commands: parsed.data };

  return {
    ok: false,
    diagnostics: result.diagnostics.map((diagnostic) => {
      const [collection, index, ...fields] = diagnostic.path;
      const commandIndex =
        collection === "relations" && typeof index === "number" ? relationCommands.get(index) : undefined;
      if (commandIndex === undefined) return diagnostic;
      return { ...diagnostic, path: ["commands", commandIndex, "relation", ...fields] };
    }),
  };
}
