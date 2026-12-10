import type { TransactionResult } from "../applyTransaction";
import { type SequenceCommand, sequenceCommandsSchema } from "./sequenceCommandSchema";
import type { SequenceDocument } from "./sequenceSchema";
import { validateSequence } from "./validateSequence";

export function applySequenceTransaction(
  document: SequenceDocument,
  input: unknown,
): TransactionResult<SequenceDocument, SequenceCommand> {
  const parsed = sequenceCommandsSchema.safeParse(input);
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

  const participants = [...document.participants];
  const messages = [...document.messages];
  const addedParticipants: number[] = [];
  const addedMessages: number[] = [];

  for (const [index, command] of parsed.data.entries()) {
    if (command.type === "addParticipant") {
      participants.push(command.participant);
      addedParticipants.push(index);
    } else {
      messages.push(command.message);
      addedMessages.push(index);
    }
  }

  const result = validateSequence({ ...document, participants, messages });
  if (result.ok) {
    return { ...result, commands: parsed.data };
  }

  return {
    ok: false,
    diagnostics: result.diagnostics.map((diagnostic) => {
      const [collection, index, ...fields] = diagnostic.path;
      if (typeof index === "number" && collection === "participants") {
        const commandIndex = addedParticipants[index - document.participants.length];
        if (commandIndex !== undefined) {
          return { ...diagnostic, path: ["commands", commandIndex, "participant", ...fields] };
        }
      }
      if (typeof index === "number" && collection === "messages") {
        const commandIndex = addedMessages[index - document.messages.length];
        if (commandIndex !== undefined) {
          return { ...diagnostic, path: ["commands", commandIndex, "message", ...fields] };
        }
      }
      return diagnostic;
    }),
  };
}
