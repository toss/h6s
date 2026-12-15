export function fail(path: string, message: string): never {
  throw new TypeError(`${path}: ${message}`);
}

export function assertRecord(value: unknown, path: string): asserts value is Record<string, unknown> {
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

export function assertKeys(value: Record<string, unknown>, path: string, allowed: readonly string[]): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      fail(`${path}.${key}`, "unsupported property");
    }
  }
}

export function required(value: Record<string, unknown>, key: string, path: string): unknown {
  if (!Object.hasOwn(value, key)) {
    fail(`${path}.${key}`, "required property is missing");
  }
  return value[key];
}

export function assertDenseArray(value: unknown, path: string): asserts value is unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) {
    fail(path, "expected an array");
  }
  if (Reflect.ownKeys(value).length !== value.length + 1) {
    fail(path, "expected a dense array without extra properties");
  }
  for (let index = 0; index < value.length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, index);
    if (!descriptor?.enumerable || !("value" in descriptor)) {
      fail(`${path}[${index}]`, "expected an own enumerable data element");
    }
  }
}
