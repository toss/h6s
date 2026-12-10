import * as z from "zod";
import { diagramIdSchema, diagramLabelSchema } from "../schema/diagramFields";

export const erdColumnSchema = z.strictObject({
  id: diagramIdSchema,
  name: diagramLabelSchema,
  dataType: z.string().min(1).max(60),
  primaryKey: z.boolean().optional(),
  nullable: z.boolean().optional(),
});

export const erdTableSchema = z.strictObject({
  id: diagramIdSchema,
  name: diagramLabelSchema,
  columns: z.array(erdColumnSchema).max(50),
});

const columnRef = z.strictObject({ tableId: diagramIdSchema, columnId: diagramIdSchema });

export const erdRelationSchema = z.strictObject({
  id: diagramIdSchema,
  source: columnRef,
  target: columnRef,
  cardinality: z.enum(["many-to-one", "one-to-one"]),
});

export const erdSchema = z.strictObject({
  kind: z.literal("erd"),
  version: z.literal(1),
  tables: z.array(erdTableSchema).max(40),
  relations: z.array(erdRelationSchema).max(120),
});

export type ErdColumn = Readonly<z.infer<typeof erdColumnSchema>>;
export type ErdTable = Readonly<Omit<z.infer<typeof erdTableSchema>, "columns"> & { columns: readonly ErdColumn[] }>;
type ColumnRef = Readonly<z.infer<typeof columnRef>>;
export type ErdRelation = Readonly<
  Omit<z.infer<typeof erdRelationSchema>, "source" | "target"> & { source: ColumnRef; target: ColumnRef }
>;

export interface ErdDocument {
  readonly kind: "erd";
  readonly version: 1;
  readonly tables: readonly ErdTable[];
  readonly relations: readonly ErdRelation[];
}

export const erdJsonSchema = z.toJSONSchema(erdSchema, { target: "draft-2020-12" });
