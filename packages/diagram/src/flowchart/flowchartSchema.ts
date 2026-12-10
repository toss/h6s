import * as z from "zod";
import { diagramIdSchema, diagramLabelSchema } from "../schema/diagramFields";

export const flowchartNodeSchema = z.strictObject({
  id: diagramIdSchema,
  kind: z.enum(["start", "process", "decision", "end"]),
  label: diagramLabelSchema,
});

export const flowchartEdgeSchema = z.strictObject({
  id: diagramIdSchema,
  source: diagramIdSchema,
  target: diagramIdSchema,
  label: diagramLabelSchema.optional(),
});

export const flowchartSchema = z.strictObject({
  kind: z.literal("flowchart"),
  version: z.literal(1),
  nodes: z.array(flowchartNodeSchema).max(100),
  edges: z.array(flowchartEdgeSchema).max(200),
});

export type FlowchartNode = Readonly<z.infer<typeof flowchartNodeSchema>>;
export type FlowchartEdge = Readonly<z.infer<typeof flowchartEdgeSchema>>;
export interface FlowchartDocument {
  readonly kind: "flowchart";
  readonly version: 1;
  readonly nodes: readonly FlowchartNode[];
  readonly edges: readonly FlowchartEdge[];
}

export const flowchartJsonSchema = z.toJSONSchema(flowchartSchema, { target: "draft-2020-12" });
