import type { BbioPartsDeclaration, BbioPartsWithoutLimit, Climate, Study, UseOfBuilding } from '../dist/index.js'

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
  /** The tank for hot water stayed below 55 °C for more than a week. The method gives a message then (AMB-290). */
  readonly coldTank?: true
  /** In so many hours the water in the pipes was warmer than 100 °C, or colder than -50. The method has no limit there, and the year goes on (AMB-419). Absent if it never happens. */
  readonly extremeWaterHours?: number
}

/** Cep and Cep,nr in kWh of primary energy for each m² and year: `report.cep.value` and `report.cepNr.value`. */
export interface FastCep {
  readonly refused?: undefined
  readonly cep: number
  readonly cepNr: number
  /** The DH of the same study, which decides the lump sum for cooling of a house without air conditioning. Absent for cooled rooms whose DH is refused: `dh(study)` says why. */
  readonly dh?: number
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
    /** Only with a wood boiler. */
    readonly hotWaterWood?: number
    /** Heat that a network brings to the rooms and to the air of the ventilation. Absent without one. */
    readonly heatingNetwork?: number
  }
  /** kWh/m² a year that solar panels give, and the part of it that the house uses at once. */
  readonly panels?: { readonly production: number, readonly used: number }
  /** The tank for hot water stayed below 55 °C for more than a week. The method gives a message then (AMB-290). */
  readonly coldTank?: true
  /** In so many hours the water in the pipes was warmer than 100 °C, or colder than -50. The method has no limit there, and the year goes on (AMB-419). Absent if it never happens. */
  readonly extremeWaterHours?: number
}

/** The DH of each group of a zone, in the order in which they were given: `report.groups[i].dh.value` of `simulateGroups`. */
export interface FastDhGroups {
  readonly refused?: undefined
  readonly groups: readonly { readonly dh: number }[]
}

/** The Cep and the Cep,nr of a zone in several groups, `report.cep.value` and `report.cepNr.value` of `simulateGroups`. The DH of each group is left out for offices and teaching that are all cooled, because their Cep does not need it. */
export interface FastCepGroups {
  readonly refused?: undefined
  readonly cep: number
  readonly cepNr: number
  readonly areaM2: number
  readonly groups: readonly { readonly dh?: number, readonly coldTank?: true, readonly extremeWaterHours?: number }[]
}

/** A zone of homes: its study, as `simulateZones` takes it, or the studies of its groups, as `simulateZonesOfGroups`. */
export type FastZone = Study | { readonly groups: readonly Study[], readonly hall?: { readonly groupId: string } }

/** The DH of each group of each zone, in the order in which they were given. A zone of one study has one group. */
export interface FastDhZones {
  readonly refused?: undefined
  readonly zones: readonly { readonly groups: readonly { readonly dh: number }[] }[]
}

/** The Cep and the Cep,nr of a building of two zones, `report.cep.value` and `report.cepNr.value` of `simulateZones`, with the DH of each group. It has no Cep for each zone. */
export interface FastCepZones {
  readonly refused?: undefined
  readonly cep: number
  readonly cepNr: number
  readonly areaM2: number
  readonly zones: readonly { readonly groups: readonly { readonly dh: number, readonly coldTank?: true, readonly extremeWaterHours?: number }[] }[]
}

/** The DH of each group of each use of a building, in the order in which they were given. */
export interface FastDhUses {
  readonly refused?: undefined
  readonly uses: readonly { readonly id: string, readonly areaM2: number, readonly zones: FastDhZones['zones'] }[]
}
/** The Cep and the Cep,nr of a building with several uses, `report.cep.value` and `report.cepNr.value` of `simulateUses`, and what each use adds to them for each m² of its own. */
export interface FastCepUses {
  readonly refused?: undefined
  readonly cep: number
  readonly cepNr: number
  readonly areaM2: number
  readonly uses: readonly { readonly id: string, readonly areaM2: number, readonly cep: number, readonly cepNr: number, readonly zones: readonly { readonly groups: FastCepGroups['groups'] }[] }[]
}

/** The same for each of several buildings on one plant or on common electric heaters, in the order in which they were given: `report.buildings` of `simulateBuildings`. They have no result together. */
export interface FastDhBuildings {
  readonly refused?: undefined
  readonly buildings: readonly Pick<FastDhZones, 'zones'>[]
}
export interface FastCepBuildings {
  readonly refused?: undefined
  readonly buildings: readonly Omit<FastCepZones, 'refused'>[]
}

export interface FastRefusal {
  readonly refused: FastRefusalCode
  /** The same in words, with the part of the building where there is one. */
  readonly reason: string
}

export interface FastCalculator {
  /**
   * The Bbio of a study that the library has prepared, for a house, flats or offices, also in several zones or groups, with the rules of its profile, or a refusal, before anything is calculated but for `STOPPED`. For a refusal,
   * ask the library: `simulate(study, { indicators: ['bbio'] })`. An error means a mistake in this calculation: use the library, and load this again.
   */
  bbio(study: Study): FastBbio | FastRefusal
  /** The same for a building in parts, instead of `simulateBbioParts`. It has no maximum. A refusal names the part. */
  bbioParts(declaration: BbioPartsDeclaration | BbioPartsWithoutLimit, climate: Climate): FastBbioParts | FastRefusal
  /**
   * The DH of a full study of a house, flats, offices or teaching in one thermal group, in the same way, with the rules of its comfort profile. `STOPPED` is where the library mostly stops too.
   */
  dh(study: Study): FastDh | FastRefusal
  /** The Cep and the Cep,nr of a full study of a house, flats, offices or teaching in one thermal group, in the same way, with the rules of its energy profile. The climate needs both years, Th-BC and Th-D. */
  cep(study: Study): FastCep | FastRefusal
  /** The DH of the groups of one zone of homes, offices or teaching, from one study for each, as `simulateGroups` takes them. `hall`: the group that is the hall of the zone. */
  dhGroups(studies: readonly Study[], options?: { readonly hall?: { readonly groupId: string } }): FastDhGroups | FastRefusal
  /** Their Cep together. Each group has equipment of its own, or homes share a boiler, a heat pump or a heat network. Lifts and solar panels can be common too. */
  cepGroups(studies: readonly Study[], options?: { readonly hall?: { readonly groupId: string } }): FastCepGroups | FastRefusal
  /** The DH of the groups of both zones of a building of flats. */
  dhZones(zones: readonly FastZone[]): FastDhZones | FastRefusal
  /** Their Cep together. The zones have equipment of their own, or share a plant, electric heaters, lifts and solar panels. */
  cepZones(zones: readonly FastZone[]): FastCepZones | FastRefusal
  /** The DH of each use of a building with several, each with its own equipment or on one boiler or heat network, as `simulateUses` takes them. A refusal names the use. */
  dhUses(uses: readonly UseOfBuilding[]): FastDhUses | FastRefusal
  /** The Cep and the Cep,nr of that building, also with lifts and solar panels for several uses. Maxima that are given are not read. */
  cepUses(uses: readonly UseOfBuilding[]): FastCepUses | FastRefusal
  /** The DH in several buildings that share a plant or electric heaters, from the studies of the one or two zones of each, as `simulateBuildings` takes them. */
  dhBuildings(buildings: readonly (readonly Study[])[]): FastDhBuildings | FastRefusal
  /** The Cep and the Cep,nr of each of them. */
  cepBuildings(buildings: readonly (readonly Study[])[]): FastCepBuildings | FastRefusal
}

/**
 * Load the fast calculation. Without an argument it takes the file `thbce.wasm` beside this module. Give its bytes or its address where a
 * bundler or a server puts it elsewhere. The package has it as `libthbce2020/fast.wasm`.
 */
export function loadFast(source?: ArrayBuffer | Uint8Array<ArrayBuffer> | URL | string): Promise<FastCalculator>
