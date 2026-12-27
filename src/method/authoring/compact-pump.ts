import { isRecord, type NeedWithExpertReason } from './compact-input.js';
import { isSourceHeatingEmitterTypology } from '../core/generation/heating-emitter-typology.js';

export function productRecord(need: NeedWithExpertReason) {
  return (input: unknown, path: string, required: readonly string[], optional: readonly string[] = []) => {
    need(isRecord(input), path, 'Declare the complete air/water heat-pump technical record.');
    if (!isRecord(input)) return undefined;
    for (const key of required) need(Object.hasOwn(input, key), `${path}.${key}`, 'Declare this own field explicitly.');
    for (const key of Reflect.ownKeys(input)) need(typeof key === 'string' && [...required, ...optional].includes(key),
      typeof key === 'string' ? `${path}.${key}` : path, 'Unknown air/water product field for the selected mode and data status.');
    return input;
  };
}

/** Validate one technical product before assigning equipment identities. */
export function validatePumpMode(raw: unknown, path: string, mode: 'heating' | 'ecs', need: NeedWithExpertReason): void {
  const closed = productRecord(need);
  const heating = mode === 'heating';
  const grid = ['airTemperaturesC', heating ? 'meanWaterTemperaturesC' : 'downstreamWaterTemperaturesC',
    'cop', 'absorbedPowerW', 'performanceStatus'];
  const hasPerformance = isRecord(raw) && Object.hasOwn(raw, 'performance');
  const product = closed(raw, path, ['kind', 'limits', ...(heating ? ['identicalMachines', 'idleRatio', 'compressor'] : ['service']),
    ...(hasPerformance ? ['performance'] : grid)]);
  if (product === undefined) return;
  if (!heating && isRecord(product.compressor) && isSourceHeatingEmitterTypology(product.compressor.emitterTypology))
    need(false, `${path}.compressor.emitterTypology`, 'The source typology choice applies only to the actual hydronic heating emitter.');
  need(product.kind === (heating ? 'AIR_OUTDOOR_WATER_HEATING' : 'AIR_OUTDOOR_WATER_ECS'), `${path}.kind`,
    'Declare the actual outdoor-air/water product mode; authoring cannot substitute another technology.');
  if (!heating) need(product.service === 'ECS', `${path}.service`, 'The declared ECS mode must serve ECS.');
  if (hasPerformance) {
    const performance = product.performance;
    const kind = isRecord(performance) ? performance.kind : undefined;
    need(['SOURCE_DEFAULT_COP', 'DECLARED_COP', ...(heating ? ['SOURCE_COMPLETE_MEASURED_HEATING'] : ['MEASURED_PIVOT', 'MEASURED_CELLS'])]
      .includes(kind as string), `${path}.performance.kind`, 'Select an admitted explicit performance-data branch.');
    const keys = heating && kind === 'SOURCE_COMPLETE_MEASURED_HEATING'
      ? ['kind', 'downstreamSelectionCount', 'upstreamSelectionCount', ...grid, 'nominalHeatingPowerAt7W', 'measurementProvenance']
      : !heating && kind === 'MEASURED_PIVOT' ? ['kind', 'status', 'copPivot', 'absorbedPowerPivotW']
        : !heating && kind === 'MEASURED_CELLS' ? ['kind', ...grid] : ['kind', 'absorbedPowerPivotW', ...(heating ? ['nominalHeatingPowerAt7W'] : []),
          ...(kind === 'DECLARED_COP' ? ['declaredCopPivot'] : [])];
    closed(performance, `${path}.performance`, keys);
    if (heating && kind === 'SOURCE_COMPLETE_MEASURED_HEATING' && isRecord(performance))
      closed(performance.measurementProvenance, `${path}.performance.measurementProvenance`, ['source', 'basis']);
  }
  const limits = product.limits;
  const thresholds = ['minimumOutdoorAirC', heating ? 'maximumDepartureWaterC' : 'maximumDownstreamWaterC'];
  const inactive = isRecord(limits) && limits.selector === 'NONE';
  closed(limits, `${path}.limits`, inactive ? ['selector'] : ['selector', ...thresholds], inactive ? thresholds : []);
  if (heating) validateCompressorAndIdle(product, path, need);
}

/** The part of a heating mode that does not depend on the source of the heat (§8.23.3.6). */
export function validateCompressorAndIdle(product: Record<string, unknown>, path: string, need: NeedWithExpertReason): void {
  const closed = productRecord(need);
  const idle = product.idleRatio;
  closed(idle, `${path}.idleRatio`, isRecord(idle) && idle.status === 'SOURCE_DEFAULT' ? ['status'] : ['status', 'ratio']);
  if (isRecord(idle)) need(['CERTIFIED', 'JUSTIFIED', 'SOURCE_DEFAULT'].includes(idle.status as string),
    `${path}.idleRatio.status`, 'Select the actual idle-ratio status.');
  const compressor = product.compressor;
  closed(compressor, `${path}.compressor`, isRecord(compressor) && compressor.kind === 'VARIABLE'
    ? ['kind', 'emitterTypology', 'continuous'] : ['kind', 'emitterTypology']);
  if (isRecord(compressor)) need(compressor.kind === 'ON_OFF' || compressor.kind === 'VARIABLE',
    `${path}.compressor.kind`, 'Declare the actual compressor control.');
  if (isRecord(compressor) && compressor.kind === 'VARIABLE') {
    const continuous = compressor.continuous;
    closed(continuous, `${path}.compressor.continuous`, isRecord(continuous) && continuous.status === 'SOURCE_DEFAULT'
      ? ['status'] : ['status', 'minimumLoadingRatio', 'copRatioAtMinimum']);
    if (isRecord(continuous)) need(['CERTIFIED', 'JUSTIFIED', 'SOURCE_DEFAULT'].includes(continuous.status as string),
      `${path}.compressor.continuous.status`, 'Select the actual continuous-control status.');
  }
}
