/**
 * Offices on a heat network: the substation, the pipes and pumps behind it, and the coil that warms the air of the ventilation unit.
 * @source ✅ Annexe III §8.7 to §8.10 (circuit of the radiators and shared pipes), §8.11 and §8.12 (pipes to the unit, pp. 609 to 622),
 * §8.17.3.5.10 (Eqs. 980 and 1010, temperature of the water) and §8.28 (substation, Eqs. 1467 to 1483). Interpretations: AMB-251 and AMB-412.
 */
import type { ExteriorBaseTemperatureSite } from '../core/climate/site-base-temperature.js';
import { prepareHeatNetworkSubstation, substationHour, type HeatNetworkSubstationDeclaration } from '../core/generation/heat-network-substation.js';
import { selectHydraulicHeatingTemperature, type HydraulicHeatingGenerationControl } from '../core/generation/hydraulic-heating-temperature.js';
import type { SharedHeatingPipes } from '../core/thermal-model/shared-heating-pipes.js';
import { temperatureOperandsOfPlant, type PlantBeside } from '../core/thermal-model/zones-on-one-plant.js';
import { calculateHydronicRadiatorHydraulicHour, deriveUnderfloorIntergroupMaximum, resolveSiteHeatingCircuit, type HydronicRadiatorHydraulicCircuit,
  type HydronicRadiatorHydraulicCircuitDeclaration, type RadiatorGroupNetwork } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import { celsius, wattHours, type Celsius, type WattHours } from '../utils/units.js';
import type { OfficeHeatedFloor, OfficeHeatingEmitter } from './office-dh.js';
import { emitterOf, NO_COLD, NO_HEAT, type OfficeHeatingHour, type PreparedOfficeHeating, type WarmWaterNeed } from './office-heating.js';
import type { ThCHeatingProgramming } from './thc-hourly-controls.js';

/** A circuit of water with its own pump (Tableaux 95 and 103). */
export interface OfficeWaterCircuit extends Pick<HydronicRadiatorHydraulicCircuitDeclaration, 'flowControl' | 'temperatureControl' | 'pumpControl'> {
  /** K between the water that leaves and the water that comes back, at the design point. */
  readonly designDropK: number;
  readonly nominalFlowM3PerHour: number;
  /** m³/h that always flows while there is a demand. Only with a variable flow. */
  readonly residualFlowM3PerHour?: number;
  readonly pumpPowerW: number;
}
/** Metres of supply and return together, in and outside the heated volume, with W/(m·K). */
export type OfficePipes = Omit<RadiatorGroupNetwork, 'kind' | 'declarationReference'>;

/** One generation that also serves other uses of the building, such as homes above offices (AMB-462). Every use then describes the same machines. */
export interface SharedWithUses {
  /** Its name: that of the `generationId` in the study of homes, or the same word in every use. */
  readonly sharedAs?: string;
  /** Whether the networks can be closed off for a use that is out of its heating season (Annexe III Eqs. 839 and 840). Give it with `sharedAs`, as the homes do. */
  readonly connection?: 'PERMANENT' | 'ISOLATABLE';
}

export interface OfficeNetworkHeating extends SharedWithUses {
  readonly kind: 'HEAT_NETWORK';
  /** What starts the heating again before people come back (Tableau 92). */
  readonly restart: ThCHeatingProgramming['kind'];
  readonly substation: Pick<HeatNetworkSubstationDeclaration, 'network' | 'insulationClass' | 'count' | 'renewableShare' | 'location'> & {
    /** W, of one substation. */
    readonly nominalPowerW: number;
  };
  /** `heatingEmitter` describes the radiators themselves. */
  readonly radiators: OfficeWaterCircuit & {
    /** The pipes between the shared ones and the radiators. Omit for none. */
    readonly pipes?: OfficePipes;
  };
  /** The pipes between the substation and the circuit of the radiators. Omit for none. */
  readonly sharedPipes?: Omit<SharedHeatingPipes, 'kind' | 'homes'>;
  /** The circuit to the coil that warms the supplied air. Give it exactly when the unit has `preheating`. Pipes with losses are not calculated. */
  readonly airUnit?: OfficeWaterCircuit;
  /** The same for each further unit with such a coil, in the order of the units. Every unit has pipes of its own (p. 568, AMB-573). Omit for none. */
  readonly otherAirUnits?: readonly OfficeWaterCircuit[];
  /** b of the space around the substation and the pipes of the radiators outside the heated volume. Omit for outdoors, 1. */
  readonly bufferFactor?: number;
}

const generationId = 'heating', AROUND_C = celsius(20); // Table 105 and the note on p. 622: the air around the pipes to the unit.
const names = { generatorId: 'substation', generationId, source: 'officeEquipment.heating', basis: 'ACTUAL_DECLARATION' };
export const NO_PIPES: OfficePipes = { heatedLengthM: 0 as OfficePipes['heatedLengthM'], heatedLinearUWattsPerMK: 0, unheatedLengthM: 0 as OfficePipes['unheatedLengthM'], unheatedLinearUWattsPerMK: 0 };

/** The circuit of a home in these words, for heating. */
export function waterCircuitOf(circuit: OfficeWaterCircuit, groupId: string, name: string, pipes: OfficePipes, shared: OfficeNetworkHeating['sharedPipes'], site: ExteriorBaseTemperatureSite): HydronicRadiatorHydraulicCircuit {
  const { flowControl, temperatureControl, pumpControl, designDropK, nominalFlowM3PerHour, residualFlowM3PerHour, pumpPowerW } = circuit;
  const declared = { groupId, groupCircuitId: name, intergroupId: name + '-branch', generationId, groupType: 1, intergroupType: 1, function: 'HEATING', flowControl, temperatureControl, pumpControl,
    nominalEmitterDropK: designDropK, nominalFlowM3PerHour, ...(residualFlowM3PerHour === undefined ? {} : { residualFlowM3PerHour }), groupPumpPowerW: pumpPowerW,
    network: { kind: 'WHOLE_RADIATOR_NETWORK', ...pipes, declarationReference: names.source },
    intergroup: shared ? { kind: 'SHARED_PIPES', homes: 1, ...shared } : { kind: 'NO_PHYSICAL_BRANCH', heatedLengthM: 0, unheatedLengthM: 0, pumpPowerW: 0 } };
  return resolveSiteHeatingCircuit(declared as unknown as HydronicRadiatorHydraulicCircuitDeclaration, site).circuit as HydronicRadiatorHydraulicCircuit;
}

/** The warm water of a generation: the circuit of the radiators, that of the coil in the ventilation unit, and how warm the water is. */
export interface OfficeWarmCircuits extends Pick<OfficeNetworkHeating, 'radiators' | 'sharedPipes' | 'airUnit' | 'otherAirUnits' | 'bufferFactor'> {
  /** °C all year. Omit when the water follows what the circuits need (Eq. 1010). */
  readonly constantWaterC?: number;
}
export interface WarmCircuitsHour { /** What is asked of the generation with the losses, without what was left over. */ readonly freshWh: WattHours; readonly waterC: Celsius; readonly pumpsWh: number; readonly recovered: OfficeHeatingHour['recovered'] }

/** The water of a generation: one temperature all year, or what the circuits need (Eq. 1010). `highestC`: that of the circuits at the design point (Eq. 980). */
export const waterControlOf = (constantWaterC: number | undefined, highestC: Celsius): HydraulicHeatingGenerationControl => constantWaterC === undefined ? { kind: 'NETWORK_FOLLOWING', distributionMaximumC: highestC, generatorMaximumC: highestC }
  : { kind: 'CONSTANT', constantWaterC: celsius(constantWaterC), distributionMaximumC: highestC, generatorMaximumC: celsius(Math.max(constantWaterC, highestC)) };

/** Those circuits through the year. `hour` remembers the temperature of the water, `pipes` remembers nothing. */
export function prepareWarmCircuits({ radiators: { pipes = NO_PIPES, ...radiators }, sharedPipes, airUnit, otherAirUnits = [], bufferFactor = 1, constantWaterC }: OfficeWarmCircuits, groupId: string, site: ExteriorBaseTemperatureSite) {
  if (!(bufferFactor >= 0 && bufferFactor <= 1)) throw new Error('bufferFactor: give b of the space around the substation or the boilers, from 0 to 1.');
  const rooms = waterCircuitOf(radiators, groupId, 'radiators', pipes, sharedPipes, site), coils = [...(airUnit ? [airUnit] : []), ...otherAirUnits].map((circuit, i) => waterCircuitOf(circuit, groupId, i ? `air-unit-${i + 1}` : 'air-unit', NO_PIPES, undefined, site));
  // Eqs. 900 and 953: the highest design temperature is the mean of the water for the radiators, and that of the departure for the unit. Eq. 980 takes the higher one.
  const highestC = celsius(Math.max(deriveUnderfloorIntergroupMaximum(rooms), ...coils.map(coil => deriveUnderfloorIntergroupMaximum(coil) + coil.nominalEmitterDropK / 2)));
  const control = waterControlOf(constantWaterC, highestC);
  const waterOf = (circuit: HydronicRadiatorHydraulicCircuit, askedWh: number, meanIndoorAirC: typeof AROUND_C, outdoorAirC: typeof AROUND_C, relaunch: boolean) =>
    calculateHydronicRadiatorHydraulicHour(circuit, { groupId, emitterWaterRequest: wattHours(askedWh), meanIndoorAirC, outdoorAirC, unheatedBufferFactor: bufferFactor, relaunch });
  for (const circuit of [rooms, ...coils]) waterOf(circuit, 1, AROUND_C, celsius(0), false); // Refuses a circuit that the year could not calculate.
  let water = { generationId, endHour: 0, operatingWaterC: AROUND_C };
  const circuitsIn = ({ askedWh, airUnitWh, airUnits, restarting, outdoorC, indoorC }: WarmWaterNeed) => {
    const unitsWh = airUnits?.filter(({ isWarmed }) => isWarmed).map(({ warmWh }) => warmWh) ?? [airUnitWh];
    return [waterOf(rooms, askedWh, indoorC, outdoorC, restarting), ...coils.map((coil, i) => waterOf(coil, unitsWh[i]!, AROUND_C, outdoorC, restarting))];
  };
  const recoveredFrom = (circuits: ReturnType<typeof circuitsIn>) =>
    circuits.reduce((total, { recoveredForNextHour: { convective, radiative } }) => ({ convective: total.convective + convective, radiative: total.radiative + radiative }), NO_HEAT);
  return {
    pipes(need: WarmWaterNeed) {
      const circuits = circuitsIn(need);
      return { freshHeatWh: circuits.reduce((total, circuit) => total + circuit.generationFreshRequest, coils.length ? 0 : need.airUnitWh), recovered: recoveredFrom(circuits) };
    },
    /** The mean temperature of the water under design conditions (Eq. 980). */
    highestC,
    /** What the circuits ask in an hour. It remembers nothing. */
    ask(need: WarmWaterNeed) {
      const both = circuitsIn(need), sum = (value: (circuit: typeof both[number]) => number) => both.reduce((total, circuit) => total + value(circuit), 0);
      return { freshWh: wattHours(sum(circuit => circuit.generationFreshRequest)), networkMeanC: celsius(Math.max(...both.map(circuit => circuit.generationNetworkMeanC))),
        pumpsWh: sum(circuit => circuit.distributionElectricity), recovered: recoveredFrom(both) };
    },
    /** How warm the water is for it. `beside` is what other uses ask of the same generation. */
    temperature(endHour: number, { freshWh, networkMeanC }: { readonly freshWh: WattHours; readonly networkMeanC: Celsius }, relaunch: boolean, leftWh: WattHours, beside?: PlantBeside): Celsius {
      water = selectHydraulicHeatingTemperature({ generationId, endHour, ...temperatureOperandsOfPlant<HydraulicHeatingGenerationControl>({ control, relaunch, freshRequest: freshWh, priorCarry: leftWh, networkMeanC }, beside), previous: water }).next;
      return water.operatingWaterC;
    },
    hour(endHour: number, need: WarmWaterNeed, leftWh: WattHours): WarmCircuitsHour {
      const { freshWh, networkMeanC, pumpsWh, recovered } = this.ask(need);
      return { freshWh, waterC: this.temperature(endHour, { freshWh, networkMeanC }, need.restarting, leftWh), pumpsWh, recovered };
    }
  };
}

/** The substations in the words of those of homes. */
export const substationIn = ({ substation: { nominalPowerW, ...kind } }: OfficeNetworkHeating, groupId: string) =>
  ({ kind: 'HEAT_NETWORK_SUBSTATION', service: 'HEATING_AND_ECS', ...names, groupId, ...kind, nominalPower: nominalPowerW }) as HeatNetworkSubstationDeclaration;

export function prepareOfficeNetworkHeating(heating: OfficeNetworkHeating, emitter: OfficeHeatingEmitter | OfficeHeatedFloor, groupId: string, site: ExteriorBaseTemperatureSite): PreparedOfficeHeating {
  if ('kind' in emitter) throw new Error('A heated floor on a heat network is not calculated for offices yet.');
  const { substation: kind, bufferFactor = 1 } = heating;
  const substation = prepareHeatNetworkSubstation(substationIn(heating, groupId));
  const circuits = prepareWarmCircuits(heating, groupId, site);
  let left = wattHours(0);
  return { emitter: emitterOf(emitter), pipes: circuits.pipes,
    advance(need) {
      const { endHour, authorized, outdoorC } = need, { freshWh, waterC, pumpsWh, recovered } = circuits.hour(endHour, need, left);
      const ambientC = kind.location === 'HEATED_VOLUME' ? AROUND_C : celsius(bufferFactor * outdoorC + (1 - bufferFactor) * AROUND_C);
      // It heats rooms only, so it is off outside the season of the heating and has the losses of every hour in it (Eq. 1471).
      const hour = authorized ? substationHour(substation, { requestedEnergy: wattHours(freshWh + left), waterC, ambientC, availableFraction: 1, losses: 'AVAILABLE_TIME' }) : undefined;
      left = hour?.remainingEnergy ?? left;
      // The season follows all that the generation is asked, with the losses of the pipes and the coil of the unit (Eq. 2499, p. 1389).
      return { suppliedWh: hour?.suppliedEnergy ?? 0, consumedWh: 0, fansWh: 0, pumpsWh, networkWh: hour?.networkEnergy ?? 0, recovered, freshHeatWh: freshWh, cooling: NO_COLD };
    } };
}
