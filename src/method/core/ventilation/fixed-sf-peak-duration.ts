/**
 * REQ-054: explicit Table57 election for the existing one-mouth fixed SF route. The duration is in the second Table 57 (p. 336).
 * The 58 in the kind is the number of an older edition. The kind keeps its name.
 */
export type FixedSfPeakDuration = number | {
  readonly kind: 'SOURCE_TABLE58_FIXED_SF_PEAK_DURATION';
  /** HUMIDITY_SWITCH: a fan that a humidity sensor sets to its high speed, without an assessment and without a timer (AMB-157). */
  readonly control: 'MANUAL' | 'TIMED' | 'HUMIDITY_SWITCH';
  readonly operation: 'INDEPENDENT';
  readonly scope: 'SINGLE_ACTUAL_EXTRACTION_MOUTH';
  readonly source: string;
};

export interface FixedSfDurationOwner {
  readonly kind: string;
  readonly usage: string;
  readonly groupId: string;
  readonly systemId: string;
  readonly fans: { readonly peakHoursPerWeek: unknown };
  readonly extract: {
    readonly groupId: string; readonly systemId: string; readonly mouthId: string;
    readonly usage: string; readonly systemKind: string; readonly direction: string;
  };
}
export interface FixedSfPeakDurationProvenance {
  readonly declaration: Exclude<FixedSfPeakDuration, number>;
  readonly groupId: string; readonly systemId: string; readonly mouthId: string;
  readonly hoursPerWeek: 14 | 7;
  readonly rule: 'Annexe III §6.2.3.2.2 Table57, p. 336; §6.5.3.2.2 Eqs640–641';
}
export class FixedSfPeakDurationInputError extends Error {
  constructor(readonly operand: string, message: string, readonly ownerOperand?: string) { super(message); }
}

/**
 * @source ✅ Annexe III §6.2.3.2.2, second Table57 (p. 336): manual14h,
 * timed7h. Note3 linked operation is outside this explicit independent arm.
 * AnnexeIII §6.5.3.2.2 Eq640: max mouth duration; one actual mouth owns it.
 * No multi-mouth physical equivalence or assessed-duration substitution.
 */
export function resolveFixedSfPeakDuration(value: unknown, owner: FixedSfDurationOwner): {
  hoursPerWeek: number; provenance?: FixedSfPeakDurationProvenance;
} {
  const fail: (operand: string, message: string) => never = (operand, message) => { throw new FixedSfPeakDurationInputError(operand, message); };
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) fail('', 'DH single-flow requires finite nonnegative peakHoursPerWeek.');
    if (value > 168) fail('', 'DH single-flow peak duration exceeds 168 h/week.');
    return { hoursPerWeek: value };
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    return fail('', 'Declare a numeric duration or an explicit Table57 fixed-SF duration election.');
  if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)
    return fail('', 'Table57 duration requires a plain own-field declaration without inherited fields.');
  const allowed = ['kind', 'control', 'operation', 'scope', 'source'] as const;
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string') fail('', 'Table57 duration election refuses symbol fields.');
    if (!allowed.some(allowedKey => allowedKey === key)) fail(`.${key}`, `Unexpected Table57 duration field ${key}.`);
  }
  const choice: Partial<Record<typeof allowed[number], unknown>> = {};
  for (const key of allowed) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor?.enumerable) fail(`.${key}`, `Table57 duration requires its own enumerable ${key}.`);
    if (!descriptor || !('value' in descriptor)) fail(`.${key}`, `Table57 duration requires a stable data field for ${key}, not an accessor.`);
    choice[key] = descriptor.value;
  }
  if (choice.kind !== 'SOURCE_TABLE58_FIXED_SF_PEAK_DURATION') fail('.kind', 'Select the explicit Table57 fixed-SF duration election.');
  if (choice.control !== 'MANUAL' && choice.control !== 'TIMED' && choice.control !== 'HUMIDITY_SWITCH') fail('.control', 'Declare the actual MANUAL, TIMED or HUMIDITY_SWITCH control.');
  if (choice.operation !== 'INDEPENDENT') fail('.operation', 'This carrier admits independent control only; linked or mixed operation requires a separately supported representation.');
  if (choice.scope !== 'SINGLE_ACTUAL_EXTRACTION_MOUTH') fail('.scope', 'This carrier requires one actual extraction mouth, without multi-mouth aggregate equivalence.');
  if (typeof choice.source !== 'string' || !choice.source.trim()) fail('.source', 'Attribute the actual single-mouth control declaration.');
  // Source binding only: capture descriptors before reading any actual owner coordinate.
  const data = (record: object, key: string, operand: string, ownerOperand: string): unknown => {
    const descriptor = Object.getOwnPropertyDescriptor(record, key);
    if (!descriptor?.enumerable || !('value' in descriptor))
      throw new FixedSfPeakDurationInputError(operand, `Actual duration ownership requires its own enumerable stable data field ${key}.`, ownerOperand);
    return descriptor.value;
  };
  if (!owner || typeof owner !== 'object') fail('.scope', 'Table57 election requires an actual duration owner.');
  const kind = data(owner, 'kind', '.scope', '.kind'), usage = data(owner, 'usage', '.scope', '.usage');
  const groupId = data(owner, 'groupId', '.scope', '.groupId'), systemId = data(owner, 'systemId', '.scope', '.systemId');
  const extract = data(owner, 'extract', '.scope', '.extract'), fans = data(owner, 'fans', '', '.fans');
  if (!extract || typeof extract !== 'object' || Array.isArray(extract) ||
      !fans || typeof fans !== 'object' || Array.isArray(fans))
    fail('.scope', 'Table57 election requires actual extraction-mouth and fan records.');
  const mouthGroupId = data(extract, 'groupId', '.scope', '.extract.groupId'), mouthSystemId = data(extract, 'systemId', '.scope', '.extract.systemId');
  const mouthId = data(extract, 'mouthId', '.scope', '.extract.mouthId'), mouthUsage = data(extract, 'usage', '.scope', '.extract.usage');
  const systemKind = data(extract, 'systemKind', '.scope', '.extract.systemKind'), direction = data(extract, 'direction', '.scope', '.extract.direction');
  const fanOperand = data(fans, 'peakHoursPerWeek', '', '.fans.peakHoursPerWeek');
  if (kind !== 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION' || usage !== 'INDIVIDUAL_HOUSE' ||
      typeof groupId !== 'string' || !groupId.trim() || typeof systemId !== 'string' || !systemId.trim() ||
      typeof mouthId !== 'string' || !mouthId.trim() || mouthGroupId !== groupId || mouthSystemId !== systemId ||
      mouthUsage !== usage || systemKind !== 'SINGLE_FLOW' || direction !== 'EXTRACT')
    fail('.scope', 'Table57 election requires the matching actual individual-house fixed single-flow extraction mouth and owners.');
  if (fanOperand !== value)
    fail('', 'Resolve the actual owning fan duration declaration, not an unrelated election.');
  // AMB-157: 7 h is for a device with a timer. Any other has the default of the table, 14 h.
  const hoursPerWeek = choice.control === 'TIMED' ? 7 : 14;
  const declaration: Exclude<FixedSfPeakDuration, number> = {
    kind: 'SOURCE_TABLE58_FIXED_SF_PEAK_DURATION', control: choice.control,
    operation: 'INDEPENDENT', scope: 'SINGLE_ACTUAL_EXTRACTION_MOUTH', source: choice.source,
  };
  return { hoursPerWeek, provenance: { declaration, groupId, systemId,
    mouthId, hoursPerWeek,
    rule: 'Annexe III §6.2.3.2.2 Table57, p. 336; §6.5.3.2.2 Eqs640–641' } };
}
