import * as z from "zod";
import { diagramIdSchema, diagramLabelSchema } from "../schema/diagramFields";
import {
  type ErdColumn,
  type ErdRelation,
  type ErdTable,
  erdColumnSchema,
  erdRelationSchema,
  erdTableSchema,
} from "./erdSchema";

const commandSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("addTable"), table: erdTableSchema }),
  z.strictObject({ type: z.literal("addColumn"), tableId: diagramIdSchema, column: erdColumnSchema }),
  z.strictObject({ type: z.literal("renameTable"), tableId: diagramIdSchema, name: diagramLabelSchema }),
  z.strictObject({ type: z.literal("addRelation"), relation: erdRelationSchema }),
]);

export type ErdCommand =
  | { readonly type: "addTable"; readonly table: ErdTable }
  | { readonly type: "addColumn"; readonly tableId: string; readonly column: ErdColumn }
  | { readonly type: "renameTable"; readonly tableId: string; readonly name: string }
  | { readonly type: "addRelation"; readonly relation: ErdRelation };

export const erdCommandsSchema = z.array(commandSchema).min(1).max(300);
export const erdCommandsJsonSchema = z.toJSONSchema(erdCommandsSchema, { target: "draft-2020-12" });
