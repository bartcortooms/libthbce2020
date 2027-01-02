/**
 * What makes the heat of the rooms of offices, hour by hour: electric heaters, air-to-air machines with indoor units, a heat network (office-heat-network.ts), boilers (office-boiler.ts),
 * one machine for heating, cooling and hot water (office-one-machine.ts), machines behind several circuits (office-circuits.ts), or reversible machines with indoor units (office-air-units.ts).
 * @source ✅ Annexe III §8.18 (electric), §8.23.3 (machine, Eqs. 1283 to 1336) and §8.1.3.8 (fans of indoor units, Eqs. 811 to 816, pp. 524 to 527).
 * A shortfall is asked again in the next hour (Eq. 1014). Interpretations: AMB-398 and AMB-411.
 */
import type { IndoorUnitFans, HeatPumpRules } from '../core/generation/air-to-air-cooling.js';
import { calculateAirToAirHeatPumpHour, prepareAirToAirHeatPump, type AirToAirHeatPumpConventionalGenerator } from '../core/generation/air-to-air-heat-pump.js';
import type { DirectJouleGenerator } from '../core/generation/direct-joule.js';
import type { CoilOfRooms } from '../core/thermal-model/air-drying.js';
import type { DhSingleHeatingEmitterInput, EmittersOfPartsInput } from '../core/thermal-model/dh-heating-emission.js';
import { type Celsius, wattHours, type WattHours, watts } from '../utils/units.js';
import { advanceElectricGeneration, electricGenerationStart } from './electric-emitter-hour.js';
import type { ExteriorBaseTemperatureSite } from '../core/climate/site-base-temperature.js';
import type { GeneratorRules } from '../core/generation/shared-heat-generator.js';
import { prepareBoilerForRooms, prepareOfficeBoilers, type OfficeBoilerHeating, type PreparedOfficeBoilers } from './office-boiler.js';
import type { OfficeHeatedFloor, OfficeHeatingEmitter } from './office-dh.js';
import { prepareReversibleAirMachine, type OfficeReversibleAirMachine } from './office-air-units.js';
import { prepareCircuitsForRooms, type OfficeAirWaterCircuits } from './office-circuits.js';
import { prepareOfficeNetworkHeating, type OfficeNetworkHeating } from './office-heat-network.js';
import { nameOf, partOf, type AmongGroups, type AskOfGroup } from './shared-plant-of-offices.js';
import { prepareMachineForRooms, type OfficeAirWaterMachine } from './office-one-machine.js';
import type { ThCCoolingEmitterInput } from '../core/thermal-model/thc-cooling-emission.js';
import { indoorFanElectricity } from './thc-indoor-fans.js';
import type { ThCCoolingProgramming, ThCHeatingProgramming } from './thc-hourly-controls.js';

/** What starts the heating again before people come back (Tableau 92). */
type Restart = { readonly restart: ThCHeatingProgramming['kind'] };
/** The electric heaters of the rooms. How they give their heat stands in `heatingEmitter`. */
export interface OfficeElectricHeating extends Restart {
  readonly kind: 'ELECTRIC';
  /** The name of one electric generation that also heats other groups of the zone. Each group then gives the same power, and keeps its own season (AMB-492). */
  readonly sharedAs?: string;
  /** W, of all heaters together, in all groups that share them. */
  readonly nominalPowerW: number;
}
/** Machines on outdoor air that warm the air of all rooms and never cool. `heatingEmitter` then describes their indoor units, which blow warm air. */
export interface OfficeAirMachineHeating extends Restart {
  readonly kind: 'AIR_TO_AIR';
  /** The machine and the number of the same. The powers are those of one. */
  readonly machine: Pick<AirToAirHeatPumpConventionalGenerator, 'identicalMachines' | 'idleRatio' | 'compressor' | 'limits' | 'performance'>;
  /** Fans of the indoor units, W for all together. Omit when their power is in that of the machine, as in the test of a unit without ducts (§8.26.1). */
  readonly fans?: Pick<IndoorUnitFans, 'control' | 'highSpeedW' | 'middleSpeedW' | 'lowSpeedW' | 'veryLowSpeedW'>;
}
export type OfficeHeating = OfficeElectricHeating | OfficeAirMachineHeating | OfficeNetworkHeating | OfficeBoilerHeating | OfficeAirWaterMachine | OfficeAirWaterCircuits | OfficeReversibleAirMachine;

export interface OfficeHeatingNeed {
  readonly endHour: number;
  readonly askedWh: WattHours;
  /** Heat for the coils in the ventilation unit, and cold, 0 or more. */
  readonly airUnitWh: number;
  readonly airUnitColdWh: number;
  /** The same for each ventilation unit with a coil, in their order, when there are several (AMB-573). Omit when one has them all. */
  readonly airUnits?: readonly CoilsOfUnit[];
  /** People come in after an hour without them. */
  readonly arriving: boolean;
  /** kg/m³ of the air of the rooms at the end of the hour before. */
  readonly airDensity: number;
  /** The water of the rooms in this hour with these cold coils: what each needs to dry its part, Wh. Without a call nothing dries them. */
  readonly dry?: (rooms: readonly CoilOfRooms[]) => readonly number[];
  readonly authorized: boolean;
  /** The heating or the cooling of the group starts again before people come back: one mark for both (Eq. 848, p. 561). */
  readonly restarting: boolean;
  readonly outdoorC: Celsius;
  /** Mean temperature of the air in the hour. */
  readonly indoorC: Celsius;
  /** Cold that the rooms ask for, 0 or more. Only for a machine that cools. */
  readonly cooling?: { readonly askedWh: number; readonly authorized: boolean } | undefined;
  /** The part of this hour in which the machine made hot water. 0 where something else makes it. */
  readonly hotWaterTime: number;
  /** What all groups on common heaters ask in this hour, this one too. */
  readonly all?: AskOfGroup;
}
export interface OfficeHeatingHour {
  readonly suppliedWh: number;
  /** Electricity that makes heat, of the fans of indoor units and of the pumps, and heat bought from a network. */
  readonly consumedWh: number; readonly fansWh: number; readonly pumpsWh: number; readonly networkWh: number;
  /** Gas or wood that boilers burn for the rooms, Wh of final energy. */
  readonly fuelWh?: number;
  /** Heat of the pipes and pumps that the rooms get back in the next hour (§11.1). */
  readonly recovered: { readonly convective: number; readonly radiative: number };
  /** What the season of the group counts: the heat of this hour without what was left over (§4.6.3.1.3). */
  readonly freshHeatWh: number;
  /** Cold, 0 or more, with the electricity for it: 0 where nothing cools. `freshWh` has the losses of the pipes in it. */
  readonly cooling: { readonly suppliedWh: number; readonly consumedWh: number; readonly freshWh: number };
  /** Whether the machines still owe heat or cold of this hour to the next one (Tableau 61, isreport). Only for a plant whose ventilation unit can heat or cool the rooms. */
  readonly owed?: { readonly heat: boolean; readonly cold: boolean };
}
/** What the coils of one ventilation unit ask for in an hour, Wh of heat and of cold. `isWarmed`: it has a coil for heat at all. */
export interface CoilsOfUnit { readonly isWarmed: boolean; readonly warmWh: number; readonly coldWh: number }
/** What goes through the warm pipes in an hour. */
export type WarmWaterNeed = Pick<OfficeHeatingNeed, 'airUnitWh' | 'airUnits' | 'restarting' | 'outdoorC' | 'indoorC'> & { readonly askedWh: number;
  /** What the coil of a ventilation unit takes for the rooms beside `airUnitWh`. Omit for the whole part that they ask of it, where its second calculation is not made. */
  readonly coilForRoomsWh?: number };
/** The electricity of the fans warms the air of the rooms in the next hour (Eq. 813 and Tableau 324). */
export interface PreparedOfficeHeating {
  readonly emitter: DhSingleHeatingEmitterInput | EmittersOfPartsInput;
  /** The parts of what the rooms ask that a ventilation unit gives with the supplied air (AMB-658). `askedWh` of `advance` still has them, and `airUnitWh` what its coils then ask. */
  readonly bySuppliedAir?: { readonly heat: number; readonly cold: number };
  readonly cooling?: { readonly emitter: ThCCoolingEmitterInput; readonly programming: ThCCoolingProgramming };
  /** The name of heaters that serve several groups, and the part of the heat of the rooms that they give here. Omit the part for all of it. */
  readonly sharedAs?: string;
  readonly sharedPart?: number;
  /** The warm pipes alone, as `advance` has them: what is asked of the generations, with the losses, and the heat of pipes and pumps for the next hour. It remembers nothing. Only for heating with water. */
  readonly pipes?: (need: WarmWaterNeed) => Pick<OfficeHeatingHour, 'freshHeatWh' | 'recovered'>;
  /** Its losses warm the rooms in DH too, so that year also has to follow it hour by hour. */
  readonly warmsRoomsItself?: true;
  advance(need: OfficeHeatingNeed): OfficeHeatingHour;
}

export const NO_COLD = { suppliedWh: 0, consumedWh: 0, freshWh: 0 };
export const NO_HEAT = { convective: 0, radiative: 0 };
const withoutWater = { cooling: NO_COLD, pumpsWh: 0, networkWh: 0, recovered: NO_HEAT };
const ids = { generatorId: 'heaters', generationId: 'heating' };
const alone = { servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' } as const;

/** The emitter in the words of the thermal step. Eq. 795 only takes the part that is lost behind a floor, so its two factors need not be known. */
export const emitterOf = (emitter: OfficeHeatingEmitter | OfficeHeatedFloor): DhSingleHeatingEmitterInput => !('kind' in emitter) ? { ...emitter, kind: 'CONVENTIONAL_SINGLE_JOULE', ...alone }
  : { kind: 'SINGLE_HYDRONIC_UNDERFLOOR', floorInertia: 'LOW_INERTIA', ceilingBand: emitter.ceilingBand, temporalControl: emitter.temporalControl, ...alone,
    backLoss: { boundary: 'EXTERIOR_OR_UNHEATED', internalResistanceM2KPerW: emitter.backLossFraction, equivalentFloorUValueWPerM2K: 1 } };

/** One electric generation through the year, for one group or for all that share it (`sharedAs`). `areaShare` is the part of this group in the floor that it heats. */
export function prepareHeaters(generator: DirectJouleGenerator, name: string | undefined, areaShare: number) {
  const sharedAs = nameOf(name, 'officeEquipment.heating');
  let state = electricGenerationStart(generator);
  return { sharedAs,
    advance({ endHour, askedWh, authorized, all }: Pick<OfficeHeatingNeed, 'endHour' | 'askedWh' | 'authorized'> & { readonly all: AskOfGroup | undefined }) {
      if ((sharedAs === undefined) !== (all === undefined)) throw new Error('Heaters with sharedAs need what all of their groups ask in the same hour.');
      // Every group follows the whole generation and takes its part of it (Eqs. 996 and 1484).
      const hour = advanceElectricGeneration(generator, { endHour, freshRequest: all === undefined ? askedWh : wattHours(all.askedWh), authorized: all?.on ?? authorized, previous: state });
      const part = all === undefined ? 1 : partOf(askedWh, all.askedWh, areaShare);
      state = hour.next;
      return { suppliedWh: part * hour.supplied, consumedWh: part * hour.consumed };
    } };
}

function electric(heating: OfficeElectricHeating, emitter: OfficeHeatingEmitter, groupId: string, areaShare: number): PreparedOfficeHeating {
  const { sharedAs, advance } = prepareHeaters({ kind: 'DIRECT_JOULE', ...ids, groupId, service: 'HEATING', nominalPower: watts(heating.nominalPowerW) }, heating.sharedAs, areaShare);
  return { emitter: emitterOf(emitter), ...(sharedAs !== undefined && { sharedAs }), advance: ({ endHour, askedWh, authorized, all }) => ({ ...advance({ endHour, askedWh, authorized, all }), fansWh: 0, freshHeatWh: askedWh, ...withoutWater }) };
}

/** The indoor units in the words of a unit that blows warm air. Its certified variation is at least 0.4 K, where that of an electric heater is 0.2 K. */
export function unitsOf({ convectionCategory, convectiveShare, spatialClass, ceilingBand, temporalControl }: OfficeHeatingEmitter, areaM2: number): DhSingleHeatingEmitterInput {
  if (convectionCategory !== 'AIR_HEATING' || convectiveShare !== undefined) throw new Error("The indoor units of an air-to-air machine blow warm air: their heatingEmitter has convectionCategory 'AIR_HEATING' and no convectiveShare.");
  if (spatialClass !== 'B2' && spatialClass !== 'C') throw new Error("Indoor units that blow air have the spatialClass 'B2' or 'C' (Tableau 82).");
  // At most 100 m² for each unit (p. 531). Their number changes no result.
  const count = Math.ceil(areaM2 / 100), servedAreasM2 = Array.from({ length: count }, () => areaM2 / count);
  return { kind: 'SINGLE_NON_DUCTED_AIR', spatialClass, ceilingBand, temporalControl: typeof temporalControl === 'string' ? { status: 'SOURCE_DEFAULT', shutoff: temporalControl } : temporalControl,
    ...alone, complementaryEmitters: 'NONE', servedAreasM2 };
}

const positive = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0;
function requireFans({ control, highSpeedW, middleSpeedW, lowSpeedW, veryLowSpeedW }: NonNullable<OfficeAirMachineHeating['fans']>) {
  if (control !== 'NEVER_STOPS' && control !== 'STOPS_WITHOUT_NEED') throw new Error("The fans have control 'NEVER_STOPS' or 'STOPS_WITHOUT_NEED'. Fans that people set by hand are not calculated.");
  if (![highSpeedW, middleSpeedW, lowSpeedW].every(positive) || veryLowSpeedW !== undefined && !positive(veryLowSpeedW)) throw new Error('Give the power of the fans at high, middle and low speed in W.');
}

function airMachines({ machine, fans }: OfficeAirMachineHeating, emitter: OfficeHeatingEmitter, groupId: string, areaM2: number, rules?: HeatPumpRules): PreparedOfficeHeating {
  const { identicalMachines, idleRatio, compressor, limits, performance } = machine;
  const prepared = prepareAirToAirHeatPump({ kind: 'AIR_OUTDOOR_RECYCLED_AIR_HEATING', ...ids, groupId, service: 'HEATING', category: 'NON_REVERSIBLE_HEATING', technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR',
    indoorUnits: 'NON_DUCTED', outdoorUnit: 'NON_DUCTED', identicalMachines, idleRatio, compressor, limits, performance }, rules?.frost);
  if (fans) requireFans(fans);
  let left = 0;
  return { emitter: unitsOf(emitter, areaM2),
    advance({ endHour, askedWh, authorized, restarting, outdoorC, indoorC }) {
      const hour = calculateAirToAirHeatPumpHour(prepared, { ...ids, groupId, endHour, requestedEnergyIncludingCarry: wattHours(askedWh + left), outdoorAirC: outdoorC, meanIndoorAirC: indoorC, heatingAuthorized: authorized });
      left = hour.remainingEnergy;
      return { suppliedWh: hour.suppliedEnergy, consumedWh: hour.consumedEnergy,
        fansWh: fans ? indoorFanElectricity(fans, { areaM2, heatingAuthorized: authorized, coolingAuthorized: false, restarting, heat: askedWh, cold: wattHours(0) }) : 0, freshHeatWh: askedWh, ...withoutWater };
    } };
}

/** Boilers that serve the rooms and the taps of a group, for `prepareOfficeHeating` and `prepareOfficeHotWater`. Undefined for other heating. */
export const boilersOf = (heating: OfficeHeating | undefined, groupId: string, rules: GeneratorRules): PreparedOfficeBoilers | undefined => heating?.kind === 'BOILER' ? prepareOfficeBoilers(heating, groupId, rules) : undefined;

/** The heating of a group. `rules` are ours for machines on outdoor air (AMB-318 and AMB-720), and `boilers` are those of `boilersOf`. */
export function prepareOfficeHeating(heating: OfficeHeating, emitter: OfficeHeatingEmitter | OfficeHeatedFloor | undefined, { id, area }: { readonly id: string; readonly area: number }, site: ExteriorBaseTemperatureSite, among?: AmongGroups, rules?: HeatPumpRules, boilers?: PreparedOfficeBoilers): PreparedOfficeHeating {
  if (heating.kind === 'AIR_TO_WATER_CIRCUITS') return prepareCircuitsForRooms(heating, { id, area }, site, rules);
  if (heating.kind === 'REVERSIBLE_AIR_TO_AIR') return prepareReversibleAirMachine(heating, { id, area }, among, rules);
  if (emitter === undefined) throw new Error('officeEquipment.heatingEmitter: say how the heating gives its heat to the rooms.');
  if (heating.kind === 'AIR_TO_WATER') return prepareMachineForRooms(heating, emitter, id, site, rules);
  if (heating.kind === 'BOILER') return prepareBoilerForRooms(heating, emitter, id, site, boilers);
  if (heating.kind !== 'HEAT_NETWORK' && 'kind' in emitter) throw new Error("A heated floor needs warm water: its heating has the kind 'AIR_TO_WATER'.");
  return heating.kind === 'HEAT_NETWORK' ? prepareOfficeNetworkHeating(heating, emitter, id, site) : heating.kind === 'ELECTRIC' ? electric(heating, emitter as OfficeHeatingEmitter, id, among === undefined ? 1 : area / among.onHeatersM2) : airMachines(heating, emitter as OfficeHeatingEmitter, id, area, rules);
}
