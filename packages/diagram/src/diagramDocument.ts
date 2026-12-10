import type { ErdDocument } from "./erd/erdSchema";
import type { FlowchartDocument } from "./flowchart/flowchartSchema";
import type { SequenceDocument } from "./sequence/sequenceSchema";

export type DiagramDocument = FlowchartDocument | ErdDocument | SequenceDocument;
