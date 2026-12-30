// The electric coils in the balanced ventilation of homes from a study file (AMB-435 and AMB-436).
import type { DhDoubleFlowSystem } from './method/core/ventilation/dh-double-flow.js'
import { heaterName } from './rsee-equipment.js'
import type { Records } from './rsee-records.js'
import { readStudy } from './rsee.js'
import type { Ledger } from './rsee-account.js'
import type { XmlNode } from './rsee-xml.js'

/** Our name for the generations that only warm the air in ventilation. The file has them among those of the rooms. */
const ofAir = 'Generation_CTA_Collection'
const childOf = (node: XmlNode, name: string) => node.children.find(child => child.name === name)
const numberIn = (node: XmlNode, name: string) => { const text = childOf(node, name)?.text.trim(); return text ? Number(text) : undefined }
function* everyNode(node: XmlNode): Generator<XmlNode> {
  yield node
  for (const child of node.children) yield* everyNode(child)
}

/** The input with the generations that serve coils in ventilation and no pipes or emitters in a collection of their own, so that they are not taken for the heating of the rooms. */
function setApart(input: XmlNode): XmlNode {
  const collection = childOf(input, 'Generation_Collection'), coils = new Set<number | undefined>(), others = new Set<number | undefined>()
  for (const node of everyNode(input)) {
    if (node.name === 'Distribution_CTA_Chaud') coils.add(numberIn(node, 'Id_Gen'))
    else if (/^Distribution_(Intergroupe_\w+|CTA_Froid)$/.test(node.name)) others.add(numberIn(node, 'Id_Gen'))
  }
  const alone = (item: XmlNode) => { const index = numberIn(item, 'Index'); return index !== undefined && coils.has(index) && !others.has(index) && onlyElectric(item) }
  const apart = collection?.children.filter(alone) ?? []
  if (!collection || !apart.length) return input
  return { ...input, children: [...input.children.map(child => child === collection ? { ...child, children: child.children.filter(item => !apart.includes(item)) } : child), { ...collection, name: ofAir, children: apart }] }
}

/** Electric generators for heating alone (Id_Fou_Gen 1), without a tank. */
function onlyElectric(generation: XmlNode): boolean {
  const generators = childOf(generation, 'Generateur_Collection')?.children ?? [], tanks = childOf(generation, 'Production_Stockage_ECS_Collection')?.children ?? []
  return generators.length > 0 && !tanks.length && generators.every(item => item.name === heaterName && numberIn(item, 'Id_Fou_Gen') === 1)
}

/** @internal The study of homes: that of the file, with the generations of coils set apart. */
export function readHomes(xml: string, ledger: Ledger): ReturnType<typeof readStudy> {
  const source = readStudy(xml, ledger)
  return { ...source, input: setApart(source.input) }
}

/** What the winter side of a unit is in a declaration. */
export interface WinterSide { readonly preheating: DhDoubleFlowSystem['extras']['preheating'], readonly frostProtection: DhDoubleFlowSystem['exchanger']['frostProtection'] }

/** The electric coils of a unit, or undefined when something in its winter side is not calculated: a coil on water, a missing value or a humidifier. */
export function winterSideOf(records: Records, unit: XmlNode): WinterSide | undefined {
  const generations = [ofAir, 'Generation_Collection'].flatMap(name => records.list(records.input, name, 'Generation'))
  const networks = records.list(unit, 'Distribution_CTA_Chaud_Collection', 'Distribution_CTA_Chaud')
  // Annexe III pp. 610 and 615: each coil hangs on one network, also a coil with a heating element, which has no pipes.
  const electric = (service: string) => {
    const own = networks.filter(network => records.number(network, service) === 1), [network] = own, index = records.number(network, 'Id_Gen')
    const generation = generations.find(item => index !== undefined && records.number(item, 'Index') === index)
    return own.length === 1 && records.number(network, 'Type_2nd') === 0 && generation !== undefined && onlyElectric(generation)
  }
  if (!records.off(unit, 'Is_ChaudHR', 'Type_Humidification')) return undefined
  const flags = ['Is_Prechaud', 'Is_Antigel'].map(name => records.number(unit, name) ?? 0), [warms, protects] = flags
  if (flags.some(flag => flag !== 0 && flag !== 1) || (warms && !electric('Is_Prechaud')) || (protects && !electric('Is_Antigel'))) return undefined
  const outdoorBelowC = records.number(unit, 'T_ex_prechaud'), supplyC = records.amount(unit, 'T_cons_prechaud'), limit = records.number(unit, 'T_sec_h_rep_LIM')
  if ((warms && (outdoorBelowC === undefined || !supplyC)) || (protects && !(Math.abs(limit ?? Number.NaN) <= 10))) return undefined
  return { preheating: warms ? { kind: 'ELECTRIC_COIL', outdoorBelowC: outdoorBelowC!, supplyC: supplyC! } : 'NONE', frostProtection: protects ? 'ELECTRIC_COIL' : 'NONE' }
}
