// A building with several uses in a study file, such as a school with its canteen and sports hall, for its Bbio (AMB-506). Each use becomes a
// file of its own, without the zones of the others, and is read as any building with one use is. `importRseeParts` also reads the DH of homes beside offices.
import { Ledger } from './rsee-account.js'
import { roomsOf, saidOf, type UseOfRooms } from './rsee-office.js'
import { bbioPartOf, plain, spacesBeside } from './rsee-parts.js'
import { NoteLines } from './rsee-records.js'
import { importRsee, optionalOf, readStudy, refuse, resultsOf, zonesOf, type RseeFileResults, type RseeImport, type RseeImportOptions } from './rsee.js'
import { writeXml, type XmlNode } from './rsee-xml.js'
import { without } from './rsee-zones.js'
import type { BbioPartsWithoutLimit } from './parts.js'

const wording = {
  DH_NOT_CALCULATED: 'DH is not calculated for a building with these uses together yet, for none of its parts. importRseeParts reads that of homes beside offices.',
  CEP_NOT_CALCULATED: 'Cep belongs to the whole building, with the equipment, lifts, car parks and solar panels that its uses share. It is not calculated for several uses together yet (Annexe III Eqs. 2412 to 2415, AMB-463).',
  BBIO_LIMIT_NOT_CALCULATED: 'The highest Bbio allowed is not calculated. That of the building is the mean of those of its parts by floor area (annex to article R. 172-4, chapter II). The one in the file is shown when it is there (AMB-464).'
} as const
export type RseeUsesCode = keyof typeof wording
export interface RseeUsesNote { readonly code: RseeUsesCode, readonly message: string, readonly count?: number }

const names = { 3: 'offices', 4: 'primary-school', 5: 'secondary-school', 7: 'higher-education', 25: 'sports-hall', 26: 'canteen', 27: 'canteen-three-meals' } as const satisfies Record<UseOfRooms, string>
/** What a part of the building is for. Homes are the usages 1 and 2 of Annexe III Tableau 4, and the others 3, 4, 5, 7, 25, 26 and 27 in this order. */
export type RseeBuildingUse = 'homes' | typeof names[UseOfRooms]

/** One use of the building, with what `importRsee` reads of it. */
export interface RseeUse { readonly use: RseeBuildingUse, readonly envelope: RseeImport }
export interface RseeUsesImport {
  /** For `simulateBbioParts`, which gives the Bbio of the building and of each part. The identifier of a part is its use. */
  readonly bbio: BbioPartsWithoutLimit
  /** In the order of the file. */
  readonly uses: readonly RseeUse[]
  /** What is not calculated for such a building. */
  readonly notCalculated: readonly RseeUsesNote[]
  /** The results of the whole building in the file. */
  readonly fileResults?: RseeFileResults
}

/** The zones of each use, in the order of the file. */
function zonesByUse(ledger: Ledger, zones: readonly XmlNode[], label: string): Map<RseeBuildingUse, XmlNode[]> {
  const usages = zones.map(zone => optionalOf(ledger, zone, 'Usage')), found = new Map<RseeBuildingUse, XmlNode[]>()
  zones.forEach((zone, i) => {
    const usage = usages[i], rooms = roomsOf(usage)
    if (!rooms && usage !== 1 && usage !== 2) {
      return refuse('NOT_A_HOUSE', label + ' has usage ' + usages.map(String).join(', ') + '. Only homes (usages 1 and 2), offices (3), schools (4 and 5), higher education (7), municipal and school sports halls (25) and school canteens (26 and 27) are imported.')
    }
    const use = rooms ? names[rooms] : 'homes', own = found.get(use)
    if (own && rooms) refuse('SEVERAL_ZONES', label + ' has several zones of the same use: ' + saidOf(rooms) + ' (usage ' + rooms + '). One zone of each use is imported, or two zones of flats.')
    if (own) own.push(zone)
    else found.set(use, [zone])
  })
  return found
}

/** A sunlit space that several uses touch has a temperature that depends on all of them (Annexe III Eq. 108, AMB-461). */
function refuseSharedSunspace(ledger: Ledger, building: XmlNode, uses: ReadonlyMap<RseeBuildingUse, readonly XmlNode[]>) {
  const beside = [...uses.values()].map(zones => new Set(zones.flatMap(spacesBeside)))
  const sunlit = ledger.children(ledger.child(building, 'Espace_Tampon_Collection'), 'Espace_Tampon_Solarise').map(item => optionalOf(ledger, item, 'Index'))
  if (sunlit.some(index => index !== undefined && beside.filter(spaces => spaces.has(index)).length > 1)) {
    refuse('UNSUPPORTED_ELEMENT', 'A sunlit space (Espace_Tampon_Solarise) touches several uses of the building. Its temperature follows from all of them in every hour (Annexe III Eq. 108), and they are calculated one after the other (AMB-461).')
  }
}

/**
 * Import a building with several uses for its Bbio (AMB-506): homes, offices, schools, higher education, municipal and school sports halls and school
 * canteens. Each use is one zone, and homes can be two zones of flats. Give `bbio` to `simulateBbioParts`.
 */
export function importRseeUses(xml: string, options: RseeImportOptions = {}): RseeUsesImport {
  const ledger = new Ledger(), { input, buildings, results, joined } = readStudy(xml, ledger), position = options.building ?? 0, building = buildings[position], label = 'Building ' + (position + 1)
  if (options.building === undefined && buildings.length > 1) refuse('CHOOSE_A_BUILDING', 'This file describes ' + buildings.length + ' buildings. Choose one by its position.')
  if (!building) refuse('CHOOSE_A_BUILDING', 'There is no building at position ' + position + '.')
  const found = zonesByUse(ledger, zonesOf(ledger, building), label)
  if (found.size < 2) refuse('UNSUPPORTED_ELEMENT', label + ' has one use. importRsee reads it.')
  refuseSharedSunspace(ledger, building, found)
  const id = options.id ?? 'rsee-building-' + (position + 1)
  const uses = [...found].map(([use, zones]): RseeUse => {
    const alone = without(building, 'Zone_Collection', zone => zones.includes(zone)), file = (node: XmlNode): XmlNode => ({ ...node, children: node.children.map(item => item === building ? alone : item) })
    const own = writeXml({ ...input, children: input.children.map(item => item.name === 'Batiment_Collection' ? file(item) : item) })
    return { use, envelope: plain(importRsee(own, { ...options, building: position, id: id + '-' + use })) }
  })
  const parts = uses.map(({ use, envelope }) => bbioPartOf(envelope, use)), notCalculated = new NoteLines<RseeUsesCode>(wording)
  for (const code of Object.keys(wording) as RseeUsesCode[]) notCalculated.add(code)
  const fileResults = resultsOf(results, ledger.text(building, 'Index'), position, joined.has(building))
  return {
    bbio: { buildingId: id, zoneIds: parts.flatMap(({ declaration }) => declaration.building.zones.map(zone => zone.id)), parts },
    uses, notCalculated: notCalculated.list(), ...(fileResults ? { fileResults } : {})
  }
}
