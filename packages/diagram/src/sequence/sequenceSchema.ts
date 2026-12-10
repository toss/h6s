import * as z from "zod";
import { diagramIdSchema, diagramLabelSchema } from "../schema/diagramFields";

export const sequenceParticipantSchema = z.strictObject({ id: diagramIdSchema, label: diagramLabelSchema });

export const sequenceMessageSchema = z.strictObject({
  id: diagramIdSchema,
  from: diagramIdSchema,
  to: diagramIdSchema,
  kind: z.enum(["request", "response"]),
  label: diagramLabelSchema,
});

export const sequenceSchema = z.strictObject({
  kind: z.literal("sequence"),
  version: z.literal(1),
  participants: z.array(sequenceParticipantSchema).max(30),
  messages: z.array(sequenceMessageSchema).max(200),
});

export type SequenceParticipant = Readonly<z.infer<typeof sequenceParticipantSchema>>;
export type SequenceMessage = Readonly<z.infer<typeof sequenceMessageSchema>>;

export interface SequenceDocument {
  readonly kind: "sequence";
  readonly version: 1;
  readonly participants: readonly SequenceParticipant[];
  readonly messages: readonly SequenceMessage[];
}

export const sequenceJsonSchema = z.toJSONSchema(sequenceSchema, { target: "draft-2020-12" });
