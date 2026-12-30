/** AMB-251: the substation through which a building takes heat from a district heating network (Annexe III §8.28, type 600, Eqs. 1467–1482, pp. 935–940). */
import { captureOwnData } from '../own-data.js';
import { wattHours, watts, type Celsius, type WattHours, type Watts } from '../../utils/units.js';

/** Table 247: the heat carrier of the network. */
export type HeatNetworkKind = 'LOW_TEMPERATURE_WATER' | 'HIGH_TEMPERATURE_WATER' | 'LOW_PRESSURE_STEAM' | 'HIGH_PRESSURE_STEAM';
/** What sets the losses and the limit of `count` equal substations. */
export interface SubstationValues extends Pick<HeatNetworkSubstationDeclaration, 'network' | 'insulationClass' | 'count' | 'nominalPower'> {}
/** One of `count` equal substations, for the rooms and for hot water, or for the rooms alone when hot water has its own. */
export interface HeatNetworkSubstationDeclaration {
  readonly kind: 'HEAT_NETWORK_SUBSTATION';
  readonly service: 'HEATING_AND_ECS';
  readonly network: HeatNetworkKind;
  /** The class of EN ISO 12241 on the side of the building. The side of the network is one class better (p. 937). */
  readonly insulationClass: 1 | 2 | 3 | 4;
  /** `R_dim`: the number of equal substations that divide the work. */
  readonly count: number;
  /** `P_Ess`: the power of one substation. */
  readonly nominalPower: Watts;
  /** `RatENR_rdch`: the renewable and recovered part of the heat of this network, from 0 to 1. Cep,nr leaves it out (Table 333). The method has no default. */
  readonly renewableShare: number;
  readonly location: 'HEATED_VOLUME' | 'UNHEATED';
  /** AMB-497: the substation that heats the hot water alone, in the same place and on the same network of the street. The one above then heats the rooms alone. */
  readonly hotWaterSubstation?: SubstationValues;
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly source: string;
  readonly basis: string;
}

/** Table 247: B_ss in W/K, for the classes 1 to 4. */
const EXCHANGE: Readonly<Record<HeatNetworkKind, readonly [number, number, number, number]>> = {
  LOW_TEMPERATURE_WATER: [4.9, 4.4, 4, 3.5], HIGH_TEMPERATURE_WATER: [4.3, 3.9, 3.5, 3.1],
  LOW_PRESSURE_STEAM: [3.9, 3.5, 3.2, 2.8], HIGH_PRESSURE_STEAM: [3.7, 3.3, 3, 2.6] };
/** Table 248: the temperature on the side of the network, and its weight D_ss. */
const PRIMARY: Readonly<Record<HeatNetworkKind, { readonly waterC: number; readonly weight: number }>> = {
  LOW_TEMPERATURE_WATER: { waterC: 105, weight: 0.6 }, HIGH_TEMPERATURE_WATER: { waterC: 150, weight: 0.4 },
  LOW_PRESSURE_STEAM: { waterC: 110, weight: 0.5 }, HIGH_PRESSURE_STEAM: { waterC: 180, weight: 0.4 } };

const KEYS = ['kind', 'service', 'network', 'insulationClass', 'count', 'nominalPower', 'renewableShare', 'location', 'hotWaterSubstation', 'generatorId', 'generationId', 'groupId', 'source', 'basis'];
const isText = (value: unknown) => typeof value === 'string' && value.trim() !== '';

const valueChecks = (value: SubstationValues): readonly (readonly [boolean, string])[] => [
  [Object.hasOwn(EXCHANGE, value.network), `network: give one of ${Object.keys(EXCHANGE).join(', ')}.`],
  [[1, 2, 3, 4].includes(value.insulationClass), 'insulationClass: give the insulation class on the side of the building, 1 to 4.'],
  [Number.isInteger(value.count) && value.count >= 1, 'count: give the number of equal substations, from 1 up.'],
  [Number.isFinite(value.nominalPower) && value.nominalPower > 0, 'nominalPower: give the power of one substation in W.']
];
const VALUE_KEYS = ['network', 'insulationClass', 'count', 'nominalPower'];
/** What is wrong with the substation for hot water alone. */
function problemOfOther(value: SubstationValues | undefined): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || value === null) return 'hotWaterSubstation: give its network, insulationClass, count and nominalPower.';
  const unknown = Object.keys(value).find(key => !VALUE_KEYS.includes(key)), wrong = unknown === undefined ? valueChecks(value).find(([right]) => !right)?.[1] : `${unknown}: unknown field of a substation for hot water.`;
  return wrong && `hotWaterSubstation.${wrong}`;
}
/** What is wrong with a declaration, field by field. */
function problemOf(value: HeatNetworkSubstationDeclaration): string | undefined {
  const checks: readonly (readonly [boolean, string])[] = [
    [value.kind === 'HEAT_NETWORK_SUBSTATION', 'kind: this is a HEAT_NETWORK_SUBSTATION.'],
    [value.service === 'HEATING_AND_ECS', 'service: a substation heats the rooms and the hot water, HEATING_AND_ECS.'],
    ...valueChecks(value),
    [Number.isFinite(value.renewableShare) && value.renewableShare >= 0 && value.renewableShare <= 1,
      'renewableShare: give the renewable and recovered part of the heat of this network, from 0 to 1. The method has no default.'],
    [value.location === 'HEATED_VOLUME' || value.location === 'UNHEATED', 'location: give HEATED_VOLUME or UNHEATED.'],
    ...(['generatorId', 'generationId', 'groupId', 'source', 'basis'] as const).map(key => [isText(value[key]), `${key}: give a text.`] as const)
  ];
  const unknown = Object.keys(value).find(key => !KEYS.includes(key));
  return unknown === undefined ? checks.find(([right]) => !right)?.[1] ?? problemOfOther(value.hotWaterSubstation) : `${unknown}: unknown field of a substation.`;
}

export function prepareHeatNetworkSubstation(raw: HeatNetworkSubstationDeclaration) {
  const declaration = captureOwnData(raw, 'substation'), problem = problemOf(declaration);
  if (problem !== undefined) throw new Error(`substation.${problem}`);
  const { generatorId, generationId, groupId, hotWaterSubstation: other } = declaration;
  const hotWater = other === undefined ? undefined : Object.freeze({ declaration: other, lossWPerK: lossOf(other) });
  return Object.freeze({ generatorId, generationId, groupId, declaration, lossWPerK: lossOf(declaration), ...(hotWater && { hotWater }) });
}
/** H_ss in W/K. Eq. 1473 divides the power in kW by 1000, as printed. */
const lossOf = ({ network, insulationClass, nominalPower }: SubstationValues) => EXCHANGE[network][insulationClass - 1]! * (nominalPower / 1000 / 1000) ** (1 / 3);
/** The substation that heats the hot water: its own, or the one of the rooms. */
export const forHotWater = (generator: HeatNetworkSubstationDeclaration): SubstationValues => generator.hotWaterSubstation ?? generator;
export type PreparedHeatNetworkSubstation = ReturnType<typeof prepareHeatNetworkSubstation>;

/** Equal substations with what each loses for a degree. */
export interface EqualSubstations { readonly declaration: SubstationValues; readonly lossWPerK: number }

export interface SubstationRequest {
  /** What is asked of all substations together, with what was left over. */
  readonly requestedEnergy: WattHours;
  /** θ_aval: the mean temperature of the water of the building at the substation. */
  readonly waterC: number;
  readonly ambientC: Celsius;
  /** The part of the hour for the work: 1 for hot water, and what that leaves for the rooms. */
  readonly availableFraction: number;
  /** The part of the hour in which the losses count, or that they follow the work (Eq. 1482). */
  readonly losses: 'AVAILABLE_TIME' | 'RUNNING_TIME';
}

/** One use in one hour, for all equal substations (Eqs. 1467–1482). */
export function substationHour({ declaration, lossWPerK }: EqualSubstations, { requestedEnergy, waterC, ambientC, availableFraction, losses }: SubstationRequest) {
  const { count, nominalPower, network } = declaration, available = nominalPower * availableFraction, asked = requestedEnergy / count;
  const limited = asked > available, each = limited ? available : asked; // Eq. 1468
  const loadingRatio = available > 0 ? each / available : 0; // Eq. 1470
  const { waterC: primaryC, weight } = PRIMARY[network], exchangerC = weight * primaryC + (1 - weight) * waterC; // Eq. 1475
  const time = losses === 'AVAILABLE_TIME' ? availableFraction : availableFraction * loadingRatio;
  const suppliedEnergy = wattHours(limited ? count * each : requestedEnergy), lossEnergy = wattHours(count * time * lossWPerK * (exchangerC - ambientC)); // Eqs. 1469, 1471, 1472
  return { suppliedEnergy, lossEnergy, networkEnergy: wattHours(suppliedEnergy + lossEnergy), remainingEnergy: wattHours(requestedEnergy - suppliedEnergy),
    availableEnergy: wattHours(count * available), loadingRatio, runtimeRatio: availableFraction * loadingRatio, maximumPower: watts(count * nominalPower) };
}
