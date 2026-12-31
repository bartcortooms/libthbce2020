/**
 * AMB-116 and AMB-117. Where a separate hot water tank stands, the temperature of the air around it, and the pipe between it
 * and the heated rooms. Used by the electric tank and by the heat pump water heater, in Th-C and in Th-D.
 */
import { celsius, celsiusToKelvin, kelvin, kelvinToCelsius, type Celsius, type Kelvin, type Length, type WattHours } from '../../utils/units.js';
import { withPipeOutside } from './hot-water-pipe-outside.js';
import type { DhDomesticHotWaterHourResult, DhStorageSecondaryDistributionDeclaration } from './dh-domestic-hot-water.js';

/** In an unheated space, with the reduction factor b of that space (`b_therm`, Annexe III Table 110, p. 656). */
export interface TankInUnheatedSpace {
  readonly kind: 'OUTSIDE_HEATED_VOLUME';
  readonly bufferThermalCoefficient: number;
  readonly source: string;
}
/** A tank and its heaters stand where their generation stands (p. 1156). Outdoors is outside the heated volume with b = 1. */
export type TankPlace = 'HEATED_VOLUME' | 'OUTDOORS' | TankInUnheatedSpace;

/** `Lhvc_2nd-e` of Table 278 (p. 1068): the pipe outside the heated volume, in metres. The text has no default for it. */
export interface OutsideHotWaterPipe { readonly length: Length }
/** The pipes from a separate tank to the taps. Those outside the heated rooms run through the space of the tank. */
export type TankSecondaryDeclaration = Omit<DhStorageSecondaryDistributionDeclaration, 'outsidePipe'> & {
  readonly outsidePipe: 'NONE' | OutsideHotWaterPipe;
};
/** The hour of those pipes. `pipeLoss` holds both parts, and only the part in the heated rooms warms them. */
export type TankSecondaryHour = DhDomesticHotWaterHourResult & { readonly outsidePipeLoss?: WattHours };

/** AMB-118. Why the air of an unheated space is refused as the source of a water heater. */
export const AIR_OF_UNHEATED_SPACE = 'Air from a garage or another unheated space also makes that space colder, and its factor b then changes ' +
  'every hour (Annexe III Eqs. 109 to 111, p. 124). That is not calculated.';

export interface TankPlaceIssue { readonly field: string; readonly missing: boolean; readonly message: string }

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const otherThan = (value: Record<string, unknown>, keys: readonly string[]) => Object.keys(value).find(key => !keys.includes(key));

function locationIssue(location: unknown): TankPlaceIssue | undefined {
  const issue = (field: string, message: string, value: unknown = 'declared'): TankPlaceIssue => ({ field, missing: value === undefined, message });
  if (location === 'HEATED_VOLUME' || location === 'OUTDOORS') return undefined;
  if (location === 'GARAGE') return issue('location',
    'GARAGE names the garage of a described shape. Without one, declare OUTSIDE_HEATED_VOLUME with the factor b of the space around the tank.');
  if (!isRecord(location) || location.kind !== 'OUTSIDE_HEATED_VOLUME') return issue('location',
    'Declare where the tank stands: HEATED_VOLUME, OUTDOORS, or { kind: OUTSIDE_HEATED_VOLUME, bufferThermalCoefficient, source }.', location);
  const extra = otherThan(location, ['kind', 'bufferThermalCoefficient', 'source']);
  if (extra !== undefined) return issue('location.' + extra, 'Unknown field for the place of a tank.');
  const { bufferThermalCoefficient: b, source } = location;
  if (typeof b !== 'number' || !Number.isFinite(b) || b < 0 || b > 1) return issue('location.bufferThermalCoefficient',
    'Declare the reduction factor b of the unheated space around the tank, from 0 to 1 (Annexe IV §1.5).', b);
  if (typeof source !== 'string' || !source.trim()) return issue('location.source', 'Say where the factor b comes from.', source);
  return undefined;
}

/** What is missing or wrong in the place of a tank and in the pipe that follows from it. */
export function tankPlaceIssue(location: unknown, outsidePipe: unknown): TankPlaceIssue | undefined {
  const issue = locationIssue(location);
  if (issue !== undefined) return issue;
  const pipe = (message: string, field = 'secondary.outsidePipe', missing = false): TankPlaceIssue => ({ field, missing, message });
  if (location === 'HEATED_VOLUME') return outsidePipe === 'NONE' ? undefined
    : pipe('Only NONE is supported for a tank in the heated volume.');
  if (!isRecord(outsidePipe)) return pipe('This tank stands outside the heated volume, so its pipe to the taps begins there and loses heat. ' +
    'Declare { length } in metres up to the heated rooms. The method has no default for it (Annexe III Table 278, p. 1068).', undefined, outsidePipe === undefined);
  const extra = otherThan(outsidePipe, ['length']);
  if (extra !== undefined) return pipe('Unknown field for the pipe outside the heated volume.', 'secondary.outsidePipe.' + extra);
  const { length } = outsidePipe;
  if (typeof length !== 'number' || !Number.isFinite(length) || length < 0) return pipe('Declare the length of the pipe between the tank and the heated rooms, ' +
    'in metres. 0 says that the tank stands against them.', 'secondary.outsidePipe.length', length === undefined);
  return undefined;
}

/** The seasons of one generation, for the rooms that it heats or cools. */
export interface RoomSeasons { readonly heating: boolean; readonly cooling: boolean }
/** ✅ p. 670: the air around a generation in heated rooms, °C: in the heating season, in the cooling season, and in both or neither. */
const AROUND_GENERATION_C = { heating: 20, cooling: 26, other: 23 };
export const airAroundGenerationC = ({ heating, cooling }: RoomSeasons): number =>
  heating === cooling ? AROUND_GENERATION_C.other : heating ? AROUND_GENERATION_C.heating : AROUND_GENERATION_C.cooling;

/** The place of the tank in the form that the storage component takes. */
export const tankPosition = (location: TankPlace) => location === 'HEATED_VOLUME' ? { kind: 'HEATED_VOLUME' as const }
  : { kind: 'OUTSIDE_HEATED_VOLUME' as const, bufferThermalCoefficient: location === 'OUTDOORS' ? 1 : location.bufferThermalCoefficient };

/** Whether the tank of an assembly says the same place. A field that a position does not have is refused elsewhere. */
export function isAtPlace(position: unknown, location: TankPlace): boolean {
  const wanted: { kind: string; bufferThermalCoefficient?: number } = tankPosition(location);
  return isRecord(position) && position.kind === wanted.kind && position.bufferThermalCoefficient === wanted.bufferThermalCoefficient;
}

export const tankAmbientConvention = <T extends string>(location: TankPlace, indoors: T) =>
  location === 'HEATED_VOLUME' ? indoors : 'AMB-116:OUTSIDE_HEATED_VOLUME_MIX' as const;

/** Prepare the surroundings of one tank. The indoor temperature is that of a generation for hot water only (p. 670). */
export function prepareTankPlace<T extends Omit<TankSecondaryDeclaration, 'drawSchedule'>>(location: TankPlace, secondary: T, indoorC: number) {
  const { outsidePipe } = secondary, issue = tankPlaceIssue(location, outsidePipe);
  if (issue !== undefined) throw new Error(`Hot water tank ${issue.field}: ${issue.message}`);
  const position = tankPosition(location), indoor = celsiusToKelvin(celsius(indoorC));
  const mixed = (b: number, outdoorAirC: Celsius | undefined, insideC: number) => {
    if (typeof outdoorAirC !== 'number' || !Number.isFinite(outdoorAirC)) throw new Error('A hot water tank outside the heated volume requires the outdoor temperature of the hour.');
    return b * outdoorAirC + (1 - b) * insideC;
  };
  return Object.freeze({
    heatsRooms: position.kind === 'HEATED_VOLUME', position,
    /**
     * For the state before the first hour. That loss only enters the thermostat test of Eq. 1814, where water at 50 °C is 5 K
     * below its setpoint. A tank outside takes the indoor convention there too.
     */
    startAmbient: indoor,
    /** Annexe III §8.17.3.5.8, p. 670, last case. `seasons` are those of a generation that also heats or cools the rooms. */
    ambient(outdoorAirC: Celsius | undefined, seasons?: RoomSeasons): Kelvin {
      const insideC = seasons === undefined ? indoorC : airAroundGenerationC(seasons);
      return celsiusToKelvin(celsius(position.kind === 'HEATED_VOLUME' ? insideC : mixed(position.bufferThermalCoefficient, outdoorAirC, insideC)));
    },
    /** The part of the pipes that the existing calculation of §9.7 knows. */
    insidePipes: Object.freeze({ ...secondary, outsidePipe: 'NONE' as const }),
    /** Add the loss outside the heated volume (Eqs. 1730, 1731, 1733 and 1734, pp. 1071 and 1073). None of it warms the rooms. */
    withOutsidePipe(hour: DhDomesticHotWaterHourResult, meanAirTemperature: Kelvin, outdoorAirC: Celsius | undefined): TankSecondaryHour {
      if (position.kind === 'HEATED_VOLUME' || outsidePipe === 'NONE') return hour;
      return withPipeOutside(hour, secondary, outsidePipe.length, mixed(position.bufferThermalCoefficient, outdoorAirC, kelvinToCelsius(kelvin(meanAirTemperature))));
    }
  });
}

/** What a report says about each separate tank outside the heated rooms. */
export function outsideTankStatements(components: readonly object[]): { inputPath: string; source: string; description: string }[] {
  return components.flatMap((component, i) => {
    const { system } = component as { system?: { kind?: string; location?: TankPlace; secondary?: { outsidePipe?: unknown }; generator?: { upstreamSource?: string } } };
    const place = system?.location;
    if (place !== 'OUTDOORS' && !(isRecord(place) && place.kind === 'OUTSIDE_HEATED_VOLUME')) return [];
    const inputPath = `installation.components[${i}].system.location`, takesOutdoorAir = system?.kind !== 'SINGLE_HOUSE_ECS_ONLY_DIRECT_JOULE_TANK' && system?.generator?.upstreamSource !== 'EXTRACT_AIR';
    const where = place === 'OUTDOORS' ? 'outdoors, b = 1' : `in an unheated space, b = ${place.bufferThermalCoefficient} (${place.source})`;
    return [
      { inputPath, source: 'AMB-116', description: `The hot water tank stands ${where}. Neither the tank nor its pipe outside the heated rooms warms them. ` +
        'Their heat does not make the space around them warmer either.' },
      ...(takesOutdoorAir && place !== 'OUTDOORS' ? [{ inputPath, source: 'AMB-118', description: 'The water heater takes outdoor air. If it blows its cold air ' +
        'into the space where it stands, that space gets colder. This is not calculated: b stays the same.' },
      { inputPath: `installation.components[${i}].system.generator.ducting`, source: 'AMB-119', description: 'The water heater is calculated without air ducts (NON_DUCTED). ' +
        'If it draws its outdoor air through a duct, the extra electricity of its fan (Annexe III Eqs. 1442 and 1443, p. 926) is not counted.' }] : [])
    ];
  });
}
