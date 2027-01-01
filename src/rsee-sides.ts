// The uses of one building of a study file, and what they have together. Each use becomes a file of its own, without the zones and the equipment of
// the others, and the importers of buildings with one use read it as they read any file (AMB-460 to AMB-462, AMB-649).
import type { Ledger } from './rsee-account.js'
import { Records } from './rsee-records.js'
import { groupsOf, optionalOf } from './rsee.js'
import { writeXml, type XmlNode } from './rsee-xml.js'
import { generationsBehind, without } from './rsee-zones.js'

/** The zones of one use, and what they lead to. */
export interface Side { readonly zones: readonly XmlNode[], readonly generations: ReadonlySet<number>, readonly spaces: ReadonlySet<number>, readonly outlets: ReadonlySet<number>, readonly systems: ReadonlySet<number> }
/** What stands in the file around the zones of the building: its uses, and the other buildings. */
export interface Site { readonly input: XmlNode, readonly building: XmlNode, readonly sides: readonly Side[], readonly elsewhere: readonly Side[], readonly ledger: Ledger }

const numbers = (values: Iterable<number | undefined>) => new Set([...values].filter(value => value !== undefined))

/** The unheated spaces that the surfaces of a zone name. */
function spacesBeside(node: XmlNode): number[] {
  return node.children.flatMap(item => item.name === 'Id_Et' ? [Number(item.text)] : spacesBeside(item))
}

export function sideOf(input: XmlNode, building: XmlNode, zones: readonly XmlNode[], ledger: Ledger): Side {
  const places = zones.flatMap(zone => groupsOf(ledger, zone).map(group => new Records(input, building, zone, group)))
  return { zones, generations: numbers(places.flatMap(place => [...generationsBehind(place)])), spaces: new Set(zones.flatMap(spacesBeside)),
    outlets: numbers(places.flatMap(place => place.list(place.group, 'Bouche_Conduit_Collection', 'Bouche_Conduit').map(item => place.number(item, 'Id_Systeme_Mecanique')))),
    systems: numbers(places.flatMap(place => place.list(place.zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique').map(item => place.number(item, 'Index')))) }
}

/** Whether a sunlit space touches several uses. Its temperature depends on all of them in every hour (Annexe III Eq. 108, AMB-461). */
export function shareSunlitSpace(building: XmlNode, sides: readonly Side[], ledger: Ledger): boolean {
  const sunlit = ledger.children(ledger.child(building, 'Espace_Tampon_Collection'), 'Espace_Tampon_Solarise').map(item => optionalOf(ledger, item, 'Index'))
  return sunlit.some(index => index !== undefined && sides.filter(({ spaces }) => spaces.has(index)).length > 1)
}

/** Whether the outlets of one use are on a system that only the other has. */
const drawsOn = (own: Side, other: Side) => [...own.outlets].some(system => !own.systems.has(system) && other.systems.has(system))
const generationsIn = ({ input, ledger }: Site) => ledger.children(ledger.child(input, 'Generation_Collection'), 'Generation')

/** What of the equipment of a use does not serve it alone, as the number of generations (AMB-462). */
export interface Shared { readonly withUses: number, readonly withOtherBuildings: number, /** No emitter and no tap of the file leads to them, so they may serve every use. */ readonly unclear: number, readonly ventilation: boolean }
export function sharedBy(site: Site, own: Side): Shared {
  const { building, sides, elsewhere, ledger } = site, others = sides.filter(side => side !== own), index = optionalOf(ledger, building, 'Index')
  const serves = (item: XmlNode, some: readonly Side[]) => some.some(side => side.generations.has(optionalOf(ledger, item, 'Index')!)), count = (which: (item: XmlNode) => boolean) => generationsIn(site).filter(which).length
  return {
    withUses: count(item => serves(item, [own]) && serves(item, others)), withOtherBuildings: count(item => serves(item, [own]) && serves(item, elsewhere)),
    // Id_Bat only says where a generation stands (Annexe III p. 666).
    unclear: count(item => index !== undefined && optionalOf(ledger, item, 'Id_Bat') === index && !serves(item, [...sides, ...elsewhere])),
    ventilation: others.some(other => drawsOn(own, other) || drawsOn(other, own))
  }
}

/** The generations that serve this use and another, with the uses behind each. */
export function commonGenerations(site: Site): { readonly index: number, readonly isAlwaysConnected: boolean | undefined, readonly sides: readonly Side[] }[] {
  const { sides, ledger } = site
  return generationsIn(site).flatMap(item => {
    const index = optionalOf(ledger, item, 'Index')!, behind = sides.filter(side => side.generations.has(index)), connection = optionalOf(ledger, item, 'Idraccord_Reseau_Gen') ?? 0
    return behind.length > 1 ? [{ index, isAlwaysConnected: connection === 0 || connection === 1 ? connection === 1 : undefined, sides: behind }] : []
  })
}

/** The pipes that lead to the emitters and the taps of a use, by their side and Index, when they have a length or a pump. */
function pipesTo({ input, building, ledger }: Site, { zones }: Side): string[] {
  return zones.flatMap(zone => groupsOf(ledger, zone).flatMap(group => {
    const records = new Records(input, building, zone, group)
    const named = (side: string, emitters: readonly XmlNode[], link: string) => emitters.flatMap(item => {
      const index = records.number(records.child(item, 'Distribution_Groupe_' + side), link), branch = index === undefined ? undefined : records.list(input, `Distribution_Intergroupe_${side}_Collection`, 'Distribution_Intergroupe_' + side).find(own => records.number(own, 'Index') === index)
      return branch && !records.off(branch, ...lengths) ? [side + index] : []
    })
    return [...named('Chaud', records.list(group, 'Emetteur_Collection', 'Emetteur'), 'Id_Dist_1re'), ...named('ECS', records.list(group, 'Emetteur_ECS_Collection', 'Emetteur_ECS'), 'Id_Dist_Primaire')]
  }))
}
const lengths = ['Lvc_Prim', 'Lhvc_Prim', 'Pcirc_Prim_Ch', 'l_vc_prim_bcl_e', 'l_hvc_prim_bcl_e', 'l_vc_prim_trac_e', 'l_hvc_prim_trac_e', 'p_circ_prim_e']
/** Whether the same pipes lead to this use and to another. Each use has pipes of its own in the calculation (AMB-462). */
export function sharesPipes(site: Site, own: Side): boolean {
  const mine = new Set(pipesTo(site, own))
  return site.sides.some(side => side !== own && pipesTo(site, side).some(pipe => mine.has(pipe)))
}

/**
 * The file as if the building had the zones of one use only, without the generations that serve the others alone and the pipes on them. `keeps`: which
 * of what belongs to the building stays. What serves other buildings stays for homes, whose importers look at it.
 */
export function fileOf({ input, building, sides, elsewhere, ledger }: Site, own: Side, { homes, keeps }: { readonly homes: boolean, readonly keeps: (item: XmlNode) => boolean }): string {
  const others = [...sides.filter(side => side !== own), ...(homes ? [] : elsewhere)], foreign = (index: number | undefined) => index !== undefined && !own.generations.has(index) && others.some(side => side.generations.has(index))
  const left = (node: XmlNode): XmlNode => ({ ...node, children: node.children.flatMap(item => !ofBuilding.includes(item.name) ? [item] : keptOf(item, keeps)) })
  const alone = left(without(building, 'Zone_Collection', zone => own.zones.includes(zone)))
  const kept = (collection: XmlNode): XmlNode => collection.name === 'Batiment_Collection' ? { ...collection, children: collection.children.map(item => item === building ? alone : item) }
    : collection.name === 'Generation_Collection' ? { ...collection, children: collection.children.filter(item => !foreign(optionalOf(ledger, item, 'Index'))) }
      : /^Distribution_Intergroupe_\w+_Collection$/.test(collection.name) ? { ...collection, children: collection.children.filter(item => !foreign(optionalOf(ledger, item, 'Id_Gen'))) } : collection
  return writeXml(left({ ...input, children: input.children.map(kept) }))
}
/** Lifts, escalators, panels and car parks belong to the building. They count in Cep alone. */
const ofBuilding = ['Ascenseur_Collection', 'Escalator_Collection', 'PV_install_Collection', 'Parking_Collection']
function keptOf(collection: XmlNode, keeps: (item: XmlNode) => boolean): XmlNode[] {
  const children = collection.children.filter(keeps)
  return children.length ? [{ ...collection, children }] : []
}
