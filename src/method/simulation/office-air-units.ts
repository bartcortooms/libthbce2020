/**
 * Offices with indoor units of reversible machines on outdoor air, in one or several sets, and electric heaters in the rooms without a unit.
 * @source ✅ Annexe III §8.1.3 (Eqs. 795 to 799 and 810, equivalent emitter; Eqs. 811 to 823, fans and coils), §8.3.3 (Eqs. 829 to 838, the water of the air) and
 * §8.23.3 (machine, Tableau 146). The refrigerant pipes are the fictitious network, which loses nothing. Interpretation: AMB-494.
 */
import { type AirToAirReversibleGenerator, calculateAirToAirReversibleHour, prepareAirToAirReversible, type StandbyOfCoolingMode } from '../core/generation/air-to-air-cooling.js';
import type { DirectJouleGenerator } from '../core/generation/direct-joule.js';
import { evaporatorCoil, modulatedCoil, type CoilOfRooms } from '../core/thermal-model/air-drying.js';
import { resolveEmittersOfParts, type DhEmitterCeilingBand, type DhHeatingTemporalControl, type EmittersOfPartsInput } from '../core/thermal-model/dh-heating-emission.js';
import type { ThCCoolingTemporalControl } from '../core/thermal-model/thc-cooling-emission.js';
import { wattHours, watts } from '../utils/units.js';
import { coldEmitterOf, PLAIN_AIR_UNIT, prepareFans, type OfficeCoilFans, type OfficeElectricOfPart } from './office-circuits.js';
import { emitterOf, prepareHeaters, type OfficeHeatingNeed, type PreparedOfficeHeating } from './office-heating.js';
import { thcEffectiveSeasonType } from './residential-thc-hour.js';
import type { AmongGroups } from './shared-plant-of-offices.js';
import type { ThCCoolingProgramming, ThCHeatingProgramming } from './thc-hourly-controls.js';

type Air = 'highSpeedM3PerHour' | 'middleSpeedM3PerHour' | 'lowSpeedM3PerHour';
/** The fans of one set of units: W, and m³/h of room air, of all of them together. */
export type OfficeUnitFans = Omit<OfficeCoilFans, Air> & Partial<Pick<OfficeCoilFans, Air>>;
/** Indoor units that heat and cool the same rooms. */
export interface OfficeIndoorUnits {
  readonly ceilingBand: DhEmitterCeilingBand;
  readonly heating: { /** Part of the floor area. */ readonly servedAreaRatio: number; readonly spatialClass: 'B2' | 'C'; readonly temporalControl: DhHeatingTemporalControl };
  readonly cooling: { readonly servedAreaRatio: number; readonly temporalControl: ThCCoolingTemporalControl };
  /**
   * The fans of units with ducts or a casing, whose power is not in that of the machine. Omit for the others: their coils dry nothing (AMB-064).
   * With the air of each speed the coil follows the need for cold (AMB-270). Without it the coil stays at 9 °C (AMB-262).
   */
  readonly fans?: OfficeUnitFans;
}
/** Electric heaters of the rooms without a unit. With `sharedAs` their generation also heats other groups, and the power is that of all of it. */
export type OfficeHeatersBeside = Omit<OfficeElectricOfPart, 'kind'> & { readonly sharedAs?: string };

/** Machines that warm and cool the air of the rooms. The offices are then cooled (`isCooled`), and `heatingEmitter` is not used beside it. */
export interface OfficeReversibleAirMachine {
  readonly kind: 'REVERSIBLE_AIR_TO_AIR';
  /** What starts the heating again before people come back (Tableau 92). */
  readonly restart: ThCHeatingProgramming['kind'];
  /** One machine, and the number of the same. */
  readonly machine: Pick<AirToAirReversibleGenerator, 'identicalMachines' | 'idleRatio' | 'heating' | 'cooling'>;
  readonly cooling: { /** Tableau 93. */ readonly restart: ThCCoolingProgramming['kind'] };
  readonly units: readonly OfficeIndoorUnits[];
  readonly heaters?: readonly OfficeHeatersBeside[];
}

const refuse = (field: string, message: string): never => { throw new Error(`officeEquipment.heating.${field}: ${message}`); };
const airOf = ({ highSpeedM3PerHour, middleSpeedM3PerHour, lowSpeedM3PerHour }: OfficeUnitFans) => [highSpeedM3PerHour, middleSpeedM3PerHour, lowSpeedM3PerHour];
const positive = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0;

/** The equivalent emitter of the heating (Eqs. 796 to 799), also for DH: the units first, then the heaters. */
export function emittersOfUnits({ units, heaters = [] }: Pick<OfficeReversibleAirMachine, 'units' | 'heaters'>): EmittersOfPartsInput {
  return { kind: 'EMITTERS_OF_PARTS', emitters: [
    ...units.map(({ ceilingBand, heating: { servedAreaRatio, spatialClass, temporalControl } }) =>
      ({ servedAreaRatio, emitter: { kind: 'SINGLE_NON_DUCTED_AIR', spatialClass, ceilingBand, temporalControl, presenceDetection: 'NONE', ...PLAIN_AIR_UNIT } as const })),
    ...heaters.map(({ servedAreaRatio, nominalPowerW: _power, sharedAs: _name, ...emitter }) => ({ servedAreaRatio, emitter: emitterOf(emitter) }))
  ] };
}

function requireUnits({ units, heaters = [] }: OfficeReversibleAirMachine) {
  if (!units.length) refuse('units', 'describe at least one set of indoor units.');
  for (const { cooling, fans } of units) {
    if (!positive(cooling.servedAreaRatio)) refuse('units.cooling', 'each set of units cools a part of the floor area above 0.');
    if (fans === undefined) continue;
    if (!['BY_HAND', 'NEVER_STOPS', 'STOPS_WITHOUT_NEED'].includes(fans.control)) refuse('units.fans', "the control is 'BY_HAND', 'NEVER_STOPS' or 'STOPS_WITHOUT_NEED' (Eq. 812).");
    if (![fans.highSpeedW, fans.middleSpeedW, fans.lowSpeedW].every(positive) || (fans.veryLowSpeedW !== undefined && !positive(fans.veryLowSpeedW))) refuse('units.fans', 'give the power at high, middle and low speed in W.');
    const air = airOf(fans);
    if (!air.every(positive) && air.some(flow => flow !== undefined)) refuse('units.fans', 'give the air at high, middle and low speed in m³/h, or leave out all three for coils that stay at 9 °C.');
  }
  if (heaters.some(({ nominalPowerW }) => !positive(nominalPowerW))) refuse('heaters', 'give the power of the electric heaters in W.');
  if (heaters.filter(({ sharedAs }) => sharedAs !== undefined).length > 1) refuse('heaters', 'only one of them can share its generation with other groups.');
}

const ids = { generatorId: 'machine', generationId: 'rooms' };

export function prepareReversibleAirMachine(declared: OfficeReversibleAirMachine, { id: groupId, area }: { readonly id: string; readonly area: number }, among?: AmongGroups, standby?: StandbyOfCoolingMode): PreparedOfficeHeating {
  requireUnits(declared);
  const { units, heaters = [], machine: { identicalMachines, idleRatio, heating, cooling } } = declared, emission = emittersOfUnits(declared), { ofRequest, shares } = resolveEmittersOfParts(emission);
  // The fans stand in the units, so the machine has no place for them (AMB-262).
  const prepared = prepareAirToAirReversible({ kind: 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE', ...ids, groupId, service: 'HEATING_AND_COOLING', category: 'REVERSIBLE', technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR',
    indoorUnits: 'NON_DUCTED', outdoorUnit: 'NON_DUCTED', identicalMachines, idleRatio, heating, cooling }, standby, 'AIR_OR_FAN_COILS');
  const ofUnits = units.reduce((sum, _unit, i) => sum + ofRequest[i]!, 0), coldArea = units.reduce((sum, { cooling: { servedAreaRatio } }) => sum + servedAreaRatio, 0), coldShares = units.map(({ cooling: { servedAreaRatio } }) => servedAreaRatio / coldArea);
  const fansOf = prepareFans(units, area), dries = units.some(({ fans }) => fans !== undefined);
  const beside = heaters.map(({ nominalPowerW, sharedAs }, i) => {
    const part = ofRequest[units.length + i]!, areaShare = sharedAs === undefined || among === undefined ? 1 : area * shares[units.length + i]! / among.onHeatersM2;
    const generator: DirectJouleGenerator = { kind: 'DIRECT_JOULE', generatorId: 'heaters-' + (i + 1), generationId: 'electric-' + (i + 1), groupId, service: 'HEATING', nominalPower: watts(nominalPowerW) };
    return { part, ...prepareHeaters(generator, sharedAs, areaShare) };
  }), common = beside.find(({ sharedAs }) => sharedAs !== undefined);
  let left = { heat: wattHours(0), cold: wattHours(0) };

  /** Eqs. 817 to 823 and 829 to 838: each coil dries the air of its own rooms, and that takes cold too. */
  function coldOf({ cooling: asked, indoorC, dry, airDensity }: OfficeHeatingNeed, airM3PerHour: readonly number[]): number {
    const lowering = asked?.askedWh ?? 0;
    if (!dries || !asked?.authorized || !dry) return lowering;
    const rooms = units.map(({ fans }, i): CoilOfRooms => {
      const share = coldShares[i]!, need = wattHours(share * lowering);
      if (fans === undefined) return { share, coil: { cooledAirKgPerS: 0, saturatedHumidity: 1 } };
      return { share, coil: airOf(fans).every(flow => flow === undefined) ? evaporatorCoil(need, indoorC) : modulatedCoil(need, indoorC, airDensity * airM3PerHour[i]! / 3600) };
    });
    return dry(rooms).reduce((sum, Wh) => sum + Wh, lowering);
  }

  return { emitter: emission, ...(common && { sharedAs: common.sharedAs!, sharedPart: common.part }),
    cooling: { emitter: coldEmitterOf(units), programming: { kind: declared.cooling.restart } },
    advance(need) {
      const { endHour, askedWh, authorized, outdoorC, indoorC, cooling: asked } = need, fans = fansOf(need, askedWh), freshCold = coldOf(need, fans.airM3PerHour), freshHeat = ofUnits * askedWh;
      const hour = calculateAirToAirReversibleHour(prepared, { ...ids, groupId, endHour, seasonType: thcEffectiveSeasonType(authorized, asked?.authorized === true), outdoorAirC: outdoorC, heatingIndoorAirC: indoorC, coolingIndoorAirC: indoorC,
        heatingRequestIncludingCarry: wattHours(freshHeat + left.heat), coolingRequestIncludingCarry: wattHours(freshCold + left.cold) });
      left = { heat: hour.heating.remainingEnergy, cold: hour.cooling.remainingEnergy };
      const electric = beside.map(({ part, sharedAs, advance }) => advance({ endHour, askedWh: wattHours(part * askedWh), authorized, all: sharedAs === undefined ? undefined : need.all }));
      return { suppliedWh: electric.reduce((sum, { suppliedWh }) => sum + suppliedWh, hour.heating.suppliedEnergy as number), consumedWh: electric.reduce((sum, { consumedWh }) => sum + consumedWh, hour.heating.consumedEnergy as number),
        fansWh: fans.electricityWh, pumpsWh: 0, networkWh: 0, recovered: { convective: 0, radiative: 0 }, freshHeatWh: askedWh,
        cooling: { suppliedWh: hour.cooling.suppliedEnergy, consumedWh: hour.cooling.consumedEnergy, freshWh: freshCold } };
    } };
}
