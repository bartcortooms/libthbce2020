/** REQ-094: explicit type1 integrated Joule element, §9.14 and §8.18. */
export interface IntegratedTankJouleBackup {
  readonly kind: 'INTEGRATED_TANK_JOULE_BACKUP';
  readonly generatorId: string;
  readonly nominalPowerW: number;
  readonly identicalGenerators: 1;
  readonly zone: 1 | 2 | 3 | 4;
  readonly sensorZone: 1 | 2 | 3 | 4;
  readonly relativeHeight: number;
  /** Type_gestion of the element, Eqs. 1810–1812: always, at night only or by day only. */
  readonly programming: 'PERMANENT' | 'NIGHT_ONLY' | 'DAY_ONLY';
  readonly hysteresis: { readonly status: 'ENTERED'; readonly kelvin: number } |
    { readonly status: 'SOURCE_DEFAULT_2K' };
  readonly heatedFraction: { readonly status: 'ENTERED'; readonly fraction: number } |
    { readonly status: 'SOURCE_DEFAULT_HALF' };
  readonly source: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}
function closed(value: unknown, keys: readonly string[], path: string): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${path} requires a declaration object.`);
  for (const key of Object.keys(value)) if (!keys.includes(key)) throw new Error(`${path}.${key} is not declarable; setpoints are fixed at55°C (Eq1948).`);
  for (const key of keys) if (!Object.hasOwn(value, key)) throw new Error(`${path}.${key} is required.`);
}
/** The place and the thermostat of a second heater in a tank, whatever its energy. */
export type TankBackupControl = Pick<IntegratedTankJouleBackup, 'generatorId' | 'zone' | 'sensorZone' | 'programming' | 'hysteresis' | 'heatedFraction' | 'source' | 'basis'>;
/** ✅ Table281 and Table285 require entered/elected status, not an implicit fallback. */
export function prepareIntegratedTankJouleBackup(value: IntegratedTankJouleBackup, baseGeneratorId: string) {
  closed(value, ['kind', 'generatorId', 'nominalPowerW', 'identicalGenerators', 'zone', 'sensorZone',
    'relativeHeight', 'programming', 'hysteresis', 'heatedFraction', 'source', 'basis'], 'Integrated tank backup');
  if (value.kind !== 'INTEGRATED_TANK_JOULE_BACKUP' || value.identicalGenerators !== 1) {
    throw new Error('Integrated tank Joule backup requires its explicit kind and Rdim=1 (Eqs1066–1067).');
  }
  if (!Number.isFinite(value.nominalPowerW) || value.nominalPowerW <= 0 ||
      !Number.isFinite(value.relativeHeight) || value.relativeHeight < 0 || value.relativeHeight > 1) {
    throw new Error('Integrated tank backup requires positive power, height in[0,1] and zones1..4.');
  }
  return Object.freeze({ ...value, ...prepareTankBackupControl(value, baseGeneratorId) });
}
/** ✅ Eqs. 1812 and 1813, and Tables 281 and 285: checks the place and the thermostat, and takes the values that a source gives. */
export function prepareTankBackupControl(value: TankBackupControl, baseGeneratorId: string) {
  if (![value.generatorId, value.source].every(v => typeof v === 'string' && v.trim().length > 0) ||
      value.generatorId === baseGeneratorId || !['ACTUAL_DECLARATION', 'REFERENCE_EQUIPMENT'].includes(value.basis)) {
    throw new Error('Integrated tank backup requires distinct generator identity and explicit source/basis.');
  }
  if (![value.zone, value.sensorZone].every(z => Number.isInteger(z) && z >= 1 && z <= 4)) {
    throw new Error('Integrated tank backup requires positive power, height in[0,1] and zones1..4.');
  }
  if (!['PERMANENT', 'NIGHT_ONLY', 'DAY_ONLY'].includes(value.programming)) {
    throw new Error('Integrated tank backup requires explicit permanent, night-only or day-only programming.');
  }
  const h = value.hysteresis;
  closed(h, h?.status === 'ENTERED' ? ['status', 'kelvin'] : ['status'], 'Integrated tank backup.hysteresis');
  if (h.status !== 'ENTERED' && h.status !== 'SOURCE_DEFAULT_2K') throw new Error('Integrated tank backup requires hysteresis status.');
  const hysteresisK = h.status === 'ENTERED' ? h.kelvin : 2;
  if (!Number.isFinite(hysteresisK) || hysteresisK < 0 || hysteresisK > 20) throw new Error('Integrated tank backup hysteresis must be in[0,20]K.');
  const f = value.heatedFraction;
  closed(f, f?.status === 'ENTERED' ? ['status', 'fraction'] : ['status'], 'Integrated tank backup.heatedFraction');
  if (f.status !== 'ENTERED' && f.status !== 'SOURCE_DEFAULT_HALF') throw new Error('Integrated tank backup requires heated-fraction status.');
  // ✅ A:40333 explicitly prescribes0.5 only when statut_faux=2 is elected.
  const fraction = f.status === 'ENTERED' ? f.fraction : .5;
  if (!Number.isFinite(fraction) || fraction <= 0 || fraction >= 1) throw new Error('Integrated tank backup requires0<f_aux<1: four positive zone volumes.');
  return Object.freeze({ hysteresis: Object.freeze({ ...h }), heatedFraction: Object.freeze({ ...f }), hysteresisK, fraction });
}
