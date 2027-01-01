/** AMB-280: boilers that burn wood, for the rooms and for hot water (Annexe III §8.19, type 400, Tables 115 to 122, pp. 694–709). */
import { captureOwnData } from '../own-data.js';
import { wattHours, watts, type Watts } from '../../utils/units.js';
import { HIGHER_OVER_LOWER, type BoilerEfficiencyElection, type BoilerPowerElection, type BoilerElectricityOnOneLine, type BoilerRules } from './natural-gas-condensing-boiler.js';
import { calculateSharedBoilersHour, prepareSharedBoilerForWood, type HotWaterAtFullLoad, type SharedBoilerHour, type SharedNaturalGasCondensingBoilerHourRequest } from './shared-natural-gas-condensing-boiler.js';

/** `TypeCombustibleBois` (p. 695): bûches, granulés, plaquettes. */
export type WoodFuel = 'LOGS' | 'PELLETS' | 'CHIPS';
/** `Alim_Chaudière_Bois` (p. 696): by hand or by itself, with natural draught or with a fan. */
export type WoodLoading = 'MANUAL_NATURAL_DRAUGHT' | 'MANUAL_FAN' | 'AUTOMATIC_NATURAL_DRAUGHT' | 'AUTOMATIC_FAN';

/** One of `count` equal wood boilers. Efficiencies are on the higher heating value, as for a gas boiler. */
export interface WoodBoilerDeclaration {
  readonly kind: 'WOOD_BOILER';
  readonly service: 'HEATING_AND_ECS';
  /** Counts only for a default efficiency (Table 118), and is required then. */
  readonly fuel?: WoodFuel;
  /** Counts only for a default electric power at work (Table 119), and is required then. */
  readonly loading?: WoodLoading;
  /** `Rdim`: the number of equal boilers that divide the work. */
  readonly count: number;
  readonly location: 'HEATED_VOLUME' | 'UNHEATED';
  readonly nominalPower: Watts;
  readonly intermediatePower: Watts;
  readonly nominalEfficiency: BoilerEfficiencyElection;
  readonly intermediateEfficiency: BoilerEfficiencyElection;
  readonly standbyLoss: BoilerPowerElection;
  readonly standbyAuxiliary: BoilerPowerElection;
  readonly intermediateAuxiliary: BoilerPowerElection;
  readonly nominalAuxiliary: BoilerPowerElection;
  readonly wallLossCategory: 1 | 2 | 3;
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly productId: string;
  readonly source: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}

/** Table 118 (p. 701): c1 to c4. Pellets and wood chips share a column. */
const LOGS = { nominal: [89, 2], intermediate: [84, 2] } as const, PELLETS_OR_CHIPS = { nominal: [91, 2], intermediate: [88, 2] } as const;
const EFFICIENCY: Readonly<Record<WoodFuel, typeof LOGS | typeof PELLETS_OR_CHIPS>> = { LOGS, PELLETS: PELLETS_OR_CHIPS, CHIPS: PELLETS_OR_CHIPS };
/** Table 119 (p. 701): c7 and c8, which c9 and c10 repeat. The exponent is 1. */
const AUXILIARY: Readonly<Record<WoodLoading, readonly [number, number]>> = {
  MANUAL_NATURAL_DRAUGHT: [0, 0], MANUAL_FAN: [74, .5], AUTOMATIC_NATURAL_DRAUGHT: [0, 10], AUTOMATIC_FAN: [74, 10.5] };

function row<Key extends string, Row>(table: Readonly<Record<Key, Row>>, key: Key | undefined, field: string, needed: string): Row {
  if (key === undefined || !Object.hasOwn(table, key)) throw new Error(`woodBoiler.${field}: give one of ${Object.keys(table).join(', ')}. ${needed}`);
  return table[key];
}

/** AMB-339: the default loss of the 2012 method for wood boilers loaded by hand, for a comparison with official results. */
export type WoodLossOf2012 = 'OWN_HYPOTHESIS:WOOD_BOILER_LOSS_OF_2012';
/** AMB-651: a wood boiler at work as in the method of 2012, for a comparison with official results. */
export type WoodBoilerInUse = 'OWN_HYPOTHESIS:WOOD_BOILER_IN_USE_OF_2012';
/** Method Th-BCE 2012, Table 112: the higher over the lower heating value of wood. */
const PCSI_OF_2012 = 1.3;
/** Default loss at rest in W. Eq. 1074 with c5 as a percentage: as printed a boiler at rest would lose more than it can give. */
const lossAsPrinted = (kW: number) => 1000 * 14 / 100 * kW ** -.28 * kW;
/** Method Th-BCE 2012, Eq. 1190 and Table 123, for water at 70 °C. The factor stops falling at 400 kW. */
const lossOf2012 = (kW: number) => 1000 * 8.5 / 100 * Math.min(kW, 400) ** -.4 * kW;

/** What a report says of boilers that take the default loss at rest. */
export const woodBoilerStatements = (components: readonly object[]) => components.flatMap((component, i) => {
  const generator = (component as { installation?: { generator?: Partial<WoodBoilerDeclaration> } }).installation?.generator;
  return generator?.kind === 'WOOD_BOILER' && generator.standbyLoss?.status === 'SOURCE_DEFAULT' ? [{ inputPath: `installation.components[${i}].installation.generator.standbyLoss`, source: 'AMB-280', basis: 'CALLER_ASSUMPTION' as const,
    description: 'The loss at rest of the wood boilers is the default as printed (Annexe III Eq. 1074 and Table 118). It is large and its meaning is in doubt: the published Cep is probably far too high. The calculation closest to official results takes a smaller default (AMB-339). A measured loss does not have this doubt.' }] : [];
});

export function prepareWoodBoiler(raw: WoodBoilerDeclaration, hypothesis?: WoodLossOf2012, oneLine?: BoilerElectricityOnOneLine, fullLoad?: HotWaterAtFullLoad, heat?: BoilerRules['heat'], inUse?: WoodBoilerInUse) {
  const declaration = captureOwnData(raw, 'woodBoiler');
  const { kind, fuel, loading, ...machine } = declaration;
  if (kind !== 'WOOD_BOILER') throw new Error('woodBoiler.kind: this is a WOOD_BOILER.');
  if (fuel !== undefined) row(EFFICIENCY, fuel, 'fuel', 'This is what the boiler burns.');
  if (loading !== undefined) row(AUXILIARY, loading, 'loading', 'This is how the boiler gets its wood.');
  const { source } = machine, kilowatts = (power: unknown) => typeof power === 'number' && power > 0 ? power / 1000 : 1; // The common checks refuse other powers.
  const nominalKW = kilowatts(machine.nominalPower), intermediateKW = kilowatts(machine.intermediatePower);
  /** Eqs. 1072 and 1073: both follow from the nominal power. */
  const efficiency = (own: BoilerEfficiencyElection, load: 'nominal' | 'intermediate'): BoilerEfficiencyElection => {
    if (own?.status !== 'SOURCE_DEFAULT') return own;
    const [at1kW, perDecade] = row(EFFICIENCY, fuel, 'fuel', 'A default efficiency needs it.')[load];
    return { status: 'CERTIFIED', valuePercentPCS: (at1kW + perDecade * Math.log10(nominalKW)) / HIGHER_OVER_LOWER.WOOD, source };
  };
  const power = (own: BoilerPowerElection, byDefault: () => number): BoilerPowerElection =>
    own?.status === 'SOURCE_DEFAULT' ? { status: 'MEASURED', value: watts(byDefault()), source } : own;
  const atWork = (kW: number) => () => { const [fixed, perKW] = row(AUXILIARY, loading, 'loading', 'A default electric power needs it.'); return fixed + perKW * kW; }; // Eqs. 1076 and 1077.
  const of2012 = hypothesis !== undefined && machine.standbyLoss?.status === 'SOURCE_DEFAULT';
  const prepared = prepareSharedBoilerForWood({ ...machine, kind: 'NATURAL_GAS_CONDENSING_BOILER', technology: 'CONDENSING', fuel: 'NATURAL_GAS',
    nominalEfficiency: efficiency(machine.nominalEfficiency, 'nominal'), intermediateEfficiency: efficiency(machine.intermediateEfficiency, 'intermediate'),
    standbyLoss: power(machine.standbyLoss, () => (of2012 ? lossOf2012 : lossAsPrinted)(nominalKW)),
    standbyAuxiliary: power(machine.standbyAuxiliary, () => 20), // Eq. 1075.
    intermediateAuxiliary: power(machine.intermediateAuxiliary, atWork(intermediateKW)), nominalAuxiliary: power(machine.nominalAuxiliary, atWork(nominalKW)) }, of2012, oneLine, fullLoad, heat, inUse === undefined ? undefined : PCSI_OF_2012);
  const { generatorId, generationId, groupId } = prepared;
  return Object.freeze({ generatorId, generationId, groupId, declaration, machine: prepared });
}
export type PreparedWoodBoiler = ReturnType<typeof prepareWoodBoiler>;

/** One hour of all equal wood boilers: that of a gas boiler with the data of wood, and wood in place of gas (Eqs. 1080–1118). */
export function woodBoilersHour({ machine }: PreparedWoodBoiler, request: SharedNaturalGasCondensingBoilerHourRequest): SharedBoilerHour {
  const hour = calculateSharedBoilersHour(machine, request), nothing = wattHours(0);
  const use = (own: SharedBoilerHour['ecs']): SharedBoilerHour['ecs'] => Object.freeze({ ...own, gasEnergy: nothing, woodEnergy: own.gasEnergy, gas: Object.freeze({ ...own.gas, energy: nothing }) });
  return Object.freeze({ ...hour, ecs: use(hour.ecs), heating: use(hour.heating), gasEnergy: nothing, woodEnergy: hour.gasEnergy });
}
