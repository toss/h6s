import type { DiagramDiagnostic } from "./diagramDiagnostic";
import type { DiagramDocument } from "./diagramDocument";
import type { ErdDocument } from "./erd/erdSchema";
import { validateErd } from "./erd/validateErd";
import type { FlowchartDocument } from "./flowchart/flowchartSchema";
import { validateDiagram as validateFlowchart } from "./flowchart/validateDiagram";
import type { SequenceDocument } from "./sequence/sequenceSchema";
import { validateSequence } from "./sequence/validateSequence";

export type DiagramValidation<Document = DiagramDocument> =
  | { ok: true; document: Document }
  | { ok: false; diagnostics: readonly DiagramDiagnostic[] };

export function validateDiagram(input: ErdDocument): DiagramValidation<ErdDocument>;
export function validateDiagram(input: FlowchartDocument): DiagramValidation<FlowchartDocument>;
export function validateDiagram(input: SequenceDocument): DiagramValidation<SequenceDocument>;
export function validateDiagram(input: unknown): DiagramValidation;
export function validateDiagram(input: unknown): DiagramValidation {
  if (typeof input === "object" && input !== null && "kind" in input) {
    if (input.kind === "erd") return validateErd(input);
    if (input.kind === "sequence") return validateSequence(input);
  }
  return validateFlowchart(input);
}
