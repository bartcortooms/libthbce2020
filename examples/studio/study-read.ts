// What a study file gives of one of its houses: the envelope, the equipment that DH and Cep need, what the visitor has
// to supply, and what stands in the way of a figure. Nothing here is drawn.
import {
  importRsee,
  importRseeBuildings,
  importRseeEnergy,
  importRseeGroups,
  importRseeOffice,
  importRseeOfficeGroups,
  importRseeUses,
  importRseeZones,
  siteOf,
  teachingClimate
} from '../../dist/index.js'
import { assumedVenetianLimits } from '../../dist/rsee-venetian.js'
import { assumedShutterLimits } from '../../dist/method/core/solar/assumed-shutter-limits.js'
import { requireOffice } from '../../dist/method/simulation/office-hour.js'
import { withoutHomes } from './use-words.ts'
import { rules } from './rules.ts'
import { prepare } from './compile.ts'
import { divisionOf, hasParts, isCrossed } from './parts.ts'
import { besideOf, inOrder, useOf, useOfUsage } from './uses.ts'
import type {
  BioclimaticDeclaration,
  RseeAutomaticProtection,
  RseeBuilding,
  RseeEnergyImport,
  RseeEnergyOptions,
  RseeOfficeGroupsImport,
  RseeOfficeImport,
  RseeUse,
  RseeUsesImport,
  RseeZonesImport,
  StudyDeclaration
} from '../../dist/index.js'
import type { InParts } from './parts.ts'
import type { OnePlant } from './plant-year.ts'
import type { Beside, Use } from './uses.ts'
import type { Declared, EquipmentNote, Figure, Machine, OpenedStudy, StudyEquipment, Supplied } from './types.ts'

/**
 * Found by matching a daylight figure printed in real files: see docs/rsee.md. The page names them as an assumption. Those are the
 * temperatures of a calculation by the text. The one close to official results has its own (AMB-267): `temperaturesUsed` tells which.
 */
export const assumedShutters = {
  eclimAutoLux: 20000,
  tophLimHighC: 26,
  tophLimLowC: 25,
  temperaturesAssumed: true
} as const
/** The two temperatures that a figure on screen is calculated with. */
export const temperaturesUsed = ({ tophLimHighC, tophLimLowC, temperaturesAssumed }: RseeAutomaticProtection) =>
  temperaturesAssumed && rules() === 'closest' ? assumedShutterLimits : { tophLimHighC, tophLimLowC }
/** What the visitor typed. Temperatures that are left as the page supposed them stay supposed, whatever the rules. */
export const withTemperatures = (typed: RseeAutomaticProtection): RseeAutomaticProtection => {
  const usual = temperaturesUsed(assumedShutters)
  if (typed.tophLimHighC !== usual.tophLimHighC || typed.tophLimLowC !== usual.tophLimLowC) return typed
  return { ...typed, ...assumedShutters, eclimAutoLux: typed.eclimAutoLux }
}
/** What the import takes for an automatic Venetian blind whose file is silent (AMB-212). The wind never raises it. */
export const assumedBlinds = assumedVenetianLimits
/** The first day of the rules of Cep that hold until April 2026. An assumption too. */
export const assumedPermit = '2025-01-01'
/** The library calculates no Cep of a study for a permit outside these days. */
export const permitDays = ['2022-01-01', new Date().toISOString().slice(0, 10)] as const

// ---- What the file describes, by the names of its records. The import of the library only names what it can carry.
const machines: [record: RegExp, machine: Machine][] = [
  [/<Generateur_Effet_Joule[\s>]/, 'joule'],
  [/<Generateur_Poele_Insert[\s>]/, 'stove'],
  [/<Generateur_Combustion[\s>]/, 'combustion'],
  [/<Generateur_Reseau_Fourniture[\s>]/, 'network'],
  [/<Generateur_Thermodynamique/, 'pump'],
  [/<Source_Ballon_Base_Thermodynamique_Elec_DoubleService[\s>]/, 'pump-both'],
  [/<T5_Nibe_PAC_AirExtrait_Eau[\s>]/, 'pump-both'],
  [/<Source_Ballon_Base_Effet_Joule[\s>]/, 'water-joule'],
  [/<Source_Ballon_Appoint_Combustion[\s>]/, 'combustion'],
  [/<Source_Ballon_Base_Combustion[\s>]/, 'water-combustion'],
  [/<Source_Ballon_Base_Reseau_Fourniture[\s>]/, 'water-network']
]
const records = (text: string, name: string) =>
  text.match(new RegExp(`<${name}(?:\\s[^>]*)?>[\\s\\S]*?</${name}>`, 'g')) ?? []
const valueOf = (record: string | undefined, name: string) =>
  record && new RegExp(`<${name}(?:\\s[^>]*)?>\\s*([^<]*?)\\s*</${name}>`).exec(record)?.[1]
/** A heat pump for the hot water alone, by its source (Annexe III, Tableau 147). */
const heaterOf = (record: string): Machine =>
  (({ 1: 'water-outdoor', 2: 'water-extract' }) as const)[Number(valueOf(record, 'Sys_Thermo_Ecs')) as 1 | 2] ??
  'water-pump'
/** An air-to-air machine, as the import knows it (Annexe III, p. 1705 and Tableau 146). */
const isAirToAir = (record: string) => valueOf(record, 'Sys_Thermo') === '2'
function machinesOf(input: string, position: number): Machine[] {
  const building = records(input, 'Batiment')[position],
    index = valueOf(building, 'Index'),
    branches = records(input, 'Distribution_Intergroupe_Chaud'),
    // An emitter can hang on a generation that the file writes with another building.
    linked = new Set(
      (building?.match(/<Id_Dist_1re>[^<]*/g) ?? []).map(link => {
        const branch = link.slice(link.indexOf('>') + 1).trim()
        return valueOf(
          branches.find(item => valueOf(item, 'Index') === branch),
          'Id_Gen'
        )
      })
    ),
    own = records(input, 'Generation')
      .filter(item => valueOf(item, 'Id_Bat') === index || linked.has(valueOf(item, 'Index')))
      .join(''),
    airToAir = records(own, 'Generateur_Thermodynamique_Elec_Autre').filter(isAirToAir),
    others = airToAir.reduce((rest, record) => rest.replace(record, ''), own)
  return [
    ...(airToAir.length ? ['pump-air' as const] : []),
    ...machines.filter(([record]) => record.test(others)).map(([, machine]) => machine),
    ...new Set(records(own, 'Source_Ballon_Base_Thermodynamique_Elec').map(heaterOf)),
    ...(/<Capteur_PV[\s>]/.test(building ?? '') ? ['solar' as const] : [])
  ]
}

// ---- The house as it is calculated
/** The declaration when the calculation takes it. What is refused here would leave the page without a year. */
function usable<Own extends StudyDeclaration | BioclimaticDeclaration>(declaration: Own | undefined) {
  if (!declaration) return
  try {
    prepare(declaration, teachingClimate(siteOf(declaration)))
    return declaration
  } catch {
    return
  }
}
/** The envelope that every figure rests on. A value that only the calculation refuses is told before the study opens. */
function calculable(last: OpenedStudy['last']) {
  prepare(last.declaration, teachingClimate(siteOf(last.declaration)))
  return last
}
const refused: EquipmentNote = {
  code: 'EQUIPMENT_VALUES',
  message: 'Equipment values which this library refuses together.'
}
/** Whether the visitor can take this out of the way. */
const asked = (code: string, dated: boolean) => code === 'AUTOMATIC_SETTINGS' || (code === 'PERMIT_DATE' && !dated)

function equipmentOf(text: string, position: number, energy: ReturnType<typeof importRseeEnergy>): StudyEquipment {
  const { summer } = energy,
    whole = usable(energy.declaration),
    warm = whole ?? usable(summer.declaration),
    [input = text] = records(text, 'Entree_Projet'),
    dated = Boolean(valueOf(input, 'Date_depot_PC')),
    // What was made otherwise is told of the figures that can be had, also when they wait for an answer.
    told = energy.blockers.every(({ code }) => asked(code, dated)) ? energy : summer
  return {
    declaration: warm,
    blocked: {
      dh: warm || summer.blockers.length ? summer.blockers : [refused],
      cep: whole || energy.blockers.length ? energy.blockers : [refused]
    },
    mapped: told.mapped,
    approximated: told.approximated,
    machines: machinesOf(input, position),
    dated
  }
}
type Read = Pick<OpenedStudy, 'last' | 'equipment' | 'parts' | 'together' | 'zones'>
/** The declaration that is calculated: the building and each of its parts, or the building with its equipment. */
function declaredOf({ last, equipment, parts, together, zones }: Read): {
  declared: Declared | InParts
  brief: boolean
} {
  const own = parts?.map(
      part => (part.equipment.declaration as StudyDeclaration | BioclimaticDeclaration | undefined) ?? null
    ),
    beside = besideOf(last.declaration),
    more = {
      ...(equipment?.onePlant ? { onePlant: equipment.onePlant } : {}),
      ...(beside ? { beside } : {})
    }
  return own?.some(Boolean)
    ? {
        declared: {
          ...last.declaration,
          parts: own,
          ...(together ? { together } : {}),
          ...(zones ? { zones } : {}),
          ...more
        } satisfies InParts,
        brief: true
      }
    : {
        declared: { ...(equipment?.declaration ?? last.declaration), ...more } satisfies Declared,
        brief: Object.keys(more).length > 0
      }
}
export function jsonOf(read: Read) {
  const { declared, brief } = declaredOf(read)
  // With parts or other buildings in it there is no room between its lines.
  return JSON.stringify(declared, null, brief ? 0 : 1)
}

// ---- A building in parts
/** Each part with its equipment. The one that air crosses comes first, whatever the order of the file. */
const partsOf = (text: string, position: number, { zones }: RseeZonesImport, common?: OnCommonPlant) =>
  zones
    .map(zone => ({
      last: zone.summer.envelope,
      equipment: common ? servedOf(text, position, zone, common) : equipmentOf(text, position, zone)
    }))
    .toSorted((a, b) => Number(isCrossed(b.last.declaration)) - Number(isCrossed(a.last.declaration)))
const withoutEquipment = (group: RseeEnergyImport) => {
  const bare = { ...group }
  delete bare.declaration
  return bare
}
/**
 * Each group of the building with its equipment. Those of a zone share their air, and those of two zones can share a plant, so
 * what stands in the way of one stands in the way of all. For the same reason all have the equipment of the year, or all have that of DH alone.
 */
function groupsOf(
  text: string,
  position: number,
  zones: readonly {
    energy: readonly RseeEnergyImport[]
    options: ReturnType<typeof importRseeGroups>['zones'][number]['options']
  }[]
) {
  const energy = zones.flatMap(zone => zone.energy),
    readAs = (list: typeof energy) => list.map(group => equipmentOf(text, position, group)),
    read = readAs(energy),
    blocked = {
      dh: once(read.flatMap(group => group.blocked.dh)),
      cep: once(read.flatMap(group => group.blocked.cep))
    },
    held = blocked.cep.length ? readAs(energy.map(withoutEquipment)) : read,
    shared: Pick<OpenedStudy, 'together' | 'zones'> =
      zones.length > 1 ? { zones: zones.map(zone => zone.options) } : { together: zones[0].options }
  return {
    parts: held.map((equipment, i) => ({
      last: energy[i].summer.envelope,
      equipment: { ...equipment, declaration: blocked.dh.length ? undefined : equipment.declaration, blocked }
    })),
    shared
  }
}
const once = (notes: readonly EquipmentNote[]) =>
  notes.filter(({ code }, i) => notes.findIndex(item => item.code === code) === i)
/** What holds for all parts together. One with a DH is enough to show it, and Cep needs all. */
function together(parts: NonNullable<OpenedStudy['parts']>): StudyEquipment {
  const [{ equipment: first }] = parts,
    all = parts.map(({ equipment }) => equipment),
    dh = all.map(({ blocked }) => blocked.dh),
    open = dh.find(list => !list.length) ?? dh.find(list => list.every(({ code }) => asked(code, first.dated)))
  return {
    declaration: undefined,
    blocked: { dh: open ?? once(dh.flat()), cep: once(all.flatMap(({ blocked }) => blocked.cep)) },
    mapped: once(all.flatMap(({ mapped }) => mapped)),
    approximated: once(all.flatMap(({ approximated }) => approximated)),
    machines: first.machines,
    dated: first.dated,
    ...(first.onePlant ? { onePlant: first.onePlant } : {})
  }
}

// ---- A building whose plant also serves other buildings
/** Said here and not by the import, which has the buildings one by one: see study-notes.ts. */
const calculatedTogether: EquipmentNote = {
  code: 'BUILDINGS_ON_ONE_PLANT',
  message: 'The plant also serves other buildings of the file. All are calculated together (AMB-256).'
}
const otherBuilding: EquipmentNote = {
  code: 'OTHER_BUILDING',
  message: 'The plant also serves another building of the file, which cannot be calculated.'
}
interface OnCommonPlant {
  own: RseeZonesImport
  /** Every building, when all can be calculated. */
  onePlant: OnePlant | undefined
  /** What stands in the way besides the blockers of the building itself. */
  blocked: readonly EquipmentNote[]
}
/** Every building on the plant of this one, or nothing when the plant serves no other. */
function commonPlantOf(text: string, position: number, options: RseeEnergyOptions): OnCommonPlant | undefined {
  const { buildings } = importRseeBuildings(text, options)
  if (buildings.length < 2) return
  const here = buildings.findIndex(({ envelope }) => envelope.report.building.position === position),
    own = buildings[here],
    codesOf = ({ zones }: RseeZonesImport) => zones.flatMap(({ blockers }) => blockers.map(({ code }) => code)),
    // What the visitor answers for this building holds for the others too.
    mine = new Set(codesOf(own)),
    declared = buildings.map(({ zones }) => zones.flatMap(({ declaration }) => usable(declaration) ?? [])),
    whole = (i: number) => declared[i].length === buildings[i].zones.length
  if (mine.size)
    return {
      own,
      onePlant: undefined,
      blocked: buildings.some(item => codesOf(item).some(code => !mine.has(code))) ? [otherBuilding] : []
    }
  if (!whole(here)) return { own, onePlant: undefined, blocked: [refused] }
  return buildings.every((_, i) => whole(i))
    ? { own, onePlant: { buildings: declared, here }, blocked: [] }
    : { own, onePlant: undefined, blocked: [otherBuilding] }
}
/** The equipment of a building on a common plant, with that of DH alone: its Cep comes from all buildings on the plant. */
function servedOf(
  text: string,
  position: number,
  energy: RseeEnergyImport,
  { onePlant, blocked }: OnCommonPlant
): StudyEquipment {
  const equipment = equipmentOf(text, position, withoutEquipment(energy)),
    { dh } = equipment.blocked,
    cep = [...energy.blockers, ...blocked],
    told = cep.every(({ code }) => asked(code, equipment.dated)) ? energy : equipment
  return {
    ...equipment,
    blocked: { dh, cep },
    mapped: told.mapped,
    approximated: onePlant ? [...told.approximated, calculatedTogether] : told.approximated,
    onePlant
  }
}

/** What stands in the way of the Cep of one building alone can be that its plant serves others too. */
const commonOf = (text: string, position: number, options: RseeEnergyOptions, alone: readonly RseeEnergyImport[]) =>
  alone.some(({ blockers }) => blockers.length) ? commonPlantOf(text, position, options) : undefined
function zonesOf(text: string, position: number, options: RseeEnergyOptions) {
  const alone = importRseeZones(text, options),
    common = commonOf(text, position, options, alone.zones)
  return partsOf(text, position, common?.own ?? alone, common)
}
const glazedSpace: EquipmentNote = {
  code: 'OFFICE_GLAZED_SPACE',
  message: 'The DH and the Cep of offices do not support a glazed buffer space yet.'
}
type OfficeReader = (options: RseeEnergyOptions) => RseeOfficeImport
/** Offices as they are read, when their year of DH can be calculated. */
function officeOf(reader: OfficeReader, options: RseeEnergyOptions) {
  const read = reader(options)
  try {
    if (read.declaration && usable(read.declaration)) {
      requireOffice(read.declaration.building as unknown as Parameters<typeof requireOffice>[0])
      return { read, declaration: read.declaration }
    }
  } catch {
    // What stops the year is said below.
  }
  return { read, declaration: undefined }
}
/** Why there is no Cep: the equipment that is not calculated, by its codes. */
function withoutCepOf({ read, declaration }: ReturnType<typeof officeOf>): readonly EquipmentNote[] {
  if (!declaration || read.withoutCep.length) return read.withoutCep
  const { thc } = prepare(declaration, teachingClimate(siteOf(declaration))).preflight
  return thc.status === 'ready' ? [] : [refused]
}
/** The equipment that the DH of offices needs, and their Cep where all of it is calculated. */
function equipmentOfOffice(
  text: string,
  position: number,
  options: RseeEnergyOptions,
  reader: OfficeReader = own => importRseeOffice(text, own)
): StudyEquipment {
  const own = officeOf(reader, options),
    { read, declaration } = own,
    glazed = read.envelope.declaration.building.solarizedBuffers?.length,
    // Shutters that only wait for settings are a question to the visitor, as in homes.
    supposed =
      declaration || options.automaticProtection
        ? undefined
        : officeOf(reader, { ...options, automaticProtection: assumedShutters }),
    waits = supposed?.declaration !== undefined,
    dh: StudyEquipment['blocked']['dh'] = declaration
      ? []
      : waits
        ? [{ code: 'AUTOMATIC_SETTINGS', message: 'The automatic shutters have no settings.' }]
        : read.blockers.length
          ? read.blockers
          : [glazed ? glazedSpace : refused],
    [input = text] = records(text, 'Entree_Projet')
  return {
    declaration,
    // Without a DH there is no Cep: the summer allowance follows from it.
    blocked: { dh, cep: [...dh, ...withoutCepOf(waits ? supposed! : own)] },
    mapped: read.mapped,
    approximated: read.approximated,
    machines: machinesOf(input, position),
    dated: true
  }
}
/** The groups of a building without homes, and what they have together. */
type OfficeGroups = Pick<RseeOfficeGroupsImport, 'groups' | 'options'>
/**
 * The groups of offices, a school or higher education, in one group or several, with what their DH needs. The groups share their air, so what
 * stands in the way of one stands in the way of all. They also share what makes their Cep.
 */
function officeGroupsOf(
  text: string,
  position: number,
  options: RseeEnergyOptions,
  last: OpenedStudy['last'],
  reader: (own: RseeEnergyOptions) => OfficeGroups
) {
  const known = new Map<string, OfficeGroups>(),
    read = (own: RseeEnergyOptions) => {
      const key = JSON.stringify(own),
        groups = known.get(key) ?? reader(own)
      known.set(key, groups)
      return groups
    },
    printed = last.report.fileResults?.groups,
    all = read(options).groups.map((group, i) => ({
      last: withResults(group.envelope, printed?.[i]),
      equipment: equipmentOfOffice(text, position, options, own => read(own).groups[i])
    })),
    dh = once(all.flatMap(({ equipment }) => equipment.blocked.dh)),
    gaps = once(all.flatMap(({ equipment }) => equipment.blocked.cep)),
    // A group is also refused because of the equipment of another, which is then named.
    named = gaps.filter(note => note !== refused),
    cep = named.length ? named : gaps
  return {
    parts: all.map(part => ({
      ...part,
      equipment: {
        ...part.equipment,
        declaration: dh.length ? undefined : part.equipment.declaration,
        blocked: { dh, cep }
      }
    })),
    together: read(options).options
  }
}
/** One group is the building itself. Several are its parts, with the one that is the hall if there is one. */
const officesOf = (
  last: OpenedStudy['last'],
  { parts, together: shared }: Pick<ReturnType<typeof officeGroupsOf>, 'parts' | 'together'>
) =>
  parts.length > 1
    ? { last, equipment: together(parts), parts, ...(shared.hall ? { shared: { together: shared } } : {}) }
    : { last, equipment: parts[0].equipment }
function wholeOf(text: string, position: number, options: RseeEnergyOptions) {
  const alone = importRseeEnergy(text, options),
    common = commonOf(text, position, options, [alone]),
    [zone] = common?.own.zones ?? []
  return common && zone ? servedOf(text, position, zone, common) : equipmentOf(text, position, alone)
}

// ---- A building with several uses: one of them at a time (AMB-460, AMB-506 and AMB-649)
type Results = NonNullable<RseeUsesImport['fileResults']>
/** The uses of a building, each once. */
export const usesIn = ({ usages }: RseeBuilding) => inOrder(usages.map(useOfUsage))
/** Whether a building has several uses, all of which the page knows. */
export const isMixed = (building: RseeBuilding) =>
  usesIn(building).length > 1 && building.usages.every(usage => useOfUsage(usage) !== undefined)
/** What the file says of the building, with the DH of the zones or groups of one part. */
function resultsOfUse(
  { fileResults: file }: Pick<RseeUsesImport, 'fileResults'>,
  { usages }: RseeBuilding,
  use: Use
): Results | undefined {
  if (!file) return
  // A DH that the file gives without its zone cannot be placed in one of the uses.
  const { zones, groups, ...building } = { ...file }
  delete building.dh
  delete building.dhMax
  const isOwn = (zone: number) => useOfUsage(usages[zone]) === use,
    // The library names the groups of all zones as soon as one zone has several.
    own: readonly { dh?: number; dhMax?: number }[] = groups
      ? groups.filter(({ zone }) => isOwn(zone))
      : (zones ?? []).filter((_, zone) => isOwn(zone))
  if (own.length > 1)
    return groups
      ? { ...building, groups: own as NonNullable<Results['groups']> }
      : { ...building, zones: own as NonNullable<Results['zones']> }
  const [{ dh, dhMax } = {}] = own
  return { ...building, ...(dh === undefined ? {} : { dh }), ...(dhMax === undefined ? {} : { dhMax }) }
}
/** Equipment of which nothing is read, because it serves several uses or may do so. */
const sharedByUses = (blockers: readonly EquipmentNote[]): StudyEquipment => ({
  declaration: undefined,
  blocked: { dh: blockers, cep: blockers },
  mapped: [],
  approximated: [],
  machines: [],
  // The page asks for the date when nothing else is missing.
  dated: blockers.every(({ code }) => code !== 'PERMIT_DATE')
})
/** The machines are listed by building, and the file does not list them by use. */
const unlisted = <Own extends { equipment: StudyEquipment }>(part: Own): Own => ({
  ...part,
  equipment: { ...part.equipment, machines: [] }
})
/** The homes with their results in the file, and their equipment: that of the year, or that of DH alone. */
function homesOf(
  text: string,
  position: number,
  homes: NonNullable<RseeUse['homes']>,
  last: OpenedStudy['last'],
  dhAlone: boolean
) {
  const zones = homes.map(({ energy: groups, options }) => ({
      energy: dhAlone ? groups.map(withoutEquipment) : groups,
      options: options as Parameters<typeof groupsOf>[2][number]['options']
    })),
    [{ energy }] = zones,
    plain = unlisted
  if (!hasParts(last.declaration)) return plain({ equipment: equipmentOf(text, position, energy[0]) })
  const groups = divisionOf(last.declaration) === 'groups' ? groupsOf(text, position, zones) : undefined,
    printed = last.report.fileResults?.groups ?? last.report.fileResults?.zones ?? [],
    pieces =
      groups?.parts ??
      zones.map(({ energy: [zone] }) => ({
        last: zone.summer.envelope,
        equipment: equipmentOf(text, position, zone)
      }))
  const parts = pieces
    .map((part, i) => plain({ ...part, last: withResults(part.last, printed[i]) }))
    .toSorted((a, b) => (groups ? 0 : Number(isCrossed(b.last.declaration)) - Number(isCrossed(a.last.declaration))))
  return { parts, equipment: together(parts), shared: groups?.shared }
}
/** What holds for the use on screen in the same words as for another. */
const saidOnce: ReadonlySet<string> = new Set([
  'AUTOMATIC_SETTINGS',
  'PERMIT_DATE',
  'SHARED_GENERATION',
  'SHARED_VENTILATION',
  'UNCLEAR_GENERATION'
])
/** What stands in the way of the Cep of a use that is not on screen. Of its shutters it asks when it is shown, and the date of the permit holds for all. */
const ofOtherUse = ({ use, equipment }: EquippedUse, mine: readonly EquipmentNote[]): readonly EquipmentNote[] => {
  const notes = equipment.blocked.cep.filter(
      ({ code }) => !(saidOnce.has(code) && mine.some(own => own.code === code))
    ),
    questions = notes.filter(({ code }) => code === 'PERMIT_DATE' && asked(code, equipment.dated)),
    rest = notes.filter(note => !questions.includes(note))
  return [
    ...questions,
    ...(rest.length
      ? [
          {
            code: 'OTHER_USE' as const,
            message: 'The Cep of another use of the building is not calculated.',
            use,
            notes: rest
          }
        ]
      : [])
  ]
}
const withResults = (last: OpenedStudy['last'], fileResults: Results | undefined): OpenedStudy['last'] =>
  fileResults ? { ...last, report: { ...last.report, fileResults } } : last
/** Said of each use on it. */
const commonPlant: EquipmentNote = {
  code: 'PLANT_OF_SEVERAL_USES',
  message: 'Boilers or a heat network serve several uses of the building (AMB-462).'
}
interface EquippedUse extends ReadBuilding {
  use: Use
}
/** One use of a building as a building of its own, with its equipment. */
function equippedUse(
  text: string,
  building: RseeBuilding,
  options: RseeEnergyOptions,
  read: RseeUsesImport,
  { use, envelope, homes, blockers }: RseeUse,
  dhAlone = false
): EquippedUse {
  const last = calculable(withResults(envelope, resultsOfUse(read, building, use)))
  if (blockers.length) return { use, last, equipment: sharedByUses(blockers) }
  if (homes) return { use, last, ...homesOf(text, building.position, homes, last, dhAlone) }
  // The other uses are read again with the settings of their shutters, when these are supposed.
  const roomsWith = (own: RseeEnergyOptions) =>
      (own === options ? read : importRseeUses(text, own)).uses.find(item => item.use === use)!.rooms!,
    { parts, together: shared } = officeGroupsOf(text, building.position, options, last, roomsWith)
  return { use, ...officesOf(last, { parts: parts.map(unlisted), together: shared }) }
}
/** One use of a building that has several, with the others beside it. Cep is that of all, so what one of them lacks stands in the way of it. */
function readUse(
  text: string,
  building: RseeBuilding,
  options: RseeEnergyOptions,
  chosen: Use | undefined
): ReadBuilding {
  const read = importRseeUses(text, options),
    uses = usesIn(building),
    use = chosen && uses.includes(chosen) ? chosen : uses[0],
    all = read.uses.map(own => equippedUse(text, building, options, read, own)),
    mine = all.find(own => own.use === use)!,
    others = all.filter(own => own !== mine),
    cep = once([
      ...mine.equipment.blocked.cep,
      ...others.flatMap(own => ofOtherUse(own, mine.equipment.blocked.cep)),
      ...read.withoutCep.filter(({ code }) => code !== 'USE_WITHOUT_CEP')
    ]),
    dated = all.every(({ equipment }) => equipment.dated),
    open = !cep.length,
    onPlant = read.uses.find(own => own.use === use)!.onCommonPlant,
    // Without a Cep the year of DH is that of the equipment which DH needs.
    { last, equipment, parts, shared } =
      open || onPlant || use !== 'homes'
        ? mine
        : equippedUse(
            text,
            building,
            options,
            read,
            read.uses.find(own => own.use === use)!,
            true
          ),
    told = (own: StudyEquipment): StudyEquipment => ({
      ...own,
      // On a plant of several uses a DH needs all that the Cep needs.
      blocked: { dh: onPlant ? cep : own.blocked.dh, cep },
      ...(onPlant && { approximated: [...own.approximated, commonPlant] }),
      dated,
      ...(read.withoutPublishedCep.length ? { byText: read.withoutPublishedCep } : {})
    }),
    beside: Beside[] = others.map(own => ({
      use: own.use,
      ...(open
        ? { declaration: declaredOf({ ...own, ...own.shared }).declared as BioclimaticDeclaration, equipped: true }
        : { declaration: own.last.declaration })
    }))
  return {
    last: { ...last, declaration: { ...last.declaration, beside } as typeof last.declaration },
    equipment: told(equipment),
    parts: parts?.map(part => ({ ...part, equipment: told(part.equipment) })),
    shared
  }
}
/** The buildings of a file with those of several uses that the library reads among the ones that open. */
export const withMixed = (text: string, buildings: readonly RseeBuilding[]): readonly RseeBuilding[] =>
  buildings.map(building => {
    if (building.importable || !isMixed(building)) return building
    const rest = { ...building }
    delete rest.refusal
    try {
      importRseeUses(text, { building: building.position })
      return { ...rest, importable: true }
    } catch (error) {
      const { code, message } = error as Error & { code?: NonNullable<RseeBuilding['refusal']>['code'] }
      if (!code) throw error
      return { ...rest, refusal: { code, message } }
    }
  })

/** A building with one use. */
function readWhole(text: string, position: number, options: RseeEnergyOptions): ReadBuilding {
  const last = calculable(importRsee(text, options))
  if (withoutHomes(last.declaration)) {
    return officesOf(
      last,
      officeGroupsOf(text, position, options, last, own => importRseeOfficeGroups(text, own))
    )
  }
  const groups =
      divisionOf(last.declaration) === 'groups' && hasParts(last.declaration)
        ? groupsOf(text, position, importRseeGroups(text, options).zones)
        : undefined,
    pieces =
      groups?.parts ?? (last.declaration.building.zones.length > 1 ? zonesOf(text, position, options) : undefined),
    equipment = pieces ? together(pieces) : wholeOf(text, position, options)
  return { last, equipment, parts: hasParts(last.declaration) ? pieces : undefined, shared: groups?.shared }
}
interface ReadBuilding extends Pick<OpenedStudy, 'last' | 'parts'> {
  equipment: StudyEquipment
  shared?: Pick<OpenedStudy, 'together' | 'zones'> | undefined
}
/**
 * One building of a study file, with what the visitor supplied. Of a building with several uses `use` says which of them, and otherwise the first.
 * Throws when it cannot be read.
 */
export function readHouse(
  text: string,
  buildings: readonly RseeBuilding[],
  position: number,
  answer: Supplied = {},
  use?: Use
): OpenedStudy {
  const { settings, permit } = answer,
    options = {
      building: position,
      ...(settings ? { automaticProtection: settings } : {}),
      ...(permit ? { permitDepositDate: permit } : {})
    },
    building = buildings.find(item => item.position === position),
    read: ReadBuilding =
      building && isMixed(building) ? readUse(text, building, options, use) : readWhole(text, position, options),
    { last, equipment, parts, shared } = read,
    study = {
      ...{
        text,
        buildings,
        position,
        last,
        equipment,
        answer,
        json: jsonOf({ last, equipment, parts, ...shared })
      },
      ...(parts ? { parts } : {}),
      ...shared
    },
    automatic = shuttersOf(last)
  // An answer that was given for another house of the file is only named where this one rests on it.
  return {
    ...study,
    settings: automatic.pending + automatic.supplied ? settings : undefined,
    permit: !equipment.dated && standingOf(study, 'cep') !== 'blocked' ? permit : undefined
  }
}
/** How many bays have an automatic shutter without settings, how many have those of the visitor, and how many a Venetian blind with a limit that is assumed. */
function shuttersOf(last: OpenedStudy['last']) {
  const count = (code: string) => {
    const note = last.report.approximated.find(item => item.code === code)
    return note ? (note.count ?? 1) : 0
  }
  return {
    pending: count('AUTOMATIC_PROTECTION'),
    supplied: count('AUTOMATIC_SETTINGS_SUPPLIED'),
    assumed: count('VENETIAN_LIMITS_ASSUMED')
  }
}
/** Whether an automatic shutter or roller blind is among them. A Venetian blind does not look at the temperature. */
const byWarmth = ({ last }: OpenedStudy) =>
  last.report.approximated.some(({ code }) => code === 'AUTOMATIC_PROTECTION') ||
  last.declaration.building.envelope.windows.some(bay => bay.gpmControl === 'auto' && !isVenetian(bay))
const isVenetian = ({ pmType }: { pmType?: string }) => pmType === 'store_venitien'

// ---- What can be said of it
/** A figure of our own: it can be calculated, it waits for an answer of the visitor, or something is not supported. */
export type Standing = 'ready' | 'asks' | 'blocked'
export function standingOf({ equipment }: OpenedStudy, fig: Figure): Standing {
  if (fig === 'bbio') return 'ready'
  if (!equipment) return 'blocked'
  const blocked = inTheWay(equipment, fig)
  if (!blocked.length) return 'ready'
  return blocked.every(({ code }) => asked(code, equipment.dated)) ? 'asks' : 'blocked'
}
/** By the rules that are chosen now. */
const inTheWay = ({ blocked, byText = [] }: StudyEquipment, fig: Exclude<Figure, 'bbio'>) =>
  fig === 'cep' && rules() === 'text' ? [...blocked.cep, ...byText] : blocked[fig]
/** What stands in the way of a figure, without what the visitor can answer. */
export const obstacles = ({ equipment }: OpenedStudy, fig: Exclude<Figure, 'bbio'>) =>
  equipment ? inTheWay(equipment, fig).filter(({ code }) => !asked(code, equipment.dated)) : []

interface Question {
  /** How many bays have an automatic shutter or blind without settings. */
  shutters: number
  /** How many of them are still calculated as worked by hand. */
  pending: number
  /** One of them closes by the temperature too. The others are Venetian blinds. */
  warmth: boolean
  /** One of them is a Venetian blind. */
  venetian: boolean
  /** One of them is a blind that the wind can raise: that limit is asked too. */
  wind: boolean
  /** One of them is a roller blind that counts as worked by hand until the wind limit is there. */
  windWaits: boolean
  permit: boolean
}
/** What the visitor can supply, answered or not. A date is only asked where a Cep comes of it. */
export function questionsOf(study: OpenedStudy): Question {
  const { last, equipment, settings, permit } = study,
    { pending, supplied, assumed } = shuttersOf(last),
    { windows } = last.declaration.building.envelope,
    windWaits = pending > 0 && windows.some(bay => bay.pmStoreIsExterior === true && !isVenetian(bay))
  return {
    // A blind can have the light of the visitor and a wind limit that is assumed.
    shutters: pending + Math.max(supplied, assumed),
    pending,
    warmth: byWarmth(study),
    venetian: windows.some(isVenetian),
    wind:
      settings?.vventlimAutoMs !== undefined ||
      windWaits ||
      (assumed > 0 &&
        windows.some(bay => isVenetian(bay) && bay.gpmControl === 'auto' && bay.pmStoreIsExterior === true)),
    windWaits,
    permit:
      Boolean(permit) ||
      (standingOf(study, 'cep') === 'asks' &&
        Boolean(equipment?.blocked.cep.some(({ code }) => code === 'PERMIT_DATE')))
  }
}
/** Whether something is still to be answered. */
export const isOpen = (study: OpenedStudy) => {
  const { pending, permit } = questionsOf(study)
  return pending > 0 || (permit && !study.permit)
}
/** Whether there is something to tell before the figures are looked at. */
export const hasToTell = (study: OpenedStudy) =>
  isOpen(study) ||
  (['dh', 'cep'] as const).some(fig => standingOf(study, fig) !== 'ready') ||
  study.last.report.verdict.differences.length > 0 ||
  Boolean(study.parts?.some(({ equipment }) => equipment.blocked.dh.length))
/** What the page supposes where the file is silent. A light limit that the visitor gives holds for shutters and Venetian blinds alike. */
export const supposedSettings = (study: OpenedStudy) =>
  byWarmth(study) ? assumedShutters : { ...assumedShutters, eclimAutoLux: assumedBlinds.eclimAutoLux }
/** Whether the shutters or blinds are calculated with settings that are supposed. */
export const supposes = (study: OpenedStudy) =>
  study.settings
    ? study.settings.vventlimAutoMs === undefined &&
      Boolean(study.settings.temperaturesAssumed) &&
      study.settings.eclimAutoLux === supposedSettings(study).eclimAutoLux
    : shuttersOf(study.last).assumed > 0

/** What the step has to ask of a house, and which figures it says are not there. */
function topicsOf(study: OpenedStudy) {
  const { pending, permit } = questionsOf(study)
  return [
    // With settings, what is still open is the wind limit of a blind.
    ...(pending ? [study.settings ? 'wind' : 'shutters'] : []),
    ...(permit && !study.permit ? ['permit'] : []),
    ...(['dh', 'cep'] as const).filter(fig => standingOf(study, fig) === 'blocked')
  ]
}
/** Another house of the same file, or the same one again, with the answers so far or with others. */
export function readNext(
  before: OpenedStudy,
  position: number,
  answer = before.answer,
  use = useOf(before.last.declaration)
): OpenedStudy {
  return {
    ...readHouse(before.text!, before.buildings, position, answer, use),
    example: before.example,
    told: [...new Set([...(before.told ?? []), ...topicsOf(before)])]
  }
}
/** Whether a house has something to ask or to tell that the houses of this file before it had not. */
export const hasNews = (study: OpenedStudy) => topicsOf(study).some(topic => !study.told?.includes(topic))
