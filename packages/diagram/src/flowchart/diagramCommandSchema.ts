import * as z from "zod";
import { diagramIdSchema, diagramLabelSchema } from "../schema/diagramFields";
import { flowchartEdgeSchema, flowchartNodeSchema } from "./flowchartSchema";

const commandSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("addNode"), node: flowchartNodeSchema }),
  z.strictObject({ type: z.literal("connect"), edge: flowchartEdgeSchema }),
  z.strictObject({ type: z.literal("renameNode"), id: diagramIdSchema, label: diagramLabelSchema }),
]);

export type DiagramCommand = Readonly<z.infer<typeof commandSchema>>;
export const diagramCommandsSchema = z.array(commandSchema).min(1).max(300);
export const diagramCommandsJsonSchema = z.toJSONSchema(diagramCommandsSchema, { target: "draft-2020-12" });
