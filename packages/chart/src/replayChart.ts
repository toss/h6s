import { assertDenseArray, assertRecord, fail } from "./assertions";
import { type ChartSnapshot, applyEvent, resolveCommand, validateSnapshot } from "./chartState";
import type { ChartRow, ChartSpec, ChartValue } from "./types";

/** Rebuilds the latest snapshot from a starting snapshot and its events. Throws a TypeError when either is invalid. */
export function replayChart<
  Row extends Record<keyof Row, ChartValue> = ChartRow,
  Spec extends ChartSpec<Row> = ChartSpec<Row>,
>(initial: ChartSnapshot<Row, Spec>, events: unknown): ChartSnapshot<Row, Spec> {
  const { snapshot, knownIds } = validateSnapshot(initial);
  assertDenseArray(events, "events");
  let state = snapshot.state;
  for (const [index, event] of events.entries()) {
    const path = `events[${index}]`;
    assertRecord(event, path);
    if (typeof event.type === "string" && event.type.endsWith(".toggle")) {
      fail(`${path}.type`, "expected a confirmed event, not a toggle command");
    }
    state = applyEvent(state, resolveCommand(state, knownIds, event, path));
  }
  return { ...snapshot, state } as unknown as ChartSnapshot<Row, Spec>;
}
