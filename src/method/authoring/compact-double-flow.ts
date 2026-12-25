/** REQ-051/052, AMB-046. Fixed residential double-flow ventilation with separate supply and extraction. */
import {
  EXHAUST_FROST_LIMIT_MAX_C, EXHAUST_FROST_LIMIT_MIN_C, type DhDoubleFlowMouth, type DhDoubleFlowSystem,
} from '../core/ventilation/dh-double-flow.js';
import { calculateFixedResidentialMouth } from '../core/ventilation/residential-installed-mouth.js';
import { deriveResidentialBbioHygieneFlows, type ResidentialDwellingWetRoomInventory } from '../core/ventilation/conventional-ventilation-flows.js';
import { cubicMetersPerHour, isValidTemperature } from '../utils/units.js';

type Circuit = Omit<DhDoubleFlowMouth, 'groupId' | 'systemId' | 'mouthId' | 'usage' | 'systemKind' | 'direction' | 'baseFlow' | 'peakFlow'> & {
  baseFlowM3PerHour: number; peakFlowM3PerHour: number; reference: string;
};
export interface CompactFixedDoubleFlowVentilation {
  kind: 'FIXED_DOUBLE_FLOW'; basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT'; productReference: string;
  wetRoomInventory: ResidentialDwellingWetRoomInventory;
  supply: Circuit; extract: Circuit;
  ductAmbientReductionFactor: number; ductAmbientReference: string;
  fans: DhDoubleFlowSystem['fans'] & { reference: string };
  exchanger: DhDoubleFlowSystem['exchanger'] & { reference: string };
  extras: DhDoubleFlowSystem['extras'];
  inlets: 'NONE';
}
type Reason = { inputPath: string; message: string };
const named = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const nonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const positive = (value: unknown): value is number => nonnegative(value) && value > 0;
const fraction = (value: unknown): value is number => nonnegative(value) && value <= 1;
const temperature = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && isValidTemperature(value);
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

function mouth(circuit: Circuit, direction: 'SUPPLY' | 'EXTRACT', groupId: string, systemId: string): DhDoubleFlowMouth {
  return { groupId, systemId, mouthId: `${systemId}-${direction.toLowerCase()}`, usage: 'INDIVIDUAL_HOUSE',
    systemKind: 'DOUBLE_FLOW', direction, baseFlow: cubicMetersPerHour(circuit.baseFlowM3PerHour),
    peakFlow: cubicMetersPerHour(circuit.peakFlowM3PerHour), overrun: circuit.overrun, leakageClass: circuit.leakageClass,
    ducts: circuit.ducts, outsideDuctResistanceM2KPerW: circuit.outsideDuctResistanceM2KPerW };
}

/** Check supply and extraction separately before building the installation. */
export function validateCompactDoubleFlow(v: CompactFixedDoubleFlowVentilation, mainRooms: number, shabM2: number): Reason[] {
  const reasons: Reason[] = [];
  const need = (ok: boolean, inputPath: string, message: string) => { if (!ok) reasons.push({ inputPath, message }); };
  const closed = (value: unknown, path: string, keys: readonly string[]) => {
    need(record(value), path, 'Declare the complete source-shaped record.');
    if (record(value)) for (const key of Object.keys(value)) need(keys.includes(key), `${path}.${key}`, 'Unknown DF equipment operand.');
  };
  closed(v, 'ventilation', ['kind', 'basis', 'productReference', 'wetRoomInventory', 'supply', 'extract',
    'ductAmbientReductionFactor', 'ductAmbientReference', 'fans', 'exchanger', 'extras', 'inlets']);
  need(v?.basis === 'ACTUAL_DECLARATION' || v?.basis === 'REFERENCE_EQUIPMENT', 'ventilation.basis', 'Elect actual or reference ventilation equipment.');
  need(named(v?.productReference), 'ventilation.productReference', 'Attribute the actual DF product.');
  need(v?.wetRoomInventory?.numberOfMainRooms === mainRooms, 'ventilation.wetRoomInventory', 'Declare matching dwelling wet-room inventory.');
  if (record(v?.wetRoomInventory)) try { deriveResidentialBbioHygieneFlows(v.wetRoomInventory); }
  catch (error) { reasons.push({ inputPath: 'ventilation.wetRoomInventory', message: String(error) }); }
  for (const [direction, circuit] of [['SUPPLY', v?.supply], ['EXTRACT', v?.extract]] as const) {
    const path = `ventilation.${direction.toLowerCase()}`;
    closed(circuit, path, ['baseFlowM3PerHour', 'peakFlowM3PerHour', 'overrun', 'leakageClass', 'ducts', 'outsideDuctResistanceM2KPerW', 'reference']);
    need(positive(circuit?.baseFlowM3PerHour) && positive(circuit?.peakFlowM3PerHour), path, 'Declare positive base and peak directional flows.');
    need(circuit?.baseFlowM3PerHour === circuit?.peakFlowM3PerHour, path, 'Existing fixed mouth requires independently authored equal base/peak flows (AMB-045).');
    need(nonnegative(circuit?.outsideDuctResistanceM2KPerW), `${path}.outsideDuctResistanceM2KPerW`, 'Declare finite nonnegative outside duct resistance.');
    need(named(circuit?.reference), `${path}.reference`, 'Attribute flow, certification, leakage, area and resistance operands.');
    const ducts = circuit?.ducts;
    closed(ducts, `${path}.ducts`, ducts?.kind === 'DECLARED' ? ['kind', 'area', 'heatedVolumeLeakageFraction', 'airtightnessTestAtReception']
      : ['kind', 'dwellingShab', 'heatedVolumeLeakageRatio']);
    need(ducts?.kind === 'DECLARED' || ducts?.kind === 'CONVENTIONAL_SINGLE_MOUTH', `${path}.ducts.kind`, 'Elect the existing MI declared or conventional circuit-area branch.');
    if (ducts?.kind === 'CONVENTIONAL_SINGLE_MOUTH') {
      need(ducts.dwellingShab === shabM2, `${path}.ducts.dwellingShab`, 'Conventional circuit area uses this dwelling SHAB once per direction.');
      closed(ducts.heatedVolumeLeakageRatio, `${path}.ducts.heatedVolumeLeakageRatio`,
        ducts.heatedVolumeLeakageRatio?.source === 'DECLARED' ? ['source', 'value'] : ['source']);
    }
    if (record(circuit) && positive(circuit.baseFlowM3PerHour) && positive(circuit.peakFlowM3PerHour) && record(ducts)) try {
      calculateFixedResidentialMouth(mouth(circuit, direction, 'compact-df-check', 'compact-df-check'));
    } catch (error) { reasons.push({ inputPath: path, message: String(error) }); }
  }
  need(fraction(v?.ductAmbientReductionFactor) && named(v?.ductAmbientReference), 'ventilation.ductAmbientReductionFactor', 'Declare and attribute the actual Eq471 ambient factor.');
  closed(v?.fans, 'ventilation.fans', ['supplyBaseW', 'supplyPeakW', 'extractBaseW', 'extractPeakW', 'peakHoursPerWeek', 'reference']);
  for (const key of ['supplyBaseW', 'supplyPeakW', 'extractBaseW', 'extractPeakW', 'peakHoursPerWeek'] as const)
    need(nonnegative(v?.fans?.[key]), `ventilation.fans.${key}`, 'Declare finite nonnegative source fan power/duration.');
  need(nonnegative(v?.fans?.peakHoursPerWeek) && v.fans.peakHoursPerWeek <= 168 && named(v?.fans?.reference), 'ventilation.fans', 'Attribute fan powers and weekly duration in [0,168].');
  const e = v?.exchanger;
  closed(e, 'ventilation.exchanger', ['kind', 'efficiencyStatus', 'efficiency', 'electricalPowerW', 'frostProtection', 'exhaustFrostLimit', 'bypass', 'reference']);
  need(e?.kind === 'SIMPLIFIED', 'ventilation.exchanger.kind', 'Elect the existing simplified exchanger.');
  need(['CERTIFIED', 'JUSTIFIED', 'DECLARED'].includes(e?.efficiencyStatus), 'ventilation.exchanger.efficiencyStatus', 'Elect actual efficiency status.');
  need(fraction(e?.efficiency), 'ventilation.exchanger.efficiency', 'Declare efficiency in [0,1].');
  need(nonnegative(e?.electricalPowerW), 'ventilation.exchanger.electricalPowerW', 'Declare actual exchanger electrical power, including explicit zero.');
  need(e?.frostProtection === 'NONE', 'ventilation.exchanger.frostProtection', 'Active antifreeze remains unsupported.');
  need(temperature(e?.exhaustFrostLimit) && e.exhaustFrostLimit >= EXHAUST_FROST_LIMIT_MIN_C && e.exhaustFrostLimit <= EXHAUST_FROST_LIMIT_MAX_C,
    'ventilation.exchanger.exhaustFrostLimit',
    `Declare the exhaust frost limit in Celsius within Table61's [${EXHAUST_FROST_LIMIT_MIN_C}, ${EXHAUST_FROST_LIMIT_MAX_C}]; Table61 requires it, but it is not consumed when Is_antigel = 0 (REQ-051).`);
  need(named(e?.reference), 'ventilation.exchanger.reference', 'Attribute efficiency, frost and bypass operands.');
  const bp = e?.bypass;
  closed(bp, 'ventilation.exchanger.bypass', bp?.kind === 'NONE' ? ['kind']
    : ['kind', 'heatingOutdoorThreshold', 'heatingIndoorThreshold', 'otherOutdoorThreshold', 'otherIndoorThreshold']);
  need(bp?.kind === 'NONE' || bp?.kind === 'TEMPERATURE_CONTROLLED', 'ventilation.exchanger.bypass.kind', 'Declare absent or temperature-controlled bypass.');
  if (bp?.kind === 'TEMPERATURE_CONTROLLED') for (const key of ['heatingOutdoorThreshold', 'heatingIndoorThreshold', 'otherOutdoorThreshold', 'otherIndoorThreshold'] as const)
    need(temperature(bp[key]), `ventilation.exchanger.bypass.${key}`, 'Declare the complete seasonal bypass thresholds in Celsius.');
  const extras = ['climaticWell', 'hydraulicWell', 'preheating', 'precooling', 'winterHumidification', 'summerHumidification', 'mechanicalOverventilation', 'recirculation'] as const;
  closed(v?.extras, 'ventilation.extras', extras);
  for (const key of extras) need(v?.extras?.[key] === 'NONE', `ventilation.extras.${key}`, 'The existing DF family requires this extra explicitly absent.');
  need(v?.inlets === 'NONE', 'ventilation.inlets', 'The existing paired Th-C fixed-DF runtime requires explicit passive inlets NONE; declared passive inlets remain unsupported.');
  return reasons;
}

export function authorCompactDoubleFlow(v: CompactFixedDoubleFlowVentilation, buildingId: string, groupId: string) {
  const systemId = `${buildingId}-fixed-df`;
  const { reference: _fanReference, ...fans } = v.fans;
  const { reference: _exchangerReference, ...exchanger } = v.exchanger;
  void _fanReference; void _exchangerReference;
  const system: DhDoubleFlowSystem = { kind: 'FIXED_RESIDENTIAL_DOUBLE_FLOW', systemId, groupId, usage: 'INDIVIDUAL_HOUSE',
    supply: mouth(v.supply, 'SUPPLY', groupId, systemId), extract: mouth(v.extract, 'EXTRACT', groupId, systemId),
    ductAmbientReductionFactor: v.ductAmbientReductionFactor, fans, exchanger, extras: v.extras };
  const airInlets = v.inlets; // Explicit caller NONE, required by the existing paired Th-C boundary.
  return { systemId, system, airInlets, assessedVentilationYear: undefined };
}
