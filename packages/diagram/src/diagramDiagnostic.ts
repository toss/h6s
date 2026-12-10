export interface DiagramDiagnostic {
  code:
    | "INVALID_DOCUMENT"
    | "DUPLICATE_NODE_ID"
    | "DUPLICATE_EDGE_ID"
    | "UNKNOWN_NODE"
    | "DUPLICATE_TABLE_ID"
    | "DUPLICATE_COLUMN_ID"
    | "DUPLICATE_RELATION_ID"
    | "UNKNOWN_TABLE"
    | "UNKNOWN_COLUMN"
    | "INVALID_RELATION_TARGET"
    | "DUPLICATE_PARTICIPANT_ID"
    | "DUPLICATE_MESSAGE_ID"
    | "UNKNOWN_PARTICIPANT";
  path: readonly (string | number)[];
  message: string;
}
