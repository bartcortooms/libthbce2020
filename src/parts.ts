import { assertClimateLocation, weatherFor, type Climate } from './climate.js'
import { climateZoneFor, siteOf, type BioclimaticDeclaration, type Declaration } from './house.js'
import { exampleShell } from './houses.js'
import { authorBioclimatic } from './shell.js'
import { HouseInputError } from './input.js'
import { authorResidentialBuilding } from './method/authoring/residential-evaluation-house.js'
import type { ResidentialHouseRequest } from './method/authoring/residential-evaluation-types.js'
import { requirePlainInstallationData } from './method/composition/compose-residential.js'
import { InstallationCompositionError } from './method/composition/components.js'
import { ConsumerInputError } from './method/composition/consumer-input.js'
import { BuildingImpl, ZoneImpl } from './method/core/building/building.js'
import { EnvelopeImpl } from './method/core/building/envelope.js'
import { UsageType, type Building, type Zone } from './method/core/building/types.js'
import { validateBureauxLighting } from './method/core/lighting/bureaux-lighting.js'
import { ResidentialBbioPartInputError, type ResidentialBbioPartInput }
  from './method/core/regulatory/calculators/bbio-max-calculator.js'
import {
  BuildingPartsBbioInputError, runBbioForBuildingParts,
  type BbioBuildingPart, type BuildingPartsBbioResult
} from './method/simulation/building-parts-bbio.js'

/** Regulatory operands are explicit and belong to this particular part. */
export interface BbioPartDeclaration {
  id: string
  declaration: Omit<BioclimaticDeclaration, 'bbioFiling'> & { bbioFiling?: never }
  regulatoryInput: Declaration<ResidentialBbioPartInput> | { permitYear: 2022 | 2023 | 2024 | 2025, constraintCategory: 1 | 2 | 3 }
}

export interface BbioPartsDeclaration {
  buildingId: string
  /** Independently supplied complete inventory. Each source zone must occur exactly once. */
  zoneIds: string[]
  parts: BbioPartDeclaration[]
}

type Part = BuildingPartsBbioResult['parts'][number]
type PartReport = Pick<Part, 'partId' | 'zoneIds' | 'referenceSurface'> &
  Pick<Part['bbio'], 'totalBbio' | 'components' | 'weightedComponents' | 'annualEnergy' | 'thermalBridgeRatio'> & {
    readonly usage: UsageType
    readonly baseMaxBbio: number
    readonly rawMaxBbio: number
    readonly exactMaxBbio: Part['threshold']['exactThreshold']
    readonly coefficients: Part['threshold']['coefficients']
    readonly regulatoryInput: BbioPartDeclaration['regulatoryInput']
    readonly assumptions: BioclimaticDeclaration['assumptions']
    readonly engineeringAssumptions: Part['simulation']['engineeringAssumptions']
  }

/** Conditional Bbio comparison only. The physical and legal scope of each part is caller-declared. */
export interface BbioPartsReport extends Omit<BuildingPartsBbioResult, 'parts' | 'maxBbio' | 'isCompliant'> {
  readonly climate: Pick<Climate, 'kind' | 'location' | 'sources'>
  readonly parts: readonly PartReport[]
  readonly diagnostics: readonly { readonly partId: string, readonly report: Part['diagnostics'] }[]
  readonly reportedMaxBbio: number
  readonly atOrBelowBbioLimit: boolean
}

function check(condition: unknown, path: string, message: string): asserts condition {
  if (!condition) throw new HouseInputError([{ code: 'INVALID_DECLARATION', path, message }])
}

function fields(data: object, path: string, keys: string[]) {
  check(data && typeof data === 'object' && !Array.isArray(data), path, 'Expected a plain object.')
  for (const key of Object.keys(data)) {
    check(keys.includes(key), path + '.' + key, 'Unexpected declaration field.')
  }
}

type Request = Pick<ResidentialHouseRequest, 'building' | 'bbio'>

/** Usage 16 has its own lighting locals and conventional ventilation, outside the dwelling hydrator. */
function officeBuilding({ building, bbio }: Request, path: string): Building {
  const zone = building.zones[0]!
  check(Array.isArray(zone.groups) && zone.groups.length === 1, path, 'Office parts require one complete group.')
  check(typeof zone.isHeated === 'boolean' && typeof zone.isCooled === 'boolean', path,
    'Declare actual isHeated and isCooled flags.')
  const group = zone.groups[0]!
  check(group && Number.isFinite(group.area) && group.area > 0 && Number.isFinite(group.volume) && group.volume > 0,
    path, 'Supply positive office group area and volume.')
  check(!('area' in zone) && !('volume' in zone), path, 'Zone area and volume come from the group.')
  check(zone.dwellingInfo === undefined && group.residentialBbioVentilationSystems === undefined &&
    bbio?.initialHumidity === undefined && bbio?.sharedZoneBbio === undefined, path,
  'Office parts cannot declare dwelling ventilation, humidity starts or a shared residential zone.')
  check(zone.infiltrationGeometry?.winterTraversant === true && zone.infiltrationGeometry.pressureHeightBand !== undefined,
    path, 'Supply office infiltrationGeometry with hZone, winterTraversant and pressureHeightBand.')
  validateBureauxLighting(group.bureauxLighting, path)
  for (const key of ['walls', 'windows', 'floors', 'roofs', 'linearThermalBridges', 'pointThermalBridges'] as const) {
    check(Array.isArray(building.envelope?.[key]), path + '.building.envelope.' + key,
      'Declare each envelope collection, including empty arrays.')
  }
  const { zones, envelope, ...metadata } = building
  const shell = Object.assign(new EnvelopeImpl(envelope, building.id), envelope)
  const owned = new ZoneImpl(zones[0]!)
  return Object.assign(new BuildingImpl({ ...metadata, zones: [owned], envelope: shell }), metadata)
}

function preparePart(part: BbioPartDeclaration, index: number, climate: Climate): BbioBuildingPart {
  const path = 'parts[' + index + ']'
  fields(part, path, ['id', 'declaration', 'regulatoryInput'])
  const { declaration, regulatoryInput, id } = part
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
  check(Array.isArray(building.zones) && building.zones.length === 1 && building.zones[0],
    path, 'Declare one complete source zone for this part.')
  fields(bbio, path + '.declaration.bbio', ['initialization', 'initialHumidity', 'sharedZoneBbio'])
  check(bbio.initialization, path + '.declaration.bbio.initialization', 'Declare initial air and mass temperatures.')
  check(!Array.isArray(bbio.sharedZoneBbio), path + '.declaration.bbio.sharedZoneBbio', 'A part has one zone, so declare its shared air without a list.')
  check(bbio.initialHumidity === undefined || bbio.sharedZoneBbio === undefined, path,
    'A shared zone owns all humidity starts inside sharedZoneBbio.')
  const office = building.zones[0].usage === UsageType.OFFICE
  fields(regulatoryInput, path + '.regulatoryInput', office ? ['permitYear', 'constraintCategory']
    : ['applicability', 'permitYear', 'permitDepositDate', 'edition', 'ceilingHeight', 'surfaceMoyLgt', 'surfaceCombles', 'noiseZone'])
  if (office) {
    // REQ-039 reads Annexe III Table 78 before the 2026 consolidation.
    check('permitYear' in regulatoryInput && typeof regulatoryInput.permitYear === 'number' &&
      [2022, 2023, 2024, 2025].includes(regulatoryInput.permitYear),
    path + '.regulatoryInput.permitYear', 'Office lighting is supported only for permit years 2022–2025.')
    check('constraintCategory' in regulatoryInput && [1, 2, 3].includes(regulatoryInput.constraintCategory),
      path + '.regulatoryInput.constraintCategory', 'Declare the office Chapter V category as 1, 2 or 3.')
  }
  const raw = declaration as unknown as Request
  const sharedZoneBbio = raw.bbio?.sharedZoneBbio as BbioBuildingPart['sharedZoneBbio']
  const owned = office ? officeBuilding(raw, path) : authorResidentialBuilding(raw.building, sharedZoneBbio)
  return { id, building: owned, ...raw.bbio!, sharedZoneBbio, regulatoryInput: regulatoryInput as BbioBuildingPart['regulatoryInput'] }
}

/** Run complete independently declared parts against the same Th-BC weather. No part result is accepted as input. */
export async function simulateBbioParts(input: BbioPartsDeclaration, climate: Climate): Promise<BbioPartsReport> {
  const weather = weatherFor(climate).bbio
  check(weather, 'climate', 'A complete Th-BC climate is required.')
  try {
    requirePlainInstallationData(input, 'building')
    const data = structuredClone(input)
    fields(data, 'building', ['buildingId', 'zoneIds', 'parts'])
    check(Array.isArray(data.parts) && data.parts.length, 'parts', 'At least one complete part is required.')
    check(Array.isArray(data.zoneIds) && data.zoneIds.length, 'zoneIds', 'Declare the complete source zone inventory.')
    const parts = data.parts.map((part, index) => preparePart(part, index, climate))
    // R172-4, chapters II.V and III.I.3. All areas belong to one filing.
    const years = data.parts.map(({ regulatoryInput: r }) =>
      'permitDepositDate' in r && typeof r.permitDepositDate === 'string'
        ? Number(r.permitDepositDate.slice(0, 4)) : r.permitYear)
    check(years.every(year => year === years[0]), 'parts', 'Every part must use the same permit year.')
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
    const result = await runBbioForBuildingParts({
      buildingId: data.buildingId, location: parts[0]!.building.location, zones, parts, climateData: weather.data
    })
    // Keep only small detached reporting data. The internal child result
    // also carries its authored model, live climate and daylight series.
    const { parts: completed, isCompliant, maxBbio, ...building } = result
    const { kind, location, sources } = climate
    return structuredClone({
      ...building, climate: { kind, location, sources },
      reportedMaxBbio: maxBbio, atOrBelowBbioLimit: isCompliant,
      diagnostics: completed.map(part => ({ partId: part.partId, report: part.diagnostics })),
      parts: completed.map(({ partId, zoneIds, referenceSurface, bbio, threshold, simulation }, index) => {
        const { regulatoryInput, declaration } = data.parts[index]!
        const { totalBbio, components, weightedComponents, annualEnergy, thermalBridgeRatio } = bbio
        return { partId, zoneIds, referenceSurface, usage: parts[index]!.building.zones[0]!.usage,
          totalBbio, components, weightedComponents, annualEnergy, thermalBridgeRatio, regulatoryInput,
          baseMaxBbio: threshold.details.baseValue, rawMaxBbio: threshold.value,
          exactMaxBbio: threshold.exactThreshold, coefficients: threshold.coefficients,
          assumptions: declaration.assumptions, engineeringAssumptions: simulation.engineeringAssumptions }
      })
    })
  } catch (error) {
    if (error instanceof InstallationCompositionError) {
      throw new HouseInputError(error.inputPaths.map(path => ({ path, code: error.code, message: error.message })), error)
    }
    if (error instanceof ConsumerInputError) {
      throw new HouseInputError(error.reasons.flatMap(({ inputPaths, code, message }) =>
        inputPaths.map(path => ({ path, code, message }))), error)
    }
    if (error instanceof BuildingPartsBbioInputError || error instanceof ResidentialBbioPartInputError) {
      throw new HouseInputError([{ code: 'INVALID_DECLARATION', path: 'parts', message: error.message }], error)
    }
    throw error
  }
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
          bureauxLighting: { kind: 'COMPLETE_GROUP_AREA', locals: [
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
