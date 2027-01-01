// A reversible air-to-air machine of a study file, for Th-C (AMB-186): its indoor units serve every room, or every room
// but those with electric heaters of their own.
//
// The file gives the part of the floor of each emitter, and the share of the heat of its rooms that it gives. Where every
// such share is 1, no two emitters share a room, and that is the only case which is read here (Annexe III §8.2.3, page 532).
//
// A building of flats may have machines that serve all of them (AMB-261). Its indoor units may have ducts and fans of their own (AMB-262).
// The units of a group may hang on several generations, and one of these may serve another group too (AMB-271).
import { alike, raisedBy } from './rsee-row.js'
import type { XmlNode } from './rsee-xml.js'
import type { Records } from './rsee-records.js'
import {
  auxiliariesOf, auxiliariesOfCooling, compressorIn, file, fitsEmitters, generationOf, positive, programmeOf, spatialClasses, tables, tanksOf, temporalControlOf,
  type HotWater, type Installed, type Names, type Reading, type SummerStudy
} from './rsee-equipment.js'
import { fansOf, heatersBeside, ofFans, type HeatersBeside } from './rsee-air-emitters.js'
import { powerOf, startOf, waterHeatersOf, waterWords } from './rsee-heaters.js'
import { meanHome } from './method/authoring/mean-home.js'
import { WATER_COOLING_MATRIX } from './method/core/generation/water-cooling-matrix.js'
import { AIR_AIR_COOLING_MATRIX } from './method/core/generation/air-to-air-cooling.js'
import { AIR_AIR_HEATING_MATRIX } from './method/core/generation/air-to-air-heat-pump.js'
import type { IndoorUnitFans, OtherReversibleMachine } from './method/core/generation/air-to-air-cooling.js'
import type { ReversibleAirToAirHeatPumpComponent } from './method/composition/installation-graph.js'

/** How the file names the modes, and which limit of the air goes with which side of the machine. */
export const modes = {
  heating: { matrix: AIR_AIR_HEATING_MATRIX, end: '_Ch', temperatures: '', coefficient: 'cop', written: 'COP', pivot: 'Val_Cop', best: 2.8,
    limits: { minimumOutdoorAirC: 'Theta_Min_Am', maximumIndoorAirC: 'Theta_Max_Av' } },
  /** A machine with this mode alone. */
  heatingOnly: { matrix: AIR_AIR_HEATING_MATRIX, end: '', temperatures: '', coefficient: 'cop', written: 'Performance', pivot: 'Val_Cop', best: 2.8,
    limits: { minimumOutdoorAirC: 'Theta_Min_Am', maximumIndoorAirC: 'Theta_Max_Av' } },
  /** A machine that also heats water (AMB-291). */
  heatingBesideWater: { matrix: AIR_AIR_HEATING_MATRIX, end: '_Ch', air: 'Air_Extrait_Air_Recycle', temperatures: '_Ch', coefficient: 'cop', written: 'Performance_Ch', pivot: 'Val_Cop_Ch', best: 2.8,
    declared: 'Statut_Fonct_Part_Ch', limits: { minimumOutdoorAirC: 'Theta_Min_Am_Ch', maximumIndoorAirC: 'Theta_Max_Av_Ch' } },
  cooling: { matrix: AIR_AIR_COOLING_MATRIX, end: '_Fr', temperatures: '_Fr', coefficient: 'eer', written: 'EER', pivot: 'Val_EER', best: 2.16,
    limits: { maximumOutdoorAirC: 'Theta_Max_Am', minimumIndoorAirC: 'Theta_Min_Av' } },
  /** A machine that cools water (AMB-352). */
  coolingWater: { matrix: WATER_COOLING_MATRIX, end: '_Fr', air: 'Air_Eau', temperatures: '_Fr', coefficient: 'eer', written: 'EER', pivot: 'Val_EER', best: WATER_COOLING_MATRIX.defaultPivotEer,
    limits: { maximumOutdoorAirC: 'Theta_Max_Am', minimumWaterC: 'Theta_Min_Av' } },
  /** The same for a machine that also heats a tank, whose fields have other names. */
  coolingWaterBesideTank: { matrix: WATER_COOLING_MATRIX, end: '_Fr', air: 'Air_Eau', temperatures: '_Fr', coefficient: 'eer', written: 'Performance_Fr', pivot: 'Val_Cop_Fr', best: WATER_COOLING_MATRIX.defaultPivotEer,
    declared: 'Statut_Fonct_Part_Fr', limits: { maximumOutdoorAirC: 'Theta_Max_Am_Fr', minimumWaterC: 'Theta_Min_Av_Fr' } }
} as const
type ModeOfUnit = typeof modes[keyof typeof modes] & { readonly air?: string, readonly declared?: string }

/** The measured part of the table (Tableaux 153 and 198), or the pivot alone. `power` is the useful power at the pivot, W. */
function performanceOf(records: Records, machine: XmlNode, { matrix, end, air = 'Air_Exterieur_Air_Recycle', temperatures, coefficient, written, pivot, best }: ModeOfUnit) {
  const name = coefficient.toUpperCase(), status = records.number(machine, 'Statut_Donnee' + end)
  if (status === 2) {
    const choice = records.number(machine, 'Statut_Val_Pivot' + end), value = records.number(machine, pivot), watts = 1000 * (records.amount(machine, 'Val_Pabs' + end) ?? 0)
    if (!positive(watts)) return undefined
    if (choice === 1 && positive(value)) return { power: watts * value, performance: { kind: 'DECLARED_' + name, [`declared${coefficient === 'cop' ? 'Cop' : 'Eer'}Pivot`]: value, absorbedPowerPivotW: watts } }
    return choice === 2 ? { power: watts * best, performance: { kind: 'SOURCE_DEFAULT_' + name, absorbedPowerPivotW: watts } } : undefined
  }
  const chosen = (side: 'Aval' | 'Amont') => (records.number(machine, `Theta_${side}_${air}${temperatures}`) ?? 0) - 1
  const rows = matrix.selections!.downstream[chosen('Aval')], columns = matrix.selections!.upstream[chosen('Amont')]
  if (status !== 1 || !rows || !columns) return undefined
  const cell = tables(records, machine, end, [matrix.downstreamC.length, matrix.upstreamC.length], written), cells = rows.map(row => columns.map(column => cell(row, column))), middle = cell(matrix.pivotRow, matrix.pivotColumn)
  if (!middle || cells.flat().includes(undefined)) return undefined
  return { power: middle.cop * middle.watts, performance: { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: columns.map(column => matrix.upstreamC[column]),
    indoorAirTemperaturesC: rows.map(row => matrix.downstreamC[row]), [coefficient]: cells.map(row => row.map(item => item!.cop)),
    absorbedPowerW: cells.map(row => row.map(item => item!.watts)), performanceStatus: cells.map(row => row.map(item => item!.status)) } }
}

function limitsOf(records: Records, machine: XmlNode, { end, limits }: ModeOfUnit) {
  const selector = ['NONE', 'EITHER', 'BOTH'][records.number(machine, 'Lim_Theta' + end) ?? 0]
  if (!selector || selector === 'NONE') return selector && { selector }
  const values = Object.entries(limits).map(([key, name]) => [key, records.number(machine, name)] as const)
  return values.some(([, value]) => value === undefined) ? undefined : { selector, ...Object.fromEntries(values) }
}

/** One mode of the machine, with its useful power at the pivot. */
export function modeOf(records: Records, machine: XmlNode, mode: ModeOfUnit) {
  const read = performanceOf(records, machine, mode), limits = limitsOf(records, machine, mode)
  const compressor = compressorIn(records, machine, mode.end, mode.declared ?? 'Valeur_Declaree_Defaut' + mode.end)
  return read && limits && compressor && { power: read.power, performance: read.performance, block: { compressor, limits } }
}

/** The part of a home in a machine: the same ratios with less power (AMB-261). */
function scaled(performance: Readonly<Record<string, unknown>>, part: number) {
  const { absorbedPowerW: cells, absorbedPowerPivotW: watts } = performance as { absorbedPowerW?: readonly (readonly number[])[], absorbedPowerPivotW?: number }
  return { ...performance, ...(cells ? { absorbedPowerW: cells.map(row => row.map(value => value * part)) } : { absorbedPowerPivotW: watts! * part }) }
}

/**
 * The auxiliaries of a reversible machine are those of its heating mode (Annexe III §8.23.3.6.1). A written share of 0 can be the default
 * or a certified value, because the text has two lists of codes. A machine whose cooling is written with 2 uses the list where 2 is the default.
 */
function auxiliariesOfBoth(reading: Reading, machine: XmlNode) {
  const { records, approximated } = reading, is = (name: string, value: number) => records.number(machine, name) === value
  if (!is('Statut_Taux_Ch', 0) || !is('Taux_Ch', 0) || !is('Statut_Taux_Fr', 2)) {
    // Status 2 is the default of 2 %, whatever share stands beside it (AMB-273).
    if (!is('Statut_Taux_Ch', 2) || !positive(records.amount(machine, 'Taux_Ch'))) return auxiliariesOf(reading, machine, '_Ch')
    approximated.add('AUXILIARY_DEFAULT')
    return { status: 'SOURCE_DEFAULT' }
  }
  approximated.add('AUXILIARY_ZERO')
  return { status: 'CERTIFIED', ratio: 0 }
}

/** One machine, or the part of a home in it. The ratios by temperature hold below 100 kW (Annexe III pages 763 and 766). */
function machineOf(reading: Reading, machine: XmlNode, part: number): Omit<OtherReversibleMachine, 'generatorId'> | undefined {
  const { records, blockers } = reading, heating = modeOf(records, machine, modes.heating), cooling = modeOf(records, machine, modes.cooling)
  const idleRatio = auxiliariesOfBoth(reading, machine), fits = [fitsEmitters(reading, machine, '_Ch', [4]), fitsEmitters(reading, machine, '_Fr', [4])].every(Boolean)
  if (!heating || !cooling || !idleRatio || heating.block.compressor.kind !== cooling.block.compressor.kind || heating.power >= 1e5) return void blockers.add('HEAT_PUMP_VALUES')
  if (!fits) return undefined
  return { identicalMachines: 1, idleRatio,
    heating: { performance: { ...scaled(heating.performance, part), nominalHeatingPowerAt7W: heating.power * part }, ...heating.block },
    cooling: { performance: scaled(cooling.performance, part), nominalCoolingPowerW: cooling.power * part, ...auxiliariesOfCooling(reading, machine), ...cooling.block } } as unknown as Omit<OtherReversibleMachine, 'generatorId'>
}

/** The machines of one generation, each as the part of one home. Those without priority share each demand by their power. */
function machinesIn(reading: Reading, { machines, homes }: Behind, shared: boolean, generatorId: string) {
  const [first, ...others] = machines.map(machine => machineOf(reading, machine, shared ? countOf(reading.records, machine) / homes : 1))
  if (!first || others.includes(undefined)) return undefined
  return { generatorId, ...first, ...(others.length ? { others: others.map((other, i) => ({ generatorId: `${generatorId}-${i + 2}`, ...other! })) } : {}) }
}

/** The names of a generation. One that serves several groups has the same in each. */
function namesOf({ records, sharing }: Reading, { generation, toOthers }: Behind, names: Names, place: number) {
  if (toOthers) { const generationId = `${sharing!.generationId}-air-${records.number(generation, 'Index')}`; return { generationId, generatorId: generationId + '-machine' } }
  const end = place ? `-${place + 1}` : ''
  return { generationId: names.generationId + end, generatorId: names.generatorId + end }
}

/** All machines of a home. */
function generatorOf(reading: Reading, { behind, shared }: Plant, names: Names, fans: IndoorUnitFans | undefined) {
  const several = behind.length > 1 || behind.some(({ toOthers }) => toOthers)
  const all = behind.map((item, place) => {
    const { generationId, generatorId } = namesOf(reading, item, names, place), read = machinesIn(reading, item, shared || several, generatorId)
    return read && { generationId, ...read, ...(several ? { share: item.share } : {}), ...(item.toOthers ? { homes: item.homes } : {}) }
  })
  const [first, ...more] = all
  if (!first || more.includes(undefined)) return undefined
  const { generationId, generatorId, others, ...machine } = first
  // With several generations each coil names its own (AMB-271).
  const coils = more.length ? fans?.modulatedCoils?.map((coil, i) => ({ ...coil, generationId: all[behind.findIndex(({ units }) => units.includes(i))]!.generationId })) : undefined
  return { kind: 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE', groupId: names.groupId, generationId, generatorId, service: 'HEATING_AND_COOLING', category: 'REVERSIBLE',
    technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR', indoorUnits: fans ? 'DUCTED' : 'NON_DUCTED', outdoorUnit: 'NON_DUCTED', ...machine, ...(fans ? { indoorFans: coils ? { ...fans, modulatedCoils: coils } : fans } : {}),
    ...(others ? { others } : {}), ...(more.length ? { otherGenerations: more } : {}) }
}

/** What the units declare, but for their fans. `alone`: each gives all the heat of its rooms. `cold` has the classes that the cooling may have. */
export function unitOf(records: Records, unit: XmlNode, alone = true, cold: readonly number[] = [2]) {
  const spatialClass = spatialClasses[(records.number(unit, 'Classe_Variation_Spatiale_Chaud') ?? 0) - 1]
  const heating = temporalControlOf(records, unit, 'Chaud'), cooling = temporalControlOf(records, unit, 'Froid')
  // Typology 1 blows air, in Tableau 85 and in Tableau 86. Class 2 of the cooling is B, which blows air too (Tableau 84).
  const known = ['Is_emetteur_chaud', 'Typologie_Emetteur_Chaud', 'Typologie_Emetteur_Froid', 'Rat_t_fr', ...(alone ? ['Rat_t_ch'] : [])].every(name => records.number(unit, name) === 1) &&
    cold.includes(records.number(unit, 'Classe_Variation_Spatiale_Froid') ?? 0) && positive(records.number(unit, 'Rat_s_fr')) &&
    records.off(unit, 'Per_dos', 'Carac_Haut_Plafond', 'detection_presence')
  if (!known || (spatialClass !== 'B2' && spatialClass !== 'C') || !heating || !cooling) return undefined
  return { heating: { spatialClass, ceilingBand: 'BELOW_4', temporalControl: heating }, cooling: { spatialClass: 'B', ceilingBand: 'BELOW_4', temporalControl: cooling } }
}

/** The reversible machines of the generation, on outdoor air and without ducts to it. */
export function reversiblesOf(records: Records, generation: XmlNode): readonly XmlNode[] | undefined {
  const machines = records.child(generation, 'Generateur_Collection')?.children ?? []
  const sources = records.list(generation, 'Source_Amont_Collection', 'Source_Amont')
  const outdoor = (machine: XmlNode) => ['_Ch', '_Fr'].map(end => sources.find(item => records.number(item, 'Index') === (records.number(machine, 'Id_Source_Amont' + end) ?? Number.NaN)))
    .every(air => records.number(air, 'Id_Fl_Amont') === 2 && records.number(air, 'Source_Amont_Air') === 1 && records.off(air, 'Pvent_Gaine'))
  // Page 1705 of Annexe III gives this name to a reversible machine, with the numbers of Tableau 146.
  const known = machines.length > 0 && machines.every(machine => machine.name === 'Generateur_Thermodynamique_Elec_Autre' && records.number(machine, 'Sys_Thermo') === 2 && outdoor(machine))
  return known && !tanksOf(records, generation).length ? machines : undefined
}

const once = (items: readonly XmlNode[]) => [...new Set(items)]
const same = (items: readonly XmlNode[], others: readonly XmlNode[]) => items.every((item, i) => item === others[i])

/** One generation behind the units, with the part of the heat and of the cold that its units give (AMB-271). */
interface Behind { readonly generation: XmlNode, readonly machines: readonly XmlNode[], readonly share: { readonly heating: number, readonly cooling: number }
  /** The places of its units. */ readonly units: readonly number[]
  /** The homes that its machines serve, as one machine for each or together. */ readonly homes: number, /** Another group hangs on it too. */ readonly toOthers: boolean }
interface Plant { readonly behind: readonly Behind[], /** One generation whose machines serve all homes of the group, and nobody else (AMB-261). */ readonly shared: boolean
  readonly water: readonly XmlNode[], /** The power of each sort of heater in one home, W. */ readonly powers: readonly number[] }

const countOf = (records: Records, item: XmlNode) => records.number(item, 'Rdim') ?? Number.NaN
const whole = { heating: 1, cooling: 1 }

/** AMB-271: each generation has the units that hang on it. Several machines of one must have no order. */
function generationsOfUnits({ records, homes, flats, sharing }: Reading, units: readonly XmlNode[], warm: readonly XmlNode[]): Plant['behind'] | undefined {
  const part = (name: string, items: readonly XmlNode[]) => items.reduce((sum, item) => sum + (records.number(item, name) ?? Number.NaN), 0)
  const behind = once(warm).map((generation): Behind | undefined => {
    const machines = reversiblesOf(records, generation), own = units.filter((_, i) => warm[i] === generation), toOthers = sharing?.generations.has(generation) ?? false
    const known = machines?.every(item => Number.isInteger(countOf(records, item)) && countOf(records, item) > 0) && (machines.length === 1 || records.number(generation, 'Type_Priorite') === 1)
    return known && machines ? { generation, machines, toOthers, homes: toOthers ? sharing!.homes : homes, units: units.flatMap((_, i) => warm[i] === generation ? [i] : []), share: { heating: part('Rat_s_ch', own) / part('Rat_s_ch', units), cooling: part('Rat_s_fr', own) / part('Rat_s_fr', units) } } : undefined
  })
  return flats && behind.every((item): item is Behind => item !== undefined) ? behind : undefined
}

/** The machines of the homes: one for each, written once with their number or once for each, or some that serve all flats of the building, or several generations. */
function machinesOf(reading: Reading, units: readonly XmlNode[], warm: readonly XmlNode[]): Pick<Plant, 'behind' | 'shared'> | undefined {
  const { records, homes, flats, sharing } = reading, generations = once(warm), all = generations.map(item => reversiblesOf(records, item)), [machines] = all, generation = generations[0]!
  if (!machines || all.includes(undefined)) return undefined
  if (!generations.some(item => sharing?.generations.has(item))) {
    const only = { generation, machines, share: whole, units: units.map((_, i) => i), homes, toOthers: false }
    if (machines.length === 1 && alike(generations) && all.reduce((sum, item) => sum + countOf(records, item![0]!), 0) === homes) return { behind: [only], shared: false }
    // Without priority the machines share each demand by their power. A cascade of several would need their order.
    const together = machines.every(item => Number.isInteger(countOf(records, item)) && countOf(records, item) > 0) && records.number(generation, 'Type_Priorite') === 1
    if (generations.length === 1) return flats && homes > 1 && together ? { behind: [only], shared: true } : undefined
  }
  const behind = generationsOfUnits(reading, units, warm)
  return behind && { behind, shared: false }
}

/** The generations of the units and of the heaters, with nothing else in the building but one that heats water. */
function plantOf(reading: Reading, units: readonly XmlNode[], heaters: readonly HeatersBeside[]): Plant | undefined {
  const { records, homes } = reading, index = records.number(records.building, 'Index'), all = records.list(records.input, 'Generation_Collection', 'Generation')
  const own = all.filter(item => index !== undefined && records.number(item, 'Id_Bat') === index)
  // `Id_Bat` says where a generation stands (p. 666). The machines of a building may stand outside it.
  const behind = (emitters: readonly XmlNode[], side: 'Chaud' | 'Froid', from: readonly XmlNode[]) => emitters.map(item => generationOf(records, item, from, side))
  const warm = behind(units, 'Chaud', all), cold = behind(units, 'Froid', all), electric = heaters.map(({ emitters }) => behind(emitters, 'Chaud', own))
  if ([...warm, ...cold, ...electric.flat()].some(item => item === undefined)) return undefined
  const generations = once(warm as XmlNode[]), sorts = electric.map(items => once(items as XmlNode[])), others = sorts.flat(), water = own.filter(item => tanksOf(records, item).length > 0)
  const found = machinesOf(reading, units, warm as XmlNode[]), powers = sorts.map(items => items.map(item => powerOf(records, item)))
  // One that stands outside must not serve another building too.
  const alone = generations.every(item => own.includes(item)) || records.list(records.input, 'Batiment_Collection', 'Batiment').length === 1
  if (!found || !alone || !same(cold as XmlNode[], warm as XmlNode[]) || !sorts.every(items => alike(items)) || once(others).length !== others.length || powers.flat().includes(undefined) || !water.length ||
      own.some(item => !water.includes(item) && !generations.includes(item) && !others.includes(item))) return undefined
  return { ...found, water, powers: powers.map(items => 1000 * items.reduce<number>((sum, power) => sum + power!, 0) / homes) }
}

/** Type_Pgrm_Fr of Annexe III Tableau 93, and a machine which follows its emitters. */
export function coolingProgrammeOf({ records, blockers }: Reading, generation: XmlNode) {
  const kind = ['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'NO_CLOCK'][(records.number(records.group, 'Type_Pgrm_Fr') ?? 0) - 1]
  return kind && records.number(generation, 'Type_Gestion_Froid_Gen') === 2 ? { kind } : void blockers.add('HEATING_PROGRAMME')
}

/** The part of the floor which the units serve, and what both sorts of emitters declare. */
function emittersOf(reading: Reading) {
  const { records, approximated, blockers } = reading
  const emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), cools = (item: XmlNode) => records.number(item, 'Is_emetteur_froid') === 1
  const units = emitters.filter(cools), heaters = heatersBeside(reading, emitters.filter(item => !cools(item))), [unit] = units
  const part = (item: XmlNode) => records.number(item, 'Rat_s_ch')
  const read = unit && unitOf(records, unit), fans = fansOf(reading, units)
  if (!read || !fans || !alike(units, 'Id_Dist_1re', ...ofFans)) return void blockers.add('AIR_CONDITIONED')
  const raised = raisedBy(emitters.map(part))
  if (raised === undefined || !heaters) return void blockers.add('HEATING_EMITTERS')
  if (raised > 1) approximated.add('ROOMS_WITHOUT_EMITTER')
  if (heaters.length > 1) approximated.add('SORTS_OF_HEATERS')
  return { units, unit: read, fans: fans === 'NONE' ? undefined : fans, heaters: heaters.map(item => ({ ...item, part: item.part * raised })),
    share: heaters.length ? raised * units.reduce((sum, item) => sum + part(item)!, 0) : 1 }
}

/** What the report says of the machines and the fans. */
function noteOf({ mapped, approximated }: Reading, { behind, shared }: Plant, fans: IndoorUnitFans | undefined): void {
  const several = behind.length > 1 || behind.some(({ toOthers }) => toOthers)
  mapped.add(shared ? 'SHARED_AIR_MACHINES' : 'AIR_UNITS')
  if (shared) approximated.add('AIR_MACHINES_SHARED')
  if (several) approximated.add('AIR_GENERATIONS')
  if (fans) approximated.add(fans.modulatedCoils ? 'INDOOR_FANS_MODULATED' : 'INDOOR_FANS')
  approximated.add('AIR_UNIT_ROOMS')
}

/** What all generations say alike of their hours and their connection. */
function controlsOf(reading: Reading, behind: readonly Behind[]) {
  const all = behind.map(({ generation }) => ({ programme: programmeOf(reading, generation), cooling: coolingProgrammeOf(reading, generation) })), [first] = all
  if (!first?.programme || !first.cooling) return undefined
  if (all.some(item => JSON.stringify(item) !== JSON.stringify(first))) return void reading.blockers.add('HEATING_PROGRAMME')
  return { programme: first.programme, cooling: first.cooling }
}

/** At most 100 m² for each unit (Annexe III page 531). The file does not say how many there are, and their number changes no result. */
export const equalUnits = (areaM2: number) => { const count = Math.ceil(areaM2 / 100); return Array.from({ length: count }, () => areaM2 / count) }

/** The cooling side of indoor units that serve the same rooms in summer, with a year that starts without cooling (Eqs. 87 and 845). */
export function coolingSide({ id, zoneId, groupId }: Names, { generatorId, generationId }: { readonly generatorId: string, readonly generationId: string }, unit: object, programming: object, servedAreasM2: readonly number[]) {
  const carry = { generatorId, generationId, remainingEnergy: 0 }
  return {
    cooling: { emitter: { kind: 'SINGLE_NON_DUCTED_AIR_COOLING', ...unit, ...wholeGroup, servedAreasM2 }, programming, distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0' },
    coolingLink: { kind: 'REVERSIBLE_AIR_TO_AIR_HP_COOLING', systemId: id + '-cooling', zoneId, groupId, generatorId, generationId,
      dependencies: { heating: 'SAME_AIR_TO_AIR_HEAT_PUMP', ventilation: 'NONE', recirculation: 'NONE', dehumidification: 'NONE', recoveredHeat: 'NONE' } },
    start: { thc: { carry, undersizedHours: 0, cooling: { carry, effective: { utcDay: 0, authorized: false }, restartTarget: 100, undersizedHours: 0 } } }
  }
}
const wholeGroup = { servedAreaRatio: 1, servedEnergyRatio: 1, complementaryEmitters: 'NONE', localFans: 'NONE', backLoss: 'NONE' }

/** The reversible machine and the water heater of each home, or undefined after naming what is in the way. */
export function airUnitsOf(reading: Reading, names: Names, hotWater: HotWater): Installed | undefined {
  const { blockers, sharing } = reading, { id, groupId } = names, emitters = emittersOf(reading)
  if (!emitters) return undefined
  const plant = plantOf(reading, emitters.units, emitters.heaters)
  if (!plant) return void blockers.add('HEATING_SYSTEM')
  const generator = generatorOf(reading, plant, names, emitters.fans), water = waterHeatersOf(reading, plant.water, names, hotWater), controls = controlsOf(reading, plant.behind)
  if (!generator || !water || !controls) return undefined
  noteOf(reading, plant, emitters.fans)
  const { unit, heaters, share } = emitters, { programme, cooling } = controls
  const idOf = { bathrooms: id + '-bathroom', outOfReach: id + '-other-room' }
  const heaterOf = ({ place, heater }: HeatersBeside, i: number) => [place, { ...heater, source: file, generator: { kind: 'DIRECT_JOULE', service: 'HEATING', groupId,
    generatorId: idOf[place] + '-heater', generationId: idOf[place] + '-generation', nominalPower: plant.powers[i]! } }] as const
  const component = (areaM2: number) => {
    const servedAreasM2 = equalUnits(areaM2 * share), outOfReachM2 = areaM2 * (heaters[1]?.part ?? 0), bathroomsM2 = areaM2 - servedAreasM2.reduce((sum, area) => sum + area, 0) - outOfReachM2
    return { id: 'air-units', kind: 'REVERSIBLE_AIR_TO_AIR_HEAT_PUMP', generator, distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0',
      emitter: heaters.length ? { kind: 'NON_DUCTED_AIR_UNITS_AND_BATHROOM_HEATERS', groupId, unit: unit.heating, servedAreasM2, bathroomsM2, ...(outOfReachM2 ? { outOfReachM2 } : {}),
        heaters: Object.fromEntries(heaters.map(heaterOf)) }
        : { kind: 'SINGLE_NON_DUCTED_AIR', ...unit.heating, ...wholeGroup, presenceDetection: 'NONE', servedAreasM2 },
      ...coolingSide(names, generator, unit.cooling, cooling, servedAreasM2)
    } as unknown as ReversibleAirToAirHeatPumpComponent
  }
  // Whatever this group has together with another must be one of these generations.
  const sharesRead = [...sharing?.generations ?? []].every(item => plant.behind.some(({ generation }) => generation === item))
  return { programme, sharesRead, equipment: { heating: 'HEAT_PUMP', domesticHotWater: 'HEAT_PUMP_STORAGE', cooling: 'REVERSIBLE_AIR_TO_AIR_HP_COOLING' },
    services: { HEATING: 'air-units', COOLING: 'air-units', DOMESTIC_HOT_WATER: 'hot-water' }, described: ['Air-to-air machine and its indoor units', waterWords(water)],
    start: (study: SummerStudy) => {
      const { start, state } = startOf(water, study)
      return { components: [component(meanHome(study.building).zones[0]!.groups[0]!.area), { id: 'hot-water', kind: 'THERMODYNAMIC_WATER_HEATER', system: water, start }], state }
    } }
}
