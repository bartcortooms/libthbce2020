import { refuseUnknownFields } from './declaration-check.js'
import { assertClimateLocation, weatherFor, type Climate } from './climate.js'
import { prepareBbioLimit } from './bbio-limit.js'
import { authorDrawing, type Drawing } from './drawing.js'
import { buildingWithRooms, isBuildingWithRooms, readSavedRooms } from './office.js'
import { requireConventionalValues } from './conventional-values.js'
import { useLightOfPermit } from './room-light.js'
import { prepareOfficeDh, type OfficeDhPlan } from './office-dh.js'
import { climateZoneFor, siteOf, type House, type StudyDeclaration, type BioclimaticDeclaration } from './house.js'
import { authorCompactResidential, type CompactResidentialInput, type CompactResidentialDerived,
  type CompactResidentialProvenance } from './method/authoring/compact-residential.js'
import { mixedExtractionReasons } from './method/authoring/compact-several-extractions.js'
import { unsupportedSupplyReasons } from './method/authoring/compact-supply-flow.js'
import type { ResidentialComposedEvaluationRequest as Request, ResidentialUnsupportedReason as Reason }
  from './method/authoring/residential-evaluation-types.js'
import { authorResidentialBuilding, prepareResidentialBbio, requireScenario } from './method/authoring/residential-evaluation-house.js'
import { prepareEvaluation, type EvaluationPlan } from './method/authoring/residential-composed-evaluation.js'
import { isBbioComparisonProfile, unknownBbioProfile, type BbioComparisonProfile, type BbioProfile } from './method/simulation/bbio-comparison.js'
import { isEnergyComparisonProfile, unknownEnergyProfile, type EnergyProfile } from './method/simulation/energy-comparison.js'
import { isDhComparisonProfile, unknownComfortProfile, type ComfortProfile } from './method/simulation/dh-comparison.js'
import { NO_FANS_WITH_GROUND_COOLING } from './method/core/generation/ground-cooling.js'
import { compareOpeningHeight, drawnOpenings } from './opening-height.js'
import { kilogramsPerKilogram } from './method/utils/units.js'
import { HouseInputError, type InputIssue, invalid, issues, guarded, snapshot, requireKeys, rejectAuthoring } from './input.js'
import { authorBioclimatic, type Shell, type ShellDrawing } from './shell.js'

export { HouseInputError, type InputIssue } from './input.js'

function matchSite(site: House['site'], path: 'site' | 'building.location', climate: Climate) {
  weatherFor(climate)
  if (!site || typeof site !== 'object') invalid(path, 'Declare the site including a time zone.')
  let expected
  try {
    expected = climateZoneFor(site.department)
  } catch (error) {
    if (error instanceof RangeError) invalid(path + '.department', error.message, error)
    throw error
  }
  if (site.climateZone !== expected) {
    invalid(path + '.climateZone', 'Department ' + site.department + ' is in ' + expected + ' under Chapter IV.')
  }
  try {
    assertClimateLocation(climate, siteOf({ site }))
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) invalid(path, error.message, error)
    throw error
  }
}

const bioclimaticKeys = ['id', 'building', 'bbio', 'assumptions'] satisfies (keyof BioclimaticDeclaration)[]
const declarationKeys = [...bioclimaticKeys, 'permitDepositDate', 'actualEquipment', 'scenario', 'installation',
  'cep', 'limits'] satisfies (keyof StudyDeclaration)[]

// A JS caller can reuse a bay object at two positions. Give each occurrence
// the same identity it would have after reading a plain JSON declaration.
function distinguishWindows(input: Pick<StudyDeclaration, 'building'>) {
  const windows = input.building?.envelope?.windows
  if (Array.isArray(windows) && new Set(windows).size !== windows.length) {
    input.building.envelope.windows = windows.map(bay => structuredClone(bay))
  }
}

export type Admission =
  | { readonly status: 'ready' }
  | { readonly status: 'unsupported', readonly issues: readonly InputIssue[] }
  | { readonly status: 'execution_error', readonly message: string }

type Mode = 'bbio' | 'dh' | 'thc'

export interface Study {
  readonly id: string
  readonly kind: 'house' | 'bioclimatic'
  readonly climate: Climate
  /** Admission at the weather and equipment boundary. Some checks require an actual simulation. */
  readonly preflight: Readonly<Record<Mode, Admission>>
  /** Available when geometry was authored by this library. */
  readonly derived?: CompactResidentialDerived
  readonly provenance?: CompactResidentialProvenance
}

interface HousePlan {
  kind: 'house'
  request: Request
  plan: EvaluationPlan
}

interface BioclimaticPlan {
  kind: 'bioclimatic'
  input: BioclimaticDeclaration
  prepared: ReturnType<typeof prepareResidentialBbio>
  ceiling?: ReturnType<typeof prepareBbioLimit>
  /** Offices with declared equipment. */
  office?: OfficeDhPlan
}

const plans = new WeakMap<Study, HousePlan | BioclimaticPlan>()

/** @internal Public observations never expose the prepared engine state. */
export function planOf(study: Study) {
  const plan = plans.get(study)
  if (plan === undefined) throw new TypeError('Expected a compiled study. Recompile a saved declaration with its climate.')
  return plan
}

function admission(stage: { issues?: readonly Reason[], error?: unknown }, climate: Climate, mode: Mode): Admission {
  if (stage.issues !== undefined) return { status: 'unsupported', issues: issues(stage.issues) }
  if ('error' in stage) return { status: 'execution_error', message: String(stage.error) }
  if (!climate.available[mode]) return { status: 'unsupported', issues: [{
    path: 'weather.' + mode, code: 'MISSING_INPUT',
    message: mode === 'bbio' ? 'Provide a complete Th-BC year.' :
      'Provide a complete ' + (mode === 'dh' ? 'Th-D' : 'Th-BC') + ' year with hourly cold-water temperatures.'
  }] }
  return { status: 'ready' }
}

/** AMB-095. The factors of a window have its reveal in them already. */
function refuseCountedReveals(building: { envelope?: { windows?: readonly { revealNearMask?: { kind?: string } }[] } } | undefined) {
  const index = building?.envelope?.windows?.findIndex?.(window => window?.revealNearMask?.kind === 'contiguous-reveal') ?? -1
  if (index >= 0) invalid('building.envelope.windows[' + index + '].revealNearMask',
    'The solar and light factors have the reveal in them (Annexe IV §3.3.2.3.2 and §3.3.3.2.2), so a separate reveal would count twice. Declare none.')
}

/** AMB-140. A whole study says it at once too, not only beside the figures that need the equipment. */
function refuseFansWithGroundCooling({ installation }: Request) {
  if (installation?.services?.CEILING_FANS === undefined || !Array.isArray(installation.components)) return
  const index = installation.components.findIndex(component => component?.kind === 'SHARED_AIR_WATER_HEAT_PUMP' &&
    component.system?.heatPump?.kind === 'SHARED_GROUND_WATER' && component.system.heatPump.groundCooling !== undefined)
  if (index >= 0) invalid(`installation.components[${index}].system.heatPump.groundCooling`, NO_FANS_WITH_GROUND_COOLING)
}

function prepareHouse(request: Request, climate: Climate,
  information?: { derived: CompactResidentialDerived, provenance: CompactResidentialProvenance }): Study {
  requireScenario(request)
  refuseCountedReveals(request.building)
  refuseFansWithGroundCooling(request)
  const plan = prepareEvaluation(request)
  plan.getBuilding()
  const study: Study = Object.freeze({
    kind: 'house', id: request.id, climate,
    preflight: Object.freeze({
      bbio: admission(plan.bbio, climate, 'bbio'), dh: admission(plan.dh, climate, 'dh'),
      thc: admission(plan.thc, climate, 'thc')
    }),
    ...structuredClone(information)
  })
  plans.set(study, { kind: 'house', request, plan })
  return study
}

/** Choose a compact or drawn building, with or without installed equipment. */
export type DesignInput = House | Drawing | Shell | ShellDrawing

/** Discriminate a design before compilation. This does not validate its fields. */
export function isShell(input: DesignInput): input is Shell | ShellDrawing {
  return input !== null && typeof input === 'object' &&
    (Object.hasOwn(input, 'bbioInitial') || Object.hasOwn(input, 'wetRooms'))
}

/** Author the building and place any devices once. The result can be simulated repeatedly. */
export function compile(input: DesignInput, climate: Climate): Study {
  return guarded(() => {
    const house = snapshot(input, 'house')
    if (isShell(house)) return compileShell(house, climate)
    const mixed = [...mixedExtractionReasons(house.ventilation), ...unsupportedSupplyReasons(house.ventilation)]
    if (mixed.length > 0) rejectAuthoring(mixed)
    refuseUnknownFields(house)
    matchSite(house.site, 'site', climate)
    const { bbioHumidity, ...construction } = house
    if (!bbioHumidity || !Number.isFinite(bbioHumidity.kgPerKg) || bbioHumidity.kgPerKg < 0 ||
      typeof bbioHumidity.source !== 'string' || !bbioHumidity.source.trim()) {
      invalid('bbioHumidity', 'Declare a nonnegative humidity ratio in kg/kg and its source.')
    }
    requireKeys(bbioHumidity, ['kgPerKg', 'source'], 'bbioHumidity')
    if ('physicalHouse' in house || ('house' in house && 'geometry' in house)) {
      invalid('house', 'Choose exactly one drawing or compact geometry.')
    }
    const weather = weatherFor(climate)
    const authored = 'house' in house ? authorDrawing(house, weather)
      : authorCompactResidential(construction as CompactResidentialInput, weather)
    if (authored.status === 'invalid') rejectAuthoring(authored.reasons)
    const { request, derived, provenance } = authored
    const group = request.building.zones[0]?.groups[0]
    if (group === undefined || request.bbio === undefined) throw new Error('Authored house is missing its Th-B group.')
    if ('house' in house) compareOpeningHeight(request.building, drawnOpenings(house))
    request.bbio.initialHumidity = [{ groupId: group.id, endHour: 0, humidity: kilogramsPerKilogram(bbioHumidity.kgPerKg) }]
    request.assumptions.push({
      inputPath: 'bbio.initialHumidity[0].humidity', basis: 'CALLER_ASSUMPTION',
      description: 'Initial humidity ratio in kg of water per kg of dry air', source: bbioHumidity.source
    })
    return prepareHouse(request, climate, { derived, provenance })
  })
}

export type Compilation = { status: 'compiled', model: Study } | { status: 'invalid', issues: readonly InputIssue[] }

/** For forms and batch importers. Computational errors still propagate. */
export function tryCompile(input: DesignInput, climate: Climate): Compilation {
  try {
    return { status: 'compiled', model: compile(input, climate) }
  } catch (error) {
    if (error instanceof HouseInputError) return { status: 'invalid', issues: error.issues }
    throw error
  }
}

/**
 * Change only the summer calculation. Any profile but 'published' uses our own hypotheses,
 * which are not in the published method and prove nothing about any other tool. The weather, physical declarations and
 * installation are identical. Cep and Cep,nr reuse the selected DH year.
 * Export the resulting declaration to retain that choice across processes.
 */
export function withComfortProfile(study: Study, profile: ComfortProfile): Study {
  if (planOf(study).kind !== 'house') throw new TypeError('A comfort comparison requires an installed house.')
  if (profile !== 'published' && !isDhComparisonProfile(profile)) {
    invalid('installation.house.dh.comfortProfile', unknownComfortProfile(profile))
  }
  return withHouseProfile(study, 'dh', 'comfortProfile', profile)
}

/**
 * Change one or more rules of the year of the equipment, which gives the final energy, Cep and Cep,nr. Any profile but 'published' uses
 * our own hypotheses, which are not in the published method and prove nothing about any other tool. Bbio and DH keep their calculation.
 */
export function withEnergyProfile(study: Study, profile: EnergyProfile): Study {
  if (planOf(study).kind !== 'house') throw new TypeError('An energy comparison requires an installed house.')
  if (profile !== 'published' && !isEnergyComparisonProfile(profile)) {
    invalid('installation.house.thc.comparisonProfile', unknownEnergyProfile(profile))
  }
  return withHouseProfile(study, 'thc', 'comparisonProfile', profile)
}

/** The same installed house with another profile for one of its two years. */
function withHouseProfile(study: Study, year: 'dh' | 'thc', field: string, profile: ComfortProfile | EnergyProfile): Study {
  const state = planOf(study)
  if (state.kind !== 'house') throw new TypeError('A comparison requires an installed house.')
  const request = structuredClone(state.request)
  const declared: unknown = request.installation?.house?.[year]
  if (declared === null || typeof declared !== 'object' || Array.isArray(declared)) {
    invalid('installation.house.' + year, `This study requires a ${year === 'dh' ? 'Th-D' : 'Th-C'} installation object.`)
  }
  const { [field]: prior, ...unchanged } = declared as Record<string, unknown>
  void prior
  const installation = { ...request.installation, house: { ...request.installation.house,
    [year]: profile === 'published' ? unchanged : { ...unchanged, [field]: profile }
  } }
  const information = study.derived === undefined || study.provenance === undefined
    ? undefined : { derived: study.derived, provenance: study.provenance }
  return guarded(() => prepareHouse({ ...request, installation }, study.climate, information))
}

/**
 * Change one or more rules of Bbio, to see how much depends on them. Any profile but 'published' uses our own hypotheses,
 * which are not in the published method and prove nothing about any other tool. DH and Cep keep their calculation.
 */
export function withBbioProfile(study: Study, profile: BbioProfile): Study {
  const state = planOf(study)
  if (profile !== 'published' && !isBbioComparisonProfile(profile)) {
    invalid('bbio.comparisonProfile', unknownBbioProfile(profile))
  }
  if (state.kind === 'bioclimatic') {
    const input = structuredClone(state.input)
    return compileBioclimatic({ ...input, bbio: chooseBbioRule(input.bbio, profile) }, study.climate)
  }
  const information = study.derived === undefined || study.provenance === undefined
    ? undefined : { derived: study.derived, provenance: study.provenance }
  const request = structuredClone(state.request)
  return guarded(() => prepareHouse({ ...request, bbio: chooseBbioRule(request.bbio, profile) }, study.climate, information))
}

/**
 * The same study with the rules that bring Bbio, DH and Cep closest to the study files we compared, as far as we know them.
 * It is a guess about those results, made of our own hypotheses. The published method stays the reference.
 * A study without equipment has no DH and no Cep, so only its Bbio changes. One for DH alone has no Cep. The DH and the Cep of offices
 * and teaching take the rules that are marked for them (`offices`).
 */
export function closestToOfficialResults(study: Study): Study {
  const bbio = withBbioProfile(study, 'closest')
  const state = planOf(bbio), house = state.kind === 'house' ? state.request.installation?.house : undefined
  if (state.kind === 'bioclimatic') {
    const { officeEquipment } = state.input
    return officeEquipment ? compileBioclimatic({ ...structuredClone(state.input), officeEquipment: { ...officeEquipment, comfortProfile: 'closest', energyProfile: 'closest' } }, study.climate) : bbio
  }
  const comfort = house?.dh ? withComfortProfile(bbio, 'closest') : bbio
  return house?.thc ? withEnergyProfile(comfort, 'closest') : comfort
}

function chooseBbioRule<Bbio extends { comparisonProfile?: BbioComparisonProfile }>(bbio: Bbio | undefined, profile: BbioProfile): Bbio {
  if (bbio === undefined) invalid('bbio', 'Study has no bioclimatic declaration.')
  const chosen = { ...bbio }
  if (profile === 'published') delete chosen.comparisonProfile
  else chosen.comparisonProfile = profile
  return chosen
}

/** A detached declaration for JSON export, editing or reuse with compileDeclaration. */
export function declaration(model: Study): StudyDeclaration {
  const state = planOf(model)
  if (state.kind !== 'house') throw new TypeError('Use bioclimaticDeclaration for a Th-B-only study.')
  const { requestedIndicators, ...input } = state.request
  void requestedIndicators
  return structuredClone(input) as unknown as StudyDeclaration
}

/**
 * A declaration saved before 0.8.0 has one type of fan `day` and one type `night`, each with one `servedRoom`.
 * They become the list `types`, and their sources follow (AMB-106).
 */
function listFanTypes(declaration: StudyDeclaration): StudyDeclaration {
  const { installation, assumptions } = declaration
  if (!Array.isArray(installation?.components) || !Array.isArray(assumptions)) return declaration
  const at = installation.components.findIndex(component => component?.kind === 'CEILING_FAN_ENSEMBLE')
  const fan = (installation.components[at] as { fan?: unknown } | undefined)?.fan as Record<string, unknown> | undefined
  if (!fan || 'types' in fan || ![fan.day, fan.night].every(type => type !== null && typeof type === 'object' && 'servedRoom' in type)) return declaration
  const { day, night, ...ensemble } = fan
  const types = [day, night].map(type => {
    const { servedRoom, ...product } = type as Record<string, unknown>
    return { ...product, servedRooms: [servedRoom] }
  })
  const prefix = `installation.components[${at}].fan.`
  const moved = (path: string) => !path.startsWith(prefix) ? path
    : prefix + path.slice(prefix.length).replace(/^day\b/, 'types[0]').replace(/^night\b/, 'types[1]').replace(/\.servedRoom\b/, '.servedRooms[0]')
  return {
    ...declaration, assumptions: assumptions.map(item => ({ ...item, inputPath: moved(item.inputPath) })),
    installation: { ...installation, components: installation.components.map((component, i) => i === at ? { ...component, fan: { ...ensemble, types } } : component) }
  } as unknown as StudyDeclaration
}

/** Advanced input with explicit service bindings, per-mode starts and envelope inventories. */
export function compileDeclaration(input: StudyDeclaration, climate: Climate): Study {
  return guarded(() => {
    const captured = listFanTypes(snapshot(input, 'declaration'))
    requireKeys(captured, declarationKeys)
    distinguishWindows(captured)
    requireConventionalValues(captured.building, 'building')
    matchSite(captured.building?.location, 'building.location', climate)
    return prepareHouse({ ...captured, requestedIndicators: [] } as unknown as Request, climate)
  })
}

export function bioclimaticDeclaration(model: Study): BioclimaticDeclaration {
  const state = planOf(model)
  if (state.kind === 'bioclimatic') return structuredClone(state.input)
  const { id, building, assumptions, bbio } = declaration(model)
  if (bbio === undefined) invalid('bbio', 'Study has no bioclimatic declaration.')
  const used = assumptions.filter(item => /^(building|bbio|weather\.bbio)(\.|\[|$)/.test(item.inputPath))
  return { id, building, assumptions: used, bbio }
}

const cepOfWholeBuilding: Admission = { status: 'unsupported', issues: [{ code: 'UNSUPPORTED_RESIDENTIAL_SCOPE', path: 'building.regulatoryReferenceSurface.scope',
  message: 'These offices are a part of a building. The final energy and the Cep belong to the whole building, with the equipment that its parts share (AMB-463). simulateUses calculates them when each use is declared as a building of its own.' }] }

/** A conventional envelope study has no installation. A dated Bbio ceiling is optional. */
export function compileBioclimatic(input: BioclimaticDeclaration, climate: Climate): Study {
  return guarded(() => {
    const captured = snapshot(input, 'bioclimatic')
    requireKeys(captured, [...bioclimaticKeys, 'bbioFiling', 'officeEquipment', 'dhFiling'])
    if (Array.isArray(captured.building?.zones)) readSavedRooms(captured)
    distinguishWindows(captured)
    requireConventionalValues(captured.building, 'building')
    matchSite(captured.building?.location, 'building.location', climate)
    if (typeof captured.id !== 'string' || !captured.id.trim()) invalid('id', 'Name this bioclimatic study.')
    if (!Array.isArray(captured.assumptions) || captured.assumptions.some(item =>
      !item || !['SOURCE_DECLARATION', 'CALLER_ASSUMPTION'].includes(item.basis) ||
      [item.source, item.inputPath, item.description].some(value => typeof value !== 'string' || !value.trim()))) {
      invalid('assumptions', 'Declare each assumption with its path, basis, source and description.')
    }
    const raw = captured as unknown as Pick<Request, 'building' | 'bbio'>
    refuseCountedReveals(raw.building)
    useLightOfPermit(captured.building, captured.dhFiling, 'building')
    const prepared = prepareResidentialBbio(raw, () => isBuildingWithRooms(captured) ? buildingWithRooms(raw, 'building')
      : authorResidentialBuilding(raw.building, raw.bbio?.sharedZoneBbio, true))
    const noEquipment: Admission = { status: 'unsupported', issues: [{ code: 'MISSING_INPUT', path: 'installation',
      message: 'A bioclimatic study has no installed equipment.' }] }
    const office = prepareOfficeDh(captured, prepared.building)
    const dh = office === undefined ? noEquipment : admission(office.unsupported === undefined ? {} : { issues: office.unsupported }, climate, 'dh')
    // AMB-463: the panels, car parks and lifts are those of the building.
    const ofPart = office && prepared.building.regulatoryReferenceSurface?.scope.kind === 'building-part' ? cepOfWholeBuilding : undefined
    const study: Study = Object.freeze({ kind: 'bioclimatic', id: captured.id, climate,
      preflight: Object.freeze({ bbio: admission({}, climate, 'bbio'), dh, thc: office === undefined ? noEquipment : ofPart ?? admission(office.unsupported ?? office.energyUnsupported ? { issues: (office.unsupported ?? office.energyUnsupported)! } : {}, climate, 'thc') }) })
    const ceiling = captured.bbioFiling === undefined ? {} : { ceiling: prepareBbioLimit(prepared.building, captured.bbioFiling) }
    plans.set(study, { kind: 'bioclimatic', input: captured, prepared, ...ceiling, ...(office && { office }) })
    return study
  })
}

/** Prepare an annual Th-B study directly from a house shell or dimensioned drawing. */
export function compileShell(input: Shell | ShellDrawing, climate: Climate): Study {
  guarded(() => refuseUnknownFields(snapshot(input, 'house')))
  return compileBioclimatic(authorBioclimatic(input), climate)
}
