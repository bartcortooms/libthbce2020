// What a plant for a whole building has beside its machines in a study file: the way from the homes to it, its pipes and its loop (Annexe III §§8.9 and 9.8.3.2, AMB-223).
import { generationOf, generationsOf, pipesOf, type Reading } from './rsee-equipment.js'
import { branchOf, wholeLoopOf } from './rsee-loop.js'
import type { Records } from './rsee-records.js'
import type { Sharing } from './rsee-summer.js'
import type { XmlNode } from './rsee-xml.js'

/** What a zone has together with the other one, when that holds this plant. Both may have a plant of their own and share something else, such as towel rails. */
export function sharingBy(generation: XmlNode, sharing: Sharing | undefined): Sharing | undefined {
  if (sharing?.plant?.generation === generation) return { ...sharing, ...sharing.plant }
  return sharing?.generations.has(generation) ? sharing : undefined
}

/** The emitters of the group on circuits of water, and those without: electric ones. */
export function emittersBySort(records: Records) {
  const emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), typed = (type: number) => emitters.filter(item => (records.number(pipesOf(records, item), 'Type_2nd') ?? 0) === type)
  return { circuits: typed(1), electric: typed(0), emitters }
}

/** The numbers of the generations behind these emitters or taps of the group, undefined for one that leads to none. */
export function numbersBehind(records: Records, side: 'Chaud' | 'ECS', items: readonly XmlNode[]) {
  const name = side === 'Chaud' ? 'Id_Dist_1re' : 'Id_Dist_Primaire'
  return items.map(item => {
    const link = records.number(records.child(item, 'Distribution_Groupe_' + side), name)
    const branch = records.list(records.input, `Distribution_Intergroupe_${side}_Collection`, 'Distribution_Intergroupe_' + side).find(pipes => link !== undefined && records.number(pipes, 'Index') === link)
    return records.number(branch, 'Id_Gen')
  })
}

/**
 * The one generation behind all emitters and taps of the group. The pipes lead to it: the file need not say that it belongs to the building.
 * `beside` are emitters that have another one of their own. Without `taps` the emitters alone decide.
 */
export function generationBehind(records: Records, beside: readonly XmlNode[] = [], taps = true) {
  const linked = (side: 'Chaud' | 'ECS', emitters: string) => numbersBehind(records, side, records.list(records.group, emitters + '_Collection', emitters).filter(item => !beside.includes(item)))
  const numbers = new Set([...linked('Chaud', 'Emetteur'), ...(taps ? linked('ECS', 'Emetteur_ECS') : [])]), [number] = numbers
  const found = records.list(records.input, 'Generation_Collection', 'Generation').find(item => number !== undefined && records.number(item, 'Index') === number)
  const generations = generationsOf(records), own = beside.map(item => generationOf(records, item, records.list(records.input, 'Generation_Collection', 'Generation')))
  return numbers.size === 1 && !own.includes(undefined) && !own.includes(found) && generations.every(item => item === found || own.includes(item)) ? found : undefined
}

/** What tells where equipment stands, and takes the note when the file does not say. */
export interface Surroundings { readonly records: Reading['records'], readonly approximated: { add(code: 'OUTDOOR_PLANT'): void } }

/**
 * b of the space around something outside the heated volume. When the file names no unheated space, it is outdoors: the factor corrects
 * the outdoor temperature only where there is such a space (Annexe III pp. 604 and 1080).
 */
export function factorOf({ records, approximated }: Surroundings, node: XmlNode): number | undefined {
  const link = records.number(node, 'Id_Et') ?? 0
  if (link === 0) {
    approximated.add('OUTDOOR_PLANT')
    return 1
  }
  return records.amount(records.list(records.building, 'Espace_Tampon_Collection', 'Espace_Tampon_Non_Solarise').find(item => records.number(item, 'Index') === link), 'b_et_ns')
}

/**
 * The homes behind common pipes: those of all zones or groups of the plant, or of this one alone. Undefined when they serve some and not all.
 * Pipes to several buildings serve all zones of the plant (AMB-257).
 */
function homesBehind({ homes, sharing }: Reading, groups: number, groupsOfOthers: number): number | undefined {
  if (groupsOfOthers) return groups + groupsOfOthers === sharing?.plant?.members ? sharing.plant.homes : undefined
  if (groups <= 1) return homes
  return groups === sharing?.members ? sharing.homes : undefined
}

/** What a branch without length or pump is: nothing, or a point where waters meet. Undefined when it serves some of the homes on the plant, and `PIPES` for any other. */
function withoutPipes(records: Records, branch: XmlNode, groups: number, homes: number | undefined): object | 'NONE' | 'PIPES' | undefined {
  const type = records.number(branch, 'Type_Prim')
  if (type === 0) return 'NONE'
  if (type !== 2 || !['Lvc_Prim', 'Lhvc_Prim', 'Pcirc_Prim_Ch'].every(name => records.amount(branch, name) === 0)) return 'PIPES'
  // Circuits of each home. Those of one group are the circuit of its mean home.
  if (groups <= 1) return 'NONE'
  return homes === undefined ? undefined : meetingPoint(homes)
}

const pumps = ['NO_PUMP', 'CONSTANT_SPEED', 'VARIABLE_CONSTANT_PRESSURE', 'VARIABLE_REDUCED_PRESSURE']

/**
 * Where the waters of several groups meet without pipes in between (type 2 of Annexe III Table 99, p. 590). It loses nothing and has no pump
 * (Eqs. 905 and 917), but the waters still mix there by their flows (Eqs. 906, 907 and 918, AMB-623).
 */
const meetingPoint = (homes: number) => ({ kind: 'SHARED_PIPES', homes, heatedLengthM: 0, heatedLinearUWattsPerMK: 0, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0,
  bufferThermalCoefficient: 1, pumpControl: 'NO_PUMP', pumpPowerW: 0 })
/** Whether these are pipes that lose heat or have a pump, and not only a point where waters meet. */
export const hasPipes = (found: object | 'NONE') => found !== 'NONE' && ((found as { heatedLengthM: number }).heatedLengthM > 0 || (found as { unheatedLengthM: number }).unheatedLengthM > 0 || (found as { pumpPowerW: number }).pumpPowerW > 0)

/** The pipes between the boilers and the circuits in the flats, as they stand in the building. 'NONE' without any, and undefined when a value is missing. */
export function sharedPipesOf(reading: Reading, radiators: XmlNode, generation: XmlNode): object | 'NONE' | undefined {
  const { records, sharing } = reading, found = branchOf(records, radiators, sharing?.building ?? records.building)
  // A generation that also heats another building needs the heating of that one too.
  if (!found || records.number(found.branch, 'Id_Gen') !== records.number(generation, 'Index') || (found.elsewhere && sharing?.plant?.generation !== generation)) return undefined
  const { branch, groups } = found, homes = homesBehind(reading, groups, found.groupsOfOthers), amount = (name: string) => records.amount(branch, name)
  const heatedLengthM = amount('Lvc_Prim'), unheatedLengthM = amount('Lhvc_Prim'), heatedU = amount('Umoyen_Vc_Prim_Ch'), unheatedU = amount('Umoyen_Hvc_Prim_Ch')
  const bare = withoutPipes(records, branch, groups + found.groupsOfOthers, homes)
  if (bare !== 'PIPES') return bare
  const pumpControl = pumps[records.number(branch, 'Gest_Circ_Prim_Ch') ?? -1], pumpPowerW = amount('Pcirc_Prim_Ch')
  const bufferThermalCoefficient = unheatedLengthM ? factorOf(reading, branch) : 1
  if (records.number(branch, 'Type_Prim') !== 1 || !pumpControl || [homes, heatedLengthM, unheatedLengthM, heatedU, unheatedU, pumpPowerW, bufferThermalCoefficient].includes(undefined)) return undefined
  return { kind: 'SHARED_PIPES', homes, heatedLengthM, heatedLinearUWattsPerMK: heatedU, unheatedLengthM, unheatedLinearUWattsPerMK: unheatedU,
    bufferThermalCoefficient, pumpControl, pumpPowerW: pumpControl === 'NO_PUMP' ? 0 : pumpPowerW }
}

/** The loop between the tanks and the homes. It keeps the length and the pump of the whole building, and all zones or groups when it serves them. */
export function loopOf(reading: Reading): object | 'NONE' | undefined {
  const { records, sharing } = reading, loop = wholeLoopOf(reading, sharing?.building ?? records.building)
  if (loop === 'NONE' || loop === undefined) return loop
  // Equal but for rounding of the floor areas.
  const whole = Math.abs(loop.share - 1) < 1e-9 || (loop.groupsOfOthers > 0 && sharing?.plant?.generation === loop.generation), factor = whole && loop.outsideLength ? factorOf(reading, loop.record) : 1, homes = homesBehind(reading, loop.groups, loop.groupsOfOthers)
  if (!whole || factor === undefined || homes === undefined) return undefined
  const { heatedLength, outsideLength, linearLossWPerMK, pumpPowerW } = loop
  return { kind: 'LOOP', homes, heatedLength, outsideLength, linearLossWPerMK, bufferThermalCoefficient: factor, pumpPowerW }
}
