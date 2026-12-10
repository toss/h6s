import type { TransactionDiagnostic } from "./applyTransaction";
import { createDiagramStore } from "./createDiagram/_internal/createDiagramStore";
import type { DiagramDocument } from "./diagramDocument";
import type { DiagramEvent, DiagramSource } from "./diagramEvent";
import { applyErdTransaction } from "./erd/applyErdTransaction";
import type { ErdCommand } from "./erd/erdCommandSchema";
import type { ErdDocument } from "./erd/erdSchema";
import { type ErdLayout, type ErdLayoutOptions, layoutErd } from "./erd/layoutErd";
import { validateErd } from "./erd/validateErd";
import { applyTransaction } from "./flowchart/applyTransaction";
import type { DiagramCommand } from "./flowchart/diagramCommandSchema";
import type { FlowchartDocument } from "./flowchart/flowchartSchema";
import { type DiagramLayout, type DiagramLayoutOptions, layoutDiagram } from "./flowchart/layoutDiagram";
import { validateDiagram } from "./flowchart/validateDiagram";
import { applySequenceTransaction } from "./sequence/applySequenceTransaction";
import { type SequenceLayout, type SequenceLayoutOptions, layoutSequence } from "./sequence/layoutSequence";
import type { SequenceCommand } from "./sequence/sequenceCommandSchema";
import type { SequenceDocument } from "./sequence/sequenceSchema";
import { validateSequence } from "./sequence/validateSequence";

export interface DiagramSnapshot<Document = FlowchartDocument, Layout = DiagramLayout, Command = DiagramCommand> {
  readonly document: Document;
  readonly layout: Layout;
  readonly revision: number;
  readonly events: readonly DiagramEvent<Command>[];
}

export type DiagramDispatchResult<Command = DiagramCommand> =
  | { ok: true; event: DiagramEvent<Command> }
  | { ok: false; diagnostics: readonly TransactionDiagnostic[] };

export interface DiagramStore<Document = FlowchartDocument, Layout = DiagramLayout, Command = DiagramCommand> {
  getSnapshot(): DiagramSnapshot<Document, Layout, Command>;
  getInitialSnapshot(): DiagramSnapshot<Document, Layout, Command>;
  subscribe(listener: () => void): () => void;
  dispatch(commands: readonly Command[], source?: DiagramSource): DiagramDispatchResult<Command>;
  dispatch(input: unknown, source?: DiagramSource): DiagramDispatchResult<Command>;
}

export type ErdDiagramStore = DiagramStore<ErdDocument, ErdLayout, ErdCommand>;
export type SequenceDiagramStore = DiagramStore<SequenceDocument, SequenceLayout, SequenceCommand>;

export function createDiagram(initialDocument: FlowchartDocument, options?: DiagramLayoutOptions): DiagramStore;
export function createDiagram(initialDocument: ErdDocument, options?: ErdLayoutOptions): ErdDiagramStore;
export function createDiagram(initialDocument: SequenceDocument, options?: SequenceLayoutOptions): SequenceDiagramStore;
export function createDiagram(initialDocument: DiagramDocument): DiagramStore | ErdDiagramStore | SequenceDiagramStore;
export function createDiagram(
  initialDocument: DiagramDocument,
  options?: DiagramLayoutOptions | ErdLayoutOptions | SequenceLayoutOptions,
) {
  if (initialDocument.kind === "erd") {
    return createDiagramStore(validateErd(initialDocument), applyErdTransaction, (document) =>
      layoutErd(document, options as ErdLayoutOptions | undefined),
    );
  }
  if (initialDocument.kind === "sequence") {
    return createDiagramStore(validateSequence(initialDocument), applySequenceTransaction, (document) =>
      layoutSequence(document, options as SequenceLayoutOptions | undefined),
    );
  }
  return createDiagramStore(validateDiagram(initialDocument), applyTransaction, (document) =>
    layoutDiagram(document, options as DiagramLayoutOptions | undefined),
  );
}
