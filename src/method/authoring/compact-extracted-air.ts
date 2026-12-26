/** AMB-170 to AMB-175. The extracted ventilation air as the source of a heat pump water heater, as a house declares it. */
import type { ExtractedAirSource } from '../core/ventilation/extracted-air.js';
import type { CompactVentilation } from './compact-residential.js';
import { extractionSystemId, severalOf } from './compact-several-extractions.js';

/** What the water heater needs to know of the extracted air. Flow, leaks and fan come from `ventilation`. */
export interface CompactExtractedAir {
  /** `id` of the extraction system that feeds the water heater. Only with several systems. */
  system?: string;
  /** Thermal resistance of the ducts outside the heated volume, m²·K/W. The method has no default. */
  outsideDuctResistanceM2KPerW: number;
  /** How cold it is around those ducts, `b`: 1 outdoors, 0 as warm as the rooms. */
  ductAmbientReductionFactor: number;
  /** The machine does not cool the air below this temperature, °C (`Tair_lim`). NONE when it has no such limit. */
  lowestOutletC: number | 'NONE';
  source: string;
}

type Need = (condition: boolean, inputPath: string, message: string) => void;
const PATH = 'installation.domesticHotWater.generator.extractedAir';
const FIELDS = ['system', 'outsideDuctResistanceM2KPerW', 'ductAmbientReductionFactor', 'lowestOutletC', 'source'];
const between = (value: unknown, low: number, high: number) => typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high;

/** Ventilation without extracted air, or with a heat exchanger in it. */
const REFUSED: Readonly<Record<string, string>> = {
  FIXED_SUPPLY_FLOW: 'Ventilation that only blows air in has no extracted air for the water heater. The air leaves through outlets and leaks.',
  FIXED_DOUBLE_FLOW: 'A water heater on the extracted air of balanced ventilation is not calculated. Whether it gets the air before or after the heat exchanger changes the result, and the text leaves room for both.'
};

export function validateExtractedAir(generator: { upstreamSource?: unknown; extractedAir?: unknown }, ventilation: CompactVentilation | undefined, need: Need): void {
  if (generator.upstreamSource !== 'EXTRACT_AIR') {
    need(generator.extractedAir === undefined, PATH, 'Only a water heater on extracted air (EXTRACT_AIR) has extractedAir.');
    return;
  }
  const refused = REFUSED[String(ventilation?.kind)];
  need(refused === undefined, 'installation.domesticHotWater.generator.upstreamSource', refused ?? '');
  const air = generator.extractedAir;
  if (air === null || typeof air !== 'object' || Array.isArray(air)) {
    need(false, PATH, 'Declare the ducts of the extracted air and the lowest temperature behind the machine.');
    return;
  }
  const given = air as Partial<Record<keyof CompactExtractedAir, unknown>>;
  for (const key of Object.keys(given)) need(FIELDS.includes(key), `${PATH}.${key}`, 'Unknown field of the extracted air.');
  need(between(given.outsideDuctResistanceM2KPerW, 0, Number.MAX_VALUE), `${PATH}.outsideDuctResistanceM2KPerW`,
    'Give the thermal resistance of the ducts outside the heated volume, in m²·K/W. The method has no default.');
  need(between(given.ductAmbientReductionFactor, 0, 1), `${PATH}.ductAmbientReductionFactor`,
    'Give b of the space around those ducts: 1 outdoors, 0 as warm as the rooms.');
  need(given.lowestOutletC === 'NONE' || between(given.lowestOutletC, -50, 100), `${PATH}.lowestOutletC`,
    'Give the lowest temperature of the air behind the machine in °C, or NONE when the machine has no such limit.');
  need(typeof given.source === 'string' && given.source.trim().length > 0, `${PATH}.source`, 'Say where these values come from.');
  requireSystem(given.system, ventilation, need);
}

function requireSystem(system: unknown, ventilation: CompactVentilation | undefined, need: Need): void {
  const several = severalOf(ventilation), names = several?.systems.map(({ id }) => id) ?? [];
  if (several === undefined) need(system === undefined, `${PATH}.system`, 'The dwelling has one extraction system, so leave this out.');
  else need(typeof system === 'string' && names.includes(system), `${PATH}.system`, `Name the extraction system that feeds the water heater: ${names.join(', ')}.`);
}

/** The same in the form of the calculation. */
export function authorExtractedAir({ system, outsideDuctResistanceM2KPerW, ductAmbientReductionFactor, lowestOutletC }: CompactExtractedAir, buildingId: string): ExtractedAirSource {
  return { outsideDuctResistanceM2KPerW, ductAmbientReductionFactor, lowestOutletC,
    ...(system === undefined ? {} : { systemId: extractionSystemId(buildingId, system) }) };
}

/** What the report says of it: path in the request, source and description. */
export function extractedAirAssumptions(generator: { extractedAir?: CompactExtractedAir }, hotWaterPath: string): ReadonlyArray<readonly [string, string, string]> {
  const air = generator.extractedAir;
  if (air === undefined) return [];
  const path = `${hotWaterPath}.system.generator`;
  return [
    [`${path}.extractedAir`, air.source, 'The water heater takes its heat from the extracted air' + (air.system === undefined ? '' : ` of ${air.system}`) +
      `. Ducts outside the heated rooms: ${air.outsideDuctResistanceM2KPerW} m²·K/W, b = ${air.ductAmbientReductionFactor}. ` +
      (air.lowestOutletC === 'NONE' ? 'The machine has no lowest temperature for that air (AMB-172).' : `It does not cool the air below ${air.lowestOutletC} °C (AMB-172).`)],
    [`${path}.ducting`, 'AMB-174', 'The fan of the ventilation moves the air of the water heater too. Its electricity is counted once, with the ventilation.']
  ];
}
