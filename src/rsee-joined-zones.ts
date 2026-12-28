// Two zones of flats of a study file that air crosses alike. The method puts flats in two zones only when air can cross one and not the other in winter
// (Annexe III pp. 69 and 143), so these are one zone with the groups of both (AMB-235).
import type { XmlNode } from './rsee-xml.js'

const childOf = (node: XmlNode, name: string) => node.children.find(item => item.name === name)
const textOf = (node: XmlNode, name: string) => childOf(node, name)?.text.trim()
const numberOf = (node: XmlNode, name: string) => { const text = textOf(node, name); return text ? Number(text.replace(',', '.')) : undefined }
const zonesOf = (building: XmlNode) => childOf(building, 'Zone_Collection')?.children.filter(item => item.name === 'Zone') ?? []

/**
 * Whether air crosses the flats of a zone in winter, 1 or 0. The text allows 1 only for flats that it can cross in summer (Annexe III §5.6.3.1.3, p. 143).
 * Where the file says for every group that it cannot, that decides (AMB-285). `contradicted` says that the zone itself had 1.
 */
export function crossedInWinter(written: number | undefined, airing: readonly (boolean | undefined)[]): { readonly crossing: number | undefined, readonly contradicted: boolean } {
  const contradicted = written === 1 && airing.length > 0 && airing.every(value => value === false)
  return { crossing: contradicted ? 0 : written, contradicted }
}
function crossingOf(zone: XmlNode) {
  const groups = childOf(zone, 'Groupe_Collection')?.children.filter(item => item.name === 'Groupe') ?? []
  return crossedInWinter(numberOf(zone, 'Is_Traversant'), groups.map(group => ({ 0: false, 1: true })[numberOf(group, 'Delta_trav_surv') ?? -1])).crossing
}

/** What the one zone would have twice: its usage and its height. Both must say the same, and air must cross both alike. */
const COMMON = ['Usage', 'Hauteur', 'Hauteur_Zone']

function areOneZone([first, second, ...more]: readonly XmlNode[]): boolean {
  if (!first || !second || more.length) return false
  const crossing = crossingOf(first)
  return numberOf(first, 'Usage') === 2 && (crossing === 0 || crossing === 1) && crossing === crossingOf(second) && COMMON.every(name => (numberOf(first, name) ?? 0) === (numberOf(second, name) ?? 0))
}

/** The first zone with the groups, the equipment and the homes of both. */
function together(first: XmlNode, second: XmlNode): XmlNode {
  const joined = first.children.map(item => {
    const other = childOf(second, item.name)
    if (!other) return item
    if (item.name.endsWith('_Collection')) return { ...item, children: [...item.children, ...other.children] }
    return ['NB_logement', 'Nocc'].includes(item.name) ? { ...item, text: String(Number(item.text.trim()) + Number(other.text.trim())) } : item
  })
  return { ...first, children: [...joined, ...second.children.filter(item => !childOf(first, item.name))] }
}

/** The lifts name their zones by Index: the second is now the first. */
function liftsOf(collection: XmlNode, from: string | undefined, to: string | undefined): XmlNode {
  const named = (text: string) => [...new Set(text.trim().split(/\s+/).map(index => index === from ? to : index))].join(' ')
  return { ...collection, children: collection.children.map(lift => ({ ...lift, children: lift.children.map(item => item.name === 'C' ? { ...item, text: named(item.text) } : item) })) }
}

function joinedBuilding(building: XmlNode): XmlNode {
  const [first, second] = zonesOf(building) as [XmlNode, XmlNode]
  return { ...building, children: building.children.map(item => item.name === 'Zone_Collection' ? { ...item, children: [together(first, second)] }
    : item.name === 'Ascenseur_Collection' ? liftsOf(item, textOf(second, 'Index'), textOf(first, 'Index')) : item) }
}

/** The input of a study in which such buildings have one zone, and those buildings. */
export function withZonesJoined(input: XmlNode): { readonly input: XmlNode, readonly joined: ReadonlySet<XmlNode> } {
  const joined = new Set<XmlNode>()
  const buildings = (collection: XmlNode): XmlNode => ({ ...collection, children: collection.children.map(building => {
    if (building.name !== 'Batiment' || !areOneZone(zonesOf(building))) return building
    const one = joinedBuilding(building)
    joined.add(one)
    return one
  }) })
  const changed = { ...input, children: input.children.map(item => item.name === 'Batiment_Collection' ? buildings(item) : item) }
  return joined.size ? { input: changed, joined } : { input, joined }
}
