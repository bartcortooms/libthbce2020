/** AMB-635. A heated floor in some rooms and radiators in the others, on two circuits behind one heat pump: what is asked, what is checked and what the report says. */
import { partOfRadiators, resolveDhSingleUnderfloorEmitter, type DhSingleUnderfloorEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { calculateHydronicRadiatorHydraulicHour, resolveSiteHeatingCircuit, type HydronicRadiatorHydraulicCircuit, type RadiatorsBesideFloorCircuitDeclaration } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import { celsius, wattHours } from '../utils/units.js';

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => value !== null && typeof value === 'object' && !Array.isArray(value);
const EMITTER_KEYS = ['servedAreaRatio', 'spatialClass', 'classOfOtherEmitters', 'ceilingBand', 'temporalControl'];
const CIRCUIT_KEYS = ['flowControl', 'temperatureControl', 'nominalEmitterDropK', 'nominalFlowM3PerHour', 'residualFlowM3PerHour', 'pumpControl', 'groupPumpPowerW', 'network'];
const OWN = { groupId: 'rooms', groupCircuitId: 'radiators', intergroupId: 'both', generationId: 'machine', groupType: 1, intergroupType: 1, function: 'HEATING' } as const;

export const NOT_COOLED_BESIDE_RADIATORS = 'Cooling a floor that has radiators beside it is not calculated. Leave out the cooling or the radiators.';
export interface IssueOfTwoCircuits { /** Below the emitter of the floor, or below its circuit. */ readonly of: 'emitter' | 'hydraulic'; readonly at: string; readonly message: string }
const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);

/** What is wrong with the radiators beside a heated floor. Undefined when nothing is, or when there are none. */
export function radiatorsBesideFloorIssue(emitter: unknown, hydraulic: unknown): IssueOfTwoCircuits | undefined {
  const radiators = isFields(emitter) ? emitter.radiators : undefined, circuit = isFields(hydraulic) ? hydraulic.radiators : undefined;
  if (radiators === undefined && circuit === undefined) return undefined;
  if (!isFields(radiators)) return { of: 'emitter', at: 'radiators', message: 'Describe the radiators that stand in the other rooms, with the part of the floor area that they heat (servedAreaRatio).' };
  if (!isFields(circuit)) return { of: 'hydraulic', at: 'radiators', message: 'Describe the circuit of the radiators: its water, pump and pipes. The floor has cooler water and a circuit of its own.' };
  const stray = Object.keys(radiators).find(key => !EMITTER_KEYS.includes(key)), strayOfCircuit = Object.keys(circuit).find(key => !CIRCUIT_KEYS.includes(key));
  if (stray !== undefined) return { of: 'emitter', at: 'radiators.' + stray, message: 'Unknown field for the radiators beside a heated floor.' };
  if (strayOfCircuit !== undefined) return { of: 'hydraulic', at: 'radiators.' + strayOfCircuit, message: 'Unknown field for the circuit of the radiators beside a heated floor.' };
  const ratio = radiators.servedAreaRatio;
  if (typeof ratio !== 'number' || !(ratio > 0 && ratio < 1)) return { of: 'emitter', at: 'radiators.servedAreaRatio', message: 'Give the part of the floor area that the radiators heat, above 0 and below 1. The heated floor serves the rest.' };
  try { resolveDhSingleUnderfloorEmitter({ ...emitter as unknown as DhSingleUnderfloorEmitterInput, backLoss: { boundary: 'HEATED_ADJACENT' } }); }
  catch (error) { return { of: 'emitter', at: 'radiators', message: messageOf(error) }; }
  try { tryCircuit(circuit as unknown as RadiatorsBesideFloorCircuitDeclaration); }
  catch (error) { return { of: 'hydraulic', at: 'radiators', message: messageOf(error) }; }
  return undefined;
}
/** One hour with little heat. It refuses what no hour of the year could calculate. */
function tryCircuit(declared: RadiatorsBesideFloorCircuitDeclaration): void {
  const control = declared.temperatureControl;
  // The temperature of the site is checked where the site is known.
  const temperatureControl = control?.kind === 'OUTDOOR_MODULATED' && typeof control.baseOutdoorC !== 'number' ? { ...control, baseOutdoorC: celsius(-5) } : control;
  const { circuit } = resolveSiteHeatingCircuit({ ...declared, ...OWN, temperatureControl, intergroup: { kind: 'NO_PHYSICAL_BRANCH', heatedLengthM: 0, unheatedLengthM: 0, pumpPowerW: 0 } } as Parameters<typeof resolveSiteHeatingCircuit>[0]);
  calculateHydronicRadiatorHydraulicHour(circuit as HydronicRadiatorHydraulicCircuit, { groupId: OWN.groupId, emitterWaterRequest: wattHours(1), meanIndoorAirC: celsius(19), outdoorAirC: celsius(0), unheatedBufferFactor: 1, relaunch: false });
}

const percent = (part: number) => Math.round(100 * part) + ' %';
/** What the report says about it, because the text leaves something open. */
export const floorAndRadiatorStatements = (components: readonly object[]): { inputPath: string; source: string; description: string }[] => components.flatMap((component, i) => {
  const installed = component as { emitter?: DhSingleUnderfloorEmitterInput; installation?: { emitter?: DhSingleUnderfloorEmitterInput } };
  const emitter = installed.emitter ?? installed.installation?.emitter;
  if (emitter?.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR' || emitter.radiators === undefined) return [];
  return [{ inputPath: `installation.components[${i}]${installed.emitter ? '' : '.installation'}.emitter.radiators`, source: 'AMB-635',
    description: `Radiators heat ${percent(emitter.radiators.servedAreaRatio)} of the floor area and are asked for ${percent(partOfRadiators(emitter).ofRadiators ?? 0)} of the heat. The floor heats the rest. ` +
      'Each has water of its own temperature. The heat pump works for the warmer of the two.' }];
});
