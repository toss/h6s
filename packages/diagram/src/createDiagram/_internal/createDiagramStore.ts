import type { TransactionResult } from "../../applyTransaction";
import type { DiagramDispatchResult, DiagramSnapshot, DiagramStore } from "../../createDiagram";
import type { DiagramDiagnostic } from "../../diagramDiagnostic";
import { type DiagramEvent, type DiagramSource, diagramSourceSchema } from "../../diagramEvent";

function freezeJson<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) {
      freezeJson(child);
    }
    Object.freeze(value);
  }
  return value;
}

export function createDiagramStore<Document, Layout, Command>(
  initial: { ok: true; document: Document } | { ok: false; diagnostics: readonly DiagramDiagnostic[] },
  apply: (document: Document, input: unknown) => TransactionResult<Document, Command>,
  layout: (document: Document) => Layout,
): DiagramStore<Document, Layout, Command> {
  if (!initial.ok) {
    throw new TypeError(initial.diagnostics.map(({ message }) => message).join(" "));
  }

  function makeSnapshot(
    document: Document,
    events: readonly DiagramEvent<Command>[],
  ): DiagramSnapshot<Document, Layout, Command> {
    freezeJson(document);
    return freezeJson({ document, layout: layout(document), revision: events.length, events });
  }

  const initialSnapshot = makeSnapshot(initial.document, []);
  let snapshot = initialSnapshot;
  let committing = false;
  const listeners = new Set<() => void>();

  function commit(input: unknown, source: DiagramSource): DiagramDispatchResult<Command> {
    if (committing) {
      return {
        ok: false,
        diagnostics: [
          {
            code: "TRANSACTION_IN_PROGRESS",
            path: [],
            message: "Cannot dispatch while this diagram is committing another transaction.",
          },
        ],
      };
    }

    if (!diagramSourceSchema.safeParse(source).success) {
      return {
        ok: false,
        diagnostics: [{ code: "INVALID_EVENT", path: ["source"], message: "Unknown event source." }],
      };
    }

    // A layout callback can call dispatch before the new snapshot is assigned.
    committing = true;
    try {
      const result = apply(snapshot.document, input);
      if (!result.ok) {
        return result;
      }

      const event: DiagramEvent<Command> = {
        version: 1,
        revision: snapshot.revision + 1,
        source,
        commands: result.commands,
      };
      snapshot = makeSnapshot(result.document, [...snapshot.events, event]);
      return { ok: true, event };
    } finally {
      committing = false;
    }
  }

  return {
    getSnapshot: () => snapshot,
    getInitialSnapshot: () => initialSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispatch(input: unknown, source: DiagramSource = "user") {
      const result = commit(input, source);
      if (!result.ok) {
        return result;
      }

      for (const listener of [...listeners]) {
        listener();
      }
      return result;
    },
  };
}
