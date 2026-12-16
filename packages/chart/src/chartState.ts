import { assertChartInput } from "./assertChartInput";
import { assertDenseArray, assertKeys, assertRecord, fail, required } from "./assertions";
import { createChartModel } from "./createChartModel";
import type { ChartState } from "./model/shared";
import type { ChartInput, ChartRow, ChartSpec, ChartValue } from "./types";

/** A confirmed result. Applying the same events to the same snapshot always reaches the same state. */
export type ChartEvent = Readonly<
  | { type: "series.visibility.set"; seriesId: string; visible: boolean }
  | { type: "series.selection.set"; seriesId: string; selected: boolean }
  | { type: "row.selection.set"; rowId: string; selected: boolean }
  /** Pie and donut charts only. */
  | { type: "row.visibility.set"; rowId: string; visible: boolean }
  /** Treemap and sunburst charts only. Null returns to the root. */
  | { type: "drilldown.set"; nodeId: string | null }
>;

/** A request. Toggles depend on the current state, so they are recorded as the matching event. */
export type ChartCommand =
  | ChartEvent
  | Readonly<{ type: "series.visibility.toggle" | "series.selection.toggle"; seriesId: string }>
  | Readonly<{ type: "row.selection.toggle" | "row.visibility.toggle"; rowId: string }>;

export interface ChartSnapshot<
  Row extends Record<keyof Row, ChartValue> = ChartRow,
  Spec extends ChartSpec<Row> = ChartSpec<Row>,
> extends ChartInput<Row, Spec> {
  readonly schemaVersion: 1;
  readonly state: ChartState;
}

/** The IDs that state, commands, and events may refer to. */
export interface KnownIds {
  readonly row: ReadonlySet<string>;
  readonly series: ReadonlySet<string>;
  /** Rows of a pie or donut chart. Empty for other types. */
  readonly slice: ReadonlySet<string>;
  /** Rows of a treemap or sunburst chart. Empty for other types. */
  readonly node: ReadonlySet<string>;
}

interface Target {
  idKey: "rowId" | "seriesId";
  flagKey: "visible" | "selected";
  listKey: keyof typeof stateIds;
  /** The flag value that puts an ID in the list. */
  listedWhen: boolean;
}

const stateIds = {
  selectedRowIds: "row",
  selectedSeriesIds: "series",
  hiddenSeriesIds: "series",
  hiddenRowIds: "slice",
} satisfies Partial<Record<keyof ChartState, keyof KnownIds>>;

const targets = new Map<string, Target>([
  ["series.visibility", { idKey: "seriesId", flagKey: "visible", listKey: "hiddenSeriesIds", listedWhen: false }],
  ["series.selection", { idKey: "seriesId", flagKey: "selected", listKey: "selectedSeriesIds", listedWhen: true }],
  ["row.selection", { idKey: "rowId", flagKey: "selected", listKey: "selectedRowIds", listedWhen: true }],
  ["row.visibility", { idKey: "rowId", flagKey: "visible", listKey: "hiddenRowIds", listedWhen: false }],
]);

export const emptyState: ChartState = {
  selectedRowIds: [],
  selectedSeriesIds: [],
  hiddenSeriesIds: [],
  hiddenRowIds: [],
  drilldownNodeId: null,
};

function getKnownIds(input: ChartInput): KnownIds {
  const { data, spec } = input;
  const row = new Set(data.rows.map((row) => row[data.keyField] as string));
  const none = new Set<string>();
  const model = createChartModel(input);
  return {
    row,
    series: "series" in model ? new Set(model.series.map(({ id }) => id)) : none,
    slice: spec.type === "pie" || spec.type === "donut" ? row : none,
    node: spec.type === "treemap" || spec.type === "sunburst" ? row : none,
  };
}

/** Creates a snapshot that keeps the state the input can still represent. */
export function carryState(input: ChartInput, state: ChartState): ChartSnapshot {
  const knownIds = getKnownIds(input);
  const keep = (listKey: keyof typeof stateIds) => state[listKey].filter((id) => knownIds[stateIds[listKey]].has(id));
  const { drilldownNodeId } = state;
  return {
    schemaVersion: 1,
    data: input.data,
    spec: input.spec,
    state: {
      selectedRowIds: keep("selectedRowIds"),
      selectedSeriesIds: keep("selectedSeriesIds"),
      hiddenSeriesIds: keep("hiddenSeriesIds"),
      hiddenRowIds: keep("hiddenRowIds"),
      drilldownNodeId: drilldownNodeId !== null && knownIds.node.has(drilldownNodeId) ? drilldownNodeId : null,
    },
  };
}

function readId(value: unknown, known: ReadonlySet<string>, path: string): string {
  if (typeof value !== "string" || !known.has(value)) {
    fail(path, "expected the ID of an item this chart can change");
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
  assertKeys(state, "snapshot.state", Object.keys(emptyState));
  for (const [listKey, idKey] of Object.entries(stateIds)) {
    const path = `snapshot.state.${listKey}`;
    const ids = required(state, listKey, "snapshot.state");
    assertDenseArray(ids, path);
    ids.forEach((id, index) => readId(id, knownIds[idKey], `${path}[${index}]`));
    if (new Set(ids).size !== ids.length) {
      fail(path, "expected unique IDs");
    }
  }
  const nodeId = required(state, "drilldownNodeId", "snapshot.state");
  if (nodeId !== null) {
    readId(nodeId, knownIds.node, "snapshot.state.drilldownNodeId");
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
  const type = required(command, "type", path);
  if (type === "drilldown.set") {
    assertKeys(command, path, ["type", "nodeId"]);
    const nodeId = required(command, "nodeId", path);
    if (knownIds.node.size === 0) {
      fail(`${path}.type`, "this chart type does not support drilldown");
    }
    return { type, nodeId: nodeId === null ? null : readId(nodeId, knownIds.node, `${path}.nodeId`) };
  }
  const { target, name, toggles } = readTarget(type, path);
  const { idKey, flagKey, listKey, listedWhen } = target;
  assertKeys(command, path, toggles ? ["type", idKey] : ["type", idKey, flagKey]);
  const id = readId(required(command, idKey, path), knownIds[stateIds[listKey]], `${path}.${idKey}`);
  const flag = toggles ? state[listKey].includes(id) !== listedWhen : required(command, flagKey, path);
  if (typeof flag !== "boolean") {
    fail(`${path}.${flagKey}`, "expected a boolean");
  }
  return { type: `${name}.set`, [idKey]: id, [flagKey]: flag } as unknown as ChartEvent;
}

/** Returns the same state object when the event changes nothing. */
export function applyEvent(state: ChartState, event: ChartEvent): ChartState {
  if (event.type === "drilldown.set") {
    return event.nodeId === state.drilldownNodeId ? state : { ...state, drilldownNodeId: event.nodeId };
  }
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
