/** REQ-107: selected manual-log family own-data transport before any dependent read. */
export function captureManualLogOwnData<T>(input: T, path: string): T {
  const ancestors = new Set<object>();
  const inspect = (value: unknown, field: string): void => {
    if (value === null || typeof value !== 'object') {
      if (!['string', 'number', 'boolean'].includes(typeof value) ||
          (typeof value === 'number' && !Number.isFinite(value))) throw new Error(`${field} requires explicit finite JSON data.`);
      return;
    }
    if (ancestors.has(value) || (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value)))) {
      throw new Error(`${field} requires acyclic plain own data.`);
    }
    ancestors.add(value);
    for (const key of Reflect.ownKeys(value)) {
      if (Array.isArray(value) && key === 'length') continue;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (typeof key !== 'string' || !descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) {
        throw new Error(`${field} contains an accessor, hidden or symbolic operand.`);
      }
      inspect(descriptor.value, `${field}.${key}`);
    }
    ancestors.delete(value);
  };
  inspect(input, path);
  const captured = globalThis.structuredClone<T>(input);
  const freeze = (value: unknown): void => {
    if (value !== null && typeof value === 'object') { for (const child of Object.values(value)) freeze(child); Object.freeze(value); }
  };
  freeze(captured); return captured;
}
export function captureManualLogOwnedField<T>(owner: object, key: string, path: string): T {
  const descriptor = Object.getOwnPropertyDescriptor(owner, key);
  if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) throw new Error(`${path} requires an enumerable own data field.`);
  return captureManualLogOwnData<T>(descriptor.value, path);
}
