import * as z from "zod";
import { sequenceMessageSchema, sequenceParticipantSchema } from "./sequenceSchema";

const commandSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("addParticipant"), participant: sequenceParticipantSchema }),
  z.strictObject({ type: z.literal("addMessage"), message: sequenceMessageSchema }),
]);

export type SequenceCommand = Readonly<z.infer<typeof commandSchema>>;
export const sequenceCommandsSchema = z.array(commandSchema).min(1).max(230);
export const sequenceCommandsJsonSchema = z.toJSONSchema(sequenceCommandsSchema, { target: "draft-2020-12" });
