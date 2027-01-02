/**
 * Offices with fan coils, heated floors and electric heaters side by side. Machines on outdoor air warm and cool the water of all circuits, and that of the coils
 * in the ventilation unit. The electric heaters have their own power.
 * @source ✅ Annexe III §8.1.3 (Eqs. 795 to 799 and 810, equivalent emitter; Eqs. 811 to 823, fans and coils), §8.7 to §8.10 (circuits and common pipes),
 * §8.11 and §8.12 (pipes to the unit, pp. 609 to 622) and §8.23 (machine). Interpretations: AMB-415, AMB-419 and AMB-422 to AMB-425.
 */
import type { ExteriorBaseTemperatureSite } from '../core/climate/site-base-temperature.js';
import type { HeatPumpRules } from '../core/generation/air-to-air-cooling.js';
import { prepareAirWaterHeatPump, type AirWaterHeatPumpConventionalProduct, type AirWaterHeatPumpSparseMeasuredProduct } from '../core/generation/air-water-heat-pump.js';
import type { DirectJouleGenerator } from '../core/generation/direct-joule.js';
import { calculateSharedHpJouleHeatingBackupHour, prepareSharedHpJouleHeatingBackup } from '../core/generation/shared-hp-joule-heating-backup.js';
import { selectHydraulicHeatingTemperature } from '../core/generation/hydraulic-heating-temperature.js';
import { coolingWaterTemperature, prepareReversibleWaterMachine, reversibleWaterHour, type WaterCoolingMode } from '../core/generation/reversible-water-machine.js';
import { calculateAllocatedAirWaterHeating } from '../core/generation/shared-air-water-heat-pump.js';
import { modulatedCoil, type CoilOfRooms } from '../core/thermal-model/air-drying.js';
import { commonCoolingPipesHour, coolingCircuitHour, coolingCircuitLosses, designCoolingWaterC, type CoolingCircuit } from '../core/thermal-model/cooling-pipes.js';
import { resolveEmittersOfParts, type DhEmitterCeilingBand, type DhHeatingTemporalControl, type EmittersOfPartsInput } from '../core/thermal-model/dh-heating-emission.js';
import { RECOVERED_OF_SHARED_PIPES, type SharedHeatingPipes } from '../core/thermal-model/shared-heating-pipes.js';
import { resolveThCCoolingEmitter, type ThCCoolingTemporalControl, type ThCSingleAirCoolingEmitterInput } from '../core/thermal-model/thc-cooling-emission.js';
import { calculateHydronicRadiatorHydraulicHour, deriveUnderfloorIntergroupMaximum } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import { hotWaterLitres } from '../core/thermal-model/dh-joule-storage.js';
import { highestDepartureOf, type HeatingBufferTank } from '../core/thermal-model/heating-buffer-tank.js';
import { AT_REST, hourTogether, NO_CARRY, pipesOfTwoZonesHour, waterTogether, type WaterAtTank } from '../core/thermal-model/zones-on-one-plant.js';
import { isStillMissing } from '../core/ventilation/unit-by-need.js';
import { celsius, celsiusToKelvin, wattHours, watts, wattsPerKelvin, type Celsius, type WattHours } from '../utils/units.js';
import { advanceElectricGeneration, electricGenerationStart } from './electric-emitter-hour.js';
import type { OfficeHeatedFloor, OfficeHeatingEmitter } from './office-dh.js';
import { NO_PIPES, waterCircuitOf, waterControlOf, type OfficePipes, type OfficeWaterCircuit, type SharedWithUses } from './office-heat-network.js';
import { emitterOf, NO_COLD, type OfficeHeatingHour, type OfficeHeatingNeed, type PreparedOfficeHeating, type WarmWaterNeed } from './office-heating.js';
import type { OfficeGasBoiler } from './office-boiler.js';
import { BOILER_FOR_ONE_USE, type HotWaterOfMachine, type OfficeMachineTank } from './office-one-machine.js';
import { thcEffectiveSeasonType } from './residential-thc-hour.js';
import { fanSpeedByHand, indoorFanSpeed, type IndoorFanSpeed } from './thc-indoor-fans.js';
import type { ThCCoolingProgramming, ThCHeatingProgramming } from './thc-hourly-controls.js';

type HeatingMode = AirWaterHeatPumpConventionalProduct | AirWaterHeatPumpSparseMeasuredProduct;
/** Warm water to emitters or to a coil, with the pipes that belong to this circuit alone. */
export type OfficeWarmCircuit = OfficeWaterCircuit & { /** Omit for none. */ readonly pipes?: OfficePipes };
/** Pipes that several circuits share, between them and the machines. */
export type OfficeCommonPipes = Omit<SharedHeatingPipes, 'kind' | 'homes' | 'bufferThermalCoefficient'> & { readonly id: string };

/** The fans of the units of one emitter: W and m³/h of room air of all of them together. */
export interface OfficeCoilFans {
  /** `BY_HAND`: people choose the speed when they arrive, and leave it (Eq. 812). */
  readonly control: 'BY_HAND' | 'NEVER_STOPS' | 'STOPS_WITHOUT_NEED';
  readonly highSpeedW: number; readonly middleSpeedW: number; readonly lowSpeedW: number; readonly veryLowSpeedW?: number;
  readonly highSpeedM3PerHour: number; readonly middleSpeedM3PerHour: number; readonly lowSpeedM3PerHour: number;
}
/** Fan coils that warm or cool the air of their rooms, or both. */
export interface OfficeFanCoil {
  readonly kind: 'FAN_COIL';
  readonly ceilingBand: DhEmitterCeilingBand;
  readonly fans: OfficeCoilFans;
  readonly heating?: { /** Part of the floor area. */ readonly servedAreaRatio: number; readonly spatialClass: 'B2' | 'C'; readonly temporalControl: DhHeatingTemporalControl; readonly circuit: OfficeWarmCircuit; /** The id of the warm common pipes, if any. */ readonly commonPipes?: string };
  readonly cooling?: { readonly servedAreaRatio: number; readonly temporalControl: ThCCoolingTemporalControl; readonly circuit: CoolingCircuit; /** The id of the cold common pipes, if any. */ readonly commonPipes?: string };
}
/** A floor that only heats. */
export interface OfficeFloorOfPart extends OfficeHeatedFloor { readonly servedAreaRatio: number; readonly circuit: OfficeWarmCircuit; readonly commonPipes?: string }
/** Radiators, described as behind a boiler: the radiators themselves as in `heatingEmitter`, and their circuit. */
export interface OfficeRadiatorsOfPart extends OfficeHeatingEmitter { readonly kind: 'RADIATORS'; readonly servedAreaRatio: number; readonly circuit: OfficeWarmCircuit; /** The id of the warm common pipes, if any. */ readonly commonPipes?: string }
export interface OfficeElectricOfPart extends OfficeHeatingEmitter { readonly kind: 'ELECTRIC'; readonly servedAreaRatio: number; /** W, of all its heaters. */ readonly nominalPowerW: number }
/** Rooms that a ventilation unit heats or cools with the supplied air. Its coils (`recirculation.coils`) get their water from the circuits of `airUnit`, and its fans blow the air in (AMB-658). */
export interface OfficeSuppliedAir {
  readonly kind: 'SUPPLIED_AIR';
  readonly ceilingBand: DhEmitterCeilingBand;
  readonly heating?: Pick<NonNullable<OfficeFanCoil['heating']>, 'servedAreaRatio' | 'spatialClass' | 'temporalControl'>;
  readonly cooling?: Pick<NonNullable<OfficeFanCoil['cooling']>, 'servedAreaRatio' | 'temporalControl'>;
}
export type OfficeRoomEmitter = OfficeFanCoil | OfficeFloorOfPart | OfficeRadiatorsOfPart | OfficeElectricOfPart | OfficeSuppliedAir;

/** The machines keep this water warm all year. It gives the circuits what they need, at most its content in an hour. */
export interface OfficeBufferTank {
  readonly volumeL: number;
  readonly loss: { readonly status: 'CERTIFIED' | 'JUSTIFIED'; readonly wattsPerKelvin: number } | { readonly status: 'DEFAULT' };
  /** °C, at least the highest departure of all circuits. There is no default, because most of the effect depends on it. */
  readonly setpointC: number;
  readonly maximumTemperatureC: number;
  readonly controller: OfficeMachineTank['controller'];
}
/** The same in the words of homes. It stands where the machines stand. */
export const bufferTankOf = ({ volumeL, loss, setpointC, maximumTemperatureC, controller: { sensorZone, programming, hysteresis } }: OfficeBufferTank, { location, bufferFactor = 1 }: Pick<OfficeAirWaterCircuits, 'location' | 'bufferFactor'>) => ({
  kind: 'HEATING_BUFFER_TANK_ON_PIPES', volume: hotWaterLitres(volumeL), setpointC: celsius(setpointC), maximumTemperature: celsiusToKelvin(celsius(maximumTemperatureC)), controller: { baseSensorZone: sensorZone, programming, hysteresis },
  position: location === 'HEATED_VOLUME' ? { kind: 'HEATED_VOLUME' } : { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: bufferFactor }, source: 'officeEquipment.heating.bufferTank',
  ...(loss.status === 'DEFAULT' ? { standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK' } : { standingLossStatus: loss.status, standingLossCoefficient: wattsPerKelvin(loss.wattsPerKelvin) }) }) as HeatingBufferTank;
/** Machines for the water of one or several circuits. With `machine.hotWater` they also warm a tank for the taps, and `hotWater` describes it. `heatingEmitter` is not used beside it.
 * With `sharedAs` the same machines also serve other uses of the building (AMB-677). They can cool too, and all emitters are possible (AMB-683). */
export interface OfficeAirWaterCircuits extends SharedWithUses {
  readonly kind: 'AIR_TO_WATER_CIRCUITS';
  /** What starts the heating again before people come back (Tableau 92). */
  readonly restart: ThCHeatingProgramming['kind'];
  /** One machine, and the number of the same. */
  readonly machine: Pick<HeatingMode, 'identicalMachines' | 'idleRatio' | 'compressor' | 'limits' | 'performance'> & { /** Omit when something else makes the hot water. */ readonly hotWater?: HotWaterOfMachine };
  /** Heaters in the same generation that give what the machines cannot, and rest for the rooms while the heating restarts (AMB-081). Omit for none. Electric ones serve the circuits (AMB-680), or all uses on the machines with `sharedAs` (AMB-690).
   * Gas boilers are calculated with `sharedAs` alone, and also warm the tank: `boiler` in `hotWater` then says where (AMB-691). */
  readonly backup?: { /** W, of all electric heaters. */ readonly nominalPowerW: number } | { /** One of the equal boilers of the whole plant. */ readonly boiler: OfficeGasBoiler };
  /** A tank with the water of the circuits between the machines and all networks of the uses on them, beside the tank for the taps. Only with `sharedAs`, and without `backup` and `cooling` (AMB-692). It stands where the machines stand. Omit for none. */
  readonly bufferTank?: OfficeBufferTank;
  /** How the same machines cool. The offices are then cooled (`isCooled`). */
  readonly cooling?: { readonly machine: WaterCoolingMode; /** Tableau 93. */ readonly restart: ThCCoolingProgramming['kind'] };
  /** Where the machines stand with their tank. Omit for outside the heated rooms. */
  readonly location?: 'HEATED_VOLUME' | 'UNHEATED';
  /** b of the space around all pipes outside the heated rooms, and around the machines if they stand there. Omit for outdoors, 1. */
  readonly bufferFactor?: number;
  /** °C of the warm water all year. Omit when it follows what the circuits need (Eq. 1010). */
  readonly constantWaterC?: number;
  readonly emitters: readonly OfficeRoomEmitter[];
  readonly commonPipes?: { readonly warm?: readonly OfficeCommonPipes[]; readonly cold?: readonly OfficeCommonPipes[] };
  /** The circuits of the coils in the ventilation unit: `warm` for its preheating, its protection from frost and the heat of the rooms, `cold` for its precooling and the cold of the rooms. */
  readonly airUnit?: CircuitsOfUnit;
  /** The same for each further unit with a coil, in the order of the units. Every unit has pipes of its own (p. 568, AMB-573). Omit for none. */
  readonly otherAirUnits?: readonly CircuitsOfUnit[];
}

export interface CircuitsOfUnit { readonly warm?: OfficeWarmCircuit; readonly cold?: CoolingCircuit }

/** The hour of the rooms, before it is known how long the machines make hot water. */
export type NeedOfRooms = Omit<OfficeHeatingNeed, 'hotWaterTime' | 'all'>;
const generatorId = 'machine', generationId = 'heating';
/** Table 105 and the note on p. 622: the air around the pipes to the unit. */
const AROUND_WARM_C = celsius(20), AROUND_COLD_C = celsius(26);
/** Eq. 2358 and Table 324: the part of the heat of a pump that the rooms get back as recovered. */
const OF_PUMP_HEAT = 0.6;

const isFanCoil = (emitter: OfficeRoomEmitter): emitter is OfficeFanCoil => emitter.kind === 'FAN_COIL';
type WarmFanCoil = OfficeFanCoil & Required<Pick<OfficeFanCoil, 'heating'>>;
type ColdFanCoil = OfficeFanCoil & Required<Pick<OfficeFanCoil, 'cooling'>>;
type WarmSuppliedAir = OfficeSuppliedAir & Required<Pick<OfficeSuppliedAir, 'heating'>>;
type ColdSuppliedAir = OfficeSuppliedAir & Required<Pick<OfficeSuppliedAir, 'cooling'>>;
type WarmEmitter = WarmFanCoil | WarmSuppliedAir | OfficeFloorOfPart | OfficeRadiatorsOfPart | OfficeElectricOfPart;
const isBlown = (emitter: OfficeRoomEmitter): emitter is OfficeFanCoil | OfficeSuppliedAir => emitter.kind === 'FAN_COIL' || emitter.kind === 'SUPPLIED_AIR';
const warms = (emitter: OfficeRoomEmitter): emitter is WarmEmitter => !isBlown(emitter) || emitter.heating !== undefined;
const cools = (emitter: OfficeRoomEmitter): emitter is ColdFanCoil | ColdSuppliedAir => isBlown(emitter) && emitter.cooling !== undefined;

/** The electric heaters behind the machines, in the words of those of homes. */
export const backupOf = ({ nominalPowerW }: { readonly nominalPowerW: number }, groupId: string, heatPump: { readonly generatorId: string; readonly generationId: string } = { generatorId, generationId }) => prepareSharedHpJouleHeatingBackup({ kind: 'DIRECT_JOULE_HEATING_BACKUP', generatorId: 'backup', generationId: heatPump.generationId, groupId, service: 'HEATING', nominalPowerW,
  identicalGenerators: 1, generationManagement: 'CASCADE', heatingPriority: { heatPump: 1, backup: 2 }, source: 'officeEquipment.heating.backup', basis: 'ACTUAL_DECLARATION' }, { ...heatPump, groupId });
/** The machines as they heat the rooms. */
const roomsOf = ({ hotWater: _hotWater, ...machine }: OfficeAirWaterCircuits['machine']) => machine;
/** What does not depend on the class or the number of units (p. 531). */
export const PLAIN_AIR_UNIT = { servedAreaRatio: 1, servedEnergyRatio: 1, localFans: 'NONE', backLoss: 'NONE', complementaryEmitters: 'NONE', servedAreasM2: [1] } as const;
function partOf(emitter: WarmEmitter): EmittersOfPartsInput['emitters'][number] {
  if (emitter.kind === 'FAN_COIL' || emitter.kind === 'SUPPLIED_AIR') {
    const { servedAreaRatio, spatialClass, temporalControl } = emitter.heating;
    return { servedAreaRatio, emitter: { kind: 'SINGLE_NON_DUCTED_AIR', spatialClass, ceilingBand: emitter.ceilingBand, temporalControl, presenceDetection: 'NONE', ...PLAIN_AIR_UNIT } };
  }
  if (emitter.kind === 'HEATED_FLOOR') return { servedAreaRatio: emitter.servedAreaRatio, emitter: emitterOf(emitter) };
  if (emitter.kind === 'RADIATORS') {
    const { kind: _kind, servedAreaRatio, circuit: _circuit, commonPipes: _pipes, ...radiators } = emitter;
    return { servedAreaRatio, emitter: emitterOf(radiators) };
  }
  const { kind: _kind, servedAreaRatio, nominalPowerW: _power, ...electric } = emitter;
  return { servedAreaRatio, emitter: emitterOf(electric) };
}

/** The equivalent emitter of the heating (Eqs. 796 to 799), also for DH. */
export function emittersOfCircuits({ emitters }: Pick<OfficeAirWaterCircuits, 'emitters'>): EmittersOfPartsInput {
  return { kind: 'EMITTERS_OF_PARTS', emitters: emitters.filter(warms).map(partOf) };
}

const refuse = (field: string, message: string): never => { throw new Error(`officeEquipment.heating.${field}: ${message}`); };
/** Fan coils that cool alike are one emitter, whatever their parts. Others are refused. */
export function coldEmitterOf(units: readonly { readonly ceilingBand: DhEmitterCeilingBand; readonly cooling: { readonly temporalControl: ThCCoolingTemporalControl } }[]): ThCSingleAirCoolingEmitterInput {
  const all = units.map(({ ceilingBand, cooling }) => ({ kind: 'SINGLE_NON_DUCTED_AIR_COOLING', spatialClass: 'B', ceilingBand, temporalControl: cooling.temporalControl, ...PLAIN_AIR_UNIT } as const));
  const [first] = all, like = JSON.stringify(first);
  if (!first) return refuse('emitters', 'cooling needs at least one fan coil or supplied air that cools.');
  if (all.some(one => JSON.stringify(one) !== like)) refuse('emitters', 'fan coils and supplied air that cool with another control or under another ceiling are not calculated together.');
  resolveThCCoolingEmitter(first);
  return first;
}

function requireFans({ control, veryLowSpeedW, ...speeds }: OfficeCoilFans) {
  if (!['BY_HAND', 'NEVER_STOPS', 'STOPS_WITHOUT_NEED'].includes(control)) refuse('emitters.fans', "the control is 'BY_HAND', 'NEVER_STOPS' or 'STOPS_WITHOUT_NEED' (Eq. 812).");
  const { highSpeedW, middleSpeedW, lowSpeedW, highSpeedM3PerHour, middleSpeedM3PerHour, lowSpeedM3PerHour } = speeds;
  if (![highSpeedW, middleSpeedW, lowSpeedW, highSpeedM3PerHour, middleSpeedM3PerHour, lowSpeedM3PerHour, veryLowSpeedW ?? 0].every(value => Number.isFinite(value) && value >= 0)) refuse('emitters.fans', 'give W and m³/h at high, middle and low speed.');
}
function requireSuppliedAir(emitters: readonly OfficeRoomEmitter[], { warm, cold }: NonNullable<OfficeAirWaterCircuits['airUnit']>) {
  emitters.forEach(emitter => {
    if (emitter.kind !== 'SUPPLIED_AIR') return;
    if (!emitter.heating && !emitter.cooling) refuse('emitters', 'supplied air heats, cools or does both.');
    if ((emitter.heating && !warm) || (emitter.cooling && !cold)) refuse('airUnit', 'supplied air that heats or cools the rooms needs the water of its coil: give warm or cold.');
    if (emitter.cooling && !(emitter.cooling.servedAreaRatio > 0)) refuse('emitters.cooling', 'supplied air cools a part of the floor area above 0.');
  });
}
function requireBehind({ backup, cooling, bufferTank, sharedAs }: OfficeAirWaterCircuits) {
  if (backup !== undefined && cooling !== undefined && sharedAs === undefined) refuse('backup', 'a second heater behind machines that also cool is calculated only for several uses (sharedAs).');
  if (bufferTank !== undefined && (sharedAs === undefined || backup !== undefined || cooling !== undefined)) refuse('bufferTank', 'a buffer tank for heating is calculated behind machines that several uses share (sharedAs), which do not cool and are the only heater of the rooms.');
}
function requireCircuits({ emitters, location = 'UNHEATED', bufferFactor = 1, commonPipes = {}, cooling, airUnit = {} }: OfficeAirWaterCircuits) {
  if (!emitters.length) refuse('emitters', 'describe at least one emitter.');
  if (location !== 'HEATED_VOLUME' && location !== 'UNHEATED') refuse('location', "the machines stand in the 'HEATED_VOLUME' or they are 'UNHEATED'.");
  if (!(bufferFactor >= 0 && bufferFactor <= 1)) refuse('bufferFactor', 'give b of the space around the machines, from 0 to 1.');
  if (cooling === undefined && emitters.some(cools)) refuse('cooling', 'fan coils and supplied air that cool need the cooling of the machines.');
  if (!emitters.some(emitter => warms(emitter) && emitter.kind !== 'ELECTRIC')) refuse('emitters', 'one emitter at least heats with the water of the machines.');
  emitters.filter(isFanCoil).forEach(({ fans, heating, cooling: cold }) => {
    requireFans(fans);
    if (!heating && !cold) refuse('emitters', 'a fan coil heats, cools or does both.');
    if (cold && !(cold.servedAreaRatio > 0)) refuse('emitters.cooling', 'each fan coil cools a part of the floor area above 0.');
  });
  requireSuppliedAir(emitters, airUnit);
  const linked = (side: 'warm' | 'cold') => emitters.map(emitter => emitter.kind === 'SUPPLIED_AIR' ? undefined : side === 'cold' ? cools(emitter) ? emitter.cooling.commonPipes : undefined : emitter.kind === 'FAN_COIL' ? emitter.heating?.commonPipes : emitter.kind === 'HEATED_FLOOR' || emitter.kind === 'RADIATORS' ? emitter.commonPipes : undefined);
  for (const side of ['warm', 'cold'] as const) {
    const ids = (commonPipes[side] ?? []).map(({ id }) => id);
    if (new Set(ids).size !== ids.length || linked(side).some(id => id !== undefined && !ids.includes(id))) refuse(`commonPipes.${side}`, 'each id stands once, and emitters name only these ids.');
  }
}

/** Items by the common pipes they hang on. Those without any are alone. */
function networksOf<T extends { readonly commonPipes: string | undefined }>(items: readonly T[], all: readonly OfficeCommonPipes[]) {
  return [...all.map(pipes => ({ pipes, items: items.filter(item => item.commonPipes === pipes.id) })), ...items.filter(item => item.commonPipes === undefined).map(item => ({ pipes: undefined, items: [item] }))]
    .filter(network => network.items.length > 0);
}

interface Around { readonly indoorC: Celsius; readonly outdoorC: Celsius; readonly restarting: boolean }
interface OnMachines { /** Of warm water, as it comes from and goes back to what heats it. */ readonly water?: WaterAtTank; /** With all losses. */ readonly askedWh: number; readonly waterC: number; readonly pumpsWh: number; /** Of pipes and pumps in the next hour, below 0 from cold pipes. */ readonly recoveredWh: number }
const NOBODY_BESIDE = { zone: { homes: 1, homesTogether: 1, areaShare: 1 }, other: AT_REST, carry: NO_CARRY };

/** The warm circuits behind their common pipes, and the one of the ventilation unit. `parts` are those of the emitters in the heat that the rooms ask for. */
function prepareWarmSide({ emitters, commonPipes = {}, airUnit = {}, otherAirUnits = [], bufferFactor = 1 }: OfficeAirWaterCircuits, parts: readonly number[], groupId: string, site: ExteriorBaseTemperatureSite) {
  const circuitOf = ({ pipes = NO_PIPES, ...water }: OfficeWarmCircuit, name: string) => waterCircuitOf(water, groupId, name, pipes, undefined, site);
  const onWater = emitters.filter(warms).flatMap((emitter, i) => {
    if (emitter.kind === 'ELECTRIC' || emitter.kind === 'SUPPLIED_AIR') return [];
    const { circuit, commonPipes: link } = emitter.kind === 'FAN_COIL' ? emitter.heating : emitter;
    return [{ part: parts[i]!, commonPipes: link, circuit: circuitOf(circuit, 'emitter-' + (i + 1)) }];
  });
  const networks = networksOf(onWater, commonPipes.warm ?? []), units = [airUnit, ...otherAirUnits].map(({ warm }, i) => warm && circuitOf(warm, i ? `air-unit-${i + 1}` : 'air-unit')), ofUnits = units.filter(circuit => circuit !== undefined);
  type Circuit = ReturnType<typeof circuitOf>;
  const hourOf = (circuit: Circuit, askedWh: number, meanIndoorAirC: Celsius, { outdoorC, restarting }: Around) =>
    calculateHydronicRadiatorHydraulicHour(circuit, { groupId, emitterWaterRequest: wattHours(askedWh), meanIndoorAirC, outdoorAirC: outdoorC, unheatedBufferFactor: bufferFactor, relaunch: restarting });
  for (const { circuit } of [...onWater, ...ofUnits.map(circuit => ({ circuit }))]) hourOf(circuit, 1, AROUND_WARM_C, { indoorC: AROUND_WARM_C, outdoorC: celsius(0), restarting: false }); // Refuses a circuit that the year could not calculate.

  const waterIn = ({ effectiveFlowM3PerHour: flowM3PerHour, departureC, returnC }: ReturnType<typeof hourOf>): WaterAtTank => ({ flowM3PerHour, departureC, returnC });
  const networkHour = ({ pipes, items }: typeof networks[number], askedWh: number, around: Around): OnMachines => {
    const hours = items.map(({ circuit, part }) => ({ circuit, hour: hourOf(circuit, part * askedWh, around.indoorC, around) }));
    const sum = (of: (hour: ReturnType<typeof hourOf>) => number) => hours.reduce((total, { hour }) => total + of(hour), 0), ofCircuits = sum(hour => hour.generationFreshRequest);
    const recoveredWh = sum(({ recoveredForNextHour: { convective, radiative } }) => convective + radiative), pumpsWh = sum(hour => hour.distributionElectricity);
    if (pipes === undefined) return { askedWh: ofCircuits, waterC: hours[0]!.hour.generationNetworkMeanC, pumpsWh, recoveredWh, water: waterIn(hours[0]!.hour) };
    const { circuit } = hourTogether(hours.map(({ circuit: declared, hour }) => ({ ...AT_REST, circuit: { askedWh: hour.generationFreshRequest, lossModulation: hour.lossModulation, flowM3PerHour: hour.effectiveFlowM3PerHour,
      nominalFlowM3PerHour: declared.nominalFlowM3PerHour, residualFlowM3PerHour: (declared as { residualFlowM3PerHour?: number }).residualFlowM3PerHour ?? 0, departureC: hour.departureC, returnC: hour.returnC } })));
    const common = pipesOfTwoZonesHour({ kind: 'SHARED_PIPES', homes: 1, bufferThermalCoefficient: bufferFactor, ...pipes }, circuit, NOBODY_BESIDE, around.outdoorC);
    return { water: circuit, askedWh: ofCircuits + common.insideLossWh + common.outsideLossWh, waterC: common.meanWaterC, pumpsWh: pumpsWh + common.pumpWh, recoveredWh: recoveredWh + RECOVERED_OF_SHARED_PIPES * common.warmingWh };
  };
  const unitHour = (circuit: Circuit, askedWh: number, around: Around): OnMachines => {
    const hour = hourOf(circuit, askedWh, AROUND_WARM_C, around), { generationFreshRequest, generationNetworkMeanC, distributionElectricity, heatedPipeLoss, recoveredPumpHeat } = hour;
    // AMB-425: these pipes are common ones, so the rooms get 60 % of what they lose inside.
    return { water: waterIn(hour), askedWh: generationFreshRequest, waterC: generationNetworkMeanC, pumpsWh: distributionElectricity, recoveredWh: RECOVERED_OF_SHARED_PIPES * heatedPipeLoss + recoveredPumpHeat };
  };
  return {
    /** The highest temperature at which water leaves for a circuit in its design. */
    highestDepartureC: Math.max(...[...onWater.map(({ circuit }) => circuit), ...ofUnits].map(highestDepartureOf)),
    /** The highest design temperature: for emitters the mean of the water (Eq. 900), and for a unit its departure (Eq. 953). */
    highestC: celsius(Math.max(...onWater.map(({ circuit }) => deriveUnderfloorIntergroupMaximum(circuit)), ...ofUnits.map(circuit => deriveUnderfloorIntergroupMaximum(circuit) + circuit.nominalEmitterDropK / 2))),
    hour: (roomsWh: number, unitsWh: readonly number[], around: Around): readonly OnMachines[] => [...networks.map(network => networkHour(network, roomsWh, around)), ...units.flatMap((circuit, i) => circuit ? [unitHour(circuit, unitsWh[i]!, around)] : [])]
  };
}

/** The cold circuits in the same way. Demands and losses of cold are negative in the pipes, and `askedWh` is 0 or more. */
function prepareColdSide({ emitters, commonPipes = {}, airUnit = {}, otherAirUnits = [], bufferFactor = 1 }: OfficeAirWaterCircuits) {
  const onWater = emitters.filter(cools).flatMap((emitter, i) => emitter.kind === 'FAN_COIL' ? [{ i, circuit: emitter.cooling.circuit, commonPipes: emitter.cooling.commonPipes }] : []), networks = networksOf(onWater, commonPipes.cold ?? []), units = [airUnit, ...otherAirUnits].map(({ cold }) => cold);
  const hourOf = (circuit: CoolingCircuit, askedWh: number, roomAirC: Celsius, outdoorAirC: Celsius) => {
    const demandWh = 0 - askedWh, hour = coolingCircuitHour(circuit, demandWh, roomAirC);
    return { hour, losses: coolingCircuitLosses(circuit, hour, demandWh, { roomAirC, outdoorAirC, bufferFactor }) };
  };
  const networkHour = ({ pipes, items }: typeof networks[number], asked: readonly number[], { indoorC, outdoorC }: Around): OnMachines & { readonly on: boolean } => {
    const hours = items.map(({ circuit, i }) => ({ circuit, ...hourOf(circuit, asked[i]!, indoorC, outdoorC) }));
    const common = commonCoolingPipesHour(pipes && { ...pipes, bufferFactor }, hours.map(({ circuit, hour, losses }) => ({ ...hour, count: 1, askedWh: losses.askedWh, nominalFlowM3PerHour: circuit.nominalFlowM3PerHour, residualFlowM3PerHour: circuit.residualFlowM3PerHour })), outdoorC);
    return { on: common.on, askedWh: 0 - common.askedWh, waterC: common.waterC, pumpsWh: hours.reduce<number>((sum, { losses }) => sum + losses.pumpWh, common.pumpWh),
      recoveredWh: hours.reduce((sum, { losses }) => sum + losses.heatedLossWh + OF_PUMP_HEAT * losses.pumpHeatWh, RECOVERED_OF_SHARED_PIPES * common.heatedLossWh) };
  };
  const unitHour = (circuit: CoolingCircuit, askedWh: number, { outdoorC }: Around) => {
    const { hour, losses } = hourOf(circuit, askedWh, AROUND_COLD_C, outdoorC);
    return { on: hour.on, askedWh: 0 - losses.askedWh, waterC: (hour.departureC + hour.returnC) / 2, pumpsWh: losses.pumpWh, recoveredWh: RECOVERED_OF_SHARED_PIPES * losses.heatedLossWh + OF_PUMP_HEAT * losses.pumpHeatWh };
  };
  return {
    /** Eq. 818: the coldest that the coil of each emitter gets, the mean of its water at the design point. */
    coilsC: new Map(onWater.map(({ i, circuit }) => [i, designCoolingWaterC([circuit])])),
    /** The lowest design temperature, in the same way (Eqs. 910 and 956). */
    designC: Math.min(...onWater.map(({ circuit }) => designCoolingWaterC([circuit])), ...units.flatMap(circuit => circuit ? [designCoolingWaterC([circuit]) + circuit.nominalDifferenceK / 2] : [])),
    hour: (ofEmitters: readonly number[], unitsWh: readonly number[], around: Around) => [...networks.map(network => networkHour(network, ofEmitters, around)), ...units.flatMap((circuit, i) => circuit ? [unitHour(circuit, unitsWh[i]!, around)] : [])]
  };
}

const speedNames = { HIGH: ['highSpeedW', 'highSpeedM3PerHour'], MIDDLE: ['middleSpeedW', 'middleSpeedM3PerHour'], LOW: ['lowSpeedW', 'lowSpeedM3PerHour'], VERY_LOW: ['veryLowSpeedW', undefined], STOPPED: [undefined, undefined] } as const;
type Flows = 'highSpeedM3PerHour' | 'middleSpeedM3PerHour' | 'lowSpeedM3PerHour';
/** Units without fans of their own use no electricity here. */
interface UnitWithFans { readonly fans?: Omit<OfficeCoilFans, Flows> & Partial<Pick<OfficeCoilFans, Flows>>; readonly heating?: unknown; readonly cooling?: unknown }
/** The fans of every emitter. The units that heat share the heat by the floor that they serve, and those that cool the cold, so the need of the group for what a unit does decides on its speed (Eqs. 810 to 816). */
export function prepareFans(units: readonly UnitWithFans[], areaM2: number) {
  let speeds: readonly IndoorFanSpeed[] = units.map(() => 'STOPPED');
  return ({ arriving, authorized, restarting, cooling }: NeedOfRooms, heatWh: number) => {
    const cold = wattHours(cooling?.askedWh ?? 0);
    speeds = units.map(({ fans, heating, cooling: cooled }, i) => {
      if (fans === undefined) return 'STOPPED';
      const needs = { areaM2, heat: wattHours(heatWh), cold, heatingAuthorized: authorized && heating !== undefined, coolingAuthorized: cooling?.authorized === true && cooled !== undefined, restarting, serves: { heat: heating !== undefined, cold: cooled !== undefined } };
      return fans.control === 'BY_HAND' ? fanSpeedByHand(needs, arriving, speeds[i]!) : indoorFanSpeed({ ...fans, control: fans.control }, needs);
    });
    const read = (i: number, which: 0 | 1) => { const name = speedNames[speeds[i]!][which]; return name === undefined ? 0 : units[i]!.fans?.[name] ?? 0; };
    return { electricityWh: units.reduce((sum, _unit, i) => sum + read(i, 0), 0), airM3PerHour: units.map((_unit, i) => read(i, 1)) };
  };
}

const total = (all: readonly OnMachines[], of: (one: OnMachines) => number) => all.reduce((sum, one) => sum + of(one), 0);

/** The electric heaters behind machines of one use. */
function electricOf({ backup, sharedAs }: OfficeAirWaterCircuits, groupId: string) {
  if (backup && 'boiler' in backup) {
    if (sharedAs === undefined) throw new Error(BOILER_FOR_ONE_USE);
    return undefined; // The uses on the machines calculate it together.
  }
  return backup && backupOf(backup, groupId);
}
export function prepareCircuitsForRooms(declared: OfficeAirWaterCircuits, { id: groupId, area }: { readonly id: string; readonly area: number }, site: ExteriorBaseTemperatureSite, { standby, frost }: HeatPumpRules = {}): PreparedOfficeHeating {
  const rooms = prepareRoomsOnWater(declared, { id: groupId, area }, site), { coldSide, warmSide } = rooms, { cooling } = declared;
  const heating = prepareAirWaterHeatPump({ kind: 'AIR_OUTDOOR_WATER_HEATING', generatorId, generationId, groupId, service: 'HEATING', ...roomsOf(declared.machine) } as HeatingMode, frost), reversible = cooling && prepareReversibleWaterMachine(heating, cooling.machine, standby), backup = electricOf(declared, groupId);
  let left = { heat: wattHours(0), cold: wattHours(0) }, warmWater = { generationId, endHour: 0, operatingWaterC: AROUND_WARM_C }, coldWaterC = AROUND_COLD_C;
  const control = waterControlOf(declared.constantWaterC, warmSide.highestC);

  /** The machines do one thing in an hour, cold before heat. */
  function machinesFor(need: OfficeHeatingNeed, { warm, cold }: { readonly warm: AskedOfMachines; readonly cold: AskedOfMachines }): ByMachines {
    const { endHour, outdoorC, authorized, restarting, cooling: asked } = need, freshHeat = warm.freshWh, freshCold = cold.freshWh;
    warmWater = selectHydraulicHeatingTemperature({ generationId, endHour, control, relaunch: restarting, freshRequest: freshHeat, priorCarry: left.heat, networkMeanC: warm.meanC, previous: warmWater }).next;
    const heatingWh = wattHours(freshHeat + left.heat), heatingWaterC = warmWater.operatingWaterC;
    if (!reversible) {
      const heat = calculateAllocatedAirWaterHeating(heating, { generatorId, generationId, groupId, service: 'HEATING', endHour, requestedEnergyIncludingCarry: heatingWh, outdoorAirC: outdoorC, operatingWaterC: heatingWaterC, availableFraction: 1 - need.hotWaterTime, authorized });
      // §8.17.3.7.2.2: what the machines leave goes to the next heater, and only what the last one leaves is asked again (Eq. 1034).
      const more = backup && calculateSharedHpJouleHeatingBackupHour(backup, { endHour, heatPumpRemainder: heat.remainingEnergy, heatingAuthorized: authorized, restarting });
      left = { ...left, heat: more?.remainingEnergy ?? heat.remainingEnergy };
      return { suppliedWh: heat.suppliedEnergy + (more?.suppliedEnergy ?? 0), consumedWh: heat.consumedEnergy + (more?.consumedEnergy ?? 0), cooling: NO_COLD, owed: { heat: isStillMissing(heatingWh, heatingWh - left.heat), cold: false } };
    }
    // ✅ Eq. 1011 (p. 672) prints the warmest of the networks that run, as for heating (AMB-423).
    coldWaterC = coolingWaterTemperature({ freshWh: freshCold, carryWh: left.cold, restarting, on: cold.on, networkC: cold.meanC, designC: coldSide.designC, previousC: coldWaterC });
    const both = reversibleWaterHour(reversible, { endHour, seasonType: thcEffectiveSeasonType(authorized, asked?.authorized === true), outdoorAirC: outdoorC, heatingWh, heatingWaterC, coolingWh: wattHours(freshCold + left.cold), coolingWaterC: coldWaterC, hotWaterTime: need.hotWaterTime });
    const coolingWh = freshCold + left.cold;
    left = { heat: both.heating.remainingEnergy, cold: both.cooling.remainingEnergy };
    return { suppliedWh: both.heating.suppliedEnergy, consumedWh: both.heating.consumedEnergy, owed: { heat: isStillMissing(heatingWh, heatingWh - left.heat), cold: isStillMissing(coolingWh, coolingWh - left.cold) }, cooling: { suppliedWh: both.cooling.suppliedEnergy, consumedWh: both.cooling.consumedEnergy, freshWh: freshCold } };
  }

  return { ...rooms.heaters, advance(need) { const hour = rooms.hour(need); return hour.end(machinesFor(need, hour)); } };
}
/** What all warm or all cold circuits of the rooms ask of the machines in an hour, without what was left over. */
interface AskedOfMachines { readonly atTank: WaterAtTank; readonly freshWh: WattHours; readonly meanC: Celsius; readonly on: boolean }
/** What the machines did for the rooms in an hour, and what they still owe them. */
export type ByMachines = Pick<OfficeHeatingHour, 'cooling' | 'owed'> & { readonly suppliedWh: number; readonly consumedWh: number };
/** The emitters of the rooms with their circuits, fans and electric heaters. The machines can be their own, or serve other uses too (AMB-677 and AMB-683). */
export function prepareRoomsOnWater(declared: OfficeAirWaterCircuits, { id: groupId, area }: { readonly id: string; readonly area: number }, site: ExteriorBaseTemperatureSite) {
  requireBehind(declared);
  requireCircuits(declared);
  const { emitters, cooling } = declared, emission = emittersOfCircuits(declared), { ofRequest, equivalent } = resolveEmittersOfParts(emission), units = emitters.filter(isFanCoil), coldUnits = emitters.filter(cools);
  const warmSide = prepareWarmSide(declared, ofRequest, groupId, site), coldSide = prepareColdSide(declared), fansOf = prepareFans(units, area);
  const coldArea = coldUnits.reduce((sum, { cooling: { servedAreaRatio } }) => sum + servedAreaRatio, 0), coldShares = coldUnits.map(({ cooling: { servedAreaRatio } }) => servedAreaRatio / coldArea);
  const electric = emitters.filter(warms).flatMap((emitter, i) => emitter.kind === 'ELECTRIC' ? [{ part: ofRequest[i]!, generator: { kind: 'DIRECT_JOULE', generatorId: 'heaters-' + (i + 1), generationId: 'electric', groupId, service: 'HEATING', nominalPower: watts(emitter.nominalPowerW) } as DirectJouleGenerator }] : []);
  let heaters = electric.map(({ generator }) => electricGenerationStart(generator));
  const ofHeaters = electric.reduce((sum, { part }) => sum + part, 0);
  /** The parts of the rooms that the ventilation unit heats and cools. */
  const bySuppliedAir = { heat: emitters.filter(warms).reduce((sum, { kind }, i) => sum + (kind === 'SUPPLIED_AIR' ? ofRequest[i]! : 0), 0), cold: coldUnits.reduce((sum, { kind }, i) => sum + (kind === 'SUPPLIED_AIR' ? coldShares[i]! : 0), 0) };

  /** Eqs. 817 to 823 and 829 to 838: each coil dries the air of its own rooms, and that takes cold too. */
  function coldOfUnits({ cooling: asked, indoorC, dry }: NeedOfRooms, airM3PerHour: readonly number[], airDensity: number): readonly number[] {
    const lowering = coldShares.map(share => share * (asked?.askedWh ?? 0));
    if (!asked?.authorized || !dry) return lowering;
    // The coil of a ventilation unit dries the air before it comes in (Eq. 609), and no air of the rooms goes over it.
    const rooms: CoilOfRooms[] = coldUnits.map((unit, i) => ({ share: coldShares[i]!, coil: unit.kind === 'SUPPLIED_AIR' ? { cooledAirKgPerS: 0, saturatedHumidity: 0 }
      : modulatedCoil(wattHours(lowering[i]!), indoorC, airDensity * airM3PerHour[units.indexOf(unit)]! / 3600, coldSide.coilsC.get(i)!) }));
    const drying = dry(rooms);
    return lowering.map((Wh, i) => Wh + drying[i]!);
  }

  const askedBy = (all: readonly (OnMachines & { readonly on?: boolean })[], atRestC: Celsius): AskedOfMachines => {
    const running = all.filter(one => one.on !== false);
    return { atTank: waterTogether(all.flatMap(one => one.water ?? [])), freshWh: wattHours(total(all, one => one.askedWh)), on: running.length > 0, meanC: running.length ? celsius(Math.max(...running.map(one => one.waterC))) : atRestC };
  };
  const withoutMachines: Omit<PreparedOfficeHeating, 'advance'> = { emitter: emission, ...(bySuppliedAir.heat + bySuppliedAir.cold > 0 && { bySuppliedAir }), ...(cooling && { cooling: { emitter: coldEmitterOf(coldUnits), programming: { kind: cooling.restart } } }),
    pipes({ askedWh, airUnitWh, airUnits, coilForRoomsWh = bySuppliedAir.heat * askedWh, indoorC, outdoorC, restarting }) {
      const warm = warmSide.hour(askedWh, airUnits?.map(({ warmWh }) => warmWh) ?? [airUnitWh + coilForRoomsWh], { indoorC, outdoorC, restarting }), half = 0.5 * total(warm, one => one.recoveredWh);
      return { freshHeatWh: total(warm, one => one.askedWh) + ofHeaters * askedWh + ([declared.airUnit, ...declared.otherAirUnits ?? []].some(unit => unit?.warm) ? 0 : airUnitWh), recovered: { convective: half, radiative: half } };
    }
  };
  return { heaters: withoutMachines, warmSide, coldSide,
    /** The warm circuits alone, for DH, where nothing cools (AMB-061). It remembers nothing. */
    warm({ askedWh, airUnitWh, airUnits, indoorC, outdoorC, restarting }: WarmWaterNeed) {
      const all = warmSide.hour(askedWh, airUnits?.map(({ warmWh }) => warmWh) ?? [airUnitWh], { indoorC, outdoorC, restarting }), half = 0.5 * total(all, one => one.recoveredWh);
      return { warm: askedBy(all, AROUND_WARM_C), pumpsWh: total(all, one => one.pumpsWh), recovered: { convective: half, radiative: half } };
    },
    /** What the rooms ask of the machines, and `end`: the hour once these have worked. */
    hour(need: NeedOfRooms) {
      const { askedWh, airUnitWh, airUnitColdWh, airUnits = [{ isWarmed: true, warmWh: airUnitWh, coldWh: airUnitColdWh }], indoorC, outdoorC, restarting, endHour, authorized, airDensity } = need, around = { indoorC, outdoorC, restarting };
      const fans = fansOf(need, askedWh * (1 - equivalent.backLossFraction)), allWarm = warmSide.hour(askedWh, airUnits.map(({ warmWh }) => warmWh), around), allCold = coldSide.hour(coldOfUnits(need, fans.airM3PerHour, airDensity), airUnits.map(({ coldWh }) => coldWh), around);
      // ✅ Eq. 1011 (p. 672) prints the warmest of the networks that run, as for heating (AMB-423).
      const warm = askedBy(allWarm, AROUND_WARM_C), cold = askedBy(allCold, AROUND_COLD_C);
      return { warm, cold, end(machines: ByMachines): OfficeHeatingHour {
        const ofElectric = electric.map(({ generator, part }, i) => advanceElectricGeneration(generator, { endHour, freshRequest: wattHours(part * askedWh), authorized, previous: heaters[i]! }));
        heaters = ofElectric.map(({ next }) => next);
        const byHeaters = (of: (hour: typeof ofElectric[number]) => number) => ofElectric.reduce((sum, hour) => sum + of(hour), 0), recovered = 0.5 * total([...allWarm, ...allCold], one => one.recoveredWh);
        return { suppliedWh: machines.suppliedWh + byHeaters(hour => hour.supplied), consumedWh: machines.consumedWh + byHeaters(hour => hour.consumed), fansWh: fans.electricityWh, networkWh: 0,
          pumpsWh: total([...allWarm, ...allCold], one => one.pumpsWh), recovered: { convective: recovered, radiative: recovered },
          // Everything that the generations of the group are asked, with the coils of the unit and the losses of all pipes (AMB-423).
          freshHeatWh: warm.freshWh + ofHeaters * askedWh, cooling: machines.cooling, ...(machines.owed && { owed: machines.owed }) };
      } };
    } };
}
