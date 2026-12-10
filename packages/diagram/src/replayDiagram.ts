import { type TransactionDiagnostic, applyTransaction } from "./applyTransaction";
import type { DiagramDocument } from "./diagramDocument";
import { diagramEventSchema } from "./diagramEvent";
import type { ErdDocument } from "./erd/erdSchema";
import type { FlowchartDocument } from "./flowchart/flowchartSchema";
import type { SequenceDocument } from "./sequence/sequenceSchema";
import { validateDiagram } from "./validateDiagram";

export type DiagramReplay<Document = DiagramDocument> =
  | { ok: true; document: Document; revision: number }
  | { ok: false; diagnostics: readonly TransactionDiagnostic[] };

/** Rebuilds a document from its starting snapshot and the confirmed events, in revision order. */
export function replayDiagram(initialDocument: FlowchartDocument, events: unknown): DiagramReplay<FlowchartDocument>;
export function replayDiagram(initialDocument: ErdDocument, events: unknown): DiagramReplay<ErdDocument>;
export function replayDiagram(initialDocument: SequenceDocument, events: unknown): DiagramReplay<SequenceDocument>;
export function replayDiagram(initialDocument: unknown, events: unknown): DiagramReplay;
export function replayDiagram(initialDocument: unknown, events: unknown): DiagramReplay {
  const initial = validateDiagram(initialDocument);
  if (!initial.ok) return initial;

  if (!Array.isArray(events)) {
    return {
      ok: false,
      diagnostics: [{ code: "INVALID_EVENT", path: ["events"], message: "Expected an event array." }],
    };
  }

  let document = initial.document;
  for (const [index, entry] of events.entries()) {
    const parsed = diagramEventSchema.safeParse(entry);
    if (!parsed.success) {
      return {
        ok: false,
        diagnostics: parsed.error.issues.map((issue) => ({
          code: "INVALID_EVENT",
          path: ["events", index, ...issue.path.map((key) => (typeof key === "number" ? key : String(key)))],
          message: issue.message,
        })),
      };
    }

    const expected = index + 1;
    if (parsed.data.revision !== expected) {
      return {
        ok: false,
        diagnostics: [
          { code: "INVALID_REVISION", path: ["events", index, "revision"], message: `Expected revision ${expected}.` },
        ],
      };
    }

    const result = applyTransaction(document, parsed.data.commands);
    if (!result.ok) {
      return {
        ok: false,
        diagnostics: result.diagnostics.map((diagnostic) => ({
          ...diagnostic,
          path: ["events", index, ...diagnostic.path],
        })),
      };
    }
    document = result.document;
  }

  return { ok: true, document, revision: events.length };
}
