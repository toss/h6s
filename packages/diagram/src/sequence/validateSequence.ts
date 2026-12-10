import type { DiagramDiagnostic } from "../diagramDiagnostic";
import type { DiagramValidation } from "../validateDiagram";
import { type SequenceDocument, sequenceSchema } from "./sequenceSchema";

export function validateSequence(input: unknown): DiagramValidation<SequenceDocument> {
  const result = sequenceSchema.safeParse(input);
  if (!result.success) {
    return {
      ok: false,
      diagnostics: result.error.issues.flatMap((issue) => {
        const path = issue.path.map((key) => (typeof key === "number" ? key : String(key)));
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
  const participants = new Set<string>();
  const messages = new Set<string>();

  for (const [index, { id }] of result.data.participants.entries()) {
    if (participants.has(id)) {
      diagnostics.push({
        code: "DUPLICATE_PARTICIPANT_ID",
        path: ["participants", index, "id"],
        message: `Duplicate participant ID "${id}".`,
      });
    }
    participants.add(id);
  }

  for (const [index, message] of result.data.messages.entries()) {
    if (messages.has(message.id)) {
      diagnostics.push({
        code: "DUPLICATE_MESSAGE_ID",
        path: ["messages", index, "id"],
        message: `Duplicate message ID "${message.id}".`,
      });
    }
    messages.add(message.id);

    for (const field of ["from", "to"] as const) {
      if (!participants.has(message[field])) {
        diagnostics.push({
          code: "UNKNOWN_PARTICIPANT",
          path: ["messages", index, field],
          message: `No participant has ID "${message[field]}".`,
        });
      }
    }
  }

  return diagnostics.length > 0 ? { ok: false, diagnostics } : { ok: true, document: result.data };
}
