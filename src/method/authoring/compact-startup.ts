import { isRecord, named, rejectUnknownFields, type IssueMetadata, type NeedWithExpertReason } from './compact-input.js';

const INITIAL_KEYS = ['hourZeroConvention', 'bayOpeningRatio', 'thC', 'thDStartupSeeds', 'bbioMassC',
  'heatingScenarioTail', 'operatingWaterC', 'pairedJouleHeating'];
const COMMON_STATE_KEYS = ['airC', 'resolutionC', 'massC', 'humidityKgPerKg', 'previousSupplyDensityKgPerM3'];
const THC_STATE_KEYS = [...COMMON_STATE_KEYS, 'operativeC', 'origin'];

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const cause = (value: unknown): IssueMetadata => ({ code: value === undefined ? 'MISSING_FACT' : 'INVALID_DECLARATION' });

/** Match the compact declaration's Celsius domain before constructing a branded temperature. */
export function validStartupTemperature(value: unknown): boolean {
  return finite(value) && value >= -50 && value <= 100;
}

function record(value: unknown, path: string, keys: readonly string[], need: NeedWithExpertReason):
  value is Record<string, unknown> {
  if (!isRecord(value)) {
    need(false, path, 'Declare the initial state as a record.', cause(value));
    return false;
  }
  rejectUnknownFields(value, path, keys, need);
  return true;
}

function validateThermalState(value: unknown, path: string, mode: 'Th-C' | 'Th-D',
  blown: boolean, need: NeedWithExpertReason): void {
  if (!record(value, path, mode === 'Th-C' ? THC_STATE_KEYS : COMMON_STATE_KEYS, need)) return;
  for (const field of ['airC', 'resolutionC', 'massC']) {
    need(validStartupTemperature(value[field]), path + '.' + field,
      'Declare a finite initial temperature in °C between -50 and 100.', cause(value[field]));
  }
  if (mode === 'Th-C') {
    need(named(value.origin), path, 'Attribute the initial Th-C state.', cause(value.origin));
    need(validStartupTemperature(value.operativeC), path + '.operativeC',
      'Declare an initial operative temperature in °C between -50 and 100.', cause(value.operativeC));
  }
  const humidity = value.humidityKgPerKg;
  need(finite(humidity) && humidity >= 0, path + '.humidityKgPerKg',
    'Declare a finite nonnegative initial humidity ratio.', cause(humidity));
  // The supply density is an independent Eq564 (or Eq. 670) predecessor or stationary coordinate.
  const density = value.previousSupplyDensityKgPerM3;
  if (blown) {
    need(finite(density) && density > 0, path + '.previousSupplyDensityKgPerM3',
      'Declare a positive density of the blown-in air for each starting state.', cause(density));
  } else {
    need(density === undefined, path + '.previousSupplyDensityKgPerM3',
      'Only a system that blows air in has a supply density before the start.', { code: 'CONFLICTING_DECLARATION' });
  }
}

/** Validate common predecessors. Generator and water circuit states belong to the selected installation. */
export function validateCompactStartup(value: unknown, options: { blown: boolean; separateHeating: boolean },
  need: NeedWithExpertReason): void {
  const keys = options.separateHeating ? [...INITIAL_KEYS, 'heating'] : INITIAL_KEYS;
  if (!record(value, 'initial', keys, need)) return;
  const convention = value.hourZeroConvention;
  if (record(convention, 'initial.hourZeroConvention', ['kind', 'source'], need)) {
    need(convention.kind === 'EMPTY_SHUTTER_HISTORY_HEATING_AUTHORIZED' && named(convention.source),
      'initial.hourZeroConvention', 'Declare the elected empty shutter history and initially authorized heating.');
  }
  const opening = value.bayOpeningRatio;
  need(finite(opening) && opening >= 0 && opening <= 1, 'initial.bayOpeningRatio',
    'Declare the preceding fraction for every identical opening.', cause(opening));
  validateThermalState(value.thC, 'initial.thC', 'Th-C', options.blown, need);

  const seeds = value.thDStartupSeeds;
  need(Array.isArray(seeds) && seeds.length >= 2, 'initial.thDStartupSeeds',
    'Declare at least two independent numerical startup seeds.', cause(seeds));
  if (Array.isArray(seeds)) {
    for (const [index, seed] of seeds.entries()) {
      validateThermalState(seed, 'initial.thDStartupSeeds[' + index + ']', 'Th-D', options.blown, need);
    }
  }
  need(validStartupTemperature(value.bbioMassC), 'initial.bbioMassC',
    'Declare a Bbio initial mass temperature in °C between -50 and 100.', cause(value.bbioMassC));

  const tail = value.heatingScenarioTail;
  if (record(tail, 'initial.heatingScenarioTail', ['selectors', 'source'], need)) {
    const selectors = tail.selectors;
    need(Array.isArray(selectors) && selectors.length === 6 && named(tail.source), 'initial.heatingScenarioTail',
      'Declare six heating selectors after year end and their source.');
    if (Array.isArray(selectors)) {
      for (const [index, selector] of selectors.entries()) {
        need(selector === -1 || selector === 0 || selector === 1,
          'initial.heatingScenarioTail.selectors[' + index + ']', 'Use the heating selector -1, 0 or 1.', cause(selector));
      }
    }
  }
}
