import type { DiagramDiagnostic } from "./diagramDiagnostic";
import type { DiagramDocument } from "./diagramDocument";
import { applyErdTransaction } from "./erd/applyErdTransaction";
import type { ErdCommand } from "./erd/erdCommandSchema";
import type { ErdDocument } from "./erd/erdSchema";
import { applyTransaction as applyFlowchartTransaction } from "./flowchart/applyTransaction";
import type { DiagramCommand } from "./flowchart/diagramCommandSchema";
import type { FlowchartDocument } from "./flowchart/flowchartSchema";
import { applySequenceTransaction } from "./sequence/applySequenceTransaction";
import type { SequenceCommand } from "./sequence/sequenceCommandSchema";
import type { SequenceDocument } from "./sequence/sequenceSchema";

export type TransactionDiagnostic = Omit<DiagramDiagnostic, "code"> & {
  code:
    | DiagramDiagnostic["code"]
    | "INVALID_COMMAND"
    | "INVALID_EVENT"
    | "INVALID_REVISION"
    | "TRANSACTION_IN_PROGRESS";
};

export type TransactionResult<Document = FlowchartDocument, Command = DiagramCommand> =
  | { ok: true; document: Document; commands: readonly Command[] }
  | { ok: false; diagnostics: readonly TransactionDiagnostic[] };

export function applyTransaction(document: FlowchartDocument, input: unknown): TransactionResult;
export function applyTransaction(document: ErdDocument, input: unknown): TransactionResult<ErdDocument, ErdCommand>;
export function applyTransaction(
  document: SequenceDocument,
  input: unknown,
): TransactionResult<SequenceDocument, SequenceCommand>;
export function applyTransaction(
  document: DiagramDocument,
  input: unknown,
):
  | TransactionResult
  | TransactionResult<ErdDocument, ErdCommand>
  | TransactionResult<SequenceDocument, SequenceCommand>;
export function applyTransaction(document: DiagramDocument, input: unknown) {
  if (document.kind === "erd") {
    return applyErdTransaction(document, input);
  }
  if (document.kind === "sequence") {
    return applySequenceTransaction(document, input);
  }
  return applyFlowchartTransaction(document, input);
}
