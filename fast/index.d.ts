import type { BbioPartsDeclaration, BbioPartsWithoutLimit, Climate, Study } from '../dist/index.js'

/** Why the fast calculation leaves a study to the library. docs/fast.md says what each code means. */
export type FastRefusalCode =
  | 'NOT_PREPARED'
  | 'NO_WEATHER'
  | 'RULE'
  | 'SEVERAL_ZONES'
  | 'NOT_A_HOUSE'
  | 'SHARED_AIR'
  | 'SOLARIZED_BUFFER'
  | 'BUFFER_WINDOW'
  | 'POINT_BRIDGE'
  | 'VENETIAN_BLIND'
  | 'SECOND_PROTECTION'
  | 'PRODUCT_WINDOW'
  | 'VEGETATED'
  | 'NEAR_MASKS'
  | 'SITE_WIND'
  | 'NO_LEAK'
  | 'SUN_WITHOUT_LOSS'
  | 'LOSS'
  | 'GLASS'
  | 'START'
  | 'SETPOINT'
  | 'SHUTTER'
  | 'VENTILATION'
  | 'EQUIPMENT'
  | 'COOLING'
  | 'ALTITUDE'
  | 'FANS'
  | 'OPENING'
  | 'UNKNOWN_FIELD'
  | 'INCOMPLETE'
  | 'LIBRARY'
  | 'STOPPED'

/** The Bbio in points and its three parts in kWh/m², with the names of `report.bbio.detail.components`. */
export interface FastBbio {
  readonly refused?: undefined
  readonly bbio: number
  readonly heatingNeeds: number
  readonly coolingNeeds: number
  readonly lightingNeeds: number
}

/** The Bbio of a building in parts and of each part, as `simulateBbioParts` has them. */
export interface FastBbioParts extends FastBbio {
  readonly parts: readonly (Omit<FastBbio, 'refused'> & { readonly id: string })[]
}

/** The degree hours of discomfort in summer, °C·h: `report.dh.value`. */
export interface FastDh {
  readonly refused?: undefined
  readonly dh: number
  /** The tank of a heat pump stayed below 55 °C for more than a week. The method gives a message then (AMB-290). */
  readonly coldTank?: true
}

/** Cep and Cep,nr in kWh of primary energy for each m² and year: `report.cep.value` and `report.cepNr.value`. */
export interface FastCep {
  readonly refused?: undefined
  readonly cep: number
  readonly cepNr: number
  /** The DH of the same study, which decides the lump sum for cooling of a house without air conditioning. */
  readonly dh: number
  /** Final energy that the house buys, kWh/m² a year, after what it uses of its own panels. Electricity, but for the last three. */
  readonly bought: {
    readonly heating: number
    readonly hotWater: number
    readonly lighting: number
    readonly fans: number
    readonly pumps: number
    /** What an air conditioner uses. */
    readonly cooling: number
    /** The lifts of flats, offices and teaching: the part of one home in flats. Absent for a house. */
    readonly lifts?: number
    /** The lump sum of a house that is hot in summer and has no air conditioning. */
    readonly coolingLumpSum: number
    readonly heatingGas: number
    readonly hotWaterGas: number
    /** Pellets of a stove. */
    readonly heatingWood: number
  }
  /** kWh/m² a year that solar panels give, and the part of it that the house uses at once. */
  readonly panels?: { readonly production: number, readonly used: number }
  /** The tank of a heat pump stayed below 55 °C for more than a week. The method gives a message then (AMB-290). */
  readonly coldTank?: true
}

export interface FastRefusal {
  readonly refused: FastRefusalCode
  /** The same in words, with the part of the building where there is one. */
  readonly reason: string
}

export interface FastCalculator {
  /**
   * The Bbio of a study that the library has prepared, for a house, flats or offices, also in several zones or groups, with the rules of its profile, or a refusal, before anything is calculated but for `ALTITUDE` and `STOPPED`. For a refusal,
   * ask the library: `simulate(study, { indicators: ['bbio'] })`. An error means a mistake in this calculation: use the library, and load this again.
   */
  bbio(study: Study): FastBbio | FastRefusal
  /** The same for a building in parts, instead of `simulateBbioParts`. It has no maximum. A refusal names the part. */
  bbioParts(declaration: BbioPartsDeclaration | BbioPartsWithoutLimit, climate: Climate): FastBbioParts | FastRefusal
  /**
   * The DH of a full study of a house, flats, offices or teaching in one thermal group, in the same way, with the rules of its comfort profile. `STOPPED` is where the library mostly stops too,
   * such as for a tank that is too small for the house and is not warmed by a heat pump.
   */
  dh(study: Study): FastDh | FastRefusal
  /** The Cep and the Cep,nr of a full study of a house, flats, offices or teaching in one thermal group, in the same way, with the rules of its energy profile. The climate needs both years, Th-BC and Th-D. */
  cep(study: Study): FastCep | FastRefusal
}

/**
 * Load the fast calculation. Without an argument it takes the file `thbce.wasm` beside this module. Give its bytes or its address where a
 * bundler or a server puts it elsewhere. The package has it as `libthbce2020/fast.wasm`.
 */
export function loadFast(source?: ArrayBuffer | Uint8Array<ArrayBuffer> | URL | string): Promise<FastCalculator>
