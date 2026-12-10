import type { DiagramDocument } from "./diagramDocument";
import type { ErdDocument } from "./erd/erdSchema";
import { type ErdLayout, type ErdLayoutOptions, layoutErd } from "./erd/layoutErd";
import type { FlowchartDocument } from "./flowchart/flowchartSchema";
import {
  type DiagramLayout,
  type DiagramLayoutOptions,
  layoutDiagram as layoutFlowchart,
} from "./flowchart/layoutDiagram";
import { type SequenceLayout, type SequenceLayoutOptions, layoutSequence } from "./sequence/layoutSequence";
import type { SequenceDocument } from "./sequence/sequenceSchema";

export function layoutDiagram(document: FlowchartDocument, options?: DiagramLayoutOptions): DiagramLayout;
export function layoutDiagram(document: ErdDocument, options?: ErdLayoutOptions): ErdLayout;
export function layoutDiagram(document: SequenceDocument, options?: SequenceLayoutOptions): SequenceLayout;
export function layoutDiagram(document: DiagramDocument): DiagramLayout | ErdLayout | SequenceLayout;
export function layoutDiagram(
  document: DiagramDocument,
  options?: DiagramLayoutOptions | ErdLayoutOptions | SequenceLayoutOptions,
) {
  if (document.kind === "erd") {
    return layoutErd(document, options as ErdLayoutOptions | undefined);
  }
  if (document.kind === "sequence") {
    return layoutSequence(document, options as SequenceLayoutOptions | undefined);
  }
  return layoutFlowchart(document, options as DiagramLayoutOptions | undefined);
}
