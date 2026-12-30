// Offices with the indoor units of a reversible machine on outdoor air in a study file, beside electric heaters that may also heat other groups (AMB-494).
import type { OfficeHeatersBeside, OfficeIndoorUnits, OfficeReversibleAirMachine } from './method/simulation/office-air-units.js'
import { fansOf } from './rsee-air-emitters.js'
import { coolingProgrammeOf, modeOf, modes, reversiblesOf, unitOf } from './rsee-air-units.js'
import { auxiliariesOf, auxiliariesOfCooling, generationOf, positive, type Reading } from './rsee-equipment.js'
import { kindOf, powerOf } from './rsee-heaters.js'
import { readingOfPlant } from './rsee-office-network.js'
import type { XmlNode } from './rsee-xml.js'

/** One set of units with its fans. Their coils follow the need, or stay at 9 °C (Id_Regul_Batt). */
function unitsOf(reading: Reading, node: XmlNode): OfficeIndoorUnits | undefined {
  // Below 4 m the classes of the cooling do not differ (Tableau 84), so that of cooled ceilings and other cases counts as that of blown air.
  const { records } = reading, read = unitOf(records, node, true, [2, 3]), fans = fansOf(reading, [node]), heated = records.number(node, 'Rat_s_ch'), cooled = records.number(node, 'Rat_s_fr')
  if (!read || !fans || !positive(heated) || !positive(cooled) || !['Chaud', 'Froid'].every(side => records.off(records.child(node, 'Distribution_Groupe_' + side), 'Type_2nd'))) return undefined
  const { modulatedCoils: [coil] = [], ...speeds } = fans === 'NONE' ? {} as Exclude<typeof fans, string> : fans
  const air = coil && { highSpeedM3PerHour: coil.highSpeedM3PerHour, middleSpeedM3PerHour: coil.middleSpeedM3PerHour, lowSpeedM3PerHour: coil.lowSpeedM3PerHour }
  return { ceilingBand: 'BELOW_4', heating: { servedAreaRatio: heated, spatialClass: read.heating.spatialClass, temporalControl: read.heating.temporalControl },
    cooling: { servedAreaRatio: cooled, temporalControl: read.cooling.temporalControl }, ...(fans === 'NONE' ? {} : { fans: { ...speeds, ...air } }) } as OfficeIndoorUnits
}

/** The one sort of machine of the generation, for rooms alone. */
function machineOf(reading: Reading, generation: XmlNode): OfficeReversibleAirMachine['machine'] | undefined {
  const { records } = reading, [machine, ...others] = reversiblesOf(records, generation) ?? [], count = records.number(machine, 'Rdim')
  if (!machine || others.length || !positive(count) || !Number.isInteger(count) || records.number(generation, 'Type_Gestion_Chaud_Gen') !== 2) return undefined
  const heating = modeOf(records, machine, modes.heating), cooling = modeOf(records, machine, modes.cooling), idleRatio = auxiliariesOf(reading, machine, '_Ch')
  // The ratios by temperature hold below 100 kW, for each machine (Tableau 154). Class 3 is entered for fan coils and class 4 for systems with air.
  if (!heating || !cooling || !idleRatio || heating.power >= 1e5 || heating.block.compressor.kind !== cooling.block.compressor.kind || ![heating, cooling].every(({ block }) => [3, 4].includes(block.compressor.emitterTypology))) return undefined
  return { identicalMachines: count, idleRatio, heating: { performance: { ...heating.performance, nominalHeatingPowerAt7W: heating.power }, ...heating.block },
    cooling: { performance: cooling.performance, nominalCoolingPowerW: cooling.power, ...auxiliariesOfCooling(reading, machine), ...cooling.block } } as unknown as OfficeReversibleAirMachine['machine']
}

/** The electric heaters by generation. All of one generation are alike, and only a generation whose seasons stay apart serves other groups (Idraccord_Reseau_Gen 0, Eq. 841). */
function heatersOf({ records }: Reading, emitters: readonly XmlNode[], all: readonly XmlNode[], ofOthers: ReadonlySet<XmlNode | undefined>): readonly { readonly heater: OfficeHeatersBeside, readonly generation: XmlNode }[] | undefined {
  const sources = emitters.map(item => generationOf(records, item, all)), generations = [...new Set(sources)]
  const found = generations.map(generation => {
    const power = generation && powerOf(records, generation), kinds = emitters.filter((_, i) => sources[i] === generation).map(item => records.off(item, 'Gest_vcv') ? kindOf(records, item) : undefined), [first] = kinds, isShared = ofOthers.has(generation)
    const alike = first && kinds.every(kind => JSON.stringify({ ...kind, servedAreaRatio: 1 }) === JSON.stringify({ ...first, servedAreaRatio: 1 }))
    if (!generation || !power || !alike || first.presenceDetection !== 'NONE' || (isShared && !records.off(generation, 'Idraccord_Reseau_Gen'))) return undefined
    const { convectionCategory, convectiveShare, spatialClass, ceilingBand, temporalControl } = first
    return { generation, heater: { servedAreaRatio: kinds.reduce((sum, kind) => sum + kind!.servedAreaRatio, 0), nominalPowerW: 1000 * power, ...(isShared ? { sharedAs: 'heaters-' + records.number(generation, 'Index') } : {}),
      convectionCategory, ...(convectiveShare === undefined ? {} : { convectiveShare }), spatialClass, ceilingBand, temporalControl } as OfficeHeatersBeside }
  })
  return found.every(item => item !== undefined) && found.filter(({ heater }) => heater.sharedAs).length <= 1 ? found : undefined
}

/** What heats and cools these rooms and the generations that it is, or undefined when something in it is not calculated. `ofOthers` has the generations of the other groups. */
export function officeAirUnitsOf(records: Reading['records'], restart: OfficeReversibleAirMachine['restart'] | undefined, ofOthers: ReadonlySet<XmlNode | undefined>): { readonly heating: OfficeReversibleAirMachine, readonly generations: readonly XmlNode[] } | undefined {
  const { reading } = readingOfPlant(records), all = records.list(records.input, 'Generation_Collection', 'Generation'), emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur')
  const cools = (item: XmlNode) => records.number(item, 'Is_emetteur_froid') === 1, nodes = emitters.filter(cools), [generation, ...more] = [...new Set((['Chaud', 'Froid'] as const).flatMap(side => nodes.map(item => generationOf(records, item, all, side))))]
  // The machine is of this group alone.
  if (!restart || !generation || more.length || ofOthers.has(generation) || records.off(records.group, 'Is_Climatise')) return undefined
  const machine = machineOf(reading, generation), units = nodes.map(item => unitsOf(reading, item)), heaters = heatersOf(reading, emitters.filter(item => !cools(item)), all, ofOthers), cooling = coolingProgrammeOf(reading, generation)
  if (!machine || !heaters || !cooling || !units.every(unit => unit !== undefined) || new Set(units.map(unit => JSON.stringify(unit.cooling.temporalControl))).size > 1) return undefined
  return { generations: [generation, ...heaters.map(item => item.generation)], heating: { kind: 'REVERSIBLE_AIR_TO_AIR', restart, machine, cooling: { restart: cooling.kind }, units, ...(heaters.length ? { heaters: heaters.map(({ heater }) => heater) } : {}) } as OfficeReversibleAirMachine }
}
