// The lifts of a study file, `Batiment/Ascenseur_Collection` (Annexe III Tableau 309, AMB-204).
import type { Lift, LiftInstallation, LiftKind, LiftStandbyStep, LiftZone, LiftZoneOfRooms } from './method/core/lifts.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'

/** TechMac, in the order of Tableau 309. */
const kinds: readonly LiftKind[] = ['GEARED', 'GEARLESS', 'HYDRAULIC', 'OTHER']

/** The five numbers of the standby count when ScVeille says that they are known. Programs fill them in otherwise too. */
function standbyOf(records: Records, lift: XmlNode): Lift['standby'] | undefined {
  const known = records.number(lift, 'ScVeille')
  if (known === 0) return 'DEFAULT'
  if (known !== 1) return undefined
  // The rules of p. 1304: without the power nothing counts, and a step counts with both its numbers.
  const powerW = records.amount(lift, 'Pti')
  if (powerW === undefined) return 'DEFAULT'
  const step = (n: 1 | 2): LiftStandbyStep | undefined => {
    const dropW = records.amount(lift, 'dP' + n), afterS = records.amount(lift, 'T' + n)
    return dropW === undefined || afterS === undefined ? undefined : { dropW, afterS }
  }
  const first = step(1), second = first && step(2)
  return { powerW, ...(first ? { first } : {}), ...(second ? { second } : {}) }
}

/** C lists the zones by their Index. Some files write a zone once for each of its homes. */
function servedBy(records: Records, lift: XmlNode, zones: ReadonlyMap<number, LiftZone | LiftZoneOfRooms>): string[] | undefined {
  const written = [...new Set((records.text(lift, 'C') ?? '').trim().split(/\s+/).map(Number))], served = written.map(index => zones.get(index)?.id)
  return served.every(id => id !== undefined) ? served : undefined
}

function liftOf(records: Records, lift: XmlNode, position: number, zones: ReadonlyMap<number, LiftZone | LiftZoneOfRooms>): Lift | undefined {
  const kind = kinds[records.number(lift, 'TechMac') ?? -1], served = servedBy(records, lift, zones), standby = standbyOf(records, lift)
  const [travelM, floors, loadKg, speedMPerS] = ['H', 'Netage', 'Q', 'V'].map(name => records.number(lift, name)), balance = records.number(lift, 'Cp')
  if (!kind || !served || !standby || !travelM || !floors || !loadKg || !speedMPerS) return undefined
  return { id: 'lift-' + (position + 1), kind, zones: served, loadKg, speedMPerS, travelM, floors, balance: kind === 'HYDRAULIC' ? 'DEFAULT' : balance ?? 'DEFAULT', standby }
}

/** The lifts that serve the one zone of offices, for a calculation that has no other zones (AMB-421). */
export function liftsOfOffices(records: Records): readonly Omit<Lift, 'zones'>[] | 'NONE' | undefined {
  const id = 'offices', found = liftsOf(records, new Map([[records.number(records.zone, 'Index') ?? NaN, { id } as LiftZone]]))
  if (found === 'NONE' || found === undefined) return found
  return found.lifts.map(lift => {
    const { zones: _zones, ...own } = lift
    void _zones
    return own
  })
}

/**
 * The lifts of the building, NONE without any, or undefined when a value is missing or not recognised.
 * `zones` has the zones with a lift by the Index of the file. The calculation checks the numbers themselves.
 */
export function liftsOf(records: Records, zones: ReadonlyMap<number, LiftZone | LiftZoneOfRooms>): LiftInstallation | 'NONE' | undefined {
  const written = records.child(records.building, 'Ascenseur_Collection')?.children ?? []
  if (!written.length) return 'NONE'
  const lifts = written.map((lift, position) => lift.name === 'Ascenseur' ? liftOf(records, lift, position, zones) : undefined)
  if (!lifts.every(lift => lift !== undefined)) return undefined
  return { zones: [...zones.values()].filter(({ id }) => lifts.some(lift => lift.zones.includes(id))), lifts }
}
