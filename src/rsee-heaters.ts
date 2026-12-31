// Electric heaters and a heat pump water heater of a study file, for Th-C (AMB-184).
//
// The heaters may be written once for all homes or once for each, and differ from room to room (AMB-205). The water heaters can differ (AMB-193): each is the tank
// that the Th-D import has read, with the machine, the control and the electric element that Th-D only represents.
import { alike, raisedBy } from './rsee-row.js'
import { isBalanced } from './rsee-balanced.js'
import { coldAroundDucts, meanExtract, pathOfMeanExtract } from './rsee-ventilation.js'
import type { XmlNode } from './rsee-xml.js'
import type { Records } from './rsee-records.js'
import {
  auxiliariesOf, waterCompressorIn, emissionOf, generationOf, heaterName, limitsOf, pivotOf, positive, programmeOf, tables, tankControlOf, tanksOf,
  type HotWater, type Installed, type Names, type Reading, type SummerStudy
} from './rsee-equipment.js'
import { meanHome } from './method/authoring/mean-home.js'
import { heatsWithComputers, radiatorsOf, radiatorsOfMeanHome } from './rsee-computers.js'
import type { RadiatorsWithComputers } from './method/core/generation/radiators-with-computers.js'
import { nameOfSort } from './rsee-tanks.js'
import { dividedByTaps } from './rsee-tanks-of-zones.js'
import { onElement, withElement } from './rsee-tank-element.js'
import { airElsewhere, unitElsewhere } from './rsee-units-elsewhere.js'
import type { ThermodynamicWaterHeaterSystem } from './method/simulation/thermodynamic-water-heater-tank-hour.js'
import { prepareWaterHeatersHour } from './method/simulation/water-heaters-hour.js'

/** The power of all heaters of a generation in kW, or undefined when it holds anything else. */
export function powerOf(records: Records, generation: XmlNode) {
  const heaters = records.child(generation, 'Generateur_Collection')?.children ?? []
  let power = 0
  for (const heater of heaters) {
    const count = records.number(heater, 'Rdim'), each = records.number(heater, 'Pmax')
    if (heater.name !== heaterName || !positive(count) || !Number.isInteger(count) || !positive(each) || records.number(heater, 'Id_Fou_Gen') !== 1) return undefined
    power += count * each
  }
  return tanksOf(records, generation).length || power === 0 ? undefined : power
}

type Read = NonNullable<ReturnType<typeof emissionOf>>
type Kind = Read['emission'] & { readonly convectionCategory: 'AIR_HEATING' | 'WALL_RADIANT', readonly convectiveShare?: number, readonly presenceDetection: 'NONE' | 'ROOM_BY_ROOM' }
type Emission = Kind & { readonly otherHeaters?: readonly (Kind & { readonly servedAreaRatio: number })[] }
interface Plant { readonly emission: Emission, /** Of one home, W. */ readonly power: number, readonly heating: XmlNode, readonly water: readonly XmlNode[]
  /** Of heaters that also heat the other zone. */ readonly generationId?: string, readonly computers?: RadiatorsWithComputers }

/** The first two rows of Tableau 85 with heat: convectors and other heaters of air, and wall heaters that radiate. */
export const convection = { 1: 'AIR_HEATING', 2: 'WALL_RADIANT' } as const
/** The share of its heat that a heater gives to the air: by its typology, or as entered when that is 6 (AMB-279). The category then only says that it is no floor. */
export function convectionOf(records: Records, emitter: XmlNode) {
  const typology = records.number(emitter, 'Typologie_Emetteur_Chaud') as 1 | 2 | 6, convectiveShare = records.number(emitter, 'Pem_conv_ch')
  // Row 5 of Tableau 85, a radiant heater on the ceiling: 0.20 to the air. Most are electric towel rails (AMB-346).
  if (records.number(emitter, 'Typologie_Emetteur_Chaud') === 5) return { typology: 5, convection: { convectionCategory: 'WALL_RADIANT' as const, convectiveShare: 0.2 } }
  if (typology === 6) return positive(convectiveShare) && convectiveShare <= 1 ? { typology, convection: { convectionCategory: 'WALL_RADIANT' as const, convectiveShare } } : undefined
  return convection[typology] && { typology, convection: { convectionCategory: convection[typology] } }
}
export function kindOf(records: Records, emitter: XmlNode): (Kind & { readonly servedAreaRatio: number }) | undefined {
  const gives = convectionOf(records, emitter), read = gives && emissionOf(records, emitter, undefined, 1, gives.typology)
  const presenceDetection = (['NONE', 'ROOM_BY_ROOM'] as const)[records.number(emitter, 'detection_presence') ?? 0]
  return read && presenceDetection && { servedAreaRatio: read.share!, ...gives.convection, ...read.emission, presenceDetection }
}
/** The heaters of the whole floor by kind, the kind with the most floor first (AMB-205). The homes may have their records apart. */
function sharedEmission({ records, approximated }: Reading, emitters: readonly XmlNode[]): Emission | undefined {
  const raised = raisedBy(emitters.map(item => records.number(item, 'Rat_s_ch')))
  if (raised === undefined) return undefined
  if (raised > 1) approximated.add('ROOMS_WITHOUT_EMITTER')
  const kinds = new Map<string, { readonly kind: Kind, readonly share: number }>()
  for (const emitter of emitters) {
    const found = kindOf(records, emitter)
    if (!found) return undefined
    const { servedAreaRatio, ...kind } = found, key = JSON.stringify(kind)
    kinds.set(key, { kind, share: raised * servedAreaRatio + (kinds.get(key)?.share ?? 0) })
  }
  const [main, ...others] = [...kinds.values()].sort((a, b) => b.share - a.share)
  return main && { ...main.kind, ...(others.length ? { otherHeaters: others.map(({ kind, share }) => ({ servedAreaRatio: share, ...kind })) } : {}) }
}

/** The heaters of generations, W: the sum of the powers, and the radiators with computers among them (AMB-332). */
function powerOfPlant({ records, approximated, homes, sharing }: Reading, emitters: readonly XmlNode[], sources: readonly XmlNode[]) {
  const generations = [...new Set(sources)], digital = generations.filter(item => heatsWithComputers(records, item)), ordinary = generations.filter(item => !digital.includes(item))
  const powers = ordinary.map(item => powerOf(records, item)), sorts = digital.map(item => radiatorsOf(records, item))
  const shared = generations.filter(item => sharing?.generations.has(item)), partOf = (item: XmlNode) => shared.includes(item) ? sharing!.part : 1
  if (powers.includes(undefined) || sorts.includes(undefined) || (digital.length && shared.length)) return undefined
  if (!alike(ordinary) || !alike(digital)) approximated.add('HEATERS_JOINED')
  if (shared.length) approximated.add('ZONES_SHARE_HEATERS')
  const total = powers.reduce<number>((sum, power, i) => sum + power! * partOf(ordinary[i]!), 0), plain = 1000 * total / homes
  const joined = shared.length ? { generationId: sharing!.generationId } : {}
  if (!digital.length) return { power: plain, ...joined }
  const radiators = radiatorsOfMeanHome(sorts.flatMap(item => item!), homes), floor = (items: readonly XmlNode[]) => items.reduce((sum, item) => sum + records.number(item, 'Rat_s_ch')!, 0)
  const servedShare = ordinary.length ? floor(emitters.filter((_, i) => digital.includes(sources[i]!))) / floor(emitters) : 1
  return { power: plain + radiators.reduce((sum, { count, fullPower }) => sum + count * fullPower, 0), computers: { servedShare, radiators } as RadiatorsWithComputers }
}
/** Page 1667: radiators with computers are wall heaters that radiate, of class B3. */
const fitComputers = (records: Records, emitters: readonly XmlNode[], sources: readonly (XmlNode | undefined)[]) => emitters.every((item, i) => !heatsWithComputers(records, sources[i]) ||
  (records.number(item, 'Typologie_Emetteur_Chaud') === 2 && records.number(item, 'Classe_Variation_Spatiale_Chaud') === 4))

function plantOf(reading: Reading): Plant | undefined {
  const { records, approximated, blockers } = reading
  const index = records.number(records.building, 'Index'), all = records.list(records.input, 'Generation_Collection', 'Generation')
  const own = all.filter(item => index !== undefined && records.number(item, 'Id_Bat') === index)
  const emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), found = emitters.map(item => generationOf(records, item, all))
  const emission = fitComputers(records, emitters, found) ? sharedEmission(reading, emitters) : undefined
  if (!emission) return void blockers.add('HEATING_EMITTERS')
  // A project may write one electric generation for the emitters of several buildings.
  const generations = [...new Set(found)].filter(item => item !== undefined)
  const programmesAlike = ['Type_Gestion_Chaud_Gen', 'Idraccord_Reseau_Gen'].every(name => new Set(generations.map(item => records.number(item, name))).size === 1)
  const water = own.filter(item => tanksOf(records, item).length > 0)
  if (found.includes(undefined) || !programmesAlike || !water.length ||
      own.some(item => !water.includes(item) && !generations.includes(item))) return void blockers.add('HEATING_SYSTEM')
  if (generations.some(item => !own.includes(item))) approximated.add('SHARED_ELECTRIC_GENERATOR')
  const heaters = powerOfPlant(reading, emitters, found as readonly XmlNode[])
  return heaters ? { emission, ...heaters, heating: generations[0]!, water } : void blockers.add('HEATING_SYSTEM')
}

function heatersOf({ mapped, approximated }: Reading, { emission, power, generationId, computers }: Plant, { id, groupId }: Names) {
  mapped.add('ELECTRIC_HEATERS')
  if ([emission, ...emission.otherHeaters ?? []].some(kind => kind.presenceDetection !== 'NONE')) mapped.add('PRESENCE_DETECTION')
  const generator = { kind: 'DIRECT_JOULE', generatorId: id + '-heater', generationId: generationId ?? id + '-heating-generation', groupId, service: 'HEATING', nominalPower: power }
  if (computers) approximated.add('RADIATORS_WITH_COMPUTERS')
  return {
    id: 'heating', kind: 'DIRECT_JOULE_HEATING', distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0', generator: { ...generator, ...(computers ? { computers } : {}) },
    emitter: { kind: 'CONVENTIONAL_SINGLE_JOULE', ...emission, servedAreaRatio: 1, servedEnergyRatio: 1, localFans: 'NONE', backLoss: 'NONE' },
    start: { thc: { carry: { ...generator, remainingEnergy: 0 }, undersizedHours: 0 } }
  }
}

/** The two sorts of air of Tableau 147: how the source and the fields of the machine are named, and the column of the pivot. */
/** `size`: the rows and columns of figures 126 and 127, pp. 782 and 784. */
const airs = {
  1: { source: 1, field: 'Air_Eau_Ecs', column: 2, size: [7, 5], ecs: 'AIR_OUTDOOR_WATER_ECS', upstreamSource: 'EXTERIOR_AIR' },
  2: { source: 3, field: 'Air_Extrait_Eau_Ecs', column: 3, size: [7, 6], ecs: 'AIR_EXTRACT_WATER_ECS', upstreamSource: 'EXTRACT_AIR' }
} as const

/** The mechanical unit that the machine takes its air from, and its outlets, when it draws from these homes. A balanced unit for other rooms has no part in the extraction of the flats (AMB-434). */
function unitFeeding(records: Records, air: XmlNode) {
  const index = records.number(air, 'Id_SF_Extraction'), every = records.list(records.zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique')
  const balanced = every.filter(item => isBalanced(records, item)), beside = balanced.length > 0 && balanced.length < every.length && !balanced.some(item => records.number(item, 'Index') === index)
  const systems = beside ? every.filter(item => !balanced.includes(item)) : every, others = beside ? balanced.map(item => records.number(item, 'Index')) : []
  const all = records.list(records.group, 'Bouche_Conduit_Collection', 'Bouche_Conduit').filter(item => !others.includes(records.number(item, 'Id_Systeme_Mecanique'))), unit = systems.find(item => index !== undefined && records.number(item, 'Index') === index)
  const mouths = systems.length === 1 ? all : all.filter(item => records.number(item, 'Id_Systeme_Mecanique') === index)
  return { unit, mouths, all, alone: systems.length === 1 }
}

/** Whether the machine takes its air from a balanced unit. The text does not say if that is before or behind the exchanger, and it changes the result. */
function onBalancedUnit(records: Records, air: XmlNode) {
  const unit = unitFeeding(records, air).unit ?? unitElsewhere(records, records.number(air, 'Id_SF_Extraction'))?.unit
  return unit !== undefined && isBalanced(records, unit)
}

/**
 * The machine cools the air of its unit down to a limit. The heat which the ducts of that unit lose follows their area and insulation,
 * which are added up only when all have the same class and resistance.
 */
function ductsAlike(records: Records, air: XmlNode) {
  const own = unitFeeding(records, air), { mouths } = own.unit ? own : unitElsewhere(records, records.number(air, 'Id_SF_Extraction')) ?? own, same = (name: string) => new Set(mouths.map(item => records.number(item, name))).size <= 1
  return same('Classe_Etancheite') && same('R_rep')
}

/** Why the machine cannot be calculated on the air of its unit, if so. */
export const refusedAir = (records: Records, air: XmlNode) => onBalancedUnit(records, air) ? 'EXTRACTED_AIR_BALANCED' : ductsAlike(records, air) ? undefined : 'EXTRACTED_AIR_UNITS'

/** The ducts of the unit outside the heated volume with the space around them, and the lowest temperature behind the machine. */
function ductsAround(records: Records, air: XmlNode, unit: XmlNode, mouths: readonly XmlNode[], limited: boolean) {
  const resistance = records.amount(mouths[0], 'R_rep'), lowest = records.number(air, 'Tair_Lim'), b = coldAroundDucts(records, unit)
  return resistance === undefined || (limited && lowest === undefined) || b === undefined ? undefined
    : { outsideDuctResistanceM2KPerW: resistance, ductAmbientReductionFactor: b, ...(limited ? { lowestOutletC: lowest } : {}) }
}

/** The same from a unit of other flats of the building: that of another zone or group (AMB-286). */
function airOfOtherHomes({ records, approximated, flats }: Reading, air: XmlNode, limited: boolean) {
  const found = flats ? unitElsewhere(records, records.number(air, 'Id_SF_Extraction')) : undefined, from = found && airElsewhere(records, found), ducts = found && ductsAround(records, air, found.unit, found.mouths, limited)
  if (!found || !from || !ducts) return undefined
  if (limited) approximated.add('EXTRACTED_AIR_PATH')
  approximated.add('EXTRACTED_AIR_ELSEWHERE')
  return { ownUnit: { unitId: `extraction-${records.number(found.unit, 'Index')}`, ...from.path }, ...(from.homes > 1 ? { timesMeanHome: from.homes } : {}), ...ducts }
}

/**
 * The path of the extracted air to the machine (Annexe III §6.5 and §8.26). Beside other units it is that of the own unit. The machine gets all
 * its air (AMB-213). The declaration has the air divided by all homes. A unit of flats is one machine for all of them, so its whole air is that
 * many times as much. In a row every house has a unit of its own, and a record that serves several houses stands for as many equal units.
 */
export function extractedAirOf(reading: Reading, air: XmlNode, /** Whether the machine has a lowest temperature of the air behind it. */ limited = true) {
  const { records, approximated, homes, flats, area } = reading, { unit, mouths, all, alone } = unitFeeding(records, air)
  if (!unit) return airOfOtherHomes(reading, air, limited)
  const ducts = ductsAround(records, air, unit, mouths, limited)
  if (!ducts) return undefined
  // The default ducts of houses are shared by normal flow over all outlets (AMB-155).
  const flowOf = (items: readonly XmlNode[]) => items.reduce((sum, item) => sum + (records.amount(item, 'Qv_rep_base') ?? Number.NaN), 0)
  const own = alone ? undefined : meanExtract(records, mouths, [unit], { homes, flats, area: area * flowOf(mouths) / flowOf(all) })
  if (!alone && !own) return undefined
  // One outlet for each house says how many houses are on this record. Otherwise they are counted by its part of the air.
  const houses = all.length === homes ? mouths.length : homes * flowOf(mouths) / flowOf(all), timesMeanHome = flats ? homes : alone ? 1 : homes / houses
  if (limited) approximated.add('EXTRACTED_AIR_PATH')
  return { ...(own ? { ownUnit: { unitId: `extraction-${records.number(unit, 'Index')}`, ...pathOfMeanExtract(own, flats) } } : {}), ...(timesMeanHome > 1 ? { timesMeanHome } : {}),
    ...ducts }
}

/** One measured pair at the pivot, or no measurement at all. */
function performanceOf(records: Records, machine: XmlNode, { field, column, size }: typeof airs[1 | 2]) {
  const status = records.number(machine, 'Statut_Donnee')
  if (status === 2) return pivotOf(records, machine, '')
  const pivot = tables(records, machine, '', 'Performance', size)(4, column)
  if (status !== 1 || !pivot || records.number(machine, 'Theta_Aval_' + field) !== 1 || records.number(machine, 'Theta_Amont_' + field) !== 1) return undefined
  return { kind: 'MEASURED_PIVOT', status: pivot.status, copPivot: pivot.cop, absorbedPowerPivotW: pivot.watts }
}

/** The machine of the one tank and the air which feeds it, when it is a water heater of the kinds in `airs`. */
function machineOf(records: Records, generation: XmlNode) {
  const [tank] = tanksOf(records, generation), sources = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? [], machine = sources[0]
  const kind = airs[records.number(machine, 'Sys_Thermo_Ecs') as 1 | 2], upstream = records.number(machine, 'Id_Source_Amont')
  const air = records.list(generation, 'Source_Amont_Collection', 'Source_Amont').find(item => upstream !== undefined && records.number(item, 'Index') === upstream)
  if (tanksOf(records, generation).length !== 1 || sources.length !== 1 || machine!.name !== 'Source_Ballon_Base_Thermodynamique_Elec' || !kind || !air ||
      records.any(generation, 'Generateur_Collection') || records.number(machine, 'Rdim') !== 1 || records.number(generation, 'Pos_Gen') !== 1 ||
      records.number(air, 'Id_Fl_Amont') !== 2 || records.number(air, 'Source_Amont_Air') !== kind.source) return undefined
  return { tank: tank!, machine: machine!, kind, air }
}

/** The machine, the control and the element of one sort, on what Th-D has read of its tank. */
function waterHeaterOf(reading: Reading, generation: XmlNode, id: string, system: Sort) {
  const { records, mapped, approximated, blockers } = reading, [only, ...more] = tanksOf(records, generation)
  if (!more.length && onElement(reading, generation, only)) return withElement(reading, only, system)
  const found = machineOf(records, generation)
  if (!found) return void blockers.add('HEATING_SYSTEM')
  const { tank, machine, kind, air } = found, control = tankControlOf(reading, tank, id)
  const refused = kind.source === 3 ? refusedAir(records, air) : undefined
  if (refused) return void blockers.add(refused)
  const performance = performanceOf(records, machine, kind), limits = limitsOf(records, machine, ''), idleRatio = auxiliariesOf(reading, machine, '')
  const extractedAir = kind.source === 3 ? extractedAirOf(reading, air) : undefined
  const compressor = waterCompressorIn(records, machine)
  // A machine that adds no fan to that of the ventilation.
  if (!performance || !limits || !idleRatio || !compressor || (kind.source === 3 && !extractedAir) || !records.off(air, 'Pvent_Gaine')) return void blockers.add('WATER_HEATER_VALUES')
  if (!control) return undefined
  mapped.add('WATER_HEATER')
  approximated.add('CONDENSER')
  if (compressor.compressorControl === 'VARIABLE') approximated.add('WATER_COMPRESSOR')
  const { element, maximumTemperature, relativeHeight, controller } = control, backup = element ?? 'NONE'
  return { ...system, backup,
    tank: { ...system.tank, backup, maximumTemperature, condenser: { relativeHeight }, controller,
      ...(element ? { kind: 'THERMODYNAMIC_WATER_HEATER_TANK_WITH_INTEGRATED_JOULE', productionType: 1 } : {}) },
    generator: { ...system.generator, upstreamSource: kind.upstreamSource, ...(extractedAir ? { extractedAir } : {}), idleRatio, ...compressor,
      ecs: { kind: kind.ecs, service: 'ECS', limits, performance } } }
}

type Sort = Pick<HotWater['system'], 'generator' | 'tank'>

/** Whether several machines stand on one ventilation unit. Each of them is calculated with all its air (AMB-213). */
function shareAir(sorts: readonly Pick<ThermodynamicWaterHeaterSystem, 'generator' | 'tanksPerHome'>[]) {
  const machines = new Map<string, number>()
  for (const { generator, tanksPerHome = 1 } of sorts) {
    const air = 'extractedAir' in generator ? generator.extractedAir : undefined, unit = air?.ownUnit?.unitId ?? ''
    if (air) machines.set(unit, (machines.get(unit) ?? 0) + tanksPerHome * (air.timesMeanHome ?? 1))
  }
  return [...machines.values()].some(count => count > 1 + 1e-6)
}

/** Every sort of water heater of the group. Th-D has read their tanks in the same order, that of the generations of the building. */
export function waterHeatersOf(reading: Reading, generations: readonly XmlNode[], { id }: Names, { system }: HotWater) {
  const sorts: readonly Sort[] = [system, ...system.others ?? []]
  const [first, ...others] = generations.map((generation, i) => waterHeaterOf(reading, generation, nameOfSort(id, i), sorts[i] ?? { tank: {} }))
  if (!first || others.includes(undefined)) return undefined
  if (shareAir([first, ...others] as unknown as readonly ThermodynamicWaterHeaterSystem[])) reading.approximated.add('EXTRACTED_AIR_SHARED')
  return { ...first, ...(others.length ? { others } : {}) } as unknown as ThermodynamicWaterHeaterSystem
}

export const waterWords = ({ others, tanksPerHome }: ThermodynamicWaterHeaterSystem) => others || tanksPerHome ? 'Water heaters and their tanks' : 'Water heater and its tank'

/** The tank at the start as the calculation itself begins (AMB-062). Its losses of the hour before warm the rooms. */
export function startOf(system: ThermodynamicWaterHeaterSystem, study: SummerStudy) {
  const home = meanHome(study.building).zones[0]!, { generatorId, generationId } = system.generator
  const prepared = prepareWaterHeatersHour(system, 'TH_C', { group: home.groups[0]!, usage: home.usage }), tank = prepared.initialCheckpoint()
  return { start: { thc: { carry: { generatorId, generationId, remainingEnergy: prepared.drawCarryOf(tank) }, undersizedHours: 0, thermodynamicWaterHeater: tank } },
    state: { recoveredWaterHeat: prepared.startRecovery(), previousWaterDraw: false } }
}

/** Electric heaters and a heat pump water heater in each home, or undefined after naming what is in the way. */
export function heatersAndWaterOf(reading: Reading, names: Names, hotWater: HotWater): Installed | undefined {
  const plant = plantOf(reading)
  if (!plant) return undefined
  const heating = heatersOf(reading, plant, names)
  const water = waterHeatersOf(reading, plant.water, names, hotWater), programme = programmeOf(reading, plant.heating)
  if (!water || !programme) return undefined
  const { records, sharing } = reading, machines = [...sharing?.generations ?? []].filter(item => powerOf(records, item) === undefined)
  return { programme, sharesRead: dividedByTaps(reading, plant.water, machines), equipment: { heating: 'DIRECT_JOULE', domesticHotWater: 'HEAT_PUMP_STORAGE' }, services: { HEATING: 'heating', DOMESTIC_HOT_WATER: 'hot-water' },
    described: ['Electric heaters', waterWords(water)],
    start: study => {
      const { start, state } = startOf(water, study)
      return { components: [heating, { id: 'hot-water', kind: 'THERMODYNAMIC_WATER_HEATER', system: water, start }], state }
    } }
}
