// A reversible air-to-air machine of a study file, for Th-C (AMB-186): its indoor units serve every room, or every room
// but those with electric heaters of their own.
//
// The file gives the part of the floor of each emitter, and the share of the heat of its rooms that it gives. Where every
// such share is 1, no two emitters share a room, and that is the only case which is read here (Annexe III §8.2.3, page 532).
import { alike, wholeFloor } from './rsee-row.js'
import type { XmlNode } from './rsee-xml.js'
import type { Records } from './rsee-records.js'
import {
  auxiliariesOf, compressorIn, emissionOf, file, generationOf, positive, programmeOf, spatialClasses, tables, tanksOf, temporalControlOf,
  type HotWater, type Installed, type Names, type Reading, type SummerStudy
} from './rsee-equipment.js'
import { powerOf, startOf, waterHeaterOf } from './rsee-heaters.js'
import { meanHome } from './method/authoring/mean-home.js'
import { AIR_AIR_COOLING_MATRIX } from './method/core/generation/air-to-air-cooling.js'
import { AIR_AIR_HEATING_MATRIX } from './method/core/generation/air-to-air-heat-pump.js'
import type { ReversibleAirToAirHeatPumpComponent } from './method/composition/installation-graph.js'

/** How the file names the two modes, and which limit of the air goes with which side of the machine. */
const modes = {
  heating: { matrix: AIR_AIR_HEATING_MATRIX, end: '_Ch', temperatures: '', coefficient: 'cop', written: 'COP', pivot: 'Val_Cop', best: 2.8,
    limits: { minimumOutdoorAirC: 'Theta_Min_Am', maximumIndoorAirC: 'Theta_Max_Av' } },
  cooling: { matrix: AIR_AIR_COOLING_MATRIX, end: '_Fr', temperatures: '_Fr', coefficient: 'eer', written: 'EER', pivot: 'Val_EER', best: 2.16,
    limits: { maximumOutdoorAirC: 'Theta_Max_Am', minimumIndoorAirC: 'Theta_Min_Av' } }
} as const
type ModeOfUnit = typeof modes[keyof typeof modes]

/** The measured part of the table (Tableaux 153 and 198), or the pivot alone. `power` is the useful power at the pivot, W. */
function performanceOf(records: Records, machine: XmlNode, { matrix, end, temperatures, coefficient, written, pivot, best }: ModeOfUnit) {
  const name = coefficient.toUpperCase(), status = records.number(machine, 'Statut_Donnee' + end)
  if (status === 2) {
    const choice = records.number(machine, 'Statut_Val_Pivot' + end), value = records.number(machine, pivot), watts = 1000 * (records.amount(machine, 'Val_Pabs' + end) ?? 0)
    if (!positive(watts)) return undefined
    if (choice === 1 && positive(value)) return { power: watts * value, performance: { kind: 'DECLARED_' + name, [`declared${coefficient === 'cop' ? 'Cop' : 'Eer'}Pivot`]: value, absorbedPowerPivotW: watts } }
    return choice === 2 ? { power: watts * best, performance: { kind: 'SOURCE_DEFAULT_' + name, absorbedPowerPivotW: watts } } : undefined
  }
  const chosen = (side: 'Aval' | 'Amont') => (records.number(machine, `Theta_${side}_Air_Exterieur_Air_Recycle${temperatures}`) ?? 0) - 1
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
function modeOf(records: Records, machine: XmlNode, mode: ModeOfUnit) {
  const read = performanceOf(records, machine, mode), limits = limitsOf(records, machine, mode)
  const compressor = compressorIn(records, machine, mode.end, 'Valeur_Declaree_Defaut' + mode.end, [4])
  return read && limits && compressor && { power: read.power, performance: read.performance, block: { compressor, limits } }
}

function machineOf(reading: Reading, machine: XmlNode, { groupId, generationId, generatorId }: Names) {
  const { records, blockers } = reading, heating = modeOf(records, machine, modes.heating), cooling = modeOf(records, machine, modes.cooling)
  // The auxiliaries of a reversible machine are those of its heating mode (Annexe III §8.23.3.6.1).
  const idleRatio = auxiliariesOf(reading, machine, '_Ch')
  if (!heating || !cooling || !idleRatio || heating.block.compressor.kind !== cooling.block.compressor.kind) return void blockers.add('HEAT_PUMP_VALUES')
  return { kind: 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE', groupId, generationId, generatorId, service: 'HEATING_AND_COOLING', category: 'REVERSIBLE',
    technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR', indoorUnits: 'NON_DUCTED', outdoorUnit: 'NON_DUCTED', identicalMachines: 1, idleRatio,
    heating: { performance: { ...heating.performance, nominalHeatingPowerAt7W: heating.power }, ...heating.block },
    cooling: { performance: cooling.performance, nominalCoolingPowerW: cooling.power, ...cooling.block } }
}

/** What the units declare. A fan with a power of its own belongs to a ducted unit, whose fans the library does not calculate. */
function unitOf(records: Records, unit: XmlNode) {
  const spatialClass = spatialClasses[(records.number(unit, 'Classe_Variation_Spatiale_Chaud') ?? 0) - 1]
  const heating = temporalControlOf(records, unit, 'Chaud'), cooling = temporalControlOf(records, unit, 'Froid')
  // Typology 1 blows air, in Tableau 85 and in Tableau 86. Class 2 of the cooling is B, which blows air too (Tableau 84).
  const known = ['Is_emetteur_chaud', 'Typologie_Emetteur_Chaud', 'Typologie_Emetteur_Froid', 'Rat_t_ch', 'Rat_t_fr'].every(name => records.number(unit, name) === 1) &&
    records.number(unit, 'Classe_Variation_Spatiale_Froid') === 2 && positive(records.number(unit, 'Rat_s_fr')) &&
    records.off(unit, 'Per_dos', 'Carac_Haut_Plafond', 'detection_presence', 'Gest_vcv', 'P_VCV_gv', 'P_VCV_mv', 'P_VCV_pv', 'P_VCV_spv')
  if (!known || (spatialClass !== 'B2' && spatialClass !== 'C') || !heating || !cooling) return undefined
  return { heating: { spatialClass, ceilingBand: 'BELOW_4', temporalControl: heating }, cooling: { spatialClass: 'B', ceilingBand: 'BELOW_4', temporalControl: cooling } }
}

/** The one reversible machine of the generation, on outdoor air and without ducts. */
function reversibleOf(records: Records, generation: XmlNode) {
  const machines = records.child(generation, 'Generateur_Collection')?.children ?? [], machine = machines[0]
  const sources = records.list(generation, 'Source_Amont_Collection', 'Source_Amont')
  const airs = ['_Ch', '_Fr'].map(end => sources.find(item => records.number(item, 'Index') === (records.number(machine, 'Id_Source_Amont' + end) ?? Number.NaN)))
  const outdoor = airs.every(air => records.number(air, 'Id_Fl_Amont') === 2 && records.number(air, 'Source_Amont_Air') === 1 && records.off(air, 'Pvent_Gaine'))
  // Page 1705 of Annexe III gives this name to a reversible machine, with the numbers of Tableau 146.
  return machines.length === 1 && machine!.name === 'Generateur_Thermodynamique_Elec_Autre' && records.number(machine, 'Sys_Thermo') === 2 && outdoor && !tanksOf(records, generation).length
    ? machine : undefined
}

const once = (items: readonly XmlNode[]) => [...new Set(items)]
const same = (items: readonly XmlNode[], others: readonly XmlNode[]) => items.every((item, i) => item === others[i])

/** The generations of the units and of the heaters, with nothing else in the building but one that heats water. */
function generationsOf({ records, homes }: Reading, units: readonly XmlNode[], heaters: readonly XmlNode[]) {
  const index = records.number(records.building, 'Index'), all = records.list(records.input, 'Generation_Collection', 'Generation')
  const own = all.filter(item => index !== undefined && records.number(item, 'Id_Bat') === index)
  const behind = (emitters: readonly XmlNode[], side: 'Chaud' | 'Froid') => emitters.map(item => generationOf(records, item, own, side))
  const warm = behind(units, 'Chaud'), cold = behind(units, 'Froid'), electric = behind(heaters, 'Chaud'), found = [...warm, ...cold, ...electric]
  if (found.some(item => item === undefined)) return undefined
  const machines = once(warm as XmlNode[]), others = once(electric as XmlNode[]), water = own.filter(item => tanksOf(records, item).length > 0)
  const count = machines.reduce((sum, item) => sum + (records.number(reversibleOf(records, item), 'Rdim') ?? Number.NaN), 0), powers = others.map(item => powerOf(records, item))
  // One machine for each home, written once with their number or once for each.
  if (!same(cold as XmlNode[], warm as XmlNode[]) || !alike(machines) || count !== homes || !alike(others) || powers.includes(undefined) || water.length !== 1 ||
      own.some(item => item !== water[0] && !machines.includes(item) && !others.includes(item))) return undefined
  return { generation: machines[0]!, machine: reversibleOf(records, machines[0]!)!, water: water[0]!, power: 1000 * powers.reduce<number>((sum, power) => sum + power!, 0) / homes }
}

/** Type_Pgrm_Fr of Annexe III Tableau 93, and a machine which follows its emitters. */
function coolingProgrammeOf({ records, blockers }: Reading, generation: XmlNode) {
  const kind = ['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'NO_CLOCK'][(records.number(records.group, 'Type_Pgrm_Fr') ?? 0) - 1]
  return kind && records.number(generation, 'Type_Gestion_Froid_Gen') === 2 ? { kind } : void blockers.add('HEATING_PROGRAMME')
}

/** The part of the floor which the units serve, and what both sorts of emitters declare. */
function emittersOf({ records, blockers }: Reading) {
  const emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), cools = (item: XmlNode) => records.number(item, 'Is_emetteur_froid') === 1
  const units = emitters.filter(cools), heaters = emitters.filter(item => !cools(item)), [unit] = units, [heater] = heaters
  const part = (item: XmlNode) => records.number(item, 'Rat_s_ch')
  const read = unit && unitOf(records, unit), beside = heater && records.off(heater, 'detection_presence') ? emissionOf(records, heater, 1) : undefined
  if (!read || !alike(units, 'Id_Dist_1re')) return void blockers.add('AIR_CONDITIONED')
  if (!wholeFloor(emitters.map(part)) || !alike(heaters, 'Id_Dist_1re') || (heater && !beside)) return void blockers.add('HEATING_EMITTERS')
  return { units, heaters, unit: read, heater: beside?.emission, share: heater ? units.reduce((sum, item) => sum + part(item)!, 0) : 1 }
}

/** At most 100 m² for each unit (Annexe III page 531). The file does not say how many there are, and their number changes no result. */
const equalUnits = (areaM2: number) => { const count = Math.ceil(areaM2 / 100); return Array.from({ length: count }, () => areaM2 / count) }

/** The reversible machine and the water heater of each home, or undefined after naming what is in the way. */
export function airUnitsOf(reading: Reading, names: Names, hotWater: HotWater): Installed | undefined {
  const { mapped, approximated, blockers } = reading, { id, groupId, generatorId, generationId } = names, emitters = emittersOf(reading)
  if (!emitters) return undefined
  const plant = generationsOf(reading, emitters.units, emitters.heaters)
  if (!plant) return void blockers.add('HEATING_SYSTEM')
  const generator = machineOf(reading, plant.machine, names), water = waterHeaterOf(reading, plant.water, names, hotWater)
  const programme = programmeOf(reading, plant.generation), cooling = coolingProgrammeOf(reading, plant.generation)
  if (reading.records.number(plant.generation, 'Idraccord_Reseau_Gen') !== reading.records.number(plant.water, 'Idraccord_Reseau_Gen')) return void blockers.add('HEATING_PROGRAMME')
  if (!generator || !water || !programme || !cooling) return undefined
  mapped.add('AIR_UNITS')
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
    services: { HEATING: 'air-units', COOLING: 'air-units', DOMESTIC_HOT_WATER: 'hot-water' }, described: ['Air-to-air machine and its indoor units', 'Water heater and its tank'],
    start: (study: SummerStudy) => {
      const { start, state } = startOf(water, study)
      return { components: [component(meanHome(study.building).zones[0]!.groups[0]!.area), { id: 'hot-water', kind: 'THERMODYNAMIC_WATER_HEATER', system: water, start }], state }
    } }
}
