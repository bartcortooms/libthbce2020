import { projectDrawing, type ShellPlan } from './drawing.js'
import { climateZoneFor, type BioclimaticDeclaration, type Declaration, type House } from './house.js'
import { guarded, invalid, rejectAuthoring, requireKeys, snapshot } from './input.js'
import { compareOpeningHeight, drawnOpenings } from './opening-height.js'
import { buildCompactEnvelope, captureCompactEnvelope, compactMainRooms,
  type CompactEnvelopeInput } from './method/authoring/compact-envelope.js'
import type { CompactCrawlSpace, CompactSlab } from './method/authoring/compact-ground-floor.js'
import { named, isRecord, positive } from './method/authoring/compact-input.js'
import { validStartupTemperature } from './method/authoring/compact-startup.js'
import { deriveResidentialBbioHygieneFlows, type ResidentialDwellingWetRoomInventory }
  from './method/core/ventilation/conventional-ventilation-flows.js'
import type { ResidentialHouseRequest } from './method/authoring/residential-evaluation-types.js'

type Common = Declaration<Omit<CompactEnvelopeInput, 'geometry' | 'envelope' | 'physicalHouse' | 'installation'>> & {
  /** The optional ceiling needs its own filing context. */
  bbioFiling?: BioclimaticDeclaration['bbioFiling']
  /** Zone metadata. The conventional Th-B temperature controls are independent of installed equipment. */
  isCooled: boolean
  /** One kitchen. The number of main rooms comes from geometry or the measured floor declarations. */
  wetRooms: Declaration<Omit<ResidentialDwellingWetRoomInventory, 'numberOfMainRooms'>> & { source: string }
  /** End of hour zero. Air starts at the conventional setpoint. */
  bbioInitial: { massC: number, humidityKgPerKg: number, source: string }
}

type Slab = Declaration<Omit<CompactSlab, 'physicalElection' | 'soilConductivity'>> & {
  soilConductivity: number
  physicalElection: {
    kind: 'ORDINARY_NON_INTEGRATED_UNHEATED_CONTINUOUS_SLAB' | 'INTEGRATED_HEATING_CONTINUOUS_SLAB'
    source: string
  }
}

type CrawlSpace = Declaration<Omit<CompactCrawlSpace, 'soilConductivity'>> & {
  soilConductivity: number
}
type Construction<T> = T extends { slab: unknown } ? Omit<T, 'slab' | 'crawlSpace'> & { slab: Slab, crawlSpace?: never }
  : T extends { crawlSpace: unknown } ? Omit<T, 'slab' | 'crawlSpace'> & { crawlSpace: CrawlSpace, slab?: never } : never
type Plan<T> = T extends ShellPlan ? Omit<T, 'envelope' | 'house'> & {
  envelope: Construction<T['envelope']>
  house: T['house'] & { pressureHeightBand: PressureBand }
} : never
type PressureBand = NonNullable<House['geometry']['pressureHeightBand']>

/** Compact Th-B input without a permit date, a ventilation product or an energy system. */
export type Shell = Common & {
  geometry: House['geometry'] & { pressureHeightBand: PressureBand }
  envelope: Construction<House['envelope']>
}

/** The same study authored from a dimensioned plan and its material catalogues. */
export type ShellDrawing = Common & Plan<ShellPlan>

const commonKeys = ['id', 'site', 'noiseZone', 'windExposure', 'openingStackHeight', 'q4PaSurf', 'inertia',
  'isCooled', 'wetRooms', 'bbioInitial', 'bbioFiling'] satisfies (keyof Common)[]
const counts = ['numberOfBathroomsWithWc', 'numberOfBathroomsWithoutWc', 'numberOfOtherWetRooms', 'numberOfSeparateWcs'] as const

function inspectInput(input: Shell | ShellDrawing) {
  requireKeys(input, [...commonKeys, 'envelope', ...('house' in input ? ['house', 'regulatorySurface'] : ['geometry'])])
  if (!named(input.id)) invalid('id', 'Name this bioclimatic study.')
  if (typeof input.isCooled !== 'boolean') invalid('isCooled', 'Declare whether the zone is cooled.')
  if (!isRecord(input.site)) invalid('site', 'Declare the site including a time zone.')
  let expected
  try {
    expected = climateZoneFor(input.site.department)
  } catch (error) {
    if (error instanceof RangeError) invalid('site.department', error.message, error)
    throw error
  }
  if (expected !== input.site.climateZone) invalid('site.climateZone', 'Expected ' + expected + ' for this department.')
  if (isRecord(input.inertia)) requireKeys(input.inertia, ['daily', 'levelBasis'], 'inertia')
  const { wetRooms, bbioInitial } = input
  if (!isRecord(wetRooms) || !named(wetRooms.source)) invalid('wetRooms', 'Declare all wet-room counts and their source.')
  requireKeys(wetRooms, [...counts, 'source'], 'wetRooms')
  for (const key of counts) if (!Number.isSafeInteger(wetRooms[key]) || wetRooms[key] < 0) {
    invalid('wetRooms.' + key, 'Declare a nonnegative integer count, including zero.')
  }
  if (!isRecord(bbioInitial) || !named(bbioInitial.source)) invalid('bbioInitial', 'Declare initial conditions and their source.')
  requireKeys(bbioInitial, ['massC', 'humidityKgPerKg', 'source'], 'bbioInitial')
  if (!validStartupTemperature(bbioInitial.massC)) invalid('bbioInitial.massC', 'Declare a mass temperature in −50…100 °C.')
  if (!(Number.isFinite(bbioInitial.humidityKgPerKg) && bbioInitial.humidityKgPerKg >= 0)) {
    invalid('bbioInitial.humidityKgPerKg', 'Declare a nonnegative humidity ratio in kg/kg.')
  }
  if ('house' in input && input.envelope?.crawlSpace !== undefined) invalid('envelope.crawlSpace', 'A drawing takes a slab on the ground. Describe a house over a crawl space with geometry.')
  return inspectGroundFloor(input.envelope)
}

/** How the ground floor was declared: the source of its U and the direction of the heat through it. */
function inspectGroundFloor(envelope: Shell['envelope'] | ShellDrawing['envelope'] | undefined): { source: string, heatFlow: 'UPWARD' | 'DOWNWARD' } {
  if (envelope?.crawlSpace !== undefined) {
    const { crawlSpace } = envelope
    if (!isRecord(crawlSpace) || !positive(crawlSpace.soilConductivity)) invalid('envelope.crawlSpace.soilConductivity', 'Declare the soil conductivity in W/(m·K).')
    return { source: crawlSpace.source, heatFlow: 'DOWNWARD' }
  }
  const slab = envelope?.slab
  const election = slab?.physicalElection
  if (slab === undefined || !isRecord(election) || !named(election.source) || (election.kind !== 'ORDINARY_NON_INTEGRATED_UNHEATED_CONTINUOUS_SLAB' &&
      election.kind !== 'INTEGRATED_HEATING_CONTINUOUS_SLAB')) {
    invalid('envelope.slab.physicalElection', 'Declare the ordinary or integrated-heating slab and its source.')
  }
  requireKeys(election, ['kind', 'source'], 'envelope.slab.physicalElection')
  requireKeys(slab, ['wallThickness', 'soilConductivity', 'effectiveFloorResistance', 'insulation', 'source', 'physicalElection'], 'envelope.slab')
  if (!positive(slab.soilConductivity)) invalid('envelope.slab.soilConductivity', 'Declare the soil conductivity in W/(m·K).')
  // Th-Bat §4.3.1.1.3.1 Table 62 and Nota. Integrated heating in the slab uses upward films.
  const heatFlow = election.kind === 'INTEGRATED_HEATING_CONTINUOUS_SLAB' ? 'UPWARD' : 'DOWNWARD'
  return { source: `${election.source} (${heatFlow})`, heatFlow }
}

/** Project both authoring forms onto the same geometry used for equipped houses. */
function compact(input: Shell | ShellDrawing): CompactEnvelopeInput {
  const { id, site, noiseZone, windExposure, openingStackHeight, q4PaSurf, inertia } = input
  const common = { id, site, noiseZone, windExposure, openingStackHeight, q4PaSurf, inertia }
  if (input.envelope.crawlSpace !== undefined && 'geometry' in input) return { ...common, geometry: input.geometry, envelope: input.envelope } as unknown as CompactEnvelopeInput
  const { physicalElection, ...materials } = input.envelope.slab!
  void physicalElection
  // The checked physical election determines heat flow in buildCompactEnvelope.
  // Brands are applied by the shared validation and assembly routines.
  if ('house' in input) {
    const { house, regulatorySurface, envelope } = input
    const plan = projectDrawing({ house, regulatorySurface, envelope: { ...envelope, slab: materials } } as ShellPlan)
    if (plan.status === 'invalid') rejectAuthoring(plan.reasons)
    const { geometry, envelope: projected, physicalHouse } = plan
    return { ...common, geometry, envelope: projected, physicalHouse } as CompactEnvelopeInput
  }
  return { ...common, geometry: input.geometry, envelope: { ...input.envelope, slab: materials } } as CompactEnvelopeInput
}

/** Build an editable conventional Th-B declaration without selecting any installed equipment. */
export function authorBioclimatic(input: Shell | ShellDrawing): BioclimaticDeclaration {
  return guarded(() => {
    const shell = snapshot(input, 'shell')
    const { source: floorSource, heatFlow } = inspectInput(shell)
    const selected = compact(shell)
    const facts = captureCompactEnvelope(selected)
    if (facts.status === 'invalid') rejectAuthoring(facts.reasons)
    const attic = shell.bbioFiling?.finishedAtticFloorAreaBelow1p8
    if (attic !== undefined && attic !== 0 && facts.geometry.kind !== 'OCCUPIED_GABLE') {
      invalid('bbioFiling.finishedAtticFloorAreaBelow1p8', 'Declare zero finished attic area for a shell without a heated gable.')
    }
    if (!facts.geometry.pressureHeightBand) {
      invalid('house' in shell ? 'house.pressureHeightBand' : 'geometry.pressureHeightBand', 'Declare the Tableau 23 mean pressure-height band.')
    }
    const { source: inventorySource, ...rooms } = shell.wetRooms
    const wetRoomInventory = { ...rooms, numberOfMainRooms: compactMainRooms(facts.geometry) }
    try {
      deriveResidentialBbioHygieneFlows(wetRoomInventory)
    } catch (error) {
      if (error instanceof Error) invalid('wetRooms', error.message, error)
      throw error
    }
    const assumptions: ResidentialHouseRequest['assumptions'] = []
    const assembly = buildCompactEnvelope(selected, facts, { wetRoomInventory, heatFlow, assumptions })
    if (assembly.status === 'invalid') rejectAuthoring(assembly.reasons)
    const { buildingId, groupId, floorId, source, sourceEnvelope } = assembly
    sourceEnvelope()
    const groupPath = 'building.zones[0].groups[0]'
    source('building.envelope.floors[0].uValue', floorId, floorSource)
    source('building.zones[0].infiltrationGeometry.pressureHeightBand', assembly.zoneId, facts.geometry.pressureHeightBand.source)
    source(groupPath + '.residentialBbioVentilationSystems[0].hygieneFlow', groupId, inventorySource)
    const { massC, humidityKgPerKg, source: startSource } = shell.bbioInitial
    for (const path of ['bbio.initialization.fixed.mass', 'bbio.initialHumidity[0].humidity']) {
      assumptions.push({ inputPath: path, basis: 'CALLER_ASSUMPTION', source: startSource,
        description: 'Initial Th-B condition at the end of hour zero.' })
    }
    const group = assembly.group(buildingId + '-conventional')
    const building = assembly.building(group, shell.isCooled)
    if ('house' in shell) compareOpeningHeight(building, drawnOpenings(shell))
    // Omit absent optional fields generated by the method, preserving zero and detecting overflow.
    return JSON.parse(JSON.stringify({
      id: shell.id, building, assumptions,
      ...(shell.bbioFiling === undefined ? {} : { bbioFiling: shell.bbioFiling }),
      bbio: { initialization: { mode: 'fixed', fixed: { air: 'setpoint', mass: massC } },
        initialHumidity: [{ groupId, endHour: 0, humidity: humidityKgPerKg }] }
    }, (key, value) => {
      if (typeof value === 'number' && !Number.isFinite(value)) invalid(key, 'Nonfinite derived building value.')
      return value
    })) as BioclimaticDeclaration
  })
}
