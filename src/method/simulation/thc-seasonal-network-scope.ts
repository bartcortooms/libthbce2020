/**
 * REQ-060/105/106: explicit domain of the single-group Th-C seasonal propagation.
 * @source ✅ Annexe III §8.4.2 Tableau90 and §8.4.3 Eqs839–841.
 */
export interface ResidentialThCSeasonalNetworkConnections {
  /** The connection of the generations that heat or cool the group. That of a generation which only heats water has no effect (AMB-214). */
  readonly kind: 'UNIFORM';
  /** Tableau90 id_raccord_reseau: 0 with isolation, 1 permanent. No conventional value is printed. */
  readonly connection: 'ISOLATABLE' | 'PERMANENT';
  /** Attributable whole-installation fact/election, not inferred from equipment labels or outputs. */
  readonly source: string;
}

export class ThCSeasonalNetworkInputError extends Error {
  constructor(readonly inputPath: string, message: string) {
    super(`${inputPath}: ${message}`);
    this.name = 'ThCSeasonalNetworkInputError';
  }
}

/**
 * Capture the original own field before a caller spread/clone can erase an unsupported declaration.
 * Uniform0 uses Eq841; uniform1 reduces Eq840 through Eq839 to the same own flags for one group.
 * Mixed connections do not reduce to identity and are deliberately unsupported.
 */
export function captureThCSeasonalNetworkConnections(owner: unknown, path: string): ResidentialThCSeasonalNetworkConnections {
  const refuse = (at: string, message: string): never => { throw new ThCSeasonalNetworkInputError(at, message); };
  const descriptor = owner !== null && typeof owner === 'object'
    ? Object.getOwnPropertyDescriptor(owner, 'seasonalNetworkConnections') : undefined;
  if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value'))
    return refuse(path, 'Declare the original enumerable own uniform connection scope for every Th-C generation, including ECS-only owners.');
  const value: unknown = descriptor.value;
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
    return refuse(path, 'Declare a plain uniform connection record; missing or mixed topology is unsupported.');
  const keys = ['kind', 'connection', 'source'] as const;
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !(keys as readonly string[]).includes(key))
      return refuse(`${path}.${String(key)}`, 'Only kind, connection and source are supported; per-generation or mixed topology is unsupported.');
  }
  const fields: Record<string, unknown> = {};
  for (const key of keys) {
    const field = Object.getOwnPropertyDescriptor(value, key);
    if (!field || !field.enumerable || !Object.hasOwn(field, 'value'))
      return refuse(`${path}.${key}`, 'Declare this enumerable own data field explicitly; accessors and inherited fields are refused unread.');
    fields[key] = field.value;
  }
  if (fields.kind !== 'UNIFORM') return refuse(`${path}.kind`, 'Only an explicitly uniform whole-installation topology is supported.');
  if (fields.connection !== 'ISOLATABLE' && fields.connection !== 'PERMANENT')
    return refuse(`${path}.connection`, 'Select ISOLATABLE (Tableau90 value0) or PERMANENT (value1) explicitly.');
  if (typeof fields.source !== 'string' || fields.source.trim() === '')
    return refuse(`${path}.source`, 'Attribute the connection choice for all generations serving the group, including ECS-only owners.');
  return Object.freeze({ kind: 'UNIFORM', connection: fields.connection, source: fields.source });
}
