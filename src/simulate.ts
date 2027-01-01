import { weatherFor } from './climate.js'
import { planOf, type Study } from './study.js'
import { evaluateOfficeDh, type OfficeDhPlan } from './office-dh.js'
import { withLightOfMeetingRooms } from './room-light.js'
import type { UseWithSummer } from './method/core/internal-gains/use-scenarios.js'
import { annexEditionOf } from './method/core/regulatory/annex-edition.js'
import { evaluateOfficeCep, evaluateOfficeEnergy, highestDegreeHours } from './office-energy.js'
import { early, indicators, measures, officeMeasures, type EarlyReport, type Indicator, type Report, type RawIndicators, type RawOffice } from './report.js'
import { extractionsOf, supplyOf } from './extractions.js'
import { record, type Recording } from './recording.js'
import { evaluateComposedResidential, prepareEvaluation, type EvaluationPlan, type GroupOfZone, type Observations } from './method/authoring/residential-composed-evaluation.js'
import { evaluateResidentialBbio } from './method/authoring/residential-evaluation-house.js'
import type { SharedGenerationSeason } from './method/simulation/thc-hourly-controls.js'
import type { ZoneOnPlant } from './method/core/thermal-model/zones-on-one-plant.js'
import type { SpacesBeside } from './shared-spaces.js'
import type { ZoneOnPanels } from './method/simulation/photovoltaic-self-consumption.js'
import { UsageType } from './method/core/building/types.js'
import { outsideTankStatements } from './method/core/thermal-model/tank-place.js'
import { hotWaterLoopStatements } from './method/core/thermal-model/hot-water-loop.js'
import { residentialAssumptionsUsed } from './method/authoring/residential-evaluation-trace.js'
import { heatedFloorStatements } from './method/authoring/heated-floors.js'
import { floorAndRadiatorStatements } from './method/authoring/floor-and-radiators.js'
import { bufferTankStatements } from './method/authoring/buffer-tank.js'
import { residentialAssumptionWarnings } from './method/authoring/residential-assumption-paths.js'
import type { ResidentialAssumption, ResidentialIndicator, ResidentialUnsupported } from './method/authoring/residential-evaluation-types.js'

export const version = '0.26.0'

export interface SimulationOptions extends Recording {
  /** Omit to calculate all house indicators, or only Bbio for an envelope-only study. */
  readonly indicators?: readonly Indicator[]
  /**
   * A synchronous observer of a house: Bbio, then DH, each with the ceilings of the house as soon as its year is complete.
   * They are those of the final report. What needs the last year, such as Cep, only comes with that report.
   */
  readonly onIndicator?: (result: EarlyReport) => void
}

const names: Record<Indicator, ResidentialIndicator> = {
  bbio: 'BBIO', dh: 'DH', finalEnergy: 'FINAL_ENERGY', cep: 'CEP', cepNr: 'CEP_NR'
}

function selection(study: Study, input: SimulationOptions['indicators']): readonly Indicator[] {
  if (input === undefined) return study.kind === 'house' ? indicators : ['bbio']
  if (!Array.isArray(input) || !input.length || new Set(input).size !== input.length ||
    [...input].some(key => !indicators.includes(key))) {
    throw new TypeError('Select a nonempty list of unique indicators from ' + indicators.join(', ') + '.')
  }
  return input.slice()
}

interface DeclaredWindows { envelope: { windows: readonly { revealNearMask?: { kind: string, reveal?: unknown, fixedShade?: unknown }, baySolar?: { nearMasks?: readonly { depth: number }[] } }[] } }
/**
 * AMB-095. The near masks of a window take in its reveal (Annexe IV §3.3.2.3.2). A declaration can give them without saying how
 * deep the reveal is. They are then used as they are, and the report says so.
 */
function withRevealsUncounted(assumptions: readonly ResidentialAssumption[], building: DeclaredWindows): ResidentialAssumption[] {
  return [...assumptions, ...building.envelope.windows.flatMap(({ revealNearMask, baySolar }, i): ResidentialAssumption[] => {
    const field = revealNearMask?.kind === 'equivalent-contour-inclusive' ? revealNearMask.reveal === undefined && revealNearMask.fixedShade === undefined && 'revealNearMask'
      : baySolar?.nearMasks?.some(({ depth }) => depth > 0) && 'baySolar.nearMasks'
    return field ? [{ inputPath: 'building.envelope.windows[' + i + '].' + field, basis: 'CALLER_ASSUMPTION', source: 'AMB-095',
      description: 'No reveal is counted beside the declared near masks. They are used as if the reveal were part of them.' }] : []
  })]
}

/** AMB-116, AMB-118 and AMB-119: what is not counted for a hot water tank outside the heated rooms. AMB-195: the flow of a loop. AMB-630: heated floors on two storeys. AMB-632: a buffer tank for heating. */
const withEquipmentNotes = (installation: { components?: readonly object[] } | undefined): ResidentialAssumption[] =>
  [...outsideTankStatements(installation?.components ?? []), ...hotWaterLoopStatements(installation?.components ?? []), ...heatedFloorStatements(installation?.components ?? []), ...floorAndRadiatorStatements(installation?.components ?? []), ...bufferTankStatements(installation?.components ?? [])].map(statement => ({ ...statement, basis: 'CALLER_ASSUMPTION' }))

/** Only beside a result that uses the installed ventilation, so the declaration has passed its checks. */
function reportedVentilation({ dh, finalEnergy }: RawIndicators, request: Parameters<typeof extractionsOf>[0]): Pick<Report, 'extractions' | 'supply'> {
  if (dh?.status !== 'computed' && finalEnergy?.status !== 'computed') return {}
  const extractions = extractionsOf(request), supply = supplyOf(request)
  return { ...(extractions.length === 0 ? {} : { extractions }), ...(supply === undefined ? {} : { supply }) }
}

/**
 * Run one annual study. Cep and Cep,nr reuse the exact same Th-D and Th-C years.
 * Mutable temperatures, service balances and recordings are local to this invocation.
 */
export async function simulate(study: Study, options: SimulationOptions = {}): Promise<Report> {
  return simulateBeside(study, options)
}

/** @internal What a zone shares with the other zone of its building, or a group with the others of its zone. */
export interface OtherZone {
  /** Its generation also heats the other zone, or another group, and is always connected (AMB-206). */
  readonly season?: SharedGenerationSeason
  /** Its boiler also serves the other zone (AMB-220), in the year of DH and in that of the consumption. */
  readonly plant?: ZoneOnPlant
  /** The solar panels of the building also serve the other zone (AMB-224). */
  readonly panels?: ZoneOnPanels
  /** Sunlit spaces that also touch the other zone, or another group (AMB-371). */
  readonly spaces?: SpacesBeside
  /** Its zone has other groups, which share its air (AMB-230, AMB-233). */
  readonly group?: GroupOfZone
}

function joinZone(observations: Observations, { season, plant, panels, group }: OtherZone): void {
  if (season || plant || panels) observations.thc = { ...observations.thc!, ...(season && { sharedSeason: season }), ...(plant && { plant }), ...(panels && { panels }) }
  if (plant) observations.dh = { ...observations.dh!, plant }
  if (group) observations.groupOfZone = group
}
type Request = Parameters<typeof prepareEvaluation>[0]
/** @internal The building with what the surfaces of the others conduct to the sunlit spaces that it shares with them. */
export const withSpaces = (request: Request, spaces: SpacesBeside): Request => ({ ...request, building: { ...request.building,
  solarizedBuffers: request.building.solarizedBuffers?.map(space => ({ ...space, ...(spaces.has(space.id) && { beside: spaces.get(space.id)! }) })) } } as Request)
/** A study alone refuses a boiler or panels of more homes than its own, a lift of more flats, and a sunlit space of others. */
const planBeside = ({ plan }: { readonly plan: EvaluationPlan }, request: Request, { plant, panels, spaces, group }: OtherZone) =>
  plant || panels || spaces || group?.flats ? prepareEvaluation(spaces ? withSpaces(request, spaces) : request, { ...(plant && { onPlant: plant.homesTogether, withUses: plant.withUses === true, ...(plant.inBuilding && { inBuilding: plant.inBuilding.homes }) }), ...(panels && { onPanels: panels.homesTogether }) }, group?.flats) : plan

/** @internal One year of a study, of a zone or a group beside another if `shared` is there. */
export async function simulateBeside(study: Study, options: SimulationOptions, shared: OtherZone = {}): Promise<Report> {
  const state = planOf(study)
  const requested = selection(study, options.indicators)
  if (options.ledger === true && !requested.includes('bbio') && !requested.includes('dh')) {
    throw new RangeError('The ledger requires bbio or dh.')
  }
  if (options.ledger === true && requested.includes('dh') && 'office' in state) throw new RangeError('The ledger does not cover the DH of offices.')
  if (options.heatBudget === true && !requested.includes('bbio')) throw new RangeError('The heat budget requires bbio.')
  const { onIndicator } = options
  if (onIndicator !== undefined && typeof onIndicator !== 'function') throw new TypeError('onIndicator must be a function.')
  const { observations, office, finish } = record(options, requested)
  joinZone(observations, shared)
  if (onIndicator) observations.onOutcome = (which, { limits, ...results }) =>
    onIndicator(structuredClone({ limits, ...early({ [which]: results[which] }) }))
  const { id, climate } = study
  const { kind, location, sources } = climate
  const metadata = { id, version, climate: { kind, location, sources } }
  const weather = weatherFor(climate)

  if (state.kind === 'house') {
    const request = { ...state.request, requestedIndicators: requested.map(key => names[key]) }
    const result = await evaluateComposedResidential(request, weather, { source: 'LIBRARY', packageVersion: version },
      planBeside(state, request, shared), observations)
    const { scenario, actualEquipment, assumptions, assumptionWarnings, limits } = result
    // Detach small public summaries. Device checkpoints and the full weather
    // years stay internal and are never cloned or serialized into the report.
    const { usage, dwellingInfo } = request.building.zones[0]!
    const flats = usage === UsageType.COLLECTIVE_HOUSING && dwellingInfo ? { flats: dwellingInfo.numberOfDwellings } : {}
    return { ...metadata, ...flats, ...structuredClone({ scenario, actualEquipment, assumptions: [...withRevealsUncounted(assumptions, request.building), ...withEquipmentNotes(request.installation)], assumptionWarnings, limits,
      ...measures(result) }), ...reportedVentilation(result, request), ...finish(result) }
  }

  return { ...metadata, ...await runBioclimatic(state, study, requested, weather, { observations, office, finish }) }
}

type RunOfStudy = ReturnType<typeof record>
type EnvelopeState = Extract<ReturnType<typeof planOf>, { kind: 'bioclimatic' }>
/** Calculates one indicator of offices. A Cep needs both years, and each year runs once. */
function officeYears(office: OfficeDhPlan, { input, prepared: { building } }: EnvelopeState, study: Study, weather: ReturnType<typeof weatherFor>, { observations, office: onHour }: RunOfStudy,
  assumptions: EnvelopeState['input']['assumptions']) {
  let dh: ReturnType<typeof evaluateOfficeDh> | undefined, energy: ReturnType<typeof evaluateOfficeEnergy> | undefined
  const { groupOfZone, diagnostics } = observations, edition = annexEditionOf(input.dhFiling?.permitDepositDate)
  const summer = () => dh ??= diagnostics.run(() => evaluateOfficeDh(office, building, study.preflight.dh, weather, observations.dh, assumptions,
    groupOfZone && { ...(groupOfZone.office && { among: groupOfZone.office }), run: year => groupOfZone.officeDh({ year, endAir: ({ endAir }) => endAir, within: body => diagnostics.run(body) }) }))
  const year = () => energy ??= observations.diagnostics.run(() => evaluateOfficeEnergy(office.equipment, building, study.preflight.thc, weather, assumptions, onHour,
    groupOfZone && { ...(groupOfZone.office && { among: groupOfZone.office }), run: energyYear => groupOfZone.officeThc({ year: energyYear, endAir: ({ endAir }) => endAir, within: body => diagnostics.run(body) }) }, edition))
  const offices: RawOffice = {}
  const add = async (key: Exclude<Indicator, 'bbio'>, raw: RawIndicators): Promise<void> => {
    if (key === 'dh') {
      raw.dh = await summer()
      return
    }
    if (study.preflight.thc.status !== 'ready') {
      const { reasons } = await year() as ResidentialUnsupported
      raw[key] = { status: 'unsupported', reasons }
      return
    }
    raw[key] = { status: 'unsupported', reasons: [{ code: 'UNSUPPORTED_RESIDENTIAL_SCOPE', inputPaths: ['building'], message: `This is not a home. Its result is \`office.${key}\` of the report.` }] }
    if (key === 'finalEnergy') offices.finalEnergy = await year()
    else {
      const used = await year(), comfort = used.status === 'computed' ? await summer() : used
      offices[key] = (await evaluateOfficeCep(used, comfort, building, highestDegreeHours(office, input.dhFiling, building.zones[0]!.usage as UseWithSummer), assumptions, edition))[key]
    }
  }
  return { add, results: () => Object.keys(offices).length ? { office: officeMeasures(offices) } : {}, energyIsThere: async () => (await energy)?.status === 'computed' }
}
/** The Bbio of an envelope, and the DH, the energy and the Cep of offices with declared equipment. */
async function runBioclimatic(state: EnvelopeState, study: Study, requested: readonly Indicator[],
  weather: ReturnType<typeof weatherFor>, recording: RunOfStudy): Promise<Omit<Report, 'id' | 'version' | 'climate'>> {
  const { observations, finish } = recording, raw: RawIndicators = {}
  const assumptions = structuredClone(state.input.assumptions)
  const ofOffice = state.office && officeYears(state.office, state, study, weather, recording, assumptions)
  for (const key of requested) {
    if (key !== 'bbio' && ofOffice) {
      await ofOffice.add(key, raw)
      continue
    }
    if (key !== 'bbio') {
      const unavailable: ResidentialUnsupported = { status: 'unsupported', reasons: [{
        code: 'MISSING_INPUT', inputPaths: ['installation'],
        message: 'A bioclimatic study has no installed equipment.'
      }] }
      raw[key] = unavailable
      continue
    }
    const outcome = await observations.diagnostics.run(() =>
      evaluateResidentialBbio(() => state.prepared, weather, observations.bbio))
    raw.bbio = outcome.status === 'computed' ? { ...outcome,
      assumptionsUsed: residentialAssumptionsUsed(assumptions, 'BBIO', []) } : outcome
  }
  const limits: Report['limits'] = { ...(state.ceiling && { bbio: { status: 'computed', value: structuredClone(state.ceiling) } }),
    ...(state.office?.maximum && { dh: { status: 'computed', value: structuredClone(state.office.maximum) } }) }
  return { assumptions: withLightOfMeetingRooms(withRevealsUncounted(assumptions, state.input.building), state.input.building, state.input.bbio.comparisonProfile), assumptionWarnings: residentialAssumptionWarnings(state.input),
    limits, ...structuredClone({ ...measures(raw), ...ofOffice?.results() }), ...finish(raw, await ofOffice?.energyIsThere()) }
}
