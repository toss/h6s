import * as z from "zod";
import type { DiagramCommand } from "./flowchart/diagramCommandSchema";

export const diagramSourceSchema = z.enum(["user", "ai", "system"]);
export type DiagramSource = z.infer<typeof diagramSourceSchema>;

export interface DiagramEvent<Command = DiagramCommand> {
  readonly version: 1;
  readonly revision: number;
  readonly source: DiagramSource;
  readonly commands: readonly Command[];
}

export const diagramEventSchema = z.strictObject({
  version: z.literal(1),
  revision: z.int().positive(),
  source: diagramSourceSchema,
  commands: z.array(z.unknown()),
});
