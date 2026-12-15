import { assertChartInput } from "./assertChartInput";
import { assertDenseArray, assertKeys, assertRecord, fail, required } from "./assertions";
import { type ChartState, createChartModel } from "./createChartModel";
import type { ChartInput, ChartRow, ChartValue } from "./types";

/** A confirmed result. Applying the same events to the same snapshot always reaches the same state. */
export type ChartEvent = Readonly<
  | { type: "series.visibility.set"; seriesId: string; visible: boolean }
  | { type: "series.selection.set"; seriesId: string; selected: boolean }
  | { type: "row.selection.set"; rowId: string; selected: boolean }
>;

/** A request. Toggles depend on the current state, so they are recorded as the matching event. */
export type ChartCommand =
  | ChartEvent
  | Readonly<{ type: "series.visibility.toggle" | "series.selection.toggle"; seriesId: string }>
  | Readonly<{ type: "row.selection.toggle"; rowId: string }>;

export interface ChartSnapshot<Row extends Record<keyof Row, ChartValue> = ChartRow> extends ChartInput<Row> {
  readonly schemaVersion: 1;
  readonly state: ChartState;
}

/** The IDs that state, commands, and events may refer to. */
export interface KnownIds {
  readonly rowId: ReadonlySet<string>;
  readonly seriesId: ReadonlySet<string>;
}

interface Target {
  idKey: keyof KnownIds;
  flagKey: "visible" | "selected";
  listKey: keyof ChartState;
  /** The flag value that puts an ID in the list. */
  listedWhen: boolean;
}

const targets = new Map<string, Target>([
  ["series.visibility", { idKey: "seriesId", flagKey: "visible", listKey: "hiddenSeriesIds", listedWhen: false }],
  ["series.selection", { idKey: "seriesId", flagKey: "selected", listKey: "selectedSeriesIds", listedWhen: true }],
  ["row.selection", { idKey: "rowId", flagKey: "selected", listKey: "selectedRowIds", listedWhen: true }],
]);

const stateIds = {
  selectedRowIds: "rowId",
  selectedSeriesIds: "seriesId",
  hiddenSeriesIds: "seriesId",
} satisfies Record<keyof ChartState, keyof KnownIds>;

export const emptyState: ChartState = { selectedRowIds: [], selectedSeriesIds: [], hiddenSeriesIds: [] };

function getKnownIds(input: ChartInput): KnownIds {
  return {
    rowId: new Set(input.data.rows.map((row) => row[input.data.keyField] as string)),
    seriesId: new Set(createChartModel(input).series.map(({ id }) => id)),
  };
}

/** Creates a snapshot that keeps the state whose rows and series still exist in the input. */
export function carryState(input: ChartInput, state: ChartState): ChartSnapshot {
  const { rowId, seriesId } = getKnownIds(input);
  return {
    schemaVersion: 1,
    data: input.data,
    spec: input.spec,
    state: {
      selectedRowIds: state.selectedRowIds.filter((id) => rowId.has(id)),
      selectedSeriesIds: state.selectedSeriesIds.filter((id) => seriesId.has(id)),
      hiddenSeriesIds: state.hiddenSeriesIds.filter((id) => seriesId.has(id)),
    },
  };
}

function readId(value: unknown, known: ReadonlySet<string>, path: string): string {
  if (typeof value !== "string" || !known.has(value)) {
    fail(path, "expected the ID of an existing row or series");
  }
  return value;
}

/** Validates a snapshot and returns the IDs it contains. */
export function validateSnapshot(value: unknown): { snapshot: ChartSnapshot; knownIds: KnownIds } {
  assertRecord(value, "snapshot");
  assertKeys(value, "snapshot", ["schemaVersion", "data", "spec", "state"]);
  if (required(value, "schemaVersion", "snapshot") !== 1) {
    fail("snapshot.schemaVersion", "expected 1");
  }
  const input: unknown = {
    data: required(value, "data", "snapshot"),
    spec: required(value, "spec", "snapshot"),
  };
  assertChartInput(input);
  const knownIds = getKnownIds(input);

  const state = required(value, "state", "snapshot");
  assertRecord(state, "snapshot.state");
  assertKeys(state, "snapshot.state", Object.keys(stateIds));
  for (const [listKey, idKey] of Object.entries(stateIds)) {
    const path = `snapshot.state.${listKey}`;
    const ids = required(state, listKey, "snapshot.state");
    assertDenseArray(ids, path);
    ids.forEach((id, index) => readId(id, knownIds[idKey], `${path}[${index}]`));
    if (new Set(ids).size !== ids.length) {
      fail(path, "expected unique IDs");
    }
  }
  return { snapshot: value as unknown as ChartSnapshot, knownIds };
}

function readTarget(type: unknown, path: string): { target: Target; name: string; toggles: boolean } {
  const [, name, action] = (typeof type === "string" && /^(.+)\.(set|toggle)$/.exec(type)) || [];
  const target = targets.get(name ?? "");
  if (name === undefined || target === undefined) {
    fail(`${path}.type`, "unsupported type");
  }
  return { target, name, toggles: action === "toggle" };
}

/** Validates a command and resolves it to the event it would confirm. */
export function resolveCommand(state: ChartState, knownIds: KnownIds, command: unknown, path: string): ChartEvent {
  assertRecord(command, path);
  const { target, name, toggles } = readTarget(required(command, "type", path), path);
  const { idKey, flagKey, listKey, listedWhen } = target;
  assertKeys(command, path, toggles ? ["type", idKey] : ["type", idKey, flagKey]);
  const id = readId(required(command, idKey, path), knownIds[idKey], `${path}.${idKey}`);
  const flag = toggles ? state[listKey].includes(id) !== listedWhen : required(command, flagKey, path);
  if (typeof flag !== "boolean") {
    fail(`${path}.${flagKey}`, "expected a boolean");
  }
  return { type: `${name}.set`, [idKey]: id, [flagKey]: flag } as unknown as ChartEvent;
}

/** Returns the same state object when the event changes nothing. */
export function applyEvent(state: ChartState, event: ChartEvent): ChartState {
  const { target } = readTarget(event.type, "event");
  const { idKey, flagKey, listKey, listedWhen } = target;
  const fields = event as unknown as Record<string, unknown>;
  const id = fields[idKey] as string;
  const listed = fields[flagKey] === listedWhen;
  const ids = state[listKey];
  if (ids.includes(id) === listed) {
    return state;
  }
  return { ...state, [listKey]: listed ? [...ids, id] : ids.filter((other) => other !== id) };
}
