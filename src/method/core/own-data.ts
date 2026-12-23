/** Own-data transport: a declaration is inspected completely before any dependent getter can run. */

/** Keeps the address of the refused field, so that a caller can report which input to correct. */
export class OwnDataInputError extends Error {
  constructor(readonly inputPath: string, message: string) {
    super(`${inputPath} ${message}`);
    this.name = 'OwnDataInputError';
  }
}

function inspect(value: unknown, field: string, ancestors: Set<object>): void {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new OwnDataInputError(field, 'must be finite.');
    if (!['string', 'number', 'boolean'].includes(typeof value)) throw new OwnDataInputError(field, 'must be explicit JSON data.');
    return;
  }
  if (ancestors.has(value)) throw new OwnDataInputError(field, 'contains cyclic data.');
  if (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    throw new OwnDataInputError(field, 'requires own plain data.');
  }
  ancestors.add(value);
  for (const key of Reflect.ownKeys(value)) {
    if (Array.isArray(value) && key === 'length') continue;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (typeof key !== 'string' || !descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) {
      throw new OwnDataInputError(field, 'contains hidden, symbolic or accessor operands.');
    }
    inspect(descriptor.value, `${field}.${key}`, ancestors);
  }
  ancestors.delete(value);
}

function freeze(value: unknown): void {
  if (value === null || typeof value !== 'object') return;
  for (const child of Object.values(value)) freeze(child);
  Object.freeze(value);
}

/** A frozen copy of finite, acyclic, plain JSON data. Anything else is refused, and no accessor is read. */
export function captureOwnData<T>(input: T, path: string): T {
  inspect(input, path, new Set());
  const captured = globalThis.structuredClone<T>(input);
  freeze(captured);
  return captured;
}

/** The same for one field of an owner, which must be an enumerable data field of its own. */
export function captureOwnedField<T>(owner: object, key: string, path: string): T {
  const descriptor = Object.getOwnPropertyDescriptor(owner, key);
  if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) {
    throw new OwnDataInputError(path, 'requires an enumerable own data field.');
  }
  return captureOwnData<T>(descriptor.value, path);
}
