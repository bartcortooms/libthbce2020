// Read a study exported by an RE2020 tool. The RSEE ("récapitulatif standardisé d'étude
// énergétique et environnementale") holds the thermal engine's own input tree, its results and
// a life-cycle part. This importer turns the envelope of one building of such a file, a single-family
// house, a row of houses or flats, into a BioclimaticDeclaration, and says what it mapped, approximated, dropped and assumed.
// It never copies a name, an address or any free text of the file.
//
// Every element of the thermal input is asked for through a Ledger (rsee-account.ts), which
// remembers what was read. What the import of a file did not read is then either known and
// unused, with a reason, or reported as unrecognised. Do not reach into a node's children here.
import { inclinedBayU } from './method/core/building/inclined-bay-u.js'
import { assumedShutterLimits } from './method/core/solar/assumed-shutter-limits.js'
import { assumedVenetianLimits, carryVenetian, venetianControl, venetianLimits, workedByHand } from './rsee-venetian.js'
import { createStandardCollectiveDwellingInfo } from './method/core/internal-gains/collective-scenario.js'
import { hours, meters, squareMeters, type Hours } from './method/utils/units.js'
import type { WindowToUnheatedSpace } from './method/core/ventilation/opening-hypotheses.js'
import type { OpeningStackHeightInput } from './method/core/ventilation/opening-stack-height.js'
import { climateZoneFor, type BioclimaticDeclaration } from './house.js'
import { isPermitDate, residentialEdition, uses2026Envelope } from './method/core/regulatory/residential-edition.js'
import { Ledger, Notes, verdict, type RseeCoverage, type RseeNote, type RseeUnrecognised, type RseeVerdict } from './rsee-account.js'
import { ceilingsOf, worksOf, type RseeCeilings } from './rsee-ceilings.js'
import { crossedInWinter, withZonesJoined } from './rsee-joined-zones.js'
import { importZoneWithRooms, readUses, roomsOf, saidOf, type UseOfRooms } from './rsee-office.js'
import { checkHallWindows, windowLightsOf } from './rsee-large-rooms.js'
import { Sunspace } from './rsee-sunspace.js'
import { child as outputChild, childrenOf as outputChildren, parseXml, sliceElement, textOf as outputText, type XmlNode } from './rsee-xml.js'

export type { RseeCoverage, RseeDifference, RseeDirection, RseeEffect, RseeNeed, RseeNote, RseeUnrecognised, RseeVerdict } from './rsee-account.js'

export type { RseeCeilings, RseeMissingFact } from './rsee-ceilings.js'

export type RseeRefusal = 'NOT_A_STUDY' | 'UNSUPPORTED_VERSION' | 'CHOOSE_A_BUILDING' | 'NOT_A_HOUSE' | 'SEVERAL_ZONES' |
  'UNSUPPORTED_ELEMENT' | 'INVALID_FILE'

/** The file cannot be imported. `code` is stable; `message` explains in English. */
export class RseeImportError extends Error {
  readonly code: RseeRefusal
  constructor(code: RseeRefusal, message: string) {
    super(message)
    this.name = 'RseeImportError'
    this.code = code
  }
}

export interface RseeBuilding {
  /** Zero-based position in the file, the value to pass as `building`. */
  readonly position: number
  /** Annexe III Tableau 4 usage code of each zone: 1 is a single-family house, 2 collective housing, 3 offices, 4 and 5 schools, 6 libraries, 7 higher education, 8 to 11 hotels (by night and by day), 12 crèches, 13 to 16 restaurants, 17 shops, 18 changing rooms, 21 health establishments by day, 22 airports, 23 and 24 industry, 25 and 28 sports halls, and 26 and 27 school canteens. */
  readonly usages: readonly number[]
  readonly zones: number
  readonly groups: number
  /** Homes the building describes together. A row of houses is often written as one zone with several. */
  readonly dwellings: number
  /** Sum of the groups' habitable areas in m². */
  readonly shabM2: number
  /** The same of their useful areas, for offices and teaching. */
  readonly usefulM2?: number
  readonly importable: boolean
  readonly refusal?: { readonly code: RseeRefusal, readonly message: string }
}

export interface RseeInventory {
  /** Version of the thermal engine input, for example 2025.E1.0.0. */
  readonly engineVersion: string
  readonly department: string
  readonly hasResults: boolean
  readonly buildings: readonly RseeBuilding[]
}

/** What the exporting tool itself computed for the same building, as displayed in the file. */
export interface RseeZoneResults { /** Zone/Index in the file. */ readonly index?: string, readonly dh?: number, readonly dhMax?: number }

/** `index` is Groupe/Index in the file, and `zone` the position of its zone. */
export interface RseeGroupResults { readonly zone: number, readonly index?: string, readonly dh?: number, readonly dhMax?: number }

export interface RseeFileResults {
  readonly referenceSurfaceM2?: number
  readonly bbio?: number
  readonly bbioMax?: number
  /** Summer discomfort in °C·h, of the one group of the building. Absent when the file prints several groups. */
  readonly dh?: number
  readonly dhMax?: number
  /** The same of each zone, in the order of the file, when the building has several with one group each. */
  readonly zones?: readonly RseeZoneResults[]
  /** The same of every group, zone by zone in the order of the file, when a zone has several. */
  readonly groups?: readonly RseeGroupResults[]
  /** Primary energy in kWhep per m² of reference surface, and its non-renewable part. */
  readonly cep?: number
  readonly cepMax?: number
  readonly cepNr?: number
  readonly cepNrMax?: number
  /** The file prints no need and no energy for hot water, so its Cep leaves out a use that every home has (AMB-338). */
  readonly withoutHotWater?: true
  /** Annual needs in kWh per m² of reference surface. */
  readonly heatingKWhM2?: number
  readonly coolingKWhM2?: number
  readonly lightingKWhM2?: number
  readonly monthly?: {
    readonly heatingKWhM2?: readonly number[], readonly coolingKWhM2?: readonly number[],
    readonly lightingKWhM2?: readonly number[], readonly bbio?: readonly number[]
  }
  /** Winter loss coefficients of the one zone in W/K, when the file prints them. */
  readonly lossesWK?: { readonly opaque?: number, readonly bays?: number, readonly bridges?: number,
    readonly ventilation?: number, readonly infiltration?: number }
}

export interface RseeImportReport {
  readonly engineVersion: string
  readonly building: { readonly position: number, readonly of: number, /** Homes calculated together. */ readonly dwellings: number
    /** Annexe III Tableau 4: 1 is a single-family house, 2 collective housing, 3 offices, 4 and 5 schools, 6 libraries, 7 higher education, 8 to 11 hotels (by night and by day), 12 crèches, 13 to 16 restaurants, 17 shops, 18 changing rooms, 21 health establishments by day, 22 airports, 23 and 24 industry, 25 and 28 sports halls, and 26 and 27 school canteens. */ readonly usage: 1 | 2 | UseOfRooms }
  /** Read from the file and carried by the declaration as written. */
  readonly mapped: readonly RseeNote[]
  /** Carried with a stated simplification. */
  readonly approximated: readonly RseeNote[]
  /** Present in the file and absent from the declaration. */
  readonly dropped: readonly RseeNote[]
  /** Values the declaration needs and the file does not hold. */
  readonly defaults: readonly RseeNote[]
  /**
   * Elements, attributes and enumerated values of this building's thermal input which the importer
   * does not know, by name and count. Empty when everything was either read or known and unused.
   */
  readonly unrecognised: readonly RseeUnrecognised[]
  /** How the elements of the thermal input divide between read, known and unused, and unrecognised. */
  readonly coverage: RseeCoverage
  /** What a comparison with the file's own results can mean, derived from the lists above. */
  readonly verdict: RseeVerdict
  readonly fileResults?: RseeFileResults
  /** The maxima of the building by our own calculation, with the facts they follow from. Absent from the report of one zone or group, for offices and for teaching. */
  readonly ceilings?: RseeCeilings
}

export interface RseeImport {
  readonly declaration: BioclimaticDeclaration
  readonly report: RseeImportReport
}

/**
 * Settings of the controller of automatically managed shutters and blinds (Annexe III
 * §5.9.2, Tableau 33). The method gives them no conventional value: they describe the installed device.
 */
export interface RseeAutomaticProtection {
  /** Eclim_auto: incident illuminance on the bay, in lux, from which the bright columns of the closure matrix apply. */
  eclimAutoLux: number
  /** Toph-1limh_auto: operative temperature of the previous hour, in °C, above which the warm columns apply. */
  tophLimHighC: number
  /** Toph-1limb_auto: operative temperature of the previous hour, in °C, below which the cool columns apply. */
  tophLimLowC: number
  /** Vventlim_auto: wind speed, in m/s, from which an exterior roller or Venetian blind is raised. Shutters have no wind rule. Without it no wind raises a Venetian blind. */
  vventlimAutoMs?: number
  /**
   * Says that the two temperatures are assumed, not those of a real control. The published calculation uses them all the same. The one
   * closest to official results then takes 25 and 24 °C and its own way of switching (AMB-267). Settings in the file never get this mark.
   */
  temperaturesAssumed?: true
}

export interface RseeImportOptions {
  /** Zero-based position of the building. Required when the file holds several. */
  building?: number
  /** Identifier of the resulting study. Defaults to a neutral `rsee-building-n`. */
  id?: string
  /** The file holds no coordinates. Without this, the zone's conventional station is used and reported. */
  site?: { latitude: number, longitude: number, timeZone?: number }
  /** Th-B starting state, which no study file holds. Reported as defaults when omitted. */
  initial?: { massC: number, humidityKgPerKg: number }
  /**
   * Controller settings for the automatically managed protections of a file which does not hold
   * them. Settings written in the file take precedence. Without either, shutters and roller blinds are
   * carried as manual motorised ones, and Venetian blinds as automatic with assumed limits (AMB-212). Both are reported as approximated.
   */
  automaticProtection?: RseeAutomaticProtection
}

// Approximate coordinates of the eight stations behind the conventional years. They place the
// sun of a teaching climate. A conventional year carries its own solar angles.
const stations: Record<string, readonly [string, number, number]> = {
  H1a: ['Trappes', 48.77, 2.01], H1b: ['Nancy', 48.69, 6.22], H1c: ['Mâcon', 46.3, 4.8], H2a: ['Rennes', 48.07, -1.73],
  H2b: ['La Rochelle', 46.15, -1.15], H2c: ['Agen', 44.17, 0.59], H2d: ['Carpentras', 44.08, 5.06], H3: ['Nice', 43.65, 7.2]
}
// Annexe III §3.1.3.4: the three altitude classes and the height each one corrects to.
const altitudes = [100, 500, 900] as const
/** The same first temperature of the mass as every example of this library: AMB-034. */
const initialDefault = { massC: 18, humidityKgPerKg: 0.006 }

export function refuse(code: RseeRefusal, message: string): never {
  throw new RseeImportError(code, message)
}

export function numberOf(ledger: Ledger, node: XmlNode, name: string, where: string): number {
  const raw = ledger.text(node, name)
  const value = raw === undefined || raw === '' ? NaN : Number(raw.replace(',', '.'))
  if (!Number.isFinite(value)) refuse('INVALID_FILE', where + '/' + name + ' is ' + (raw === undefined ? 'missing' : 'not a number') + '.')
  return value
}

export function optionalOf(ledger: Ledger, node: XmlNode, name: string): number | undefined {
  const raw = ledger.text(node, name)
  if (raw === undefined || raw === '') return undefined
  const value = Number(raw.replace(',', '.'))
  return Number.isFinite(value) ? value : undefined
}

/**
 * The row of Annexe III Tableau 23 (p. 145) for the wind on a zone, by the height of its middle above the ground (AMB-196).
 * Tableau 24, for a zone which air cannot cross, has no height: the lowest row then stands in the declaration and is not used.
 */
export function windBandOf(base: number, height: number, crossed: boolean): 'BELOW_15_M' | 'FROM_15_TO_50_M' {
  const middle = base + 0.5 * height
  if (!crossed || middle <= 15) return 'BELOW_15_M'
  if (middle > 50) refuse('UNSUPPORTED_ELEMENT', 'The middle of the zone is more than 50 m above the ground, and air can cross it. Annexe III Tableau 23 gives no wind pressure for the normal screening there.')
  return 'FROM_15_TO_50_M'
}

/** Whether the homes of a group of flats have openings on several sides for airing (Annexe III Tableau 43, p. 265). */
function airingOf(ledger: Ledger, group: XmlNode): boolean {
  const value = choiceOf(ledger, group, 'Delta_trav_surv', [0, 1], 'Groupe')
  if (value === undefined) refuse('INVALID_FILE', 'Groupe/Delta_trav_surv is not 0 or 1. Flats need it (Annexe III Tableau 43).')
  return value === 1
}

/** Annexe III Tableau 44 in its printed order, which is that of Type_Ouvrant: side-hung, top- or bottom-hung, tilt and turn, sliding. */
const defaultOpenShares = [0.8, 0.4, 0.2, 0.4] as const

/** The share of an openable bay which can open, when the file marks it as a default by type of opening (AMB-179). Undefined when it is entered. */
function openShareOf(ledger: Ledger, approximated: Notes, item: XmlNode): number | undefined {
  if (choiceOf(ledger, item, 'Valeur_Saisie_Defaut_Rouvmax', [0, 1]) !== 0) return undefined
  const type = choiceOf(ledger, item, 'Type_Ouvrant', [0, 1, 2, 3])
  if (type === undefined) return undefined
  approximated.add('OPENING_RATIO_DEFAULT', 'Bays whose opening ratio is marked as a default: the ratio of Annexe III Tableau 44 for their type of opening is used, and not the one written beside it (AMB-179). The table does not count a fixed part of the bay.', 1)
  return defaultOpenShares[type]
}

/**
 * An enumerated field: its value when it is one of `allowed`. Any other value is reported as
 * unrecognised and not interpreted. With `where`, a missing field refuses the file.
 */
export function choiceOf(ledger: Ledger, node: XmlNode, name: string, allowed: readonly number[], where?: string): number | undefined {
  const raw = ledger.text(node, name)
  if (raw === undefined || raw === '') {
    if (where !== undefined) refuse('INVALID_FILE', where + '/' + name + ' is missing.')
    return undefined
  }
  const value = Number(raw.replace(',', '.'))
  if (allowed.includes(value)) return value
  ledger.unknownValue(node, name, raw)
  return undefined
}

interface Source {
  readonly input: XmlNode
  readonly simulation: XmlNode
  readonly buildings: XmlNode[]
  readonly version: string
  /** The buildings of which two zones are read as one (AMB-235). */
  readonly joined: ReadonlySet<XmlNode>
  /** The same buildings before that, and the kind of works of each. */
  readonly written: readonly XmlNode[]
  readonly works: readonly string[]
  readonly results?: Output
}

/** The result records of the Th-B, Th-C and Th-D parts, each an element with one record for each building. */
interface Output { readonly b: XmlNode, readonly c?: XmlNode, readonly d?: XmlNode }

function outputOf(xml: string): Output | undefined {
  const from = Math.max(0, xml.indexOf('<Sortie_Projet'))
  const part = (letter: string) => {
    const text = sliceElement(xml, 'Sortie_Batiment_' + letter + '_Collection', from)
    return text === undefined ? undefined : parseXml(text).children[0]
  }
  const b = part('B')
  if (!b) return undefined
  // A fault in the other two parts leaves out their figures, not those of Th-B.
  const other = (letter: string) => { try { return part(letter) } catch { return undefined } }
  return defined({ b, c: other('C'), d: other('D') }) as Output
}

/** Internal: rsee-summer.ts reads the equipment of the same file. */
export function readStudy(xml: string, ledger: Ledger): Source {
  if (typeof xml !== 'string') throw new TypeError('Supply the text of the XML file.')
  // An RSEE wraps the engine input in RSET/Entree_Projet. A bare engine input has the root Projet.
  const text = sliceElement(xml, 'Entree_Projet') ?? sliceElement(xml, 'Projet')
  if (text === undefined) refuse('NOT_A_STUDY', 'This file holds no RE2020 thermal input (Entree_Projet).')
  let input: XmlNode
  try {
    input = parseXml(text).children[0]!
  } catch (error) {
    refuse('INVALID_FILE', error instanceof Error ? error.message : String(error))
  }
  const written = outputChildren(outputChild(input, 'Batiment_Collection'), 'Batiment')
  const { input: read, joined } = withZonesJoined(input)
  input = read
  const version = ledger.text(input, 'Version') ?? ''
  if (!/^20\d\d\.E\d/.test(version)) {
    refuse('UNSUPPORTED_VERSION', 'The thermal input has version "' + version +
      '". Only RE2020 engine inputs (20xx.Ex…) are read. An RT2012 study uses another method.')
  }
  const simulation = ledger.child(input, 'Simu')
  const buildings = ledger.children(ledger.child(input, 'Batiment_Collection'), 'Batiment')
  if (!simulation || !buildings.length) refuse('INVALID_FILE', 'The thermal input has no Simu record or no building.')
  let results: Output | undefined
  if (xml.includes('<Sortie_Projet')) {
    try { results = outputOf(xml) } catch { results = undefined }
  }
  return { input, simulation, buildings, version, joined, written, works: worksOf(xml), ...(results ? { results } : {}) }
}

function department(ledger: Ledger, simulation: XmlNode): string {
  const raw = (ledger.text(simulation, 'Departement') ?? '').toUpperCase()
  // Corsica has the numbers 99 and 100 in the format.
  const code = { 99: '2A', 100: '2B' }[raw] ?? (/^\d$/.test(raw) ? '0' + raw : raw)
  try { climateZoneFor(code) } catch {
    refuse('UNSUPPORTED_ELEMENT', 'Department "' + raw + '" is not a metropolitan department of Chapter IV.')
  }
  return code
}

export const zonesOf = (ledger: Ledger, building: XmlNode) => ledger.children(ledger.child(building, 'Zone_Collection'), 'Zone')
export const groupsOf = (ledger: Ledger, zone: XmlNode) => ledger.children(ledger.child(zone, 'Groupe_Collection'), 'Groupe')

/** Why a building cannot be imported, by its uses and by how it is divided. `groups` and `homes` are counted for each zone. */
function refusalOf(label: string, usages: readonly number[], groups: readonly number[], homes: readonly number[]): RseeBuilding['refusal'] {
  const zones = usages.length, rooms = roomsOf(usages[0]) !== undefined && usages.every(usage => usage === usages[0])
  const known = usages.every(usage => usage === 1 || usage === 2 || roomsOf(usage))
  if (!rooms && usages.includes(3) && usages.every(usage => usage === 1 || usage === 2 || usage === 3)) return { code: 'NOT_A_HOUSE', message: label + ' has homes and offices (usage ' + usages.join(', ') +
    '). importRseeParts reads them as two parts: the Bbio of the building and the DH of each part. The other importers read one use.' }
  if (!rooms && known && usages.some(usage => roomsOf(usage))) return { code: 'NOT_A_HOUSE', message: label + ' has several uses (usage ' + usages.join(', ') +
    '). importRseeUses reads each as a part, for the Bbio of the building. The other importers read one use.' }
  if (!rooms && usages.some(usage => usage !== 1 && usage !== 2)) return { code: 'NOT_A_HOUSE', message: label + ' has usage ' + usages.join(', ') +
    '. Only these are imported: single-family houses (usage 1), flats (usage 2), and the other uses of Annexe III Tableau 4 that are calculated, ' + readUses() + '.' }
  if (zones !== 1 && !(zones === 2 && usages.every(usage => usage === 2))) return { code: 'SEVERAL_ZONES', message: label + ' has ' + zones + ' zones. One zone is imported, or two zones of flats.' }
  if (groups.includes(0)) return { code: 'INVALID_FILE', message: label + ' has a zone without a thermal group.' }
  if (rooms) return undefined
  if (homes.some(count => !Number.isInteger(count) || count < 1)) return { code: 'INVALID_FILE', message: label + ' does not say how many dwellings it has (Zone/NB_logement), which its occupancy depends on.' }
  return undefined
}

function describe(ledger: Ledger, building: XmlNode, position: number): RseeBuilding {
  const zones = zonesOf(ledger, building)
  const groups = zones.flatMap(zone => groupsOf(ledger, zone))
  const usages = zones.map(zone => optionalOf(ledger, zone, 'Usage') ?? NaN)
  const homes = zones.map(zone => optionalOf(ledger, zone, 'NB_logement') ?? 0), dwellings = homes.reduce((sum, count) => sum + count, 0)
  const shabM2 = groups.reduce((sum, group) => sum + (optionalOf(ledger, group, 'SHAB') ?? 0), 0)
  const usefulM2 = usages.some(usage => roomsOf(usage)) ? groups.reduce((sum, group) => sum + (optionalOf(ledger, group, 'SU') ?? 0), 0) : undefined
  const refusal = refusalOf('Building ' + (position + 1), usages, zones.map(zone => groupsOf(ledger, zone).length), homes)
  return { position, usages, zones: zones.length, groups: groups.length, dwellings, shabM2, ...(usefulM2 === undefined ? {} : { usefulM2 }),
    importable: refusal === undefined, ...(refusal ? { refusal } : {}) }
}

/** List the buildings of a study file and say which ones `importRsee` can import, with the reason when it cannot. */
export function inspectRsee(xml: string): RseeInventory {
  const ledger = new Ledger()
  const source = readStudy(xml, ledger)
  return { engineVersion: source.version, department: department(ledger, source.simulation), hasResults: source.results !== undefined,
    buildings: listed(source) }
}

/** Every building of the file. One is importable when its whole record can be carried, which only an import shows: nothing is calculated for it. */
function listed(source: Source): RseeBuilding[] {
  return source.buildings.map((building, position) => {
    const summary = describe(new Ledger(), building, position)
    if (summary.refusal) return summary
    try {
      importBuilding(source, new Ledger(), summary)
      return summary
    } catch (error) {
      if (!(error instanceof RseeImportError)) throw error
      return { ...summary, importable: false, refusal: { code: error.code, message: error.message } }
    }
  })
}

// The engine's results are outside the accounting: they are read plainly.
function plain(node: XmlNode, name: string): number | undefined {
  const raw = outputText(node, name)
  if (raw === undefined || raw === '') return undefined
  const value = Number(raw.replace(',', '.'))
  return Number.isFinite(value) ? value : undefined
}

function monthly(node: XmlNode, name: string): number[] | undefined {
  const series = outputChild(node, name)
  if (!series) return undefined
  const values: number[] = []
  for (const item of outputChildren(series, 'Sortie_Mensuelle')) {
    const month = plain(item, 'Mois'), value = plain(item, 'Valeur')
    if (month === undefined || value === undefined || !Number.isInteger(month) || month < 1 || month > 12) return undefined
    values[month - 1] = value
  }
  return values.length === 12 && !values.includes(undefined as never) ? values : undefined
}

function defined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T
}

/** The record of one building in another part of the results. Only its own Index says that it is the same building. */
function sameBuilding(collection: XmlNode | undefined, name: string, index: string | undefined): XmlNode | undefined {
  const matches = outputChildren(collection, name).filter(item => index !== undefined && outputText(item, 'Index') === index)
  return matches.length === 1 ? matches[0] : undefined
}

/** Whether the results of the building count no hot water. With solar panels the energy bought for it can be 0, but not the need. */
const countsNoHotWater = (energy: XmlNode) => plain(energy, 'O_B_Ecs_annuel') === 0 && plain(energy, 'O_Cef_imp_ecs_annuel') === 0

/** Cep, Cep,nr and DH as printed. DH belongs to a group: with several there is no single figure for the building. */
function otherFigures(output: Output, index: string | undefined): RseeFileResults {
  const energy = sameBuilding(output.c, 'Sortie_Batiment_C', index), summer = sameBuilding(output.d, 'Sortie_Batiment_D', index)
  const printed = outputChildren(summer && outputChild(summer, 'Sortie_Zone_D_Collection'), 'Sortie_Zone_D')
  const groups = printed.map(zone => outputChildren(outputChild(zone, 'Sortie_Groupe_D_Collection'), 'Sortie_Groupe_D'))
  const comfortOf = (group: XmlNode) => defined({ dh: plain(group, 'O_NbDegresHeures'), dhMax: plain(group, 'O_NbDegresHeures_max') })
  const alone = groups.flat().length === 1 ? comfortOf(groups.flat()[0]!) : {}
  return defined({
    ...alone, zones: groups.length > 1 && groups.every(own => own.length === 1) ? groups.map(([group], i) => defined({ index: outputText(printed[i]!, 'Index'), ...comfortOf(group!) })) : undefined,
    groups: groups.some(own => own.length > 1) ? groups.flatMap((own, zone) => own.map(group => defined({ zone, index: outputText(group, 'Index'), ...comfortOf(group) }))) : undefined,
    cep: energy && plain(energy, 'O_Cep_annuel'), cepMax: energy && plain(energy, 'O_Cep_Max'),
    cepNr: energy && plain(energy, 'O_Cep_nr_annuel'), cepNrMax: energy && plain(energy, 'O_Cep_nr_Max'),
    withoutHotWater: energy && countsNoHotWater(energy) ? true : undefined
  })
}

function results(output: Output, node: XmlNode): RseeFileResults {
  const printed = outputChildren(outputChild(node, 'Sortie_Zone_B_Collection'), 'Sortie_Zone_B'), zone = printed.length === 1 ? printed[0] : undefined
  const months = defined({ heatingKWhM2: monthly(node, 'O_B_Ch_mois'), coolingKWhM2: monthly(node, 'O_B_Fr_mois'),
    lightingKWhM2: monthly(node, 'O_B_Ecl_mois'), bbio: monthly(node, 'O_Bbio_pts_mois') })
  const losses = zone ? defined({ opaque: plain(zone, 'H_Th_op'), bays: plain(zone, 'Hg_es_hiver'),
    bridges: plain(zone, 'H_Th_PT'), ventilation: plain(zone, 'H_Vent_Hiver'), infiltration: plain(zone, 'H_V_Def_Hiver') }) : {}
  return defined({
    referenceSurfaceM2: plain(node, 'O_SREF'), bbio: plain(node, 'O_Bbio_pts_annuel'), bbioMax: plain(node, 'O_Bbio_Max'),
    ...otherFigures(output, outputText(node, 'Index')),
    heatingKWhM2: plain(node, 'O_B_Ch_annuel'), coolingKWhM2: plain(node, 'O_B_Fr_annuel'),
    lightingKWhM2: plain(node, 'O_B_Ecl_annuel'),
    monthly: Object.keys(months).length ? months : undefined, lossesWK: Object.keys(losses).length ? losses : undefined
  })
}

/** @internal The output record of a building: by its Index when that is unambiguous, else by position. */
export function resultsOf(output: Output | undefined, index: string | undefined, position: number, joined: boolean): RseeFileResults | undefined {
  const all = outputChildren(output?.b, 'Sortie_Batiment_B')
  const matches = all.filter(item => outputText(item, 'Index') === index)
  const node = matches.length === 1 ? matches[0] : all[position]
  const printed = output && node ? results(output, node) : undefined
  return printed && joined ? ofOneZone(printed) : printed
}

/** What the file prints for each of two zones, as the results of the groups of one zone (AMB-235). */
function ofOneZone({ zones, groups, ...building }: RseeFileResults): RseeFileResults {
  // The Index is that of a zone, not of its group.
  const both = groups ?? zones?.map(({ dh, dhMax }) => defined({ dh, dhMax }))
  return { ...building, ...(both ? { groups: both.map(group => ({ ...group, zone: 0 })) } : {}) }
}

/** The results of one building in an engine output or a complete study file. */
export function rseeResults(xml: string, building = 0): RseeFileResults | undefined {
  if (typeof xml !== 'string') throw new TypeError('Supply the text of the XML file.')
  const output = outputOf(xml), node = outputChildren(output?.b, 'Sortie_Batiment_B')[building]
  return output && node ? results(output, node) : undefined
}

// The seven matrices of the slats of a Venetian blind (Annexe III Tableau 35 and §5.10, pp. 222, 223, 235 and 236). A bay without such
// a blind has them too, filled with the factors of its own glazing or shutter.
const slatMatrices = ['M_suntracking_Sw_BC', 'M_suntracking_Sw_E', 'M_suntracking_Tl_BCE', 'M_fixe_Sw_BC', 'M_fixe_Sw_E', 'M_fixe_Tl_BC', 'M_fixe_Tl_E']

/** Tableau 33 bounds: an illuminance and a wind speed from zero, and a high limit not below the low one. */
function controller(eclimAutoLux: number | undefined, tophLimHighC: number | undefined, tophLimLowC: number | undefined,
  vventlimAutoMs: number | undefined): RseeAutomaticProtection | undefined {
  if (eclimAutoLux === undefined || tophLimHighC === undefined || tophLimLowC === undefined) return undefined
  if (!(eclimAutoLux >= 0) || !Number.isFinite(eclimAutoLux) || !Number.isFinite(tophLimHighC) || !Number.isFinite(tophLimLowC) ||
      tophLimHighC < tophLimLowC || (vventlimAutoMs !== undefined && !(vventlimAutoMs >= 0 && Number.isFinite(vventlimAutoMs)))) return undefined
  return { eclimAutoLux, tophLimHighC, tophLimLowC, ...(vventlimAutoMs === undefined ? {} : { vventlimAutoMs }) }
}

/** Figure 29: M_horl_jour holds the first and last day hour, each for winter, mid-season and summer. */
function daySchedule(text: string | undefined) {
  const rows = (text ?? '').split(';').map(row => row.split(/\s+/).filter(Boolean).map(Number))
  if (rows.length !== 2 || rows.some(row => row.length !== 3 || row.some(hour => !(hour >= 1 && hour <= 24)))) return undefined
  const [start, end] = rows as [number[], number[]]
  return Object.fromEntries((['winter', 'mid', 'summer'] as const).map((season, i) => [season, { startHour: start[i]!, endHour: end[i]! }]))
}

type Building = BioclimaticDeclaration['building']
type Envelope = Building['envelope']
type AzimuthalMask = { kind: 'permanent', horizon: number[] } | { kind: 'deciduous', horizon: number[], vegetationStart: Hours, vegetationEnd: Hours }
type NearMask = Envelope['windows'][number] extends { baySolar?: infer S } ? S extends { nearMasks: readonly (infer M)[] } ? M : never : never

const alphaOf = (value: number) => ((value % 360) + 360) % 360
const compass: Record<number, string> = { 0: 'S', 45: 'SW', 90: 'W', 135: 'NW', 180: 'N', 225: 'NE', 270: 'E', 315: 'SE' }
/** Annexe III §3.2.2: alpha runs clockwise from south. Exact compass bearings keep their letter. */
const orientation = (alpha: number) => (compass[alphaOf(alpha)] ?? alphaOf(alpha)) as Envelope['walls'][number]['orientation']

/**
 * Import one single-family house, or one building of offices or teaching, of an RSEE (or of a bare RE2020 engine input) as an
 * envelope-only study. Homes described together are imported as a whole, with each thermal group of their zone. Installed equipment is not imported. Throws RseeImportError when the
 * file or the chosen building is outside what can be carried faithfully.
 */
export function importRsee(xml: string, options: RseeImportOptions = {}): RseeImport {
  const ledger = new Ledger()
  const source = readStudy(xml, ledger)
  const count = source.buildings.length, position = options.building ?? 0
  if (options.building === undefined && count > 1) {
    refuse('CHOOSE_A_BUILDING', 'This file describes ' + count + ' buildings (' + listed(source).filter(item => item.importable).length +
      ' importable). Choose one by its position.')
  }
  const node = source.buildings[position]
  if (!node) refuse('CHOOSE_A_BUILDING', 'There is no building at position ' + position + '.')
  const summary = describe(ledger, node, position)
  if (summary.refusal) refuse(summary.refusal.code, summary.refusal.message)
  return importBuilding(source, ledger, summary, options)
}

/** @internal For what reads the equipment of homes. That of offices is read by importRseeOffice. */
export function importHousing(xml: string, options: RseeImportOptions = {}): RseeImport {
  const read = importRsee(xml, options)
  const { usage } = read.report.building
  if (usage > 3) refuse('NOT_A_HOUSE', 'This building is for ' + saidOf(usage as UseOfRooms) + ', and this reads homes. importRsee reads what its Bbio needs. Nothing else of it is calculated.')
  if (usage === 3) refuse('NOT_A_HOUSE', 'This building has offices, and this reads homes. importRsee reads what the Bbio of offices needs, and importRseeOffice what their DH needs too. Their Cep is not calculated.')
  return read
}

/** @internal AMB-232. Whether a permit falls under the Th-Bat rules of 29 April 2026. */
export function isLaterPermit(date: string | undefined): boolean {
  const edition = residentialEdition(date)
  return edition !== undefined && uses2026Envelope(edition)
}
/** @internal */
export const laterPermit = 'The permit is later than 30 April 2026. The U-values, thermal bridges and inertia are taken as they stand: the file does not say whether they follow the Th-Bat rules of 29 April 2026, and this library has not checked it (AMB-232).'

function checkSupplied({ eclimAutoLux, tophLimHighC, tophLimLowC, vventlimAutoMs, temperaturesAssumed }: RseeAutomaticProtection) {
  if (!controller(eclimAutoLux, tophLimHighC, tophLimLowC, vventlimAutoMs)) {
    throw new RangeError('automaticProtection needs an illuminance of 0 lux or more, two finite temperature limits with the high one not below the low one and, when given, a wind speed of 0 m/s or more.')
  }
  if (temperaturesAssumed !== undefined && temperaturesAssumed !== true) throw new RangeError('automaticProtection.temperaturesAssumed is true or left out.')
}

const schools = { date: '2022-07-01', said: '1 July 2022', source: 'décret 2021-1004, AMB-479' }
const sinceMay2026 = (choice: string) => ({ date: '2026-05-01', said: '1 May 2026', source: 'décret 2026-16, ' + choice })
/** The first permits under the regulation. Offices are read without looking at theirs. */
const firstPermits: { readonly [usage in Exclude<UseOfRooms, 3>]: { readonly date: string, readonly said: string, readonly source: string } } = {
  4: schools, 5: schools, 7: sinceMay2026('AMB-474'), 25: sinceMay2026('AMB-503'), 26: sinceMay2026('AMB-484'), 27: sinceMay2026('AMB-484'),
  13: sinceMay2026('AMB-662'), 14: sinceMay2026('AMB-662'), 15: sinceMay2026('AMB-662'), 16: sinceMay2026('AMB-662'), 17: sinceMay2026('AMB-664'), 6: sinceMay2026('AMB-666'), 12: sinceMay2026('AMB-666'), 18: sinceMay2026('AMB-666'), 8: sinceMay2026('AMB-672'), 9: sinceMay2026('AMB-672'), 10: sinceMay2026('AMB-668'), 11: sinceMay2026('AMB-668'), 19: sinceMay2026('AMB-674'), 20: sinceMay2026('AMB-674'), 21: sinceMay2026('AMB-668'), 22: sinceMay2026('AMB-668'), 23: sinceMay2026('AMB-670'), 24: sinceMay2026('AMB-670'), 28: sinceMay2026('AMB-662')
}

/** Where the building stands. The file gives a department and an altitude class, nothing else. */
function siteOf({ simulation }: Source, ledger: Ledger, rooms: UseOfRooms | undefined, options: RseeImportOptions, { mapped, approximated, defaults }: Record<'mapped' | 'approximated' | 'defaults', Notes>) {
  const departmentCode = department(ledger, simulation)
  const climateZone = climateZoneFor(departmentCode)
  const altitudeClass = numberOf(ledger, simulation, 'Altitude', 'Simu')
  const altitude = altitudes[altitudeClass], permit = ledger.text(simulation, 'Date_depot_PC')
  if (altitude === undefined) refuse('UNSUPPORTED_ELEMENT', 'Simu/Altitude ' + altitudeClass + ' is not one of the classes 0, 1 or 2.')
  mapped.add('SITE', 'Department ' + departmentCode + ', hence climate zone ' + climateZone + '.')
  approximated.add('ALTITUDE_CLASS', 'The file gives an altitude class only (' + ['up to 400 m', 'above 400 m up to 800 m', 'above 800 m'][altitudeClass] +
    '). The declaration uses ' + altitude + ' m, the height the method corrects that class to.')
  if (rooms && rooms !== 3 && !(isPermitDate(permit) && permit >= firstPermits[rooms].date)) {
    const first = firstPermits[rooms]
    refuse('UNSUPPORTED_ELEMENT', 'The file gives no permit date from ' + first.said + '. From that day the regulation applies to ' + saidOf(rooms) + ' (' + first.source + ').')
  }
  if (isLaterPermit(permit)) approximated.add('LATER_PERMIT', laterPermit)
  const station = stations[climateZone]!
  if (!options.site) {
    defaults.add('COORDINATES', 'No coordinates in the file. Used ' + station[1] + '°, ' + station[2] + '° (' + station[0] + ', the station of zone ' +
      climateZone + ') and UTC+1. They place the sun of a teaching climate only.')
  }
  return { permitFromMay2026: isLaterPermit(permit), departmentCode, climateZone, altitude, site: options.site ?? { latitude: station[1], longitude: station[2] }, timeZone: options.site?.timeZone ?? 1 }
}

function importBuilding(source: Source, ledger: Ledger, summary: RseeBuilding, options: RseeImportOptions = {}): RseeImport {
  const { position, dwellings } = summary, count = source.buildings.length, flats = summary.usages[0] === 2, rooms = roomsOf(summary.usages[0])
  const mapped = new Notes(), approximated = new Notes(), dropped = new Notes(), defaults = new Notes()
  const supplied = options.automaticProtection
  if (supplied !== undefined) checkSupplied(supplied)
  const node = source.buildings[position]!
  const number = (item: XmlNode, name: string, where: string) => numberOf(ledger, item, name, where)
  const child = (item: XmlNode, name: string) => ledger.child(item, name)
  const childrenOf = (item: XmlNode | undefined, name: string) => ledger.children(item, name)
  const textOf = (item: XmlNode, name: string) => ledger.text(item, name)
  const id = options.id ?? 'rsee-building-' + (position + 1)

  const { departmentCode, climateZone, altitude, site, timeZone, permitFromMay2026 } = siteOf(source, ledger, rooms, options, { mapped, approximated, defaults })

  // Unheated spaces: a static reduction factor b on the surfaces which face them.
  const buffers = new Map<number, number>()
  const bufferCollection = child(node, 'Espace_Tampon_Collection')
  for (const item of childrenOf(bufferCollection, 'Espace_Tampon_Non_Solarise')) {
    buffers.set(number(item, 'Index', 'Espace_Tampon_Non_Solarise'), number(item, 'b_et_ns', 'Espace_Tampon_Non_Solarise'))
  }
  // A sunlit space is read once the surfaces that face it are known. One which no surface faces has no role.
  const sunspaces = new Map(childrenOf(bufferCollection, 'Espace_Tampon_Solarise').map(item => {
    const index = number(item, 'Index', 'Espace_Tampon_Solarise')
    return [index, { item, space: sunspaceOf(item, index, id, { ledger, mapped, approximated, dropped }) }]
  }))
  function bufferOf(item: XmlNode, where: string): Beside | undefined {
    const index = number(item, 'Id_Et', where)
    if (index === 0) return undefined
    const sunlit = sunspaces.get(index)?.space
    if (sunlit) return { id: index, b: 1, sunlit }
    const b = buffers.get(index)
    if (b === undefined && item.name === 'Lineaire') {
      approximated.add('BRIDGE_SPACE_MISSING', 'Thermal bridges that name an unheated space which the building does not have. Only such a space reduces the loss of a bridge (Annexe III §5.18.2, p. 295), so they count as bridges to the outside, with b = 1. If the space exists, they lose less heat than is calculated here (AMB-241).', 1)
      return undefined
    }
    if (b === undefined) refuse('INVALID_FILE', where + ' names buffer space ' + index + ', which the building does not declare.')
    return { id: index, b }
  }

  const envelope: Envelope = { walls: [], windows: [], floors: [], roofs: [], linearThermalBridges: [], pointThermalBridges: [],
    windExposure: 'average' } as unknown as Envelope
  const origin = 'RSEE thermal input, engine version ' + source.version + ', building ' + (position + 1) + ' of ' + count
  if (source.joined.has(node)) noteJoined(mapped)
  const zones = importZones(zonesOf(ledger, node), { ledger, mapped, approximated, dropped, supplied, bufferOf, envelope, flats, rooms, permitFromMay2026, origin, id })
  const initial = options.initial ?? initialDefault, sunlit = sunlitPart(sunspaces.values(), ledger, { rooms, initial })

  dropped.add('BBIO_CEILING', 'The Bbio ceiling is not recomputed. The file\'s own Bbio_max is shown when present.')
  dropped.add('LIFE_CYCLE', 'The project administration and the life-cycle (carbon) part of the study. They lie outside the thermal input and are not examined.')

  if (!options.initial) {
    defaults.add('INITIAL_STATE', 'No starting state in the file. The thermal mass ' + (rooms ? 'and the air start' : 'starts') + ' at ' + initial.massC + ' °C and the indoor air holds ' +
      initial.humidityKgPerKg * 1000 + ' g of water per kg, at the end of hour zero.')
  }

  const starts = startsOf(zones, initial.humidityKgPerKg)
  const building = {
    id: id + '-part', name: id,
    location: { climateZone, altitude, latitude: site.latitude, longitude: site.longitude, timeZone, department: departmentCode },
    noiseZone: { kind: 'per-bay' },
    regulatoryReferenceSurface: { value: zones.reduce((sum, { shab }) => sum + shab, 0), basis: rooms ? 'SU' : 'SHAB', scope: { kind: 'whole-building' },
      provenance: { source: origin, sourceField: rooms ? 'Groupe/SU' : 'Groupe/SHAB' } },
    zones: zones.map(({ zone }) => zone), envelope, ...sunlit
  } as unknown as Building

  const declaration: BioclimaticDeclaration = {
    id, building,
    assumptions: [
      { inputPath: 'building', basis: 'SOURCE_DECLARATION', source: origin,
        description: 'Envelope, group and site operands read from the study file. See the import report for what was approximated or dropped.' },
      { inputPath: 'building.location', basis: 'CALLER_ASSUMPTION',
        source: options.site ? 'Coordinates supplied to the importer' : 'Importer default: conventional station of the climate zone',
        description: 'Latitude, longitude and time zone are not in the study file. Altitude is the correction height of the file\'s altitude class.' },
      ...(approximated.has('AUTOMATIC_SETTINGS_SUPPLIED') ? [{ inputPath: 'building.envelope.windows', basis: 'CALLER_ASSUMPTION',
        source: 'Controller settings supplied to the importer',
        description: 'Illuminance and temperature limits of automatically managed protections. The study file does not hold them and the method gives them no conventional value.' }] : []),
      { inputPath: 'bbio.initialization.fixed.mass', basis: 'CALLER_ASSUMPTION',
        source: options.initial ? 'Starting state supplied to the importer' : 'Importer default', description: 'Initial Th-B condition at the end of hour zero.' },
      ...starts.paths.map(inputPath => ({ inputPath, basis: 'CALLER_ASSUMPTION',
        source: options.initial ? 'Starting state supplied to the importer' : 'Importer default', description: 'Initial Th-B condition at the end of hour zero.' }))
    ],
    bbio: { initialization: { mode: 'fixed', fixed: { air: rooms ? initial.massC : 'setpoint', mass: initial.massC } }, ...starts.declared }
  } as unknown as BioclimaticDeclaration

  const fileResults = resultsOf(source.results, textOf(node, 'Index'), position, source.joined.has(node))
  const ceilings = rooms ? undefined : ceilingsOf({ building: source.written[position]!, position, works: source.works, date: textOf(source.simulation, 'Date_depot_PC'), climateZone, altitude, flats }, count)
  // Everything of this building's thermal input which the import above did not ask for.
  const { unrecognised, coverage } = ledger.audit(source.input, new Set(source.buildings.filter(item => item !== node)), { approximated, dropped }, summary.usages[0]!)
  const lists = { mapped: mapped.list(), approximated: approximated.list(), dropped: dropped.list(), defaults: defaults.list(), unrecognised }
  return { declaration, report: { engineVersion: source.version, building: { position, of: count, dwellings, usage: rooms ?? (flats ? 2 : 1) }, ...lists, coverage,
    verdict: verdict(lists, { climateZone, altitudeM: altitude }), ...(fileResults ? { fileResults } : {}), ...(ceilings ? { ceilings } : {}) } }
}

/** The unheated space that a surface faces, with its fixed factor b. A sunlit one has the factors of each hour instead, so what faces it keeps its whole loss, a b of 1 (Annexe III Eq. 106). */
interface Beside { readonly id: number, readonly b: number, readonly sunlit?: Sunspace }

const sunspaceOf = (item: XmlNode, index: number, id: string, notes: Pick<ZoneContext, 'ledger' | 'mapped' | 'approximated' | 'dropped'>) => {
  const { ledger, mapped, approximated } = notes
  return new Sunspace(item, index, id, { mapped, approximated,
    number: (node, name, where) => numberOf(ledger, node, name, where), optional: (node, name) => optionalOf(ledger, node, name),
    choice: (node, name, allowed, where) => choiceOf(ledger, node, name, allowed, where),
    planesOf: node => ledger.children(ledger.child(node, 'Paroi_Ext_ET_Collection'), 'Paroi_Ext_ET'),
    masksOf: (node, where) => ({ azimuthalMasks: farMasksOf(notes, node, 'wall of a sunlit space', true, true), nearMasks: nearMasksOf(ledger, ledger.child(node, 'Masque_Collection'), where) }),
    invalid: message => refuse('INVALID_FILE', message), unsupported: message => refuse('UNSUPPORTED_ELEMENT', message) })
}

/** The sunlit spaces that something faces. */
function sunlitPart(spaces: Iterable<{ readonly item: XmlNode, readonly space: Sunspace }>, ledger: Ledger, { rooms, initial }: { readonly rooms: UseOfRooms | undefined, readonly initial: typeof initialDefault }) {
  const solarizedBuffers = [...spaces].flatMap(({ item, space }) => {
    const declared = space.declaration(rooms && initial.massC)
    if (!declared) ledger.cover(item)
    return declared ?? []
  })
  return solarizedBuffers.length ? { solarizedBuffers } : {}
}

/** @internal What the readers of a zone share. */
export interface ZoneContext {
  readonly ledger: Ledger, readonly mapped: Notes, readonly approximated: Notes, readonly dropped: Notes
  readonly supplied: RseeAutomaticProtection | undefined
  /** The unheated space that a surface faces. */
  readonly bufferOf: (item: XmlNode, where: string) => Beside | undefined
  /** Receives the surfaces of every zone. */
  readonly envelope: Envelope
  readonly flats: boolean
  /** The use, when it is one with rooms of its own. Absent for homes. */
  readonly rooms: UseOfRooms | undefined
  /** The rooms of offices then have the light of that edition (AMB-363). */
  readonly permitFromMay2026: boolean
  readonly origin: string
  /** The identifiers of the zone start with it. */
  readonly id: string
}

/** @internal */
export type ImportedZone = Omit<ReturnType<typeof importZone>, 'zone'> & { readonly zone: { readonly id: string, readonly name: string, readonly groups: readonly object[] } & Record<string, unknown> }
/** The starting humidity of every group. Groups that share the air of a zone have theirs with the declaration of that air: one for a single zone, else a list. */
function startsOf(zones: readonly ImportedZone[], humidity: number) {
  const of = (own: readonly ImportedZone[]) => own.flatMap(({ groupIds }) => groupIds).map(groupId => ({ groupId, endHour: 0, humidity }))
  const shared = zones.filter(({ sharedAir }) => sharedAir), starts = of(zones.filter(({ sharedAir }) => !sharedAir))
  const airs = shared.map(zone => ({ ...zone.sharedAir!, initialHumidity: of([zone]) })), list = zones.length > 1
  const paths = [...starts.map((_, i) => `bbio.initialHumidity[${i}].humidity`),
    ...airs.flatMap((air, z) => air.initialHumidity.map((_, i) => `bbio.sharedZoneBbio${list ? `[${z}]` : ''}.initialHumidity[${i}].humidity`))]
  return { paths, declared: { ...(starts.length ? { initialHumidity: starts } : {}), ...(airs.length ? { sharedZoneBbio: list ? airs : airs[0] } : {}) } }
}

function noteJoined(mapped: Notes) {
  mapped.add('ZONES_JOINED', 'The file describes two zones that air crosses alike. The method puts flats in two zones only when air can cross one and not the other in winter (Annexe III pp. 69 and 143), so they are calculated as the groups of one zone. ' +
    'They share its air, which they do not in the results of the file, so a small difference is expected (AMB-235).')
}

/** The one zone of a building, or its two zones of flats (AMB-197). Their surfaces go to the envelope of the building. */
function importZones(nodes: readonly XmlNode[], context: ZoneContext) {
  const { ledger, mapped, id } = context, several = nodes.length > 1
  if (several) {
    mapped.add('TWO_ZONES', 'The building is described as two zones. The Th-B calculation gives each its own temperatures, air and seasons, because nothing in it joins them (AMB-197). ' +
      'Bbio of the building is the sum of their needs over the whole living area.')
  }
  const zones = nodes.map((node, i) => {
    const own = { ...context, id: i === 0 ? id : id + '-' + (i + 1) }, groups = groupsOf(ledger, node)
    const zone: ImportedZone = own.rooms ? importZoneWithRooms(node, groups, own.rooms, own) : importZone(node, groups, own, several ? 'Zone ' + (i + 1) : '')
    groups.forEach((group, g) => {
      const windowsToUnheatedSpaces = importSurfaces(group, zone.groupIds[g]!, groups.length > 1 ? { ...own, id: zone.groupIds[g]! } : own)
      if (windowsToUnheatedSpaces.length) Object.assign(zone.zone.groups[g]!, { windowsToUnheatedSpaces })
    })
    checkHallWindows(own, zone.zone.groups)
    return { ...zone, zone: { ...zone.zone, effectiveQ4PaSurf: airtightnessOfZone(zone, context, several ? 'Zone ' + (i + 1) + ': ' : '') } }
  })
  if (several && zones[0]!.crossing === zones[1]!.crossing) {
    refuse('SEVERAL_ZONES', 'Both zones have the same Zone/Is_Traversant, and another height. The method puts flats in two zones only when air can cross one and not the other in winter (Annexe III pp. 69 and 143). Two such zones are read as one when they have the same height (AMB-235).')
  }
  return zones
}

/** Annexe III Tableau 30 (pp. 153 and 154), m³/(h·m²). */
const defaultQ4PaSurf: Readonly<Record<1 | 2 | UseOfRooms, number>> = { 1: 0.6, 2: 1, 3: 1.7, 4: 1.7, 5: 1.7, 6: 1.7, 7: 1.7, 8: 1.7, 9: 1.7, 10: 1.7, 11: 1.7, 12: 1.7, 13: 1.7, 14: 1.7, 15: 1.7, 16: 1.7, 17: 3, 18: 1.7, 19: 1.7, 20: 1.7, 21: 1.7, 22: 3, 23: 3, 24: 3, 25: 1.7, 26: 1.7, 27: 1.7, 28: 1.7 }

/** The airtightness that the file has for a group. The zone has one: see `airtightnessOfZone`. */
export function airtightnessOf(group: XmlNode, { ledger, mapped, flats, rooms }: ZoneContext, label: string): number {
  const permeability = ledger.child(group, 'Permeabilite') ?? group
  // AMB-572: 1 is an entered value, 0 the default of the method. That one is not raised for a sample or for works, as a measured one is.
  if (choiceOf(ledger, permeability, 'Valeur_Saisie_Defaut_Q4PaSurf', [0, 1]) === 0) {
    const value = defaultQ4PaSurf[rooms ?? (flats ? 2 : 1)], written = optionalOf(ledger, permeability, 'Q4PaSurf')
    ledger.cover(permeability)
    mapped.append('PERMEABILITY_DEFAULT', label + 'The file asks for the default airtightness of the method, not for a measured one: ' + value + ' m³/(h·m²) for this use (Annexe III §5.6.3.3.3, Tableau 30, AMB-572).' +
      (written && written !== value ? ' The ' + written + ' written beside it is not used.' : ''))
    return value
  }
  const entered = numberOf(ledger, permeability, 'Q4PaSurf', 'Permeabilite')
  // Annexe III §5.6.3.3.3: a permeability measured by sampling is multiplied by 1.2. The flag reads
  // the other way round: 0 is a measurement by sampling, 1 a measurement on the building itself.
  if (choiceOf(ledger, permeability, 'id_echantillonnage_permea', [0, 1]) !== 0) return entered
  mapped.append('PERMEABILITY_SAMPLING', label + 'Airtightness measured by sampling: the entered Q4Pa-surf of ' + entered +
    ' m³/(h·m²) is multiplied by 1.2, as the method does (Annexe III §5.6.3.3.3).')
  return entered * 1.2
}

/** « dans la limite de 15m maximum » (Annexe III §5.13.3.2.3, p. 266), m. */
const highestOpening = 15

/**
 * The height of the open windows of a group (AMB-238). It is 1.5 m, except above 4 m in a house or in tall rooms (Annexe III §5.13.3.2.3, p. 266).
 * A file has no field for tall rooms: `Def_Httf` 0 says that the height was entered as an exception. There 15 m is the most that counts (AMB-442).
 */
export function openingHeightOf(group: XmlNode, { ledger, flats, rooms, approximated }: Pick<ZoneContext, 'ledger' | 'flats' | 'rooms' | 'approximated'>): { height: OpeningStackHeightInput, said: string } {
  const written = numberOf(ledger, group, 'Httf', 'Groupe'), exception = choiceOf(ledger, group, 'Def_Httf', [0, 1]) === 0
  if (!(written >= 0)) refuse('INVALID_FILE', 'Groupe/Httf is ' + written + ' m. The height of the open windows cannot be negative (Annexe III Tableau 41, p. 257).')
  const notAHouse = flats || rooms !== undefined
  if (written > 4 && (!notAHouse || exception)) {
    const counted = Math.min(written, highestOpening)
    if (counted < written) approximated.add('OPENING_HEIGHT_LIMIT', 'The height between the bottom of the lowest and the top of the highest opening is above 15 m in the file. The method lets no more than 15 m be entered (Annexe III §5.13.3.2.3, p. 266), so 15 m is used. ' +
      'It is the height within one dwelling, or within one tall room. The height of a building is not meant, and may have been entered by mistake (AMB-442).', 1)
    return { height: { kind: 'OFFICIAL_INPUT_FILE', enteredHttf: meters(counted) }, said: counted + ' m' + (counted < written ? ' (the file has ' + written + ' m)' : '') }
  }
  // The published calculation does not use the height of the file. The one closest to official results does, in a house.
  return { height: { kind: 'GENERAL', ...(notAHouse || written === 1.5 ? {} : { heightInFile: meters(written) }) }, said: '1.5 m' + (written === 1.5 ? '' : ' (the file has ' + written + ' m, which counts only above 4 m in a house or in tall rooms, Annexe III p. 266)') }
}

/**
 * The one airtightness of a zone. Tableau 21 (p. 138) wants the same value for all its groups. When a file has several, it is the mean of
 * Eq. 2400 (p. 1361), by the area of walls, roofs and bays without the floors (AMB-242). The leaks of the zone keep their sum (Eq. 150).
 */
function airtightnessOfZone({ q4s, groupIds }: { readonly q4s: readonly number[], readonly groupIds: readonly string[] }, { envelope, approximated }: ZoneContext, prefix: string): number {
  const [first] = q4s as [number]
  if (q4s.every(q4 => q4 === first)) return first
  const surfaces = [...envelope.walls, ...envelope.roofs, ...envelope.windows]
  const areas = groupIds.map(id => surfaces.reduce((sum, { groupId, area }) => sum + (groupId === id ? area : 0), 0)), whole = areas.reduce((sum, area) => sum + area, 0)
  if (!(whole > 0)) refuse('INVALID_FILE', prefix + 'The groups of the zone have different values of airtightness and no wall, roof or bay to take their mean by (Annexe III Eq. 2400).')
  const mean = areas.reduce((sum, area, i) => sum + area * q4s[i]!, 0) / whole
  approximated.append('AIRTIGHTNESS_MEAN', prefix + 'The groups of the zone have different values of airtightness (Q4Pa-surf ' + [...new Set(q4s)].map(q4 => Number(q4.toFixed(4))).join(' and ') +
    ' m³/(h·m²)). The method has one for a zone (Annexe III Tableau 21, p. 138). Their mean by the area of walls, roofs and windows is used, ' + Number(mean.toFixed(4)) + ' m³/(h·m²) (Eq. 2400, p. 1361, AMB-242).')
  return mean
}

/** The daily inertia of a group: a class, or the values entered with class 0. */
export function inertiaOf(ledger: Ledger, group: XmlNode) {
  const inertia = ledger.child(group, 'Inertie'), inertiaClass = numberOf(ledger, inertia ?? group, 'Type_Inertie_Quotidienne', 'Inertie')
  if (!Number.isInteger(inertiaClass) || inertiaClass < 0 || inertiaClass > 5) {
    refuse('UNSUPPORTED_ELEMENT', 'Inertie/Type_Inertie_Quotidienne ' + inertiaClass + ' is outside 0…5.')
  }
  return { inertiaClass, ...(inertiaClass === 0 ? { customInertia: { Amq_surf: numberOf(ledger, inertia!, 'Amq_surf', 'Inertie'), Cmq_surf: numberOf(ledger, inertia!, 'Cmq_surf', 'Inertie') } } : {}) }
}

/** One thermal group of a zone, without its surfaces. `label` starts what the report says of it. */
function importGroup(group: XmlNode, groupId: string, zoneId: string, context: ZoneContext, { label, several, zoneHeight, homes }: { label: string, several: boolean, zoneHeight: number, homes: boolean }) {
  const { ledger, mapped, flats, origin, id } = context, G = 'Groupe'
  const number = (item: XmlNode, name: string, where: string) => numberOf(ledger, item, name, where)
  const shab = number(group, 'SHAB', G)
  if (!(shab > 0)) refuse('UNSUPPORTED_ELEMENT', 'Groupe/SHAB must be positive.')
  const volume = number(group, 'V', G)
  const { inertiaClass, ...entered } = inertiaOf(ledger, group)
  const q4 = airtightnessOf(group, context, label)
  const hygieneFlow = number(group, 'Qv_occ_BBIO', G)
  const opening = openingHeightOf(group, context)
  const airing = flats ? airingOf(ledger, group) : undefined
  mapped.append('GROUP', label + 'Habitable area ' + shab + ' m², volume ' + volume + ' m³, daily inertia ' +
    (inertiaClass === 0 ? 'entered as Amq/Cmq' : 'class ' + inertiaClass) + ', airtightness Q4Pa-surf ' + Number(q4.toFixed(4)) +
    ' m³/(h·m²), conventional hygiene airflow ' + hygieneFlow + ' m³/h, opening height ' + opening.said + ', zone height ' + zoneHeight + ' m.')
  // With one group, its area is that of the building.
  const reference = label ? { regulatoryReferenceSurface: { value: shab, basis: 'SHAB', provenance: { source: origin, sourceField: 'Groupe/SHAB' } } } : {}
  // A group alone has no Hall to be.
  // The only group of a zone exchanges no air with others, so it may be marked as their hall (Annexe III p. 133).
  const marked = choiceOf(ledger, group, 'Is_Hall', [0, 1]) === 1, isHall = several && marked
  return { q4, airing, hygieneFlow, isHall, cooled: choiceOf(ledger, group, 'Is_Climatise', [0, 1]) === 1,
    group: {
      id: groupId, name: homes ? 'Heated dwellings' : 'Heated dwelling', zoneId, area: shab, ...reference, volume, inertiaClass,
      // The conventional dwelling setpoints of Th-B, as the compact declarations author them.
      heatingSetpoint: 19, coolingSetpoint: 26, ...(airing === undefined ? {} : { surventilationTraversant: airing }),
      ...entered,
      openingStackHeight: opening.height,
      // The Hall has its conventional ventilation in the declaration of the shared air.
      ...(isHall ? {} : { residentialBbioVentilationSystems: [{ systemId: (several ? groupId : id) + '-conventional', groupId, hygieneFlow }] })
    } }
}
type ImportedGroup = ReturnType<typeof importGroup>

/**
 * How the groups of one zone exchange air in Bbio: through a Hall without volume, or through the group that the file marks as the Hall (AMB-215).
 * As with one group, the inlets of the project are left out (AMB-165).
 */
export function sharedAirOf(groups: readonly { readonly isHall: boolean, /** Absent where the use fixes the airflow (AMB-470). */ readonly hygieneFlow?: number, readonly group: { readonly id: string, readonly area: number } }[], zoneId: string, floorAboveGround: number, { mapped }: ZoneContext, prefix: string) {
  const halls = groups.filter(({ isHall }) => isHall), [hall] = halls
  if (halls.length > 1) refuse('INVALID_FILE', prefix + halls.length + ' groups are marked as the Hall (Groupe/Is_Hall). A zone has one at most (Annexe III §5.5.3.1, p. 133).')
  mapped.append('SEVERAL_GROUPS', prefix + groups.length + ' groups with their own temperatures share the air of one zone. It has one indoor pressure, and air passes from group to group through a Hall (Annexe III §5.5.3, pp. 133 and 134).' +
    (hall ? '' : ' The file names no Hall, so the air is mixed in one without volume.'), groups.length)
  const base = { zoneId, airInlets: 'NONE', floorAboveGround }
  if (!hall) return { ...base, hall: 'FICTITIOUS' }
  const { group: { id: groupId, area }, hygieneFlow } = hall, homes = hygieneFlow !== undefined, flow = homes && { base: hygieneFlow, peak: hygieneFlow }
  mapped.append('HALL_GROUP', prefix + 'Group ' + (groups.indexOf(hall) + 1) + ', with ' + area + ' m² of ' + (homes ? 'living' : 'useful') + ' area, is marked as the Hall of the zone (Groupe/Is_Hall 1). The air between the other groups passes through it, as the file says. ' +
    'The text means a circulation space (Annexe III §5.5.3.1, p. 133). ' +
    (homes ? 'If this group holds homes, the mark may be a mistake in the study (AMB-215).' : 'Its people, lamps and airflow follow the use of the zone, as those of the other groups do (AMB-470).'), 1)
  return { ...base, hall: 'REAL', hallGroupId: groupId, ...(flow && { hallVentilationSystems: [{ systemId: groupId + '-conventional', groupId, supply: flow, extract: flow }] }) }
}

/** Whether air can cross the homes of a zone in winter. Tableau 22 fixes a single-family house as through-ventilated, and leaves flats to the project. */
function crossingOf(zone: XmlNode, groups: readonly ImportedGroup[], { ledger, approximated, flats }: ZoneContext) {
  const written = choiceOf(ledger, zone, 'Is_Traversant', [0, 1], flats ? 'Zone' : undefined)
  if (flats && written === undefined) refuse('INVALID_FILE', 'Zone/Is_Traversant is not 0 or 1. Flats need it (Annexe III Tableau 22).')
  // §5.6.3.1.3: air crosses a zone of flats in winter when it can cross them in summer and there is a gap under their inner doors.
  const { crossing, contradicted } = flats ? crossedInWinter(written, groups.map(({ airing }) => airing)) : { crossing: written, contradicted: false }
  if (contradicted) approximated.add('WINTER_CROSSING_CONTRADICTED', 'The file says that air crosses these flats in winter (Zone/Is_Traversant 1) and not in summer (Groupe/Delta_trav_surv 0). Annexe III §5.6.3.1.3 (p. 143) allows the first only with the second, and otherwise takes 0. So air does not cross them in either season (AMB-285). The Bbio and DH closest to official results take the 1 of the file for winter (AMB-627).')
  if (crossing === 1 && groups.some(({ airing }) => airing === false)) refuse('INVALID_FILE', 'Zone/Is_Traversant is 1, and Groupe/Delta_trav_surv is 0 for some groups of the zone and 1 for others. Air can cross a zone of flats in winter only when it can cross all its flats in summer (Annexe III §5.6.3.1.3, p. 143).')
  if (!flats && crossing === 0) {
    approximated.add('WINTER_TRAVERSANCE', 'The file declares the zone as not through-ventilated in winter. The method fixes a single-family house as through-ventilated (Annexe III Tableau 22), which is what the declaration carries.')
  }
  return { crossing, contradicted }
}

/** One zone with its groups. `name` is empty for the only zone of a building. */
function importZone(zone: XmlNode, nodes: readonly XmlNode[], context: ZoneContext, name: string) {
  const { ledger, mapped, flats, id } = context, several = nodes.length > 1, zoneId = id + '-zone', prefix = name && name + ': '
  const dwellings = optionalOf(ledger, zone, 'NB_logement')!
  const zoneHeight = numberOf(ledger, zone, 'Hauteur_Zone', 'Zone'), zoneBase = optionalOf(ledger, zone, 'Hauteur') ?? 0
  const groups = nodes.map((node, g) => importGroup(node, id + '-group' + (several ? '-' + (g + 1) : ''), zoneId, context,
    { label: several ? (name ? name + ', group ' : 'Group ') + (g + 1) + ': ' : prefix, several, zoneHeight, homes: dwellings > 1 }))
  const shab = groups.reduce((sum, { group }) => sum + group.area, 0)
  const { crossing, contradicted } = crossingOf(zone, groups, context)
  // AMB-627. Above 50 m there is no wind pressure for a zone that air crosses, and only the published reading can be calculated.
  const keepsCrossing = contradicted && zoneBase + 0.5 * zoneHeight <= 50
  const winterTraversant = !flats || crossing === 1, pressureHeightBand = windBandOf(zoneBase, zoneHeight, winterTraversant || keepsCrossing)
  if (dwellings > 1) {
    mapped.append('SEVERAL_DWELLINGS', prefix + dwellings + ' homes described together, as one zone and ' + (several ? nodes.length + ' groups' : 'one group') + '. They are calculated together: the results are those of the whole, not of one home. ' +
      'Occupancy follows from the number of homes and their mean area, ' + Number((shab / dwellings).toFixed(1)) + ' m² (Annexe III ' +
      (flats ? 'Eqs. 33 to 36, with a tenth of the area for circulation' : 'Eq. 32') + ').', dwellings)
  }
  if (flats) {
    const airing = groups.map(own => own.airing ? 'yes' : 'no')
    mapped.append('FLATS', prefix + 'Collective housing. Whether its homes have openings on several sides is taken from the file, because the method does not fix it for flats: ' +
      (crossing ? 'yes' : 'no') + ' for the air leaks in winter (Annexe III Tableau 22) and ' + (new Set(airing).size === 1 ? airing[0] : airing.join(', ') + ' by group') + ' for airing through the windows (Tableau 43).')
  }
  if (zoneBase !== 0) mapped.append('ZONE_BASE_HEIGHT', prefix + 'Height of the zone above ground (Zone/Hauteur ' + zoneBase +
    ' m). It only counts in the choice of the wind pressure, by the height of the middle of the zone (Annexe III Tableau 23, AMB-196). ' + (several
      ? 'It moves no air between the groups, because the indoor pressure is that at the floor of the zone (AMB-170).' : 'For the rest it is a common offset with no effect on a single group.'))
  const sharedAir = several ? sharedAirOf(groups, zoneId, zoneBase, context, prefix) : undefined
  return { shab, groupIds: groups.map(({ group }) => group.id), q4s: groups.map(({ q4 }) => q4), crossing, sharedAir,
    zone: {
      id: zoneId, name: dwellings > 1 ? 'Dwellings' : 'Dwelling', usage: flats ? 2 : 1, isHeated: true, isCooled: groups.some(({ cooled }) => cooled),
      infiltrationGeometry: { hZone: zoneHeight, pressureHeightBand, winterTraversant, ...(keepsCrossing && { crossedInFile: true as const }) },
      dwellingInfo: flats ? createStandardCollectiveDwellingInfo(squareMeters(shab), dwellings) : { numberOfDwellings: dwellings, averageDwellingArea: shab / dwellings },
      groups: groups.map(({ group }) => group)
    } }
}

/**
 * AMB-414: the hours between which the trees of a horizon have leaves, or undefined when no such hours follow from the file. An hour that is left
 * out has the conventional value of Annexe III Table 2 (p. 36). The hours of a leap year go to 8784, and those of the method to 8760.
 * The plants on a wall or roof have the same hours (Table 48, p. 289), under other names.
 */
function leavesOf(ledger: Ledger, mask: XmlNode, [start, end] = ['Debut_Vegetation', 'Fin_Vegetation']): { readonly vegetationStart: Hours, readonly vegetationEnd: Hours } | undefined {
  const hourOf = (name: string, conventional: number) => { const text = ledger.text(mask, name); return text ? Number(text.replace(',', '.')) : conventional }
  const from = hourOf(start, 2161), to = hourOf(end, 6553)
  return from >= 0 && to <= 8784 && from < Math.min(to, 8760) ? { vegetationStart: hours(from), vegetationEnd: hours(Math.min(to, 8760)) } : undefined
}

/**
 * The masks of a surface. `sunlit` is false for a surface which receives no sun in the method (it
 * faces an unheated space, or it is a thermal bridge without geometry, Annexe III §5.18.3): its
 * masks have no role. `bay` is true for a bay or a wall, whose overhang and fins the caller reads.
 */
function farMasksOf({ ledger, mapped, dropped }: Pick<ZoneContext, 'ledger' | 'mapped' | 'dropped'>, item: XmlNode, what: string, sunlit: boolean, bay: boolean): AzimuthalMask[] {
  const result: AzimuthalMask[] = []
  const collection = ledger.child(item, 'Masque_Collection')
  if (!sunlit) {
    if (collection?.children.length) dropped.add('SUNLESS_MASK', 'Masks attached to a surface which receives no sun in the method: it faces an unheated space, or it is a thermal bridge without orientation (Annexe III §5.18.3).', collection.children.length)
    ledger.cover(collection)
    return result
  }
  for (const mask of ledger.children(collection, 'Masque_Lointain_Azimutal')) {
    const horizon = (ledger.text(mask, 'Gamma') ?? '').split(/\s+/).filter(Boolean).map(Number)
    if (horizon.length !== 36 || horizon.some(angle => !Number.isFinite(angle) || angle < 0 || angle > 90)) {
      refuse('INVALID_FILE', 'A horizon mask on a ' + what + ' does not hold 36 heights between 0° and 90°.')
    }
    const leafy = choiceOf(ledger, mask, 'Vegetation', [0, 1], 'Masque_Lointain_Azimutal')
    const season = leafy === 1 ? leavesOf(ledger, mask) : undefined
    // A mask whose kind is not recognised is reported by its value.
    if (leafy === undefined || horizon.every(angle => angle === 0)) continue
    if (leafy === 1 && !season) dropped.add('DECIDUOUS_MASK', 'Trees on the horizon whose season of leaves is empty, runs over the new year or cannot be read. More sun reaches these surfaces.', 1)
    else if (season) result.push({ kind: 'deciduous', horizon, ...season })
    else result.push({ kind: 'permanent', horizon })
  }
  // AMB-191: Figure 10 numbers the 36 sectors around the surface, and the file writes the 36 heights in that order.
  if (result.length) mapped.add('FAR_MASKS', 'Horizon masks: the 36 heights of the sectors of Annexe III Figure 10. Trees give shade while they have leaves.', result.length)
  const vertical = ledger.children(collection, 'Masque_Lointain_Vertical')
  for (const mask of vertical) ledger.cover(mask)
  if (vertical.length) dropped.add('FAR_VERTICAL_MASK', 'Distant vertical masks (a facing building given by distance and height). More sun reaches these surfaces.', vertical.length)
  if (!bay) {
    const near = ['Masque_Horizontal', 'Masque_Vert_Gauche', 'Masque_Vert_Droite'].flatMap(name => ledger.children(collection, name))
    for (const mask of near) ledger.cover(mask)
    if (near.length) dropped.add('OPAQUE_NEAR_MASK', 'Overhangs and side fins attached to a roof, a floor or a thermal bridge, or several of one kind on a wall. More sun reaches these surfaces.', near.length)
  }
  return result
}

/** An overhang and the two side fins of a bay, or of a wall of a sunlit space, each with its depth and its gap. */
function nearMasksOf(ledger: Ledger, collection: XmlNode | undefined, where: string): NearMask[] {
  const nearMasks: NearMask[] = []
  const sides = ([['vertical-left', 'Masque_Vert_Gauche', 'Dvg', 'Dpg'], ['vertical-right', 'Masque_Vert_Droite', 'Dvd', 'Dpd']] as const)
    .flatMap(([kind, name, depth, clearance]) => ledger.children(collection, name).map(mask => ({ kind,
      depth: numberOf(ledger, mask, depth, where + '/' + name), clearance: numberOf(ledger, mask, clearance, where + '/' + name),
      width: numberOf(ledger, mask, 'lp_b', where + '/' + name) })))
  const heads = ledger.children(collection, 'Masque_Horizontal')
  if (heads.length > 1 || sides.filter(side => side.kind === 'vertical-left').length > 1 || sides.filter(side => side.kind === 'vertical-right').length > 1) {
    refuse('UNSUPPORTED_ELEMENT', where + ' has several near masks of the same kind.')
  }
  for (const mask of heads) {
    // The overhang record has no bay width. The side fins of the same bay give it.
    nearMasks.push({ kind: 'horizontal-head', depth: numberOf(ledger, mask, 'Dhm', where), clearance: numberOf(ledger, mask, 'Dhp', where),
      height: numberOf(ledger, mask, 'hp_b', where), width: sides[0]?.width ?? 'not-authored', engineeringAssumption: 'AMB-043' } as never)
  }
  nearMasks.push(...sides as never[])
  return nearMasks
}

/** The walls, roofs, floors, bays and thermal bridges of a group. */
function importSurfaces(group: XmlNode, groupId: string, context: ZoneContext) {
  const { ledger, mapped, approximated, dropped, supplied, bufferOf, envelope, id } = context
  const number = (item: XmlNode, name: string, where: string) => numberOf(ledger, item, name, where)
  const optional = (item: XmlNode, name: string) => optionalOf(ledger, item, name)
  const choice = (item: XmlNode, name: string, allowed: readonly number[], where?: string) => choiceOf(ledger, item, name, allowed, where)
  const child = (item: XmlNode, name: string) => ledger.child(item, name)
  const childrenOf = (item: XmlNode | undefined, name: string) => ledger.children(item, name)
  const textOf = (item: XmlNode, name: string) => ledger.text(item, name)

  const farMasks = (item: XmlNode, what: string, sunlit = true, bay = false) => farMasksOf(context, item, what, sunlit, bay)

  /** A surface of 0 m² loses no heat and lets no sun, light or air in, so it is left out whole (AMB-441). */
  const without = (item: XmlNode, name: string, where: string) => {
    if (number(item, name, where) !== 0) return false
    dropped.add('NO_AREA', 'Walls, roofs, floors or windows of 0 m². They lose no heat and let no sun, light or air in, so leaving them out changes no result (AMB-441).', 1)
    ledger.cover(item)
    return true
  }

  /** AMB-448: a tilt outside its range by half a degree at most is the end of the range, rounded. */
  const within = (beta: number, low: number, high: number) => {
    const nearest = Math.min(Math.max(beta, low), high), off = Math.abs(beta - nearest)
    if (off === 0 || !(off <= 0.5)) return beta
    approximated.add('TILT_ROUNDED', 'Surfaces with a tilt that is at most half a degree beyond vertical or horizontal. This is read as rounding: 0°, 90° or 180° is used (AMB-448).', 1)
    return nearest
  }

  // Opaque surfaces: declared U, declared solar factors, orientation and tilt as written.
  const surfaces = childrenOf(child(group, 'Paroi_opaque_Collection'), 'Paroi_Opaque')
  let buffered = 0, opaque = 0, nearCount = 0
  /** AMB-657: the solar factors of plants and their season. Without hours that make a season the ordinary factors stay. */
  const plantsOn = (item: XmlNode, where: string) => {
    if (choice(item, 'Is_Vegetalise', [0, 1]) !== 1) return { factorSource: 'DECLARED' }
    const season = leavesOf(ledger, item, ['T_Simul_Deb_V', 'T_Simul_Fin_V'])
    if (season) return { factorSource: 'VEGETATED', vegetatedSfC: number(item, 'Sfc_Vk', where), vegetatedSfE: number(item, 'Sfe_Vk', where), ...season }
    approximated.add('GREEN_SURFACE', 'Walls or roofs with plants, for which the file gives no season: carried with their ordinary solar factor all year. The method uses another solar factor while the plants have leaves (Annexe III Eqs. 292–293).', 1)
    return { factorSource: 'DECLARED' }
  }
  surfaces.forEach((item, i) => {
    const where = 'Paroi_Opaque[' + (i + 1) + ']'
    if (without(item, 'Ak', where)) return
    opaque++
    const kind = number(item, 'Type_Paroi_Inclk', where), written = number(item, 'Beta', where), beta = kind === 3 ? within(written, 180, 180) : within(written, 0, 90)
    const buffer = bufferOf(item, where)
    const plants = plantsOn(item, where)
    const sfC = number(item, 'Sf_ck', where), sfE = number(item, 'Sf_ek', where)
    // AMB-721: an overhang and side fins shade a wall as they shade a window (Annexe III §3.2.3.11). Several of one kind are left out, with the line of `farMasks`.
    const shade = child(item, 'Masque_Collection'), single = ['Masque_Horizontal', 'Masque_Vert_Gauche', 'Masque_Vert_Droite'].every(name => childrenOf(shade, name).length <= 1), shaded = kind === 1 && single
    const behindGlass = buffer?.sunlit, sunlit = !buffer || behindGlass !== undefined, masks = farMasks(item, 'wall, roof or floor', sunlit, shaded)
    const nearMasks = shaded && sunlit ? nearMasksOf(ledger, shade, where) : []
    nearCount += nearMasks.length
    behindGlass?.face(id + '-opaque-' + (i + 1), groupId)
    let boundary
    if (buffer && !behindGlass) {
      buffered++
      boundary = { kind: 'DECLARED_EFFECTIVE', azimuthalMasks: [], nearMasks: [], factorSource: 'DECLARED',
        bTherm: buffer.b, bSolar: 0, bVoute: 0, sfC: 0, sfE: 0 }
    } else {
      boundary = { kind: 'DECLARED_EFFECTIVE', azimuthalMasks: masks, nearMasks,
        ...plants, bTherm: 1, bSolar: 1, bVoute: behindGlass ? 0 : 1, sfC, sfE }
    }
    const common = { id: id + '-opaque-' + (i + 1), name: 'Opaque surface ' + (i + 1), groupId, area: number(item, 'Ak', where),
      uValue: number(item, 'Uk', where), orientation: orientation(number(item, 'Alpha', where)), declaredEffectiveBoundary: boundary }
    // Type_Paroi_Inclk is the heat-flow class of the declared U: 1 vertical, 2 upward, 3 downward.
    if (kind === 1 && beta > 0 && beta <= 90) envelope.walls.push({ ...common, inclination: beta } as never)
    else if (kind === 2 && beta >= 0 && beta < 90) envelope.roofs.push({ ...common, inclination: beta } as never)
    else if (kind === 3 && beta === 180) envelope.floors.push({ ...common, type: 'EXTERIOR' } as never)
    else refuse('UNSUPPORTED_ELEMENT', where + ' has heat-flow class ' + kind + ' with tilt ' + beta + '°, a combination which is not imported.')
  })
  mapped.add('OPAQUE', 'Walls, roofs and floors with their area, orientation, tilt, U-value and summer and winter solar factors. A floor on the ground is carried by its equivalent U, as the file does.', opaque)
  if (buffered) mapped.add('BUFFER_SURFACES', 'Surfaces facing an unheated space, with its reduction factor b and no sun.', buffered)

  // Bays.
  const bays = childrenOf(child(group, 'Baie_Collection'), 'Baie')
  let protectedBays = 0, automaticBays = 0, venetianBays = 0, automaticVenetianBays = 0, windows = 0
  const settingsSupplied = () => approximated.add('AUTOMATIC_SETTINGS_SUPPLIED', 'Automatically managed shutters or blinds: the file holds no controller settings. Those supplied to the importer are used: ' +
    supplied!.eclimAutoLux + ' lux, ' + supplied!.tophLimHighC + ' °C and ' + supplied!.tophLimLowC + ' °C' + (supplied!.vventlimAutoMs === undefined ? '' : ', and ' + supplied!.vventlimAutoMs + ' m/s of wind for blinds outside') +
    '. A Venetian blind does not use the temperatures.' + (supplied!.temperaturesAssumed ? ' They are marked as assumed: the calculation closest to official results takes ' +
      assumedShutterLimits.tophLimHighC + ' °C and ' + assumedShutterLimits.tophLimLowC + ' °C instead (AMB-267).' : ''), 1)
  const settingsMissing = () => approximated.add('AUTOMATIC_PROTECTION', 'Automatically managed shutters or blinds without usable controller settings: the method gives their limits for light, temperature and wind no conventional value (Annexe III Tableau 33) and the file does not hold them. Carried as manual motorised protections. Pass automaticProtection to compute them as automatic.', 1)
  const ownMatrix = () => approximated.add('AUTOMATIC_MATRIX', 'Automatically managed shutters or blinds with their own closure matrix in the file: the conventional matrix of Annexe III Figure 44, or Figure 46 for a Venetian blind, is used instead.', 1)
  /** A Venetian blind (AMB-211, AMB-212). `usable`: the window is vertical and the class of the passage of air is known. */
  const venetian = (item: XmlNode, where: string, code: number, usable: boolean, { uValueWithPM, ...common }: { hasSecondPM: boolean, pmAirPassageClass: number, uValueWithPM: () => number }) => {
    const exterior = choice(item, 'Prot_Ext', [0, 1], where) === 1
    const light = code === workedByHand ? undefined : optional(item, 'Eclim_Auto'), wind = code === workedByHand ? undefined : optional(item, 'Vvent_Lim_Auto')
    const clock = code === workedByHand ? undefined : choice(item, 'Type_Horl', [0, 1, 2])
    const known = venetianLimits({ eclimAutoLux: light, vventlimAutoMs: wind }, supplied, exterior)
    const control = venetianControl(known.limits, clock,
      clock === 2 ? daySchedule(textOf(item, 'M_Horl_Jour')) : undefined, exterior)
    const carried = usable ? carryVenetian(code, control, name => textOf(item, name)) : { kind: 'NO_SLATS' as const }
    if (!('slats' in carried)) {
      // The whole blind is left out by this line, its tables with it.
      for (const name of slatMatrices) textOf(item, name)
      if (carried.kind === 'NO_SLATS') dropped.add('VENETIAN_SLATS', 'Venetian blinds whose tables of slats are missing, empty or impossible, or on a bay that is not vertical, where the method has no such blind (Annexe III p. 234). These bays are carried without protection.', 1)
      else dropped.add('VENETIAN_BLIND', 'Automatic Venetian blinds whose slats follow the sun and whose clock or limits in the file cannot be used. The file holds no slats at 45° to carry them as worked by hand, so these windows have no blind and more sun enters. The cooling need comes out too high.', 1)
      return {}
    }
    if (carried.kind === 'UNREADABLE_BY_HAND') approximated.add('VENETIAN_SETTINGS', 'Automatic Venetian blinds whose clock or limits in the file cannot be used. Carried as blinds worked by hand, with slats at 45°.', 1)
    if (carried.kind === 'AUTOMATIC') {
      automaticVenetianBays++
      if (known.supplied) settingsSupplied()
      if (known.assumed) approximated.add('VENETIAN_LIMITS_ASSUMED', 'Automatic Venetian blinds without all limits of their control: the method gives those for light and wind no conventional value (Annexe III Tableau 33, p. 181) and the file does not hold them. What is missing is assumed: they close from ' +
        assumedVenetianLimits.eclimAutoLux + ' lux, the value of the method for blinds worked by hand, and the wind never raises them (' + assumedVenetianLimits.vventlimAutoMs +
        ' m/s in the declaration). These assumptions are ours. They follow from one study with four buildings (AMB-212). Pass automaticProtection to give others.', 1)
      if ((textOf(item, 'M_Rprot1_Auto_SV') ?? '').trim()) ownMatrix()
    } else venetianBays++
    return { pmType: 'store_venitien', ...carried.management, ...common, pmStoreIsExterior: exterior, uValueWithPM: uValueWithPM(), ...carried.slats }
  }
  const toUnheated: WindowToUnheatedSpace[] = []
  /** What our hypothesis WINDOWS_TO_UNHEATED_SPACES needs of a bay that opens towards an unheated space. */
  const windowToBuffer = (item: XmlNode, place: Pick<WindowToUnheatedSpace, 'id' | 'area' | 'orientation' | 'inclination'>): WindowToUnheatedSpace | undefined => {
    const share = choice(item, 'Baie_ouvrable', [0, 1]) === 1 ? openShareOf(ledger, new Notes(), item) ?? optional(item, 'Rouv_Max') : undefined
    const noise = choice(item, 'Exp_BR', [1, 2, 3])
    return share !== undefined && share > 0 && share <= 1 && noise !== undefined ? { ...place, aouvMaxFraction: share, noiseZone: ('BR' + noise) as WindowToUnheatedSpace['noiseZone'] } : undefined
  }
  bays.forEach((item, i) => {
    const where = 'Baie[' + (i + 1) + ']'
    if (without(item, 'Ab', where)) return
    const read = (name: string) => number(item, name, where)
    const beta = within(read('Beta'), 0, 90), area = read('Ab'), alpha = read('Alpha')
    if (!(beta >= 0 && beta <= 90)) refuse('UNSUPPORTED_ELEMENT', where + ' has tilt ' + beta + '°. Bays between 0° and 90° are imported.')
    const uBare = inclinedBayU(read('Usp_Vert'), read('Usp_Horiz'), beta)
    const buffer = bufferOf(item, where), behindGlass = buffer?.sunlit
    if (buffer && !behindGlass) {
      approximated.add('BUFFER_BAY', 'Bays facing an unheated space: carried as a loss surface U × A × b without sun, daylight, shutter or opening.', 1)
      const opens = windowToBuffer(item, { id: id + '-bay-' + (i + 1), area, orientation: orientation(alpha) as WindowToUnheatedSpace['orientation'], inclination: beta })
      if (opens) toUnheated.push(opens)
      // Everything else this bay holds is left out by that line.
      ledger.cover(item)
      envelope.walls.push({ id: id + '-bay-' + (i + 1), name: 'Bay ' + (i + 1) + ' to an unheated space', groupId, area, uValue: uBare,
        orientation: orientation(alpha), inclination: beta === 0 ? 90 : beta,
        declaredEffectiveBoundary: { kind: 'DECLARED_EFFECTIVE', azimuthalMasks: [], nearMasks: [], factorSource: 'DECLARED',
          bTherm: buffer.b, bSolar: 0, bVoute: 0, sfC: 0, sfE: 0 } } as never)
      return
    }
    windows++
    behindGlass?.face(id + '-bay-' + (i + 1), groupId)
    // Near masks: an overhang and the two side fins, each with its depth and its gap to the bay.
    const collection = child(item, 'Masque_Collection')
    const nearMasks = nearMasksOf(ledger, collection, where)
    nearCount += nearMasks.length

    // Mobile protection. Choix_PM_GPM: 0 none, 1–3 shutter, 4–6 roller blind, both automatic, manual, manual motorised (Annexe III §5.9.2, §5.9.3.2.5).
    // 7–9 Venetian blind: automatic with slats that follow the sun, manual, automatic with slats fixed at 45° (type-GPM-sv, p. 182).
    const protectionKind = read('Choix_PM_GPM')
    const airClassOfFile = read('Typo_Permea_PM')
    // AMB-600: class 5 of Tableau 40 is a window without protection, so beside a protection it can only be the most open class of one.
    const isOpenest = airClassOfFile === 5 && protectionKind >= 1 && protectionKind <= 9
    const airClass = isOpenest ? 4 : airClassOfFile
    if (isOpenest) mapped.add('PROTECTION_AIR_CLASS', 'Mobile protections with the air-passage class of a window without one (5). They have the most open class of a protection, which lets 75 % of the air through when it is closed (Annexe III Tableau 40, AMB-600).', 1)
    // §5.9.3.1 (p. 179): a screen against glare beside the first protection.
    const screen = choice(item, 'PM2', [0, 1]) === 1
    let protection = {}
    let suppliedSettings = false
    if (behindGlass && protectionKind >= 7 && protectionKind <= 9) {
      refuse('UNSUPPORTED_ELEMENT', where + ' has a Venetian blind and faces a sunlit space (Espace_Tampon_Solarise). The light on its slats is not calculated there.')
    }
    if (protectionKind >= 7 && protectionKind <= 9) protection = venetian(item, where, protectionKind, beta === 90 && [0, 1, 2, 3, 4].includes(airClass), {
      hasSecondPM: screen, pmAirPassageClass: airClass, uValueWithPM: () => inclinedBayU(read('Uap_Vert'), read('Uap_Horiz'), beta) })
    else if (protectionKind >= 1 && protectionKind <= 6 && Number.isInteger(protectionKind) && Number.isInteger(airClass) && airClass >= 0 && airClass <= 4) {
      const family = protectionKind <= 3 ? 'volet' : 'store_enroulable'
      const mode = (protectionKind - 1) % 3
      const exterior = choice(item, 'Prot_Ext', [0, 1], where) === 1
      // Automatic management (§5.9.3.4.1.1, §5.9.3.4.2.1) needs the clock, the presence detector of the
      // manual override and the controller settings of Tableau 33. The engine input has optional
      // fields for the settings; when a file leaves them out, only the caller can supply them.
      let management: object = { gpmControl: 'manual', pmMotorized: mode !== 1 }
      if (mode === 0) {
        const own = controller(optional(item, 'Eclim_Auto'), optional(item, 'Temp_Op_Limh_Auto'), optional(item, 'Temp_Op_Limb_Auto'), optional(item, 'Vvent_Lim_Auto'))
        const settings = own ?? supplied
        const clock = choice(item, 'Type_Horl', [0, 1, 2]), detector = choice(item, 'Detec_Pres', [0, 1])
        const schedule = clock === 2 ? daySchedule(textOf(item, 'M_Horl_Jour')) : undefined
        const wind = family === 'store_enroulable' && exterior ? settings?.vventlimAutoMs : undefined
        const complete = settings !== undefined && (clock === 0 || clock === 1 || schedule !== undefined) && (detector === 0 || detector === 1) &&
          (family === 'volet' || !exterior || wind !== undefined)
        if (complete) {
          automaticBays++
          suppliedSettings = own === undefined
          management = { gpmControl: 'auto', gpmClockType: clock, pmDetecPres: detector === 1, ...(schedule ? { gpmDaySchedule: schedule } : {}),
            gpmAutoController: { eclimAutoLux: settings.eclimAutoLux, tophLimHighC: settings.tophLimHighC, tophLimLowC: settings.tophLimLowC,
              ...(own === undefined && supplied!.temperaturesAssumed ? { temperaturesAssumed: true } : {}),
              ...(wind === undefined ? {} : { vventlimAutoMs: wind }) } }
          if ((textOf(item, 'M_Rprot1_Auto') ?? '').trim()) {
            ownMatrix()
          }
        } else {
          settingsMissing()
        }
      }
      if (suppliedSettings) {
        settingsSupplied()
      }
      protectedBays++
      protection = {
        pmType: family, ...management, hasSecondPM: screen, pmAirPassageClass: airClass,
        ...(family === 'store_enroulable' ? { pmStoreIsExterior: exterior } : {}),
        uValueWithPM: inclinedBayU(read('Uap_Vert'), read('Uap_Horiz'), beta),
        protectedAssembledSolarFactors: { c: { sw1: read('Sw1_ap'), sw2: read('Sw2_ap'), sw3: read('Sw3_ap') } },
        protectedLightTransmission: { global: read('Tli_ap'), diffuse: read('Tlid_ap') }
      }
    } else if (protectionKind !== 0) {
      // The value which is not recognised is named in the report as well.
      if (protectionKind >= 1 && protectionKind <= 6) ledger.unknownValue(item, 'Typo_Permea_PM', String(airClass))
      else ledger.unknownValue(item, 'Choix_PM_GPM', String(protectionKind))
      dropped.add('UNKNOWN_PROTECTION', 'Mobile protections with an unrecognised type or air-passage class. These bays are carried without protection.', 1)
    }
    if (screen && 'pmType' in protection) mapped.add('GLARE_SCREENS', 'Screens inside against glare, beside a shutter or blind: they change the light alone (Annexe III §5.9.3.5).', 1)
    else if (screen) dropped.add('SECOND_PROTECTION', 'A screen against glare on a bay without a first protection. Annexe III has no limit of light for it there (p. 215).', 1)
    // §5.13.1: people open only the bays that give straight on the open air.
    const openable = choice(item, 'Baie_ouvrable', [0, 1], where) === 1 && !behindGlass
    const written = read('Rouv_Max'), openShare = openable ? openShareOf(ledger, approximated, item) ?? written : 0
    if (choice(item, 'Has_Gestion_Auto_Ouverture', [0, 1]) === 1) {
      approximated.add('AUTOMATIC_OPENING', 'Automatically opened bays: carried as bays opened by the occupants.', 1)
    }
    // AMB-446: the noise class only decides how far people open a window (Annexe III Tableau 42).
    const noise = optional(item, 'Exp_BR'), known = noise !== undefined && [1, 2, 3].includes(noise)
    if (!known && openShare > 0) refuse('INVALID_FILE', where + '/Exp_BR ' + (noise ?? 'without a number') + ' is not a noise class 1, 2 or 3.')
    if (!known) dropped.add('NOISE_CLASS_UNUSED', 'Windows that do not open, without a noise class 1, 2 or 3. The class only decides how far people open a window (Annexe III Tableau 42), so it changes nothing here (AMB-446).', 1)
    const exposure = known ? noise : 1
    // AMB-440 and AMB-622: a flat window keeps the direction of the file. A horizon has its sectors around it (Annexe III p. 233, Note 2), and the wind can ask for it.
    const horizons = farMasks(item, 'bay', true, true), turned = beta === 0 && horizons.some(({ horizon }) => horizon.some(height => height !== horizon[0]))
    if (turned) mapped.add('FLAT_BAY_HORIZON', 'Flat windows with a horizon that is not the same all round: its 36 sectors count from the direction that the file gives the window (Alpha), as for flat roofs (Annexe III Figure 10 and p. 233, Note 2, AMB-440).', 1)
    envelope.windows.push({
      id: id + '-bay-' + (i + 1), name: 'Bay ' + (i + 1), groupId, area, uValue: uBare,
      orientation: orientation(alpha), inclination: beta, ...windowLightsOf(item, where, context),
      assembledSolarFactors: { c: { sw1: read('Sw1_sp_c'), sw2: read('Sw2_sp_c'), sw3: read('Sw3_sp_c') },
        e: { sw1: read('Sw1_sp_e'), sw2: read('Sw2_sp_e'), sw3: read('Sw3_sp_e') } },
      bareLight: { kind: 'declared-integrated', tliSp: read('Tli_sp'), tlidSp: read('Tlid_sp') },
      revealNearMask: { kind: 'none' },
      baySolar: { exposure: 'EXTERIOR_AIR', azimuthalMasks: horizons, nearMasks, bSolar: 1 },
      aouvMaxFraction: openShare, noiseZone: 'BR' + exposure, type: 'window', ...protection
    } as never)
  })
  mapped.add('BAYS', 'Bays with their area, orientation, tilt, U-value (Annexe III Eq. 207 between 30° and 60°), winter and summer solar factors, light transmission, openable share and noise class.', windows)
  if (protectedBays) mapped.add('PROTECTIONS', 'Shutters and roller blinds: closed U-value, solar factors, light transmission and air-passage class.', protectedBays)
  if (automaticBays) mapped.add('AUTOMATIC_PROTECTIONS', 'Automatic management of shutters and roller blinds: clock type, presence detector of the manual override and controller settings, with the conventional closure matrix of Annexe III Figure 44.', automaticBays)
  if (automaticVenetianBays) mapped.add('AUTOMATIC_VENETIAN_BLINDS', 'Automatic Venetian blinds: closed U-value, air-passage class, clock and limits for light and wind with the closure matrix of Annexe III Figure 46, and the solar and light factors of slats that follow the sun or stand at 45° for Bbio and Cep, and of closed slats for DH (§5.9.3.4.3.1 and §5.10.3.6.2).', automaticVenetianBays)
  if (venetianBays) mapped.add('VENETIAN_BLINDS', 'Venetian blinds worked by hand: closed U-value, air-passage class, and the solar and light factors of slats at 45° for Bbio and Cep and of closed slats for DH (Annexe III §5.10.3.6.2).', venetianBays)
  if (nearCount) mapped.add('NEAR_MASKS', 'Overhangs and side fins of bays and walls.', nearCount)

  // Linear thermal bridges.
  const bridges = childrenOf(child(group, 'Lineaire_Collection'), 'Lineaire')
  bridges.forEach((item, i) => {
    const where = 'Lineaire[' + (i + 1) + ']'
    const read = (name: string) => number(item, name, where)
    const buffer = bufferOf(item, where)
    // The flag reads the other way round: 0 is a bridge with its own orientation, 1 one without geometry.
    const detailed = choice(item, 'Is_Detail_Calcul', [0, 1], where) === 0
    const sfC = read('Sf_cl'), sfE = read('Sf_el')
    const geometry = { annexAzimuth: alphaOf(read('Alpha')), inclination: read('Beta') }
    const common = { id: id + '-bridge-' + (i + 1), name: 'Thermal bridge ' + (i + 1), groupIds: [groupId], psiValue: read('Psil'), length: read('Ll') }
    const behindGlass = buffer?.sunlit, masks = farMasks(item, 'thermal bridge', detailed && (!buffer || behindGlass !== undefined))
    if (behindGlass && !detailed) refuse('UNSUPPORTED_ELEMENT', where + ' faces a sunlit space (Espace_Tampon_Solarise) and has no orientation. The method then counts it as outdoors (Annexe III §5.18.3).')
    behindGlass?.face(common.id, groupId)
    if (buffer && !behindGlass) {
      envelope.linearThermalBridges.push({ ...common, type: 'buffer', bFactor: buffer.b, ratioPsiBoundary: { kind: 'OTHER_UNHEATED_SPACE', b: buffer.b },
        radiation: { mode: 'DETAILED', ...geometry, masks: 'NONE', sfC: 0, sfE: 0,
          exposure: { kind: 'NON_SOLAR_BUFFER', bufferId: id + '-buffer-' + buffer.id, bEtNs: buffer.b } } } as never)
    } else if (detailed) {
      envelope.linearThermalBridges.push({ ...common, type: behindGlass ? 'buffer' : 'detailed-exterior', bFactor: 1,
        ratioPsiBoundary: behindGlass ? { kind: 'OTHER_UNHEATED_SPACE', b: behindGlass.fixedB } : { kind: 'EXTERIOR' },
        radiation: { mode: 'DETAILED', ...geometry, masks: masks.length ? { kind: 'AZIMUTHAL', azimuthalMasks: masks } : 'NONE',
          exposure: { kind: 'EXTERIOR' }, sfC, sfE } } as never)
    } else {
      // Eq. 298: a bridge without geometry counts as four cardinal quarters.
      envelope.linearThermalBridges.push({ ...common, type: 'simplified-exterior', bFactor: 1, ratioPsiBoundary: { kind: 'EXTERIOR' },
        radiation: { mode: 'SIMPLIFIED', sfC, sfE } } as never)
    }
  })
  mapped.add('BRIDGES', 'Linear thermal bridges with their length, ψ, solar factors and, when given, orientation and tilt.', bridges.length)
  return toUnheated
}
