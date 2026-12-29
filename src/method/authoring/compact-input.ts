import type { CompactAuthoringReason, CompactAuthoringRefusalCode, CompactResidentialInput } from './compact-residential.js';
import type { ResidentialEquipment, ResidentialEquipmentService } from './residential-evaluation-types.js';

export type IssueMetadata = { code: CompactAuthoringRefusalCode; componentId?: string };
export type NeedWithExpertReason =
  (condition: boolean, inputPath: string, message: string, metadata?: IssueMetadata) => void;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
export const named = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
export const positive = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0;
export const nonnegative = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function rejectUnknownFields(value: unknown, path: string, allowed: readonly string[], need: NeedWithExpertReason): void {
  if (!isRecord(value)) return;
  for (const key of Object.keys(value)) {
    need(allowed.includes(key), path === '' ? key : path + '.' + key,
      'Unknown field for this declaration.', { code: 'INVALID_DECLARATION' });
  }
}

const fields = ['id', 'permitDepositDate', 'scenario', 'assumptions', 'geometry', 'physicalHouse',
  'site', 'noiseZone', 'windExposure', 'openingStackHeight', 'q4PaSurf', 'inertia', 'envelope',
  'ventilation', 'installation', 'ceilingFan', 'ceilingFanEnsemble', 'photovoltaic', 'initial',
  'seasonalNetworkConnections', 'limits'] satisfies readonly (keyof CompactResidentialInput)[];

const equipment: { [K in ResidentialEquipmentService]: readonly ResidentialEquipment[K][] } = {
  heating: ['MANUAL_LOG_PRINCIPAL_ELECTRIC', 'PELLET_COMPLEMENTARY_ELECTRIC', 'GAS_CONDENSING', 'GAS_BOILER', 'WOOD_BOILER', 'HEAT_NETWORK', 'AIR_WATER_HEATING',
    'DIRECT_JOULE', 'HEAT_PUMP', 'HEAT_PUMP_DOUBLE_SERVICE', 'HEAT_PUMP_TRIPLE_SERVICE', 'OTHER'],
  ventilation: ['FIXED_SINGLE_FLOW', 'FIXED_DOUBLE_FLOW', 'FIXED_SUPPLY_FLOW', 'HYGRO_SINGLE_FLOW', 'OTHER'],
  domesticHotWater: ['INSTANTANEOUS_GAS_WATER_HEATER', 'INSTANTANEOUS_GAS_BOILER', 'GAS_BOILER_STORAGE', 'INSTANTANEOUS_WOOD_BOILER', 'WOOD_BOILER_STORAGE', 'INSTANTANEOUS_HEAT_NETWORK', 'HEAT_NETWORK_STORAGE', 'INSTANTANEOUS_JOULE',
    'DIRECT_JOULE_STORAGE', 'SOLAR_STORAGE', 'HEAT_PUMP_STORAGE', 'HEAT_PUMP_DOUBLE_SERVICE', 'HEAT_PUMP_TRIPLE_SERVICE', 'OTHER'],
  cooling: ['NONE', 'INDEPENDENT_COOLING_ONLY', 'REVERSIBLE_SHARED_AIR_WATER_HP_COOLING',
    'REVERSIBLE_AIR_TO_AIR_HP_COOLING', 'REVERSIBLE_AIR_WATER_HP_COOLING', 'OTHER'],
  ceilingFans: ['NONE', 'CEILING_FAN'],
};
export const serviceNames = Object.keys(equipment) as ResidentialEquipmentService[];

/** Check the inventory before dispatch. Specialized installations adapt a copy of the scenario during assembly. */
function validateScenario(value: unknown, need: NeedWithExpertReason): void {
  if (!isRecord(value) || (value.kind !== 'ACTUAL' && value.kind !== 'REFERENCE_EQUIPMENT')) {
    need(false, 'scenario', 'Select actual declarations or an explicit reference-equipment scenario.');
    return;
  }
  need(named(value.id), 'scenario.id', 'Name the selected scenario.');
  if (value.kind === 'ACTUAL') {
    rejectUnknownFields(value, 'scenario', ['kind', 'id'], need);
    return;
  }
  rejectUnknownFields(value, 'scenario', ['kind', 'id', 'actualEquipment', 'deviations'], need);
  const actual = value.actualEquipment;
  if (!isRecord(actual)) {
    need(false, 'scenario.actualEquipment', 'Provide the actual equipment separately from the reference equipment.');
  } else {
    rejectUnknownFields(actual, 'scenario.actualEquipment', serviceNames, need);
    for (const service of serviceNames) {
      const choices: readonly string[] = equipment[service];
      const selected = actual[service];
      need(typeof selected === 'string' && choices.includes(selected), 'scenario.actualEquipment.' + service,
        'Select an actual equipment family for this service.');
    }
  }
  const deviations = value.deviations;
  if (!Array.isArray(deviations)) {
    need(false, 'scenario.deviations', 'Explain every changed equipment family.');
    return;
  }
  for (const [index, deviation] of deviations.entries()) {
    const path = 'scenario.deviations[' + index + ']';
    need(isRecord(deviation) && typeof deviation.service === 'string' && Object.hasOwn(equipment, deviation.service) &&
      named(deviation.reason), path, 'Declare the changed service and explain the replacement.');
    rejectUnknownFields(deviation, path, ['service', 'reason'], need);
  }
}

/** Common input shape only. Equipment, geometry and source elections have their own validators. */
export function validateCompactInput(input: CompactResidentialInput): CompactAuthoringReason[] {
  const reasons: CompactAuthoringReason[] = [];
  const need: NeedWithExpertReason = (condition, inputPath, message) => {
    if (!condition) reasons.push({ inputPath, message, code: 'INVALID_DECLARATION' });
  };
  if (!isRecord(input)) return [{ inputPath: 'house', code: 'INVALID_DECLARATION', message: 'Declare a house record.' }];
  rejectUnknownFields(input, '', fields, need);
  validateScenario(input.scenario, need);
  for (const key of ['installation', 'ventilation', 'initial'] as const) {
    const field = Object.getOwnPropertyDescriptor(input, key);
    need(field !== undefined && field.enumerable === true && Object.hasOwn(field, 'value') && isRecord(field.value),
      key, 'Declare an own record for ' + key + '.');
  }
  need(isRecord(input.site), 'site', 'Declare the site including a time zone.');
  rejectUnknownFields(input.site, 'site', ['climateZone', 'department', 'postalCode', 'altitude', 'latitude', 'longitude', 'timeZone'], need);

  const descriptor = Object.getOwnPropertyDescriptor(input, 'assumptions');
  if (descriptor === undefined) return reasons;
  if (!Object.hasOwn(descriptor, 'value') || !descriptor.enumerable || !Array.isArray(descriptor.value)) {
    need(false, 'assumptions', 'Supply assumptions as an own list of claims.');
    return reasons;
  }
  for (const [index, claim] of descriptor.value.entries()) {
    const path = 'assumptions[' + index + ']';
    need(isRecord(claim) && named(claim.inputPath) && named(claim.description) && named(claim.source) &&
      (claim.basis === 'CALLER_ASSUMPTION' || claim.basis === 'SOURCE_DECLARATION') &&
      (claim.componentId === undefined || named(claim.componentId)), path,
    'Every assumption needs a path, description, basis and source.');
    rejectUnknownFields(claim, path, ['inputPath', 'description', 'source', 'basis', 'componentId'], need);
  }
  return reasons;
}
