// Radiators and electric heaters of a study file that are written in several unequal records, in one group.
//
// Two sets of radiators on one plant that differ in nothing but their size are one larger set (AMB-276). Electric
// heaters of several kinds beside radiators each count for their part of the floor (AMB-277).
import { alike } from './rsee-row.js'
import { emissionOf, generationOf, generationsOf, pipesOf, positive, type Reading } from './rsee-equipment.js'
import { convection, powerOf } from './rsee-heaters.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'

/** What grows with the size of a circuit (Annexe III Tableaux 95 and 97). */
const sizes = ['Lvc', 'Lhvc', 'Qnom_Ch', 'Q2nd_Resid', 'Pcirculateur_Ch'] as const

/**
 * Several sets of radiators as one record, when each has the same flow and the same minimum flow for its part of the floor. Their water then
 * has the same temperatures in every hour, so their pipes, flows and pumps add up. Files round the parts, so 2 % between them counts as equal.
 */
export function asOneCircuit(records: Records, circuits: readonly XmlNode[]): XmlNode | undefined {
  if (!alike(circuits, ...sizes)) return undefined
  const written = (name: string) => circuits.map(item => records.amount(pipesOf(records, item), name))
  const totals = new Map<string, number>()
  for (const name of sizes) {
    const values = written(name), known = values.filter(value => value !== undefined)
    if (known.length && known.length !== values.length) return undefined
    if (known.length) totals.set(name, known.reduce((sum, value) => sum + value, 0))
  }
  const even = (name: string) => {
    const each = written(name).map((value, i) => (value ?? 0) / (records.number(circuits[i], 'Rat_s_ch') ?? Number.NaN)), most = Math.max(...each)
    return most - Math.min(...each) <= 0.02 * most
  }
  if (!even('Qnom_Ch') || !even('Q2nd_Resid')) return undefined
  const [first] = circuits, pipes = pipesOf(records, first)
  const summed = pipes && { ...pipes, children: pipes.children.map(item => totals.has(item.name) ? { ...item, text: String(totals.get(item.name)) } : item) }
  return first && summed && { ...first, children: first.children.map(item => item === pipes ? summed : item) }
}

type Read = NonNullable<ReturnType<typeof emissionOf>>
export type ElectricKind = Read['emission'] & { readonly convectionCategory: typeof convection[keyof typeof convection] }

/** The electric heaters by kind, each with its part of the floor as written, the kind with the most floor first. Undefined when one is not carried. */
export function electricKindsOf(records: Records, emitters: readonly XmlNode[]) {
  const kinds = new Map<string, { readonly kind: ElectricKind, readonly part: number }>()
  for (const emitter of emitters) {
    const typology = records.number(emitter, 'Typologie_Emetteur_Chaud') as keyof typeof convection, convectionCategory = convection[typology]
    const read = convectionCategory && records.off(emitter, 'detection_presence') ? emissionOf(records, emitter, undefined, 1, typology) : undefined
    if (!read) return undefined
    const kind = { convectionCategory, ...read.emission }, key = JSON.stringify(kind)
    kinds.set(key, { kind, part: read.share! + (kinds.get(key)?.part ?? 0) })
  }
  return [...kinds.values()].sort((a, b) => b.part - a.part)
}

/** The power in kW of a generation with one electric generator, counted as often as the file says. */
const heaterPowerOf = (records: Records, generation: XmlNode) =>
  records.child(generation, 'Generateur_Collection')?.children.length === 1 ? powerOf(records, generation) : undefined

/** What heats the electric emitters, and the power for one home in W. Undefined when that is not electric, or is the plant of the radiators. */
export function electricBeside({ records, approximated, homes, sharing }: Reading, emitters: readonly XmlNode[], plant: XmlNode | undefined) {
  // A project may write one electric generation for the emitters of several buildings.
  const all = records.list(records.input, 'Generation_Collection', 'Generation'), found = emitters.map(item => generationOf(records, item, all)), generations = [...new Set(found)]
  let power = 0
  for (const generation of generations) {
    const own = generation && generation !== plant ? heaterPowerOf(records, generation) : undefined
    if (!positive(own)) return undefined
    const both = sharing?.generations.has(generation!)
    if (!generationsOf(records).includes(generation!)) approximated.add('SHARED_ELECTRIC_GENERATOR')
    if (both) approximated.add('ZONES_SHARE_HEATERS')
    power += own * (both ? sharing!.part : 1)
  }
  if (generations.length > 1) approximated.add('HEATERS_JOINED')
  return { emitters, generations: generations as readonly XmlNode[], power: 1000 * power / homes }
}
export type ElectricBeside = NonNullable<ReturnType<typeof electricBeside>>
