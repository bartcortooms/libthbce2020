import { assertClimateLocation, weatherFor, type Climate } from './climate.js'
import { climateZoneFor, siteOf, type BioclimaticDeclaration, type Declaration } from './house.js'
import { exampleShell } from './houses.js'
import { authorBioclimatic } from './shell.js'
import { HouseInputError } from './input.js'
import { buildingWithRooms, check, readSavedOffice, readSavedRooms, type OfficeRequest } from './office.js'
import { authorResidentialBuilding, requireAllAroundSpaces, requireOpenAirVenetians } from './method/authoring/residential-evaluation-house.js'
import { requirePlainInstallationData } from './method/composition/compose-residential.js'
import { InstallationCompositionError } from './method/composition/components.js'
import { ConsumerInputError } from './method/composition/consumer-input.js'
import { UsageType, type Zone } from './method/core/building/types.js'
import { hasRooms } from './method/core/internal-gains/use-scenarios.js'
import { FIRST_PERMITS } from './method/core/regulatory/bbio-ceilings-of-uses.js'
import { isPermitDate } from './method/core/regulatory/residential-edition.js'
import type { ConstraintCategory } from './method/core/regulatory/types.js'
import { requireConventionalValues } from './conventional-values.js'
import { useLightOfPermit, withLightOfMeetingRooms } from './room-light.js'
import { bbioComparisonBasis, isBbioComparisonProfile, unknownBbioProfile } from './method/simulation/bbio-comparison.js'
import { kilogramsPerKilogram } from './method/utils/units.js'
import { ResidentialBbioPartInputError, type ResidentialBbioPartInput }
  from './method/core/regulatory/calculators/bbio-max-calculator.js'
import {
  BuildingPartsBbioInputError, runBbioForBuildingParts,
  type BbioBuildingPart, type BuildingBbioCeiling, type BuildingPartsBbioInput, type BuildingPartsBbioResult
} from './method/simulation/building-parts-bbio.js'

/**
 * What the maximum of a part with rooms needs. Offices give the year up to 2025, or the date. From 2026 the date is needed, because the light of
 * meeting rooms changes on 1 May (AMB-363). Higher education (use 7) gives the date and the category, and schools (uses 4 and 5),
 * their canteens (uses 26 and 27) and sports halls (use 25) the date.
 */
export type PartWithRoomsFiling = { permitYear: 2022 | 2023 | 2024 | 2025, constraintCategory: 1 | 2 | 3 }
  | { permitDepositDate: string, constraintCategory?: 1 | 2 | 3 }

/** Regulatory operands are explicit and belong to this particular part. */
export interface BbioPartDeclaration {
  id: string
  declaration: Omit<BioclimaticDeclaration, 'bbioFiling'> & { bbioFiling?: never }
  regulatoryInput: Declaration<ResidentialBbioPartInput> | PartWithRoomsFiling
}

/** The same without what a ceiling needs. The report then has the needs and the Bbio, and no maximum. */
export type BbioPartWithoutLimit = Omit<BbioPartDeclaration, 'regulatoryInput'> & { regulatoryInput?: never }

export interface BbioPartsDeclaration {
  buildingId: string
  /** Independently supplied complete inventory. Each source zone must occur exactly once. */
  zoneIds: string[]
  parts: BbioPartDeclaration[]
}

export interface BbioPartsWithoutLimit extends Omit<BbioPartsDeclaration, 'parts'> {
  parts: BbioPartWithoutLimit[]
}

type Part = BuildingPartsBbioResult['parts'][number]
type Threshold = NonNullable<Part['threshold']>
type PartNeeds = Pick<Part, 'partId' | 'zoneIds' | 'referenceSurface'> &
  Pick<Part['bbio'], 'totalBbio' | 'components' | 'weightedComponents' | 'annualEnergy' | 'thermalBridgeRatio'> & {
    readonly usage: UsageType
    readonly assumptions: BioclimaticDeclaration['assumptions']
    readonly engineeringAssumptions: Part['simulation']['engineeringAssumptions']
  }
interface PartLimit {
  readonly baseMaxBbio: number
  readonly rawMaxBbio: number
  readonly exactMaxBbio: Threshold['exactThreshold']
  readonly coefficients: Threshold['coefficients']
  readonly regulatoryInput: BbioPartDeclaration['regulatoryInput']
}

/** The Bbio of a building and of each part, without a maximum. */
export interface BbioPartsNeedsReport extends Omit<BuildingPartsBbioResult, 'parts' | 'ceiling'> {
  readonly climate: Pick<Climate, 'kind' | 'location' | 'sources'>
  readonly parts: readonly PartNeeds[]
  readonly diagnostics: readonly { readonly partId: string, readonly report: Part['diagnostics'] }[]
  /** Present when the declaration asks for rules that are not the published ones. */
  readonly comparison?: ReturnType<typeof bbioComparisonBasis>
}

/** Conditional Bbio comparison only. The physical and legal scope of each part is caller-declared. */
export interface BbioPartsReport extends Omit<BbioPartsNeedsReport, 'parts'>, Omit<BuildingBbioCeiling, 'maxBbio' | 'isCompliant'> {
  readonly parts: readonly (PartNeeds & PartLimit)[]
  readonly reportedMaxBbio: number
  readonly atOrBelowBbioLimit: boolean
}

function fields(data: object, path: string, keys: string[]) {
  check(data && typeof data === 'object' && !Array.isArray(data), path, 'Expected a plain object.')
  for (const key of Object.keys(data)) {
    check(keys.includes(key), path + '.' + key, 'Unexpected declaration field.')
  }
}

type Request = OfficeRequest

/** An office part had no water of its own until version 0.16. A saved one starts with 6 g/kg, as every example here (AMB-039). It does not last a day. */
function officeHumidity({ building, bbio }: OfficeRequest) {
  return bbio?.initialHumidity ?? building.zones[0]!.groups.map(({ id }) => ({ groupId: id, endHour: 0 as const, humidity: kilogramsPerKilogram(0.006) }))
}

/** The uses whose maximum depends on the category of external constraints (R172-4, III.I.3 and III.I.7). */
const withCategory: readonly UsageType[] = [UsageType.OFFICE, UsageType.HIGHER_EDUCATION]

/** Returns the filing in the form of the ceilings: with a year, also when only the date is given. */
function limitInputOf(regulatoryInput: BbioPartDeclaration['regulatoryInput'], usage: UsageType, path: string): NonNullable<BbioBuildingPart['regulatoryInput']> {
  path += '.regulatoryInput'
  if (!hasRooms(usage)) {
    fields(regulatoryInput, path, ['applicability', 'permitYear', 'permitDepositDate', 'edition', 'ceilingHeight', 'surfaceMoyLgt', 'surfaceCombles', 'noiseZone'])
    return regulatoryInput as ResidentialBbioPartInput
  }
  const byYear = usage === UsageType.OFFICE && 'permitYear' in regulatoryInput
  fields(regulatoryInput, path, [byYear ? 'permitYear' : 'permitDepositDate', ...(withCategory.includes(usage) ? ['constraintCategory'] : [])])
  const filing = regulatoryInput as { readonly permitYear?: unknown, readonly permitDepositDate?: unknown, readonly constraintCategory?: ConstraintCategory }
  check(!withCategory.includes(usage) || [1, 2, 3].includes(filing.constraintCategory as number), path + '.constraintCategory', 'Declare the Chapter V category (constraintCategory) as 1, 2 or 3.')
  if (byYear) {
    check([2022, 2023, 2024, 2025].includes(filing.permitYear as number), path + '.permitYear',
      'A year alone is enough for permits of 2022–2025. For a later one give permitDepositDate, because the light of offices changes on 1 May 2026.')
    return filing as { permitYear: number }
  }
  const { permitDepositDate: date } = filing, first = FIRST_PERMITS[usage]!
  check(isPermitDate(date) && date >= first, path + '.permitDepositDate', 'Give the date of the permit as YYYY-MM-DD. This use has a maximum from ' + first + '.')
  return { ...filing, permitYear: Number(date.slice(0, 4)), permitDepositDate: date }
}

function checkDeclaration(declaration: BbioPartDeclaration['declaration'], path: string, climate: Climate) {
  fields(declaration, path + '.declaration', ['id', 'building', 'bbio', 'assumptions'])
  check(typeof declaration.id === 'string' && declaration.id.trim(), path, 'Identify the part study.')
  check(Array.isArray(declaration.assumptions) && declaration.assumptions.every(item =>
    item && ['SOURCE_DECLARATION', 'CALLER_ASSUMPTION'].includes(item.basis) &&
    [item.source, item.inputPath, item.description].every(value => typeof value === 'string' && value.trim())),
  path + '.declaration.assumptions', 'Declare each assumption with its path, basis, source and description.')
  const { building, bbio } = declaration
  const location = building?.location
  check(location && climateZoneFor(location.department) === location.climateZone,
    path + '.declaration.building.location', 'Department and climate zone disagree.')
  assertClimateLocation(climate, siteOf({ building }))
  check(Array.isArray(building.zones) && building.zones[0] && (building.zones.length === 1 ||
    (building.zones.length === 2 && building.zones.every(zone => zone?.usage === UsageType.COLLECTIVE_HOUSING))),
  path, 'Declare one complete source zone for this part, or two zones of flats.')
  fields(bbio, path + '.declaration.bbio', ['initialization', 'initialHumidity', 'sharedZoneBbio', 'comparisonProfile'])
  check(bbio.initialization, path + '.declaration.bbio.initialization', 'Declare initial air and mass temperatures.')
  check(building.zones.length === 2 || !Array.isArray(bbio.sharedZoneBbio), path + '.declaration.bbio.sharedZoneBbio', 'A part with one zone declares its shared air without a list.')
  check(building.zones.length === 2 || bbio.initialHumidity === undefined || bbio.sharedZoneBbio === undefined, path,
    'A shared zone owns all humidity starts inside sharedZoneBbio.')
  check(bbio.comparisonProfile === undefined || isBbioComparisonProfile(bbio.comparisonProfile),
    path + '.declaration.bbio.comparisonProfile', unknownBbioProfile(bbio.comparisonProfile))
}

function preparePart(part: BbioPartDeclaration | BbioPartWithoutLimit, index: number, climate: Climate): BbioBuildingPart {
  const path = 'parts[' + index + ']'
  fields(part, path, ['id', 'declaration', 'regulatoryInput'])
  const { declaration, regulatoryInput, id } = part
  checkDeclaration(declaration, path, climate)
  const { building } = declaration
  requireConventionalValues(building, path + '.declaration.building')
  readSavedRooms(declaration)
  readSavedOffice(building.zones[0]!)
  const { usage } = building.zones[0]!, withRooms = hasRooms(usage)
  const limitInput = regulatoryInput === undefined ? undefined : limitInputOf(regulatoryInput, usage, path)
  useLightOfPermit(building, limitInput, path + '.declaration.building')
  const raw = declaration as unknown as Request
  const sharedZoneBbio = raw.bbio?.sharedZoneBbio as BbioBuildingPart['sharedZoneBbio']
  const owned = withRooms ? buildingWithRooms(raw, path) : authorResidentialBuilding(raw.building, sharedZoneBbio, true)
  requireAllAroundSpaces(owned, false)
  requireOpenAirVenetians(owned)
  return { id, building: owned, ...raw.bbio!, ...(withRooms && !sharedZoneBbio ? { initialHumidity: officeHumidity(raw) } : {}), sharedZoneBbio, ...(limitInput && { regulatoryInput: limitInput }) }
}

/** Small detached reporting data. The internal result also carries the authored model, the live climate and the daylight series. */
function reportOf({ parts, ceiling, ...building }: BuildingPartsBbioResult, data: BbioPartsDeclaration | BbioPartsWithoutLimit, { kind, location, sources }: Climate): BbioPartsReport | BbioPartsNeedsReport {
  const profile = data.parts[0]!.declaration.bbio.comparisonProfile
  const limit = ceiling && (({ maxBbio, isCompliant, ...rest }: BuildingBbioCeiling) => ({ ...rest, reportedMaxBbio: maxBbio, atOrBelowBbioLimit: isCompliant }))(ceiling)
  return structuredClone({
    ...building, ...limit, climate: { kind, location, sources },
    ...(profile === undefined ? {} : { comparison: bbioComparisonBasis(profile) }),
    diagnostics: parts.map(part => ({ partId: part.partId, report: part.diagnostics })),
    parts: parts.map(({ partId, zoneIds, referenceSurface, bbio, threshold, simulation }, index) => {
      const { regulatoryInput, declaration } = data.parts[index]!
      const { totalBbio, components, weightedComponents, annualEnergy, thermalBridgeRatio } = bbio
      return { partId, zoneIds, referenceSurface, usage: declaration.building.zones[0]!.usage,
        totalBbio, components, weightedComponents, annualEnergy, thermalBridgeRatio,
        ...(threshold && { regulatoryInput, baseMaxBbio: threshold.details.baseValue, rawMaxBbio: threshold.value,
          exactMaxBbio: threshold.exactThreshold, coefficients: threshold.coefficients }),
        assumptions: withLightOfMeetingRooms(declaration.assumptions, declaration.building, profile), engineeringAssumptions: simulation.engineeringAssumptions }
    })
  }) as BbioPartsReport | BbioPartsNeedsReport
}

/** R172-4, chapters II.V and III.I.3. All areas belong to one filing. */
function checkYears(parts: readonly (BbioPartDeclaration | BbioPartWithoutLimit)[]) {
  const dateOf = (r: BbioPartDeclaration['regulatoryInput']) => 'permitDepositDate' in r && typeof r.permitDepositDate === 'string' ? r.permitDepositDate : undefined
  const filings = parts.flatMap(({ regulatoryInput: r }) => r === undefined ? [] : [{ date: dateOf(r), year: 'permitYear' in r ? r.permitYear : undefined }])
  const years = filings.map(({ date, year }) => date === undefined ? year : Number(date.slice(0, 4)))
  const dates = new Set(filings.flatMap(({ date }) => date ?? []))
  check(years.length === 0 || years.length === parts.length, 'parts', 'Declare regulatoryInput for every part, or for none. The maximum of the building needs all of them.')
  check(years.every(year => year === years[0]), 'parts', 'Every part must use the same permit year.')
  check(dates.size <= 1, 'parts', 'Every part must use the same permit date.')
}

/**
 * Run complete independently declared parts against the same Th-BC weather. No part result is accepted as input.
 * Without `regulatoryInput` in any part, the report has no maximum.
 */
export async function simulateBbioParts(input: BbioPartsDeclaration, climate: Climate): Promise<BbioPartsReport>
export async function simulateBbioParts(input: BbioPartsWithoutLimit, climate: Climate): Promise<BbioPartsNeedsReport>
export async function simulateBbioParts(input: BbioPartsDeclaration | BbioPartsWithoutLimit, climate: Climate): Promise<BbioPartsReport | BbioPartsNeedsReport> {
  try {
    const { request, data } = requestOf(input, climate)
    // Keep only small detached reporting data. The internal child result
    // also carries its authored model, live climate and daylight series.
    return reportOf(await runBbioForBuildingParts(request), data, climate)
  } catch (error) { throw asInputError(error) }
}

/** @internal The parts as their years take them, with all that is checked before the first hour. The fast calculation asks this. */
export function prepareBbioParts(input: BbioPartsDeclaration | BbioPartsWithoutLimit, climate: Climate): BuildingPartsBbioInput {
  try { return requestOf(input, climate).request } catch (error) { throw asInputError(error) }
}

function requestOf(input: BbioPartsDeclaration | BbioPartsWithoutLimit, climate: Climate): { request: BuildingPartsBbioInput, data: BbioPartsDeclaration | BbioPartsWithoutLimit } {
  const weather = weatherFor(climate).bbio
  check(weather, 'climate', 'A complete Th-BC climate is required.')
  requirePlainInstallationData(input, 'building')
  const data = structuredClone(input)
  fields(data, 'building', ['buildingId', 'zoneIds', 'parts'])
  check(Array.isArray(data.parts) && data.parts.length, 'parts', 'At least one complete part is required.')
  check(Array.isArray(data.zoneIds) && data.zoneIds.length, 'zoneIds', 'Declare the complete source zone inventory.')
  const parts = data.parts.map((part, index) => preparePart(part, index, climate))
  checkYears(data.parts)
  const byId = new Map<string, Zone>()
  for (const part of parts) {
    for (const zone of part.building.zones) {
      check(!byId.has(zone.id), 'parts', 'Duplicate source zone ' + zone.id)
      byId.set(zone.id, zone)
    }
  }
  const zones = data.zoneIds.map((id, i) => {
    const owned = byId.get(id)
    check(owned, 'zoneIds[' + i + ']', 'No part owns inventory zone ' + id)
    return owned
  })
  return { request: { buildingId: data.buildingId, location: parts[0]!.building.location, zones, parts, climateData: weather.data }, data }
}

/** What the method throws about the declaration, as an error of the declaration. */
function asInputError(error: unknown): unknown {
  if (error instanceof InstallationCompositionError) {
    return new HouseInputError(error.inputPaths.map(path => ({ path, code: error.code, message: error.message })), error)
  }
  if (error instanceof ConsumerInputError) {
    return new HouseInputError(error.reasons.flatMap(({ inputPaths, code, message }) =>
      inputPaths.map(path => ({ path, code, message }))), error)
  }
  if (error instanceof BuildingPartsBbioInputError || error instanceof ResidentialBbioPartInputError) {
    return new HouseInputError([{ code: 'INVALID_DECLARATION', path: 'parts', message: error.message }], error)
  }
  return error
}

/** Invented study of two independently balanced wings with identical exterior assemblies. */
export function exampleBbioParts(): BbioPartsDeclaration {
  const house = exampleShell()
  house.id = 'dwelling'
  const { bbioFiling, ...dwelling } = authorBioclimatic(house)
  void bbioFiling
  const reference = dwelling.building.regulatoryReferenceSurface!
  reference.scope = { kind: 'building-part', partId: 'home' }
  reference.provenance = { source: 'Classroom home, declared 76 m² SHAB', sourceField: 'geometry.shabM2' }
  // The office has the same 10 × 8 × 2.5 m shell, with its own element
  // identities and an independently declared useful floor area.
  const envelope = structuredClone(dwelling.building.envelope)
  const groupId = 'office-group'
  for (const element of [...envelope.walls, ...envelope.windows, ...envelope.floors, ...envelope.roofs]) {
    element.groupId = groupId
    element.id = 'office-' + element.id
  }
  for (const bridge of envelope.linearThermalBridges) {
    bridge.groupIds = [groupId]
    bridge.id = 'office-' + bridge.id
  }
  const office: BbioPartDeclaration['declaration'] = {
    id: 'classroom-office',
    building: {
      id: 'office-wing', name: 'Office wing', location: structuredClone(dwelling.building.location),
      noiseZone: 'BR1', envelope,
      regulatoryReferenceSurface: { basis: 'SU', value: 80, scope: { kind: 'building-part', partId: 'work' },
        provenance: { source: 'Classroom office, declared 80 m² SU', sourceField: 'building.regulatoryReferenceSurface.value' } },
      zones: [{
        id: 'office-zone', name: 'Workplaces', usage: UsageType.OFFICE, isHeated: true, isCooled: false,
        infiltrationGeometry: { hZone: 2.5, pressureHeightBand: 'BELOW_15_M', winterTraversant: true },
        groups: [{
          id: groupId, name: 'Workplaces', zoneId: 'office-zone', area: 80, volume: 200, height: 2.5,
          inertiaClass: 3, openingStackHeight: { kind: 'GENERAL' },
          roomLighting: { kind: 'COMPLETE_GROUP_AREA', locals: [
            { id: 'desks', type: 'OFFICE', areaRatio: 0.6, daylightAccessRatio: 1 },
            { id: 'meeting', type: 'MEETING_ROOM', areaRatio: 0.1, daylightAccessRatio: 0.8 },
            { id: 'corridor', type: 'CIRCULATION', areaRatio: 0.25, daylightAccessRatio: 0.3 },
            { id: 'wc', type: 'SANITARY', areaRatio: 0.05, daylightAccessRatio: 0 }
          ] }
        }]
      }]
    },
    bbio: { initialization: { mode: 'fixed', fixed: { air: 19, mass: 18 } } },
    assumptions: [
      { inputPath: 'building', basis: 'CALLER_ASSUMPTION', source: 'Synthetic office wing',
        description: 'Office with individual lighting areas and the same envelope as the home. No shared buffer.' },
      { inputPath: 'bbio.initialization', basis: 'CALLER_ASSUMPTION', source: 'Synthetic office start',
        description: 'Air at 19 °C and mass at 18 °C before the first hour.' }
    ]
  }
  return {
    buildingId: 'teaching-mixed-building', zoneIds: ['dwelling-part-zone', 'office-zone'],
    parts: [
      { id: 'home', declaration: dwelling, regulatoryInput: {
        applicability: { partId: 'home', kind: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4' },
        permitYear: 2025, surfaceCombles: 0
      } },
      { id: 'work', declaration: office, regulatoryInput: { permitYear: 2025, constraintCategory: 1 } }
    ]
  }
}
