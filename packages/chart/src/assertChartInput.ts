import type { ChartInput, ChartRow, ChartValue, FieldBinding } from "./types";

type BindingKind = FieldBinding["type"] | "series" | "parent";
type BindingRules = Record<string, readonly BindingKind[]>;

interface Binding {
  name: string;
  field: string;
  kind: BindingKind;
}

interface ValidatedSpec {
  type: unknown;
  stacked: boolean;
  bindings: Binding[];
}

interface IndexedRow {
  row: ChartRow;
  index: number;
}

const fieldTypes = ["quantitative", "temporal", "nominal", "ordinal"] as const;
const quantitative = ["quantitative"] as const;
const category = ["nominal", "ordinal"] as const;

function fail(path: string, message: string): never {
  throw new TypeError(`${path}: ${message}`);
}

function assertRecord(value: unknown, path: string): asserts value is Record<string, unknown> {
  if (value === null || typeof value !== "object") {
    fail(path, "expected a plain object");
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    fail(path, "expected a plain object");
  }
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string") {
      fail(path, "symbol properties are not supported");
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
    if (!descriptor.enumerable || !("value" in descriptor)) {
      fail(`${path}[${JSON.stringify(key)}]`, "expected an enumerable data property");
    }
  }
}

function assertKeys(value: Record<string, unknown>, path: string, allowed: readonly string[]): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      fail(`${path}.${key}`, "unsupported property");
    }
  }
}

function required(value: Record<string, unknown>, key: string, path: string): unknown {
  if (!Object.hasOwn(value, key)) {
    fail(`${path}.${key}`, "required property is missing");
  }
  return value[key];
}

function assertRows(value: unknown): asserts value is unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) {
    fail("input.data.rows", "expected an array");
  }
  if (Reflect.ownKeys(value).length !== value.length + 1) {
    fail("input.data.rows", "expected a dense array without extra properties");
  }
  for (let index = 0; index < value.length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, index);
    if (!descriptor?.enumerable || !("value" in descriptor)) {
      fail(`input.data.rows[${index}]`, "expected an own enumerable data element");
    }
  }
}

function assertRow(value: unknown, path: string): asserts value is ChartRow {
  assertRecord(value, path);
  for (const [key, cell] of Object.entries(value)) {
    if (
      cell !== null &&
      typeof cell !== "string" &&
      typeof cell !== "boolean" &&
      !(typeof cell === "number" && Number.isFinite(cell))
    ) {
      fail(`${path}[${JSON.stringify(key)}]`, "expected a string, finite number, boolean, or null");
    }
  }
}

function validateBinding(value: unknown, name: string, kinds: readonly BindingKind[]): Binding {
  const path = `input.spec.${name}`;
  assertRecord(value, path);
  const simple = kinds[0] === "series" || kinds[0] === "parent";
  assertKeys(value, path, simple ? ["field"] : ["field", "type"]);
  const field = required(value, "field", path);
  if (typeof field !== "string") {
    fail(`${path}.field`, "expected a string field name");
  }
  const kind = simple ? kinds[0] : required(value, "type", path);
  if (typeof kind !== "string" || !kinds.some((allowed) => allowed === kind)) {
    fail(`${path}.type`, `expected ${kinds.join(" or ")}`);
  }
  return { name, field, kind: kind as BindingKind };
}

function validateSpec(value: unknown): ValidatedSpec {
  const path = "input.spec";
  assertRecord(value, path);
  const type = required(value, "type", path);
  let fields: BindingRules;
  let optional: BindingRules = {};
  let stackable = false;

  switch (type) {
    case "line":
    case "bar":
    case "area":
      fields = { x: fieldTypes, y: quantitative };
      optional = { series: ["series"] };
      stackable = type !== "line";
      break;
    case "scatter":
    case "bubble":
      fields = { x: fieldTypes, y: quantitative };
      optional = { size: quantitative, series: ["series"] };
      break;
    case "pie":
    case "donut":
      fields = { category, value: quantitative };
      break;
    case "radar":
      fields = { category, value: quantitative };
      optional = { series: ["series"] };
      break;
    case "heatmap":
      fields = { x: fieldTypes, y: fieldTypes, value: quantitative };
      break;
    case "boxplot":
      fields = {
        category,
        min: quantitative,
        q1: quantitative,
        median: quantitative,
        q3: quantitative,
        max: quantitative,
      };
      break;
    case "candlestick":
      fields = { x: fieldTypes, open: quantitative, high: quantitative, low: quantitative, close: quantitative };
      break;
    case "treemap":
    case "sunburst":
      fields = { parent: ["parent"], value: quantitative };
      break;
    default:
      fail(`${path}.type`, "unsupported chart type");
  }

  assertKeys(value, path, ["type", ...Object.keys(fields), ...Object.keys(optional), ...(stackable ? ["stack"] : [])]);
  const stack = Object.hasOwn(value, "stack") ? value.stack : "none";
  if (stack !== "none" && stack !== "stacked") {
    fail(`${path}.stack`, "expected none or stacked");
  }
  const bindings = Object.entries(fields).map(([name, kinds]) =>
    validateBinding(required(value, name, path), name, kinds),
  );
  for (const [name, kinds] of Object.entries(optional)) {
    if (Object.hasOwn(value, name)) {
      bindings.push(validateBinding(value[name], name, kinds));
    }
  }
  return { type, stacked: stack === "stacked", bindings };
}

function validateCell(row: ChartRow, binding: Binding, path: string): void {
  const value = required(row, binding.field, path);
  switch (binding.kind) {
    case "quantitative":
    case "temporal":
      if (value !== null && typeof value !== "number") {
        fail(`${path}[${JSON.stringify(binding.field)}]`, `expected a number or null for ${binding.kind}`);
      }
      break;
    case "series":
      if (typeof value !== "string") {
        fail(`${path}[${JSON.stringify(binding.field)}]`, "expected a string series ID");
      }
      break;
    case "parent":
      if (value !== null && typeof value !== "string") {
        fail(`${path}[${JSON.stringify(binding.field)}]`, "expected a parent ID string or null");
      }
      break;
  }
}

/** Stacking needs one value per x and series. Combining rows is the application's job. */
function validateStackPositions(rows: Map<string, IndexedRow>, x: Binding, series: Binding | undefined): void {
  const positions = new Map<ChartValue | undefined, Set<ChartValue>>();
  for (const { row, index } of rows.values()) {
    const position = row[x.field];
    // A missing time or number has no place on the axis, so it cannot overlap another row.
    if (position === null && (x.kind === "temporal" || x.kind === "quantitative")) {
      continue;
    }
    const seriesId = series && row[series.field];
    const used = positions.get(seriesId) ?? new Set<ChartValue>();
    if (used.has(position)) {
      fail(`input.data.rows[${index}]`, "stacked charts allow only one row per x value and series");
    }
    positions.set(seriesId, used.add(position));
  }
}

function validateProportions(rows: Map<string, IndexedRow>, valueField: string): void {
  for (const { row, index } of rows.values()) {
    const value = row[valueField];
    if (typeof value === "number" && value < 0) {
      fail(`input.data.rows[${index}][${JSON.stringify(valueField)}]`, "expected a nonnegative number or null");
    }
  }
}

function validateHierarchy(rows: Map<string, IndexedRow>, parentField: string, valueField: string): void {
  if (rows.size === 0) {
    return;
  }
  const parents = new Map<string, string | null>();
  const branches = new Set<string>();
  let roots = 0;

  for (const [id, { row, index }] of rows) {
    const parent = row[parentField] as string | null;
    parents.set(id, parent);
    if (parent === null) {
      roots++;
    } else {
      if (!rows.has(parent)) {
        fail(
          `input.data.rows[${index}][${JSON.stringify(parentField)}]`,
          `parent ID ${JSON.stringify(parent)} not found`,
        );
      }
      branches.add(parent);
    }
  }

  // Visit every component so a disconnected cycle cannot hide behind a valid root.
  const visited = new Set<string>();
  for (const id of rows.keys()) {
    const path = new Set<string>();
    let cursor: string | null = id;
    while (cursor !== null && !visited.has(cursor)) {
      if (path.has(cursor)) {
        const { index } = rows.get(cursor)!;
        fail(`input.data.rows[${index}][${JSON.stringify(parentField)}]`, "hierarchy contains a cycle");
      }
      path.add(cursor);
      cursor = parents.get(cursor)!;
    }
    for (const ancestor of path) {
      visited.add(ancestor);
    }
  }

  if (roots !== 1) {
    fail("input.data.rows", "hierarchy must have exactly one root");
  }
  for (const [id, { row, index }] of rows) {
    const value = row[valueField];
    if (!branches.has(id) && (typeof value !== "number" || value < 0)) {
      fail(`input.data.rows[${index}][${JSON.stringify(valueField)}]`, "leaf value must be a nonnegative number");
    }
  }
}

export function assertChartInput(value: unknown): asserts value is ChartInput {
  assertRecord(value, "input");
  assertKeys(value, "input", ["data", "spec"]);
  const data = required(value, "data", "input");
  assertRecord(data, "input.data");
  assertKeys(data, "input.data", ["keyField", "rows"]);
  const keyField = required(data, "keyField", "input.data");
  if (typeof keyField !== "string") {
    fail("input.data.keyField", "expected a string field name");
  }
  const rows = required(data, "rows", "input.data");
  assertRows(rows);
  const { type, stacked, bindings } = validateSpec(required(value, "spec", "input"));
  const indexedRows = new Map<string, IndexedRow>();

  for (const [index, row] of rows.entries()) {
    const path = `input.data.rows[${index}]`;
    assertRow(row, path);
    const id = required(row, keyField, path);
    if (typeof id !== "string") {
      fail(`${path}[${JSON.stringify(keyField)}]`, "expected a string row ID");
    }
    if (indexedRows.has(id)) {
      fail(`${path}[${JSON.stringify(keyField)}]`, `duplicate row ID ${JSON.stringify(id)}`);
    }
    indexedRows.set(id, { row, index });
    for (const binding of bindings) {
      validateCell(row, binding, path);
    }
  }

  const findBinding = (name: string) => bindings.find((binding) => binding.name === name);
  if (stacked) {
    validateStackPositions(indexedRows, findBinding("x")!, findBinding("series"));
  }
  if (type === "pie" || type === "donut") {
    validateProportions(indexedRows, findBinding("value")!.field);
  }
  const parent = findBinding("parent");
  if (parent) {
    validateHierarchy(indexedRows, parent.field, findBinding("value")!.field);
  }
}
