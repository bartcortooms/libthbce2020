// What a study file gives of one of its houses: the envelope, the equipment that DH and Cep need, what the visitor has
// to supply, and what stands in the way of a figure. Nothing here is drawn.
import {
  importRsee,
  importRseeBuildings,
  importRseeEnergy,
  importRseeGroups,
  importRseeOffice,
  importRseeZones,
  siteOf,
  teachingClimate
} from '../../dist/index.js'
import { assumedVenetianLimits } from '../../dist/rsee-venetian.js'
import { assumedShutterLimits } from '../../dist/method/core/solar/assumed-shutter-limits.js'
import { requireOffice } from '../../dist/method/simulation/office-dh.js'
import { isOffice } from './home-words.ts'
import { rules } from './rules.ts'
import { prepare } from './compile.ts'
import { divisionOf, hasParts, isCrossed } from './parts.ts'
import type {
  BioclimaticDeclaration,
  RseeAutomaticProtection,
  RseeBuilding,
  RseeEnergyImport,
  RseeEnergyOptions,
  RseeZonesImport,
  StudyDeclaration
} from '../../dist/index.js'
import type { InParts } from './parts.ts'
import type { OnePlant } from './plant-year.ts'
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
export function jsonOf({
  last,
  equipment,
  parts,
  together
}: Pick<OpenedStudy, 'last' | 'equipment' | 'parts' | 'together'>) {
  // Only homes are read in parts.
  const own = parts?.map(part => (part.equipment.declaration as StudyDeclaration | undefined) ?? null),
    onePlant = equipment?.onePlant && { onePlant: equipment.onePlant }
  // It holds the building and each of its parts, so it is written without room between the lines.
  return own?.some(Boolean)
    ? JSON.stringify({
        ...last.declaration,
        parts: own,
        ...(together ? { together } : {}),
        ...onePlant
      } satisfies InParts)
    : JSON.stringify(
        { ...(equipment?.declaration ?? last.declaration), ...onePlant } satisfies Declared,
        null,
        onePlant ? 0 : 1
      )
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
 * Each group of the only zone with its equipment. They share their air, so what stands in the way of one stands in the way
 * of all. For the same reason all have the equipment of the year, or all have that of DH alone.
 */
function groupsOf(text: string, position: number, options: RseeEnergyOptions) {
  const [{ energy, options: shared }] = importRseeGroups(text, options).zones,
    readAs = (list: typeof energy) => list.map(group => equipmentOf(text, position, group)),
    read = readAs(energy),
    blocked = {
      dh: once(read.flatMap(group => group.blocked.dh)),
      cep: once(read.flatMap(group => group.blocked.cep))
    },
    held = blocked.cep.length ? readAs(energy.map(withoutEquipment)) : read
  return {
    parts: held.map((equipment, i) => ({
      last: energy[i].summer.envelope,
      equipment: { ...equipment, declaration: blocked.dh.length ? undefined : equipment.declaration, blocked }
    })),
    together: shared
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
  return ofGroups(text, options, partsOf(text, position, common?.own ?? alone, common))
}
/** Of two zones with several groups in one the page has no DH or Cep. What stands in the way of Cep is what the import says of each group. */
function ofGroups(text: string, options: RseeEnergyOptions, parts: ReturnType<typeof partsOf>) {
  const inGroups = ({ code }: EquipmentNote) => code === 'SEVERAL_GROUPS'
  if (!parts.some(({ equipment }) => equipment.blocked.cep.some(inGroups))) return parts
  const read = once(
    importRseeGroups(text, options).zones.flatMap(({ energy }) => energy.flatMap(({ blockers }) => blockers))
  )
  return parts.map(part => ({
    ...part,
    equipment: {
      ...part.equipment,
      blocked: { ...part.equipment.blocked, cep: read.length ? read : part.equipment.blocked.cep }
    }
  }))
}
const officesWithoutCep: EquipmentNote = { code: 'OFFICES', message: 'The Cep of offices is not calculated.' }
/** What the import leaves out in every study of offices (AMB-390). */
const waterHeatLeftOut: EquipmentNote = {
  code: 'OFFICE_WATER_HEAT',
  message: 'The heat that hot water gives off in the rooms is not counted in DH (AMB-390).'
}
const glazedSpace: EquipmentNote = {
  code: 'OFFICE_GLAZED_SPACE',
  message: 'The DH of offices does not support a glazed buffer space yet.'
}
/** Offices as they are read, when their year of DH can be calculated. */
function officeOf(text: string, options: RseeEnergyOptions) {
  const read = importRseeOffice(text, options)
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
/** The equipment that the DH of offices needs. The library calculates no Cep of them. */
function equipmentOfOffice(text: string, options: RseeEnergyOptions): StudyEquipment {
  const { read, declaration } = officeOf(text, options),
    glazed = read.envelope.declaration.building.solarizedBuffers?.length,
    // Shutters that only wait for settings are a question to the visitor, as in homes.
    waits =
      !declaration &&
      !options.automaticProtection &&
      officeOf(text, { ...options, automaticProtection: assumedShutters }).declaration !== undefined,
    dh: StudyEquipment['blocked']['dh'] = declaration
      ? []
      : waits
        ? [{ code: 'AUTOMATIC_SETTINGS', message: 'The automatic shutters have no settings.' }]
        : read.blockers.length
          ? read.blockers
          : [glazed ? glazedSpace : refused]
  return {
    declaration,
    blocked: { dh, cep: [officesWithoutCep] },
    mapped: read.mapped,
    approximated: [...read.approximated, waterHeatLeftOut],
    machines: [],
    dated: true
  }
}
function wholeOf(text: string, position: number, options: RseeEnergyOptions) {
  const alone = importRseeEnergy(text, options),
    common = commonOf(text, position, options, [alone]),
    [zone] = common?.own.zones ?? []
  return common && zone ? servedOf(text, position, zone, common) : equipmentOf(text, position, alone)
}

/** One building of a study file, with what the visitor supplied. Throws when it cannot be read. */
export function readHouse(
  text: string,
  buildings: readonly RseeBuilding[],
  position: number,
  answer: Supplied = {}
): OpenedStudy {
  const { settings, permit } = answer,
    options = {
      building: position,
      ...(settings ? { automaticProtection: settings } : {}),
      ...(permit ? { permitDepositDate: permit } : {})
    },
    last = calculable(importRsee(text, options)),
    zones = last.declaration.building.zones.length > 1 ? zonesOf(text, position, options) : undefined,
    groups =
      divisionOf(last.declaration) === 'groups' && hasParts(last.declaration)
        ? groupsOf(text, position, options)
        : undefined,
    parts = groups?.parts ?? (hasParts(last.declaration) ? zones : undefined),
    shared = groups?.together,
    pieces = parts ?? zones,
    equipment = isOffice(last.declaration)
      ? equipmentOfOffice(text, options)
      : pieces
        ? together(pieces)
        : wholeOf(text, position, options),
    study = {
      ...{
        text,
        buildings,
        position,
        last,
        equipment,
        answer,
        json: jsonOf({ last, equipment, parts, together: shared })
      },
      ...(parts ? { parts } : {}),
      ...(shared ? { together: shared } : {})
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
  const { blocked, dated } = equipment
  if (!blocked[fig].length) return 'ready'
  return blocked[fig].every(({ code }) => asked(code, dated)) ? 'asks' : 'blocked'
}
/** What stands in the way of a figure, without what the visitor can answer. */
export const obstacles = ({ equipment }: OpenedStudy, fig: Exclude<Figure, 'bbio'>) =>
  equipment?.blocked[fig].filter(({ code }) => !asked(code, equipment.dated)) ?? []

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
export function readNext(before: OpenedStudy, position: number, answer = before.answer): OpenedStudy {
  return {
    ...readHouse(before.text!, before.buildings, position, answer),
    example: before.example,
    told: [...new Set([...(before.told ?? []), ...topicsOf(before)])]
  }
}
/** Whether a house has something to ask or to tell that the houses of this file before it had not. */
export const hasNews = (study: OpenedStudy) => topicsOf(study).some(topic => !study.told?.includes(topic))
