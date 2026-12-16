import { assertChartInput } from "./assertChartInput";
import {
  type ChartCommand,
  type ChartEvent,
  type ChartSnapshot,
  applyEvent,
  emptyState,
  resolveCommand,
  validateSnapshot,
} from "./chartState";
import { type ChartModel, createChartModel } from "./createChartModel";
import type { ChartInput, ChartRow, ChartSpec, ChartValue } from "./types";

export type ChartDispatchResult =
  /** `event` is null when the chart was already in the requested state. */
  { ok: true; event: ChartEvent | null } | { ok: false; message: string };

export interface Chart<
  Row extends Record<keyof Row, ChartValue> = ChartRow,
  Spec extends ChartSpec<Row> = ChartSpec<Row>,
> {
  getModel(): ChartModel<Row, Spec["type"]>;
  getSnapshot(): ChartSnapshot<Row, Spec>;
  getInitialSnapshot(): ChartSnapshot<Row, Spec>;
  getEvents(): readonly ChartEvent[];
  /** Calls the listener after each change and returns a function that stops it. */
  subscribe(listener: () => void): () => void;
  /** Invalid commands return a message and leave the chart unchanged. */
  dispatch(command: ChartCommand): ChartDispatchResult;
  dispatch(command: unknown): ChartDispatchResult;
}

function toSnapshot(source: unknown): unknown {
  if (source !== null && typeof source === "object" && "schemaVersion" in source) {
    return source;
  }
  assertChartInput(source);
  return { schemaVersion: 1, data: source.data, spec: source.spec, state: emptyState };
}

/** Creates a chart from an input, or restores one from a snapshot. Throws a TypeError when the source is invalid. */
export function createChart<
  Row extends Record<keyof Row, ChartValue> = ChartRow,
  Spec extends ChartSpec<Row> = ChartSpec<Row>,
>(source: ChartInput<Row, Spec> | ChartSnapshot<Row, Spec>): Chart<Row, Spec> {
  const { snapshot: initialSnapshot, knownIds } = validateSnapshot(toSnapshot(source));
  const input: ChartInput = { data: initialSnapshot.data, spec: initialSnapshot.spec };
  const listeners = new Set<() => void>();
  let snapshot = initialSnapshot;
  let model = createChartModel(input, snapshot.state);
  let events: readonly ChartEvent[] = [];

  const chart: Chart = {
    getModel: () => model,
    getSnapshot: () => snapshot,
    getInitialSnapshot: () => initialSnapshot,
    getEvents: () => events,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispatch(command: unknown) {
      let event: ChartEvent;
      try {
        event = resolveCommand(snapshot.state, knownIds, command, "command");
      } catch (error) {
        return { ok: false, message: (error as Error).message };
      }
      const state = applyEvent(snapshot.state, event);
      if (state === snapshot.state) {
        return { ok: true, event: null };
      }
      snapshot = { ...snapshot, state };
      model = createChartModel(input, state);
      events = [...events, event];
      for (const listener of [...listeners]) {
        listener();
      }
      return { ok: true, event };
    },
  };
  return chart as unknown as Chart<Row, Spec>;
}
