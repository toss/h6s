"use client";

import { useSyncExternalStore } from "react";
import type { DiagramSnapshot } from "./createDiagram";

export function useDiagram<Snapshot extends DiagramSnapshot<unknown, unknown, unknown>>(diagram: {
  subscribe(listener: () => void): () => void;
  getSnapshot(): Snapshot;
  getInitialSnapshot(): Snapshot;
}) {
  return useSyncExternalStore(diagram.subscribe, diagram.getSnapshot, diagram.getInitialSnapshot);
}
