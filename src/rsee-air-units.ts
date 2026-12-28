// A reversible air-to-air machine of a study file, for Th-C (AMB-186): its indoor units serve every room, or every room
// but those with electric heaters of their own.
//
// The file gives the part of the floor of each emitter, and the share of the heat of its rooms that it gives. Where every
// such share is 1, no two emitters share a room, and that is the only case which is read here (Annexe III §8.2.3, page 532).
//
// A building of flats may have machines that serve all of them (AMB-261). Its indoor units may have ducts and fans of their own (AMB-262).
import { alike, raisedBy } from './rsee-row.js'
import type { XmlNode } from './rsee-xml.js'
import type { Records } from './rsee-records.js'
import {
  auxiliariesOf, compressorIn, emissionOf, file, fitsEmitters, generationOf, positive, programmeOf, spatialClasses, tables, tanksOf, temporalControlOf,
  type HotWater, type Installed, type Names, type Reading, type SummerStudy
} from './rsee-equipment.js'
import { powerOf, startOf, waterHeatersOf, waterWords } from './rsee-heaters.js'
import { meanHome } from './method/authoring/mean-home.js'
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
    limits: { maximumOutdoorAirC: 'Theta_Max_Am', minimumIndoorAirC: 'Theta_Min_Av' } }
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
  const cell = tables(records, machine, end, written), cells = rows.map(row => columns.map(column => cell(row, column))), middle = cell(matrix.pivotRow, matrix.pivotColumn)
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
  if (!is('Statut_Taux_Ch', 0) || !is('Taux_Ch', 0) || !is('Statut_Taux_Fr', 2)) return auxiliariesOf(reading, machine, '_Ch')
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
    cooling: { performance: scaled(cooling.performance, part), nominalCoolingPowerW: cooling.power * part, ...cooling.block } } as unknown as Omit<OtherReversibleMachine, 'generatorId'>
}

/** All machines of a home. Those that serve the whole building share each demand by their power. */
function generatorOf(reading: Reading, { machines, shared }: Plant, { groupId, generationId, generatorId }: Names, fans: IndoorUnitFans | undefined) {
  const { records, homes } = reading, partIn = (machine: XmlNode) => shared ? records.number(machine, 'Rdim')! / homes : 1
  const [first, ...others] = machines.map(machine => machineOf(reading, machine, partIn(machine)))
  if (!first || others.includes(undefined)) return undefined
  return { kind: 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE', groupId, generationId, generatorId, service: 'HEATING_AND_COOLING', category: 'REVERSIBLE',
    technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR', indoorUnits: fans ? 'DUCTED' : 'NON_DUCTED', outdoorUnit: 'NON_DUCTED', ...first, ...(fans ? { indoorFans: fans } : {}),
    ...(others.length ? { others: others.map((other, i) => ({ generatorId: `${generatorId}-${i + 2}`, ...other! })) } : {}) }
}

const speeds = ['P_VCV_gv', 'P_VCV_mv', 'P_VCV_pv', 'P_VCV_spv']
/**
 * The fans of all units, for one home (AMB-262). The power of an emitter is that of all its units (Eqs. 812 and 815). Fans that people
 * set by hand (1) are not calculated, nor a coil with a modulated flow of water (`Id_Regul_Batt` 0), which has another temperature.
 */
function fansOf({ records, homes }: Reading, units: readonly XmlNode[]): IndoorUnitFans | 'NONE' | undefined {
  const [unit] = units, kind = records.number(unit, 'Gest_vcv') ?? 0
  if (kind === 0) return units.every(item => records.off(item, ...speeds)) ? 'NONE' : undefined
  const slow = kind === 2 && records.number(unit, 'I_spv') === 1
  const watts = (name: string) => units.reduce((sum, item) => sum + (records.amount(item, name) ?? Number.NaN), 0) / homes
  const powers = { highSpeedW: watts('P_VCV_gv'), middleSpeedW: watts('P_VCV_mv'), lowSpeedW: watts('P_VCV_pv'), ...(slow ? { veryLowSpeedW: watts('P_VCV_spv') } : {}) }
  const known = (kind === 2 || kind === 3) && records.number(unit, 'Id_Regul_Batt') === 1 && Object.values(powers).every(positive)
  return known ? { control: kind === 2 ? 'NEVER_STOPS' : 'STOPS_WITHOUT_NEED', ...powers } : undefined
}

/** What the units declare, but for their fans. */
function unitOf(records: Records, unit: XmlNode) {
  const spatialClass = spatialClasses[(records.number(unit, 'Classe_Variation_Spatiale_Chaud') ?? 0) - 1]
  const heating = temporalControlOf(records, unit, 'Chaud'), cooling = temporalControlOf(records, unit, 'Froid')
  // Typology 1 blows air, in Tableau 85 and in Tableau 86. Class 2 of the cooling is B, which blows air too (Tableau 84).
  const known = ['Is_emetteur_chaud', 'Typologie_Emetteur_Chaud', 'Typologie_Emetteur_Froid', 'Rat_t_ch', 'Rat_t_fr'].every(name => records.number(unit, name) === 1) &&
    records.number(unit, 'Classe_Variation_Spatiale_Froid') === 2 && positive(records.number(unit, 'Rat_s_fr')) &&
    records.off(unit, 'Per_dos', 'Carac_Haut_Plafond', 'detection_presence')
  if (!known || (spatialClass !== 'B2' && spatialClass !== 'C') || !heating || !cooling) return undefined
  return { heating: { spatialClass, ceilingBand: 'BELOW_4', temporalControl: heating }, cooling: { spatialClass: 'B', ceilingBand: 'BELOW_4', temporalControl: cooling } }
}

/** The reversible machines of the generation, on outdoor air and without ducts to it. */
function reversiblesOf(records: Records, generation: XmlNode): readonly XmlNode[] | undefined {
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

interface Plant { readonly generation: XmlNode, readonly machines: readonly XmlNode[], /** The machines serve all homes. */ readonly shared: boolean, readonly water: readonly XmlNode[], readonly power: number }

/** The machines of the homes: one for each, written once with their number or once for each, or some that serve all flats of the building. */
function machinesOf({ records, homes, flats, sharing }: Reading, generations: readonly XmlNode[]): Pick<Plant, 'machines' | 'shared'> | undefined {
  const all = generations.map(item => reversiblesOf(records, item)), [machines] = all, count = (item: XmlNode) => records.number(item, 'Rdim') ?? Number.NaN
  if (!machines || all.includes(undefined)) return undefined
  if (machines.length === 1 && alike(generations) && all.reduce((sum, item) => sum + count(item![0]!), 0) === homes) return { machines, shared: false }
  // Without priority the machines share each demand by their power. A cascade of several would need their order.
  const together = machines.every(item => Number.isInteger(count(item)) && count(item) > 0) && records.number(generations[0], 'Type_Priorite') === 1
  return generations.length === 1 && flats && homes > 1 && !sharing?.generations.has(generations[0]!) && together ? { machines, shared: true } : undefined
}

/** The generations of the units and of the heaters, with nothing else in the building but one that heats water. */
function plantOf(reading: Reading, units: readonly XmlNode[], heaters: readonly XmlNode[]): Plant | undefined {
  const { records, homes } = reading, index = records.number(records.building, 'Index'), all = records.list(records.input, 'Generation_Collection', 'Generation')
  const own = all.filter(item => index !== undefined && records.number(item, 'Id_Bat') === index)
  // `Id_Bat` says where a generation stands (p. 666). The machines of a building may stand outside it.
  const behind = (emitters: readonly XmlNode[], side: 'Chaud' | 'Froid', from: readonly XmlNode[]) => emitters.map(item => generationOf(records, item, from, side))
  const warm = behind(units, 'Chaud', all), cold = behind(units, 'Froid', all), electric = behind(heaters, 'Chaud', own)
  if ([...warm, ...cold, ...electric].some(item => item === undefined)) return undefined
  const generations = once(warm as XmlNode[]), others = once(electric as XmlNode[]), water = own.filter(item => tanksOf(records, item).length > 0)
  const found = machinesOf(reading, generations), powers = others.map(item => powerOf(records, item))
  // One that stands outside must not serve another building too.
  const alone = generations.every(item => own.includes(item)) || records.list(records.input, 'Batiment_Collection', 'Batiment').length === 1
  if (!found || !alone || !same(cold as XmlNode[], warm as XmlNode[]) || !alike(others) || powers.includes(undefined) || !water.length ||
      own.some(item => !water.includes(item) && !generations.includes(item) && !others.includes(item))) return undefined
  return { ...found, generation: generations[0]!, water, power: 1000 * powers.reduce<number>((sum, power) => sum + power!, 0) / homes }
}

/** Type_Pgrm_Fr of Annexe III Tableau 93, and a machine which follows its emitters. */
function coolingProgrammeOf({ records, blockers }: Reading, generation: XmlNode) {
  const kind = ['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'NO_CLOCK'][(records.number(records.group, 'Type_Pgrm_Fr') ?? 0) - 1]
  return kind && records.number(generation, 'Type_Gestion_Froid_Gen') === 2 ? { kind } : void blockers.add('HEATING_PROGRAMME')
}

/** The part of the floor which the units serve, and what both sorts of emitters declare. */
function emittersOf(reading: Reading) {
  const { records, approximated, blockers } = reading
  const emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), cools = (item: XmlNode) => records.number(item, 'Is_emetteur_froid') === 1
  const units = emitters.filter(cools), heaters = emitters.filter(item => !cools(item)), [unit] = units, [heater] = heaters
  const part = (item: XmlNode) => records.number(item, 'Rat_s_ch')
  const read = unit && unitOf(records, unit), fans = fansOf(reading, units), beside = heater && records.off(heater, 'detection_presence') ? emissionOf(records, heater, 1) : undefined
  if (!read || !fans || !alike(units, 'Id_Dist_1re', ...speeds)) return void blockers.add('AIR_CONDITIONED')
  const raised = raisedBy(emitters.map(part))
  if (raised === undefined || !alike(heaters, 'Id_Dist_1re') || (heater && !beside)) return void blockers.add('HEATING_EMITTERS')
  if (raised > 1) approximated.add('ROOMS_WITHOUT_EMITTER')
  return { units, heaters, unit: read, fans: fans === 'NONE' ? undefined : fans, heater: beside?.emission, share: heater ? raised * units.reduce((sum, item) => sum + part(item)!, 0) : 1 }
}

/** At most 100 m² for each unit (Annexe III page 531). The file does not say how many there are, and their number changes no result. */
export const equalUnits = (areaM2: number) => { const count = Math.ceil(areaM2 / 100); return Array.from({ length: count }, () => areaM2 / count) }

/** The reversible machine and the water heater of each home, or undefined after naming what is in the way. */
export function airUnitsOf(reading: Reading, names: Names, hotWater: HotWater): Installed | undefined {
  const { mapped, approximated, blockers } = reading, { id, groupId, generatorId, generationId } = names, emitters = emittersOf(reading)
  if (!emitters) return undefined
  const plant = plantOf(reading, emitters.units, emitters.heaters)
  if (!plant) return void blockers.add('HEATING_SYSTEM')
  const generator = generatorOf(reading, plant, names, emitters.fans), water = waterHeatersOf(reading, plant.water, names, hotWater)
  const programme = programmeOf(reading, plant.generation), cooling = coolingProgrammeOf(reading, plant.generation)
  if (!generator || !water || !programme || !cooling) return undefined
  mapped.add(plant.shared ? 'SHARED_AIR_MACHINES' : 'AIR_UNITS')
  if (plant.shared) approximated.add('AIR_MACHINES_SHARED')
  if (emitters.fans) approximated.add('INDOOR_FANS')
  approximated.add('AIR_UNIT_ROOMS')
  const { unit, heater, share } = emitters, full = { servedAreaRatio: 1, servedEnergyRatio: 1, complementaryEmitters: 'NONE', localFans: 'NONE', backLoss: 'NONE' }
  const carry = { generatorId, generationId, remainingEnergy: 0 }
  const component = (areaM2: number) => {
    const servedAreasM2 = equalUnits(areaM2 * share), bathroomsM2 = areaM2 - servedAreasM2.reduce((sum, area) => sum + area, 0)
    return { id: 'air-units', kind: 'REVERSIBLE_AIR_TO_AIR_HEAT_PUMP', generator, distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0',
      emitter: heater ? { kind: 'NON_DUCTED_AIR_UNITS_AND_BATHROOM_HEATERS', groupId, unit: unit.heating, servedAreasM2, bathroomsM2,
        heaters: { bathrooms: { convectionCategory: 'WALL_RADIANT', ...heater, source: file, generator: { kind: 'DIRECT_JOULE', service: 'HEATING', groupId,
          generatorId: id + '-bathroom-heater', generationId: id + '-bathroom-generation', nominalPower: plant.power } } } }
        : { kind: 'SINGLE_NON_DUCTED_AIR', ...unit.heating, ...full, presenceDetection: 'NONE', servedAreasM2 },
      cooling: { emitter: { kind: 'SINGLE_NON_DUCTED_AIR_COOLING', ...unit.cooling, ...full, servedAreasM2 }, programming: cooling, distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0' },
      coolingLink: { kind: 'REVERSIBLE_AIR_TO_AIR_HP_COOLING', systemId: id + '-cooling', zoneId: names.zoneId, groupId, generatorId, generationId,
        dependencies: { heating: 'SAME_AIR_TO_AIR_HEAT_PUMP', ventilation: 'NONE', recirculation: 'NONE', dehumidification: 'NONE', recoveredHeat: 'NONE' } },
      // Eqs. 87 and 845: the year starts without cooling.
      start: { thc: { carry, undersizedHours: 0, cooling: { carry, effective: { utcDay: 0, authorized: false }, restartTarget: 100, undersizedHours: 0 } } }
    } as unknown as ReversibleAirToAirHeatPumpComponent
  }
  return { programme, equipment: { heating: 'HEAT_PUMP', domesticHotWater: 'HEAT_PUMP_STORAGE', cooling: 'REVERSIBLE_AIR_TO_AIR_HP_COOLING' },
    services: { HEATING: 'air-units', COOLING: 'air-units', DOMESTIC_HOT_WATER: 'hot-water' }, described: ['Air-to-air machine and its indoor units', waterWords(water)],
    start: (study: SummerStudy) => {
      const { start, state } = startOf(water, study)
      return { components: [component(meanHome(study.building).zones[0]!.groups[0]!.area), { id: 'hot-water', kind: 'THERMODYNAMIC_WATER_HEATER', system: water, start }], state }
    } }
}
