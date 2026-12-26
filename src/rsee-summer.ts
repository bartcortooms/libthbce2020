// The Th-D part of a study file: the ventilation, air inlets, inertia, openings, shutters and hot-water
// storage which its DH depends on, for the same house or row of houses that `importRsee` reads.
//
// What the file does not settle, or this library does not calculate, is a blocker with a code, and a
// blocked house gets no declaration. The study which comes out can calculate DH only: it declares no
// Th-C state, because heating and the machine which heats the water are represented, not imported.
import { importRsee, readStudy, groupsOf, zonesOf, type RseeImport, type RseeImportOptions } from './rsee.js'
import { Ledger } from './rsee-account.js'
import { NoteLines, Records } from './rsee-records.js'
import { alike, wholeFloor } from './rsee-row.js'
import { leakageClasses, meanExtract, usualPeakHours, type Extract } from './rsee-ventilation.js'
import { boilerForSummer, boilerOf, boilerValues } from './rsee-boiler.js'
import { meanHome } from './method/authoring/mean-home.js'
import type { ResidentialBuildingDeclaration } from './method/authoring/residential-evaluation-types.js'
import type { XmlNode } from './rsee-xml.js'
import type { StudyDeclaration } from './house.js'

export type RseeSummerCode = keyof typeof wording

/** One line of the report. `count` is the number of file records concerned, when that says something. */
export interface RseeSummerNote { readonly code: RseeSummerCode, readonly message: string, readonly count?: number }

export interface RseeSummerImport {
  /** The envelope import of the same house, with its own report. */
  readonly envelope: RseeImport
  /** A study for DH alone. Absent when `blockers` holds anything. */
  readonly declaration?: StudyDeclaration
  readonly mapped: readonly RseeSummerNote[]
  readonly approximated: readonly RseeSummerNote[]
  /** Why no DH can be calculated for the declarations of this file. */
  readonly blockers: readonly RseeSummerNote[]
}

const wording = {
  // Carried as written.
  VENTILATION: 'Extract ventilation with its airflows, the overrun coefficient of its technical assessment (Annexe III Tableau 58) and its ducts.',
  AIR_INLETS: 'Air inlets with their total module and reverse-flow coefficient (Annexe III Eqs. 141 and 146).',
  INERTIA: 'Daily, sequential and annual inertia (Annexe III §5.21.3.3).',
  HOT_WATER_STORAGE: 'Hot-water tank with its volume, its loss coefficient and the pipes in the heated volume.',
  GAS_BOILER: 'Gas condensing boiler of each home for heating and hot water, with its power, efficiencies, loss at rest and auxiliaries (Annexe III §8.19), and the hot-water pipes in the heated volume. The home has no tank.',
  // Carried with a stated simplification.
  MEAN_HOME: 'Several homes described together, each with the same equipment. They are calculated as their mean home: DH and the consumption per m² are those of the building (AMB-177 for houses, AMB-180 for flats).',
  HEATING_REPRESENTED: 'Heating is represented by one electric emitter for the whole house. Heating is never authorised in the adaptive comfort period (Annexe III §4.6.3), and DH is only counted there (§13.5).',
  HOT_WATER_REPRESENTED: 'The machine which heats the water is represented by an outdoor-air one which holds the tank at 55 °C day and night. DH depends on the heat the tank and the pipes lose indoors, which come from the file.',
  RADIATORS_REPRESENTED: 'The radiators of the boiler are represented by ones with water at 40 °C, without pipes and pump. Heating is never authorised in the adaptive comfort period (Annexe III §4.6.3), and DH is only counted there (§13.5).',
  BOILER_READING: 'The file writes the efficiencies of the boiler on the lower heating value. They are divided by 1.11 (Annexe III Tableau 116). It has no code for a condensing boiler that agrees with the text: an efficiency above 100 % at part load shows one (AMB-188).',
  COOLING_REPRESENTED: 'The air conditioning is switched off for DH, as the method asks (Annexe III §13.5.3.1). It is represented by a machine that never runs.',
  VENTILATION_OF_MEAN_HOME: 'Several ventilation units, or outlets which differ. Every home is given their mean airflow, duct leaks and fan power. These are the same in every hour, so the results are those of the building (AMB-189).',
  LEAKAGE_CLASS: 'The leakage class of the ducts is read in the order of Annexe III Tableau 59: 0 to 3 for A, B, C and the default. The file does not document its codes.',
  PEAK_DURATION: 'The time spent at the high airflow is not in the file. It is 14 h a week, the default of Annexe III Tableau 57.',
  SHUTTER_SOLAR_FACTORS: 'The file has one set of solar factors for a bay with its shutter closed. It is used for winter and for summer conditions.',
  // No DH.
  AUTOMATIC_SETTINGS: 'Automatic shutters or blinds without the settings of their control. Annexe III Tableau 33 gives no conventional value. Pass automaticProtection to calculate them.',
  PROTECTION: 'Bays with a protection which is not carried: a Venetian blind, a second protection, slats, or a type which is not recognised.',
  MANUAL_ROLLER_BLIND: 'Roller blinds operated by hand. This library calculates only automatic ones in Th-D.',
  AUTOMATIC_OPENING: 'Bays which open automatically.',
  CEILING_FANS: 'Ceiling fans.',
  UNRECOGNISED_CONTENT: 'The thermal input holds content which the importer does not recognise.',
  VENTILATION_SYSTEM: 'Ventilation which is not one mechanical extract system: double flow, natural or hybrid ventilation, window aeration, night overventilation or a ground heat exchanger.',
  VENTILATION_UNITS: 'Several ventilation units or outlets in one home. The evaluation of a humidity-controlled system does not say how to add another (AMB-155).',
  VENTILATION_VALUES: 'Ventilation airflows, fan powers or ducts which are missing or contradict each other.',
  OVERRUN_CODE: 'The overrun coefficient of the ventilation is given by a code whose meaning is not established.',
  AIR_INLET_TYPE: 'Air inlets other than fixed ones, or several with different reverse-flow coefficients.',
  INERTIA_VALUES: 'Sequential or annual inertia which is missing, or stores heat through an exchange area of zero.',
  HOT_WATER_SYSTEM: 'Hot water which does not come from one heat-pump tank in the heated volume for each home, alone or with an electric element, or from one gas condensing boiler there which also heats the home and has no tank.',
  BOILER_VALUES: 'Powers, efficiencies, losses or auxiliaries of the gas boiler which are missing or in a form which is not carried.',
  HOT_WATER_VALUES: 'Hot-water taps, pipes or a tank which are missing, contradict each other, or lie outside the heated volume.'
} as const

class Lines extends NoteLines<RseeSummerCode> { constructor() { super(wording) } }

interface Reading { readonly records: Records, readonly mapped: Lines, readonly approximated: Lines, readonly blockers: Lines
  /** Homes described together, and the mean floor area of one. */
  readonly homes: number, readonly shab: number, readonly flats: boolean }

const isFlats = ({ report }: RseeImport) => report.building.usage === 2

/** What the envelope import already says and what stands in the way of a DH. */
function envelopeBlockers({ declaration, report }: RseeImport, blockers: Lines) {
  const lines = new Map([...report.approximated, ...report.dropped].map(line => [line.code, line.count]))
  if (lines.has('AUTOMATIC_PROTECTION')) blockers.add('AUTOMATIC_SETTINGS', lines.get('AUTOMATIC_PROTECTION'))
  for (const code of ['VENETIAN_BLIND', 'SECOND_PROTECTION', 'SLAT_MATRICES', 'UNKNOWN_PROTECTION']) {
    if (lines.has(code)) blockers.add('PROTECTION')
  }
  const manualBlinds = declaration.building.envelope.windows.filter(bay => bay.pmType === 'store_enroulable' && bay.gpmControl === 'manual').length
  // An automatic blind without its settings is carried as a manual one and is already named above.
  if (manualBlinds && !lines.has('AUTOMATIC_PROTECTION')) blockers.add('MANUAL_ROLLER_BLIND', manualBlinds)
  if (lines.has('AUTOMATIC_OPENING')) blockers.add('AUTOMATIC_OPENING', lines.get('AUTOMATIC_OPENING'))
  if (lines.has('CEILING_FANS')) blockers.add('CEILING_FANS')
  if (report.unrecognised.length) blockers.add('UNRECOGNISED_CONTENT', report.unrecognised.length)
}

/** The outlets and extract units of the group, or undefined after naming what is in the way. */
function circuitsOf({ records, blockers, homes }: Reading) {
  const { zone, group } = records
  const mouths = records.list(group, 'Bouche_Conduit_Collection', 'Bouche_Conduit')
  const systems = records.list(zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique')
  const other = records.any(group, 'Aeration_Collection', 'Ventilation_Naturelle_Hybride_Collection', 'Emission_Rafraichissement_Direct_Collection') ||
    records.any(zone, 'Puits_Climatique_Collection', 'Puits_Hydraulique_Collection')
  if (other || !mouths.length || !systems.length ||
      !systems.every(system => records.off(system, 'Type_Ventilation_Mecanique', 'Is_Rafnoc', 'Id_Puits_Climatique', 'Id_Puits_Hydraulique')) ||
      !mouths.every(mouth => records.off(mouth, 'Type_Bouche_Conduit', 'Qv_souf_pointe', 'Qv_souf_base', 'Qv_souf_CH', 'A_cond_souf', 'Qspec_rep_rafnoc', 'Qspec_souf_rafnoc'))) {
    blockers.add('VENTILATION_SYSTEM')
    return undefined
  }
  // The evaluation of a humidity-controlled system holds for a whole home, so one home has one (AMB-155).
  if (homes === 1 && mouths.length + systems.length > 2) {
    blockers.add('VENTILATION_UNITS', Math.max(mouths.length, systems.length))
    return undefined
  }
  return { mouths, systems }
}

/** One unit with one outlet for each home, or one for all of them. The fan is that of the whole building. */
function extractOfOne(reading: Reading, mouth: XmlNode, system: XmlNode, part: number): Extract | undefined {
  const { records, homes } = reading, share = (value: number | undefined, factor: number) => value === undefined ? undefined : value * factor
  const base = share(records.amount(mouth, 'Qv_rep_base'), part), peak = share(records.amount(mouth, 'Qv_rep_pointe'), part), overrun = records.amount(mouth, 'Cdep_Value')
  const extractBaseW = share(records.amount(system, 'Pvent_base_rep'), 1 / homes), extractPeakW = share(records.amount(system, 'Pvent_pointe_rep'), 1 / homes)
  const leakageClass = leakageClasses[records.number(mouth, 'Classe_Etancheite') ?? -1], ducts = ductsOf(reading, mouth, part), declared = records.amount(system, 'Dugd') || undefined
  if (!base || !peak || base > peak || !leakageClass || !ducts || extractBaseW === undefined || extractPeakW === undefined) return undefined
  return { base, peak, overrun: overrun ?? 0, leakageClass, ducts, fans: { extractBaseW, extractPeakW }, peakHoursPerWeek: declared ?? usualPeakHours, declaredHours: !!declared }
}

/** The extraction of the mean home, or undefined after naming what is in the way. */
function extractOf(reading: Reading) {
  const { records, blockers, homes, flats, shab } = reading, circuits = circuitsOf(reading)
  if (!circuits) return undefined
  const { mouths, systems } = circuits, [mouth] = mouths, [system] = systems
  const simple = systems.length === 1 && (mouths.length === 1 || (mouths.length === homes && alike(mouths)))
  // Tableau 58 has two printed coefficients and one « issu de l'évaluation ». Only the last can be an entered value.
  if (mouths.some(item => records.number(item, 'Cdep') !== 2 || !records.amount(item, 'Cdep_Value'))) {
    blockers.add('OVERRUN_CODE')
    if (!simple) return undefined
  }
  const extract = simple ? extractOfOne(reading, mouth!, system!, mouths.length / homes) : meanExtract(records, mouths, systems, { homes, flats, area: shab * homes })
  if (!extract) return void blockers.add('VENTILATION_VALUES')
  if (!simple) reading.approximated.add('VENTILATION_OF_MEAN_HOME', Math.max(mouths.length, systems.length))
  const varies = systems.some(item => records.amount(item, 'Pvent_base_rep') !== records.amount(item, 'Pvent_pointe_rep')) || mouths.some(item => records.amount(item, 'Qv_rep_base') !== records.amount(item, 'Qv_rep_pointe'))
  if (!extract.declaredHours && varies) reading.approximated.add('PEAK_DURATION')
  return extract
}

/**
 * Selector 1 goes with an entered duct area and 0 with none: the file shows which, whatever the code is called.
 * For flats the default is 0.05 m² for each m³/h of the peak flow (Eq. 424). A file may write that value beside selector 0.
 */
function ductsOf({ records, shab, flats }: Reading, mouth: XmlNode, part: number) {
  const selector = records.number(mouth, 'valeur_surface_conduit_rep'), area = records.amount(mouth, 'A_cond_rep') ?? 0
  const fraction = records.amount(mouth, 'Ratfuitevc')
  if (fraction === undefined || fraction > 1) return undefined
  if (selector === 1 && area > 0) return { kind: 'DECLARED', area: area * part, heatedVolumeLeakageFraction: fraction, airtightnessTestAtReception: 'PERFORMED' }
  if (selector !== 0) return undefined
  if (flats) {
    const usual = 0.05 * (records.amount(mouth, 'Qv_rep_pointe') ?? 0)
    if (area !== 0 && Math.abs(area - usual) > 0.01 * usual) return undefined
    return fraction === 0.5 ? { kind: 'CONVENTIONAL_COLLECTIVE_SINGLE_FLOW' }
      : { kind: 'DECLARED', area: usual * part, heatedVolumeLeakageFraction: fraction, airtightnessTestAtReception: 'PERFORMED' }
  }
  if (area !== 0) return undefined
  return { kind: 'CONVENTIONAL_SINGLE_MOUTH', dwellingShab: shab, heatedVolumeLeakageRatio: { source: 'DECLARED', value: fraction } }
}

const usageOf = ({ flats }: Reading) => flats ? 'COLLECTIVE_HOUSING' : 'INDIVIDUAL_HOUSE'

function inletsOf(reading: Reading, groupId: string) {
  const { records, mapped, blockers, homes } = reading
  const inlets = records.list(records.group, 'Entree_Air_Collection', 'Entree_Air')
  if (!inlets.length) return 'NONE'
  const reverse = records.amount(inlets[0], 'R_f'), modules = inlets.map(item => records.amount(item, 'Module'))
  if (reverse === undefined || reverse > 1 || inlets.some(item => records.number(item, 'Type_entree_air') !== 0 || records.number(item, 'R_f') !== reverse) ||
      modules.includes(undefined)) {
    blockers.add('AIR_INLET_TYPE')
    return 'NONE'
  }
  mapped.add('AIR_INLETS', inlets.length)
  return { kind: 'fixed-exterior', usage: usageOf(reading), groupId, module: modules.reduce<number>((sum, value) => sum + value!, 0) / homes, reverseFlowFactor: reverse }
}

const file = 'RSEE thermal input'

function ventilationOf(reading: Reading, id: string, groupId: string) {
  const { mapped, approximated } = reading, airInlets = inletsOf(reading, groupId), extract = extractOf(reading)
  if (!extract) return undefined
  const { base, peak, overrun, fans, leakageClass, ducts, peakHoursPerWeek, declaredHours } = extract
  mapped.add('VENTILATION')
  approximated.add('LEAKAGE_CLASS')
  const systemId = id + '-extract', assessmentId = id + '-assessment'
  return {
    id: 'ventilation', kind: 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION',
    system: {
      kind: 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', systemId, groupId, usage: usageOf(reading),
      extract: {
        groupId, systemId, mouthId: systemId + '-mouth', usage: usageOf(reading), systemKind: 'SINGLE_FLOW', direction: 'EXTRACT', leakageClass, ducts,
        assessment: {
          id: assessmentId, certification: 'CERTIFIED_HYGRO_COVERED_BY_ASSESSMENT',
          // Eq. 403: the weekly mean of the two airflows.
          equivalentFlow: base === peak ? peak : (peak * peakHoursPerWeek + base * (168 - peakHoursPerWeek)) / 168, peakFlow: peak, peakHoursPerWeek, overrunFactor: overrun,
          installedCompositionReference: file, inletCharacteristicReference: file, durationReference: declaredHours ? file : 'Annexe III Tableau 57, default'
        }
      },
      fans: { ...fans, peakHoursPerWeek },
      extras: { mechanicalSupply: 'NONE', heatRecovery: 'NONE', exhaustAirRecovery: 'NONE', climaticWell: 'NONE', hydraulicWell: 'NONE',
        mechanicalOverventilation: 'NONE', recirculation: 'NONE' }
    },
    airInlets,
    assessedVentilationYear: { assessmentId, applicability: 'FULL_EVALUATED_YEAR', applicabilityReference: file, fanPowerReference: file,
      inletCharacteristicReference: file, inletTopology: airInlets === 'NONE' ? 'NONE' : 'fixed-exterior' }
  }
}

/** Annexe III §5.21.3.3: the file uses the selectors of Tableaux 53 and 54 and of the annual inertia. */
function inertiaOf({ records, mapped, blockers, shab }: Reading, daily: object) {
  const node = records.child(records.group, 'Inertie')
  const sequential = records.number(node, 'Type_Inertie_Sequentielle'), annual = records.number(node, 'Type_Inertie_Annuelle')
  const sequentialArea = records.amount(node, 'Ams_surf'), annualArea = records.amount(node, 'Ama_surf')
  const cms = records.amount(node, 'Cms_surf'), cma = records.amount(node, 'Cma_surf')
  if (sequential === undefined || ![0, 1, 2, 3, 4, 5].includes(sequential) || (annual !== 0 && annual !== 1) || !sequentialArea ||
      // Without capacity of its own the annual node stores nothing, and its exchange area has no effect (Eqs. 316 and 332).
      annualArea === undefined || (annual === 0 && annualArea === 0) ||
      (sequential === 0 && !cms) || (annual === 0 && !cma)) {
    blockers.add('INERTIA_VALUES')
    return undefined
  }
  mapped.add('INERTIA')
  return { daily, sequential: sequential === 0 ? { type: 0, capacityPerArea: cms } : { type: sequential },
    annual: annual === 0 ? { type: 0, capacityPerArea: cma } : { type: 1 },
    sequentialExchangeAreaRatio: sequentialArea, annualExchangeAreaRatio: annualArea, area: shab }
}

function tankValues(records: Records, tank: XmlNode) {
  const volume = records.amount(tank, 'V_tot'), status = records.number(tank, 'Valeur_Certifiee_Justifiee_Defaut'), loss = records.amount(tank, 'UA_S')
  // The file counts the other way round from Statut_UA of §9.9.2: 0 the default of Tableau 282, 1 justified, 2 certified (AMB-185).
  if (volume && status === 0) return { volume, standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK' }
  if (!volume || !loss || (status !== 1 && status !== 2)) return undefined
  return { volume, standingLossStatus: status === 2 ? 'CERTIFIED' : 'JUSTIFIED', standingLossCoefficient: loss }
}

/**
 * The one tank of each home when a heat pump heats it, alone or with an electric element, in the heated volume.
 * nb_assembl counts identical tanks, each with its own machines (Annexe III §9.14, Tableau 290 and Eq. 1960).
 */
function tankOf({ records, blockers, homes }: Reading, generations: readonly XmlNode[]) {
  const tanks = generations.flatMap(generation => records.list(generation, 'Production_Stockage_ECS_Collection', 'Production_Stockage').map(tank => ({ generation, tank })))
  const found = tanks[0]
  const sources = records.child(found?.tank, 'Source_Ballon_Base_Collection')?.children ?? []
  const production = records.number(found?.tank, 'Type_prod_stockage')
  if (!found || tanks.length > 1 || sources.length !== 1 || !sources[0]!.name.startsWith('Source_Ballon_Base_Thermodynamique_Elec') ||
      (production !== 0 && production !== 1) || records.number(found.tank, 'Id_Fou_Sto') !== 3 || records.number(found.tank, 'nb_assembl') !== homes ||
      records.number(found.generation, 'Pos_Gen') !== 1) {
    blockers.add('HOT_WATER_SYSTEM')
    return undefined
  }
  return tankValues(records, found.tank) ?? void blockers.add('HOT_WATER_VALUES')
}

/** app_ecs of Annexe III §9.3 (nomenclature p. 1044): 1 showers only, 2 an ordinary bath, 3 a large bath. */
const appliances: Record<number, string> = { 1: 'SHOWERS_ONLY', 2: 'STANDARD_OR_OTHER', 3: 'LARGE_BATH' }

/** How many homes one record of taps serves: what the file says, or one when each home has its record. */
function homesOfTaps({ records, homes, flats }: Reading, emitters: readonly XmlNode[]) {
  const served = emitters.map(emitter => (flats ? records.number(emitter, 'nb_lgt_gr_em_e') : records.number(emitter, 'nb_maison_gr_e')) ?? (flats ? undefined : 1))
  return served.every(count => count !== undefined && Number.isInteger(count) && count > 0) && served.reduce<number>((sum, count) => sum + count!, 0) === homes
    ? served as number[] : undefined
}

/**
 * The length of all the pipes of one record. An entered length is that of each network of the record. The default is 6 m for 80 m²
 * of the useful area (Eq. 1729), which is the living area in a file without one.
 */
function pipeLength({ records, homes, shab }: Reading, pipes: XmlNode | undefined, served: number, share: number) {
  const entered = records.number(pipes, 'delta_lvc'), length = records.amount(pipes, 'l_vc_2nd_e'), networks = records.number(pipes, 'nb_dist_2nd_e')
  if (entered === 0) return networks === 1 ? 6 * (records.amount(records.group, 'SU') || shab * homes) * share / 80 : undefined
  return entered === 1 && length !== undefined && (networks === 1 || networks === served) ? length * networks : undefined
}

interface Taps { readonly homes: number, readonly areaShare: number, readonly length: number, readonly diameterM: number, readonly applianceClass: string
  readonly mixingShares: { readonly ordinary: number, readonly economic: number, readonly timed: number } }

/** One record of taps with its pipes, for the homes that it serves. */
function recordOfTaps(reading: Reading, emitter: XmlNode, served: number, areaShare: number): Taps | undefined {
  const { records } = reading, pipes = records.child(emitter, 'Distribution_Groupe_ECS'), part = (name: string) => records.amount(emitter, 'part_em_e_' + name) ?? 0
  const mixingShares = { ordinary: part('melangeurs'), economic: part('mitigeur_thermo'), timed: part('temporisateur') }
  const length = pipeLength(reading, pipes, served, areaShare), diameterMm = records.amount(pipes, 'd_int_2nd_e'), applianceClass = appliances[records.number(emitter, 'app_ecs') ?? 0]
  if (!applianceClass || Math.abs(mixingShares.ordinary + mixingShares.economic + mixingShares.timed - 1) > 1e-9 || length === undefined || !diameterMm ||
      !records.off(pipes, 'l_hvc_2nd_e') || !records.off(emitter, 'Nb_douches_bains_relies')) return undefined
  return { homes: served, areaShare, length, diameterM: diameterMm / 1000, applianceClass, mixingShares }
}

/**
 * The taps and pipes of the mean home. When the homes differ, each record keeps its own taps and floor area. The pipes are then as long, at the
 * diameter of the first record, as their loss asks: it follows the volume of water in them (Eqs. 1730 to 1732, AMB-187).
 */
function tapsOf(reading: Reading, id: string, groupId: string) {
  const { records, blockers, homes, flats, shab } = reading
  const emitters = records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS'), parts = emitters.map(item => records.number(item, 'Rat_em_e'))
  const served = homesOfTaps(reading, emitters), whole = wholeFloor(parts), sum = parts.reduce<number>((total, part) => total + (part ?? 0), 0)
  const taps = served && whole ? emitters.map((item, i) => recordOfTaps(reading, item, served[i]!, parts[i]! / sum)) : [], [first] = taps
  if (!first || taps.includes(undefined)) return void blockers.add('HOT_WATER_VALUES')
  const all = taps as Taps[], same = alike(emitters) && all.every(item => Math.abs(item.areaShare / item.homes - 1 / homes) < 1e-4)
  const owner = { servedAreaShare: 1, servedDwellingCount: 1, greywaterRecovery: 'NONE', emitterId: id + '-taps', groupId, secondaryNetworkId: id + '-water-network', usage: flats ? 2 : 1, groupArea: shab }
  return {
    emitter: same ? { kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER', ...owner, mixingShares: first.mixingShares, applianceClass: first.applianceClass }
      : { kind: 'MEAN_HOME_ECS_EMITTER', ...owner, outlets: all.map(({ homes, areaShare, mixingShares, applianceClass }) => ({ homes, areaShare, mixingShares, applianceClass })) },
    pipes: { heatedPipeLength: all.reduce((total, item) => total + item.length * (item.diameterM / first.diameterM) ** 2, 0) / homes, pipeInternalDiameter: first.diameterM, identicalNetworks: 1,
      distributionTemperature: 53, outsidePipe: 'NONE', primaryNetwork: 'NONE', greywaterRecovery: 'NONE', drawSchedule: 'RESIDENTIAL_CONVENTIONAL_POSITIVE_DEMAND' }
  }
}

/** Every record of taps hangs on this generation, and no pipes run between groups on the way. */
function onlyOn({ records }: Reading, generation: XmlNode) {
  const branches = records.list(records.input, 'Distribution_Intergroupe_ECS_Collection', 'Distribution_Intergroupe_ECS')
  return records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS').every(emitter => {
    const link = records.number(records.child(emitter, 'Distribution_Groupe_ECS'), 'Id_Dist_Primaire')
    const branch = branches.find(item => link !== undefined && records.number(item, 'Index') === link)
    return branch && records.off(branch, 'Type_Reseau_Intergroupe_ECS', 'l_vc_prim_bcl_e', 'l_hvc_prim_bcl_e', 'l_vc_prim_trac_e', 'l_hvc_prim_trac_e') &&
      records.number(branch, 'Id_Gen') === records.number(generation, 'Index')
  })
}

/** The component that heats the water, and whether it is a boiler that heats the home too. */
function hotWaterOf(reading: Reading, id: string, groupId: string) {
  const { records, mapped, approximated, blockers, homes } = reading, index = records.number(records.building, 'Index')
  const generations = records.list(records.input, 'Generation_Collection', 'Generation').filter(item => index !== undefined && records.number(item, 'Id_Bat') === index)
  const boiler = boilerOf(records, generations, homes), taps = tapsOf(reading, id, groupId)
  if (!boiler || !onlyOn(reading, boiler.generation)) return { boiler: false, component: tankComponent(reading, tankOf(reading, generations), taps, id, groupId) }
  const values = boilerValues(records, boiler)
  if (!values) blockers.add('BOILER_VALUES')
  if (!values || !taps) return { boiler: true }
  mapped.add('GAS_BOILER')
  approximated.add('BOILER_READING')
  return { boiler: true, component: boilerForSummer(values, taps, id, groupId) }
}

function tankComponent(reading: Reading, tank: ReturnType<typeof tankOf>, taps: ReturnType<typeof tapsOf>, id: string, groupId: string) {
  if (!tank || !taps) return undefined
  reading.mapped.add('HOT_WATER_STORAGE')
  reading.approximated.add('HOT_WATER_REPRESENTED')
  const assemblyId = id + '-tank-assembly', generationId = id + '-water-generation', generatorId = id + '-water-machine', networkId = id + '-water-network'
  return {
    id: 'hot-water', kind: 'THERMODYNAMIC_WATER_HEATER', start: {},
    system: {
      kind: 'SINGLE_HOUSE_EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER', assemblyId, location: 'HEATED_VOLUME', backup: 'NONE',
      condenserCorrection: { kind: 'AMB_063_CONVENTIONAL_UAHX' },
      emitter: { ...taps.emitter, generationId },
      secondary: { kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', ...taps.pipes, groupId, networkId, storageAssemblyId: assemblyId },
      tank: { kind: 'BASE_ONLY_THERMODYNAMIC_WATER_HEATER_TANK', generatorId, generationId, groupId, assemblyId, tankId: id + '-tank', productionType: 0,
        storageService: 'ECS_ONLY', backup: 'NONE', connection: 'INTEGRATED_CONDENSER', maximumTemperature: 363.15, condenser: { relativeHeight: 0 },
        controller: { baseSensorZone: 1, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } }, position: { kind: 'HEATED_VOLUME' }, ...tank },
      // 1 kW at the pivot point keeps up with one household, so that the tank stays at its setpoint.
      generator: { kind: 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER', generatorId, generationId, groupId, service: 'ECS', upstreamSource: 'EXTERIOR_AIR',
        ducting: 'NON_DUCTED', identicalMachines: 1, idleRatio: { status: 'SOURCE_DEFAULT' }, compressorControl: 'ON_OFF', seasonalOperation: 'ALL_YEAR',
        ecs: { kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' }, performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 1000 } } }
    }
  }
}

/** Heating as far as Th-D uses it: an emitter which keeps the house at its setpoint outside the comfort period. */
function heatingOf(id: string, groupId: string) {
  return {
    id: 'heating', kind: 'DIRECT_JOULE_HEATING', distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0', start: {},
    generator: { kind: 'DIRECT_JOULE', generatorId: id + '-heater', generationId: id + '-heating-generation', groupId, service: 'HEATING', nominalPower: 10000 },
    emitter: { kind: 'CONVENTIONAL_SINGLE_JOULE', convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: 'TOTAL_SHUTOFF',
      servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' }
  }
}

/** Air conditioning as far as Th-D knows it: installed and switched off (Annexe III §13.5.3.1). No value of this machine is used. */
function coolingOf(id: string, zoneId: string, groupId: string, areaM2: number) {
  const generatorId = id + '-cooler', generationId = id + '-cooling-generation', nothing = 'NONE'
  return {
    id: 'cooling', kind: 'INDEPENDENT_AIR_TO_AIR_COOLER', start: {},
    generator: { kind: 'AIR_OUTDOOR_RECYCLED_AIR_COOLING', generatorId, generationId, groupId, service: 'COOLING', category: 'NON_REVERSIBLE_COOLING',
      technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR', indoorUnits: 'NON_DUCTED', outdoorUnit: 'NON_DUCTED', identicalMachines: 1, idleRatio: { status: 'SOURCE_DEFAULT' },
      performance: { kind: 'SOURCE_DEFAULT_EER', absorbedPowerPivotW: 1000 }, nominalCoolingPowerW: 2160, compressor: { kind: 'ON_OFF', emitterTypology: 4 }, limits: { selector: nothing } },
    cooling: { emitter: { kind: 'SINGLE_NON_DUCTED_AIR_COOLING', spatialClass: 'B', ceilingBand: 'BELOW_4', temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' },
      servedAreaRatio: 1, servedEnergyRatio: 1, complementaryEmitters: nothing, localFans: nothing, backLoss: nothing, servedAreasM2: [areaM2] },
    programming: { kind: 'NO_CLOCK' }, distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0' },
    coolingLink: { kind: 'INDEPENDENT_COOLING_ONLY', systemId: id + '-cooling', zoneId, groupId,
      dependencies: { heating: nothing, ventilation: nothing, recirculation: nothing, dehumidification: nothing, recoveredHeat: nothing } }
  }
}

/** The building of the envelope import with what Th-D asks for on top of Th-B. The library takes the mean flat itself, and that of houses is taken here. */
function buildingFor(envelope: RseeImport, approximated: Lines): StudyDeclaration['building'] {
  const whole = envelope.declaration.building as unknown as ResidentialBuildingDeclaration
  const building = (isFlats(envelope) ? globalThis.structuredClone(whole) : meanHome(whole)) as unknown as StudyDeclaration['building']
  for (const bay of building.envelope.windows) {
    // The importer reports a second protection, and such a house is blocked.
    bay.hasSecondPM = false
    const closed = bay.protectedAssembledSolarFactors
    if (closed?.c) {
      closed.e = { ...closed.c }
      approximated.add('SHUTTER_SOLAR_FACTORS')
    }
  }
  return building
}

const seed = (kelvin: number) => ({ air: kelvin, resolution: kelvin, mass: kelvin, groupHumidity: 0.006 })

/**
 * Import what the DH of one single-family house, or of houses or flats with the same equipment in one group, depends on. The envelope is the one of `importRsee`,
 * and the same options apply. A house whose DH cannot be calculated from its own declarations comes
 * back with the reasons in `blockers` and without a declaration.
 */
export function importRseeSummer(xml: string, options: RseeImportOptions = {}): RseeSummerImport {
  const envelope = importRsee(xml, options)
  const ledger = new Ledger(), source = readStudy(xml, ledger), node = source.buildings[envelope.report.building.position]!
  const zone = zonesOf(ledger, node)[0]!, group = groupsOf(ledger, zone)[0]!
  const mapped = new Lines(), approximated = new Lines(), blockers = new Lines()
  const { id } = envelope.declaration, thermal = envelope.declaration.building.zones[0]!.groups[0]!, groupId = thermal.id
  const homes = envelope.report.building.dwellings
  const reading: Reading = { records: new Records(source.input, node, zone, group), mapped, approximated, blockers, homes, shab: thermal.area / homes, flats: isFlats(envelope) }
  if (homes > 1) approximated.add('MEAN_HOME', homes)
  envelopeBlockers(envelope, blockers)
  const ventilation = ventilationOf(reading, id, groupId), hotWater = hotWaterOf(reading, id, groupId)
  const inertia = inertiaOf(reading, { inertiaClass: thermal.inertiaClass, ...(thermal.customInertia ? { customInertia: thermal.customInertia } : {}) })
  const building = buildingFor(envelope, approximated)
  const heatedBy = hotWater.boiler ? 'RADIATORS_REPRESENTED' : 'HEATING_REPRESENTED'
  approximated.add(heatedBy)
  const { id: zoneId, isCooled } = envelope.declaration.building.zones[0]!
  if (isCooled) approximated.add('COOLING_REPRESENTED')
  const report = { envelope, mapped: mapped.list(), approximated: approximated.list(), blockers: blockers.list() }
  if (report.blockers.length) return report

  const openable = building.envelope.windows.filter(bay => (bay.aouvMaxFraction ?? 0) > 0), bayIds = openable.map(bay => bay.id)
  const equipment = { ...(hotWater.boiler ? { heating: 'GAS_CONDENSING', domesticHotWater: 'INSTANTANEOUS_GAS_BOILER' } : { heating: 'DIRECT_JOULE', domesticHotWater: 'HEAT_PUMP_STORAGE' }), ventilation: 'HYGRO_SINGLE_FLOW', cooling: isCooled ? 'INDEPENDENT_COOLING_ONLY' : 'NONE', ceilingFans: 'NONE' }
  const origin = 'RSEE thermal input, engine version ' + envelope.report.engineVersion
  const declaration = {
    id, building, bbio: envelope.declaration.bbio, permitDepositDate: permitDate(ledger, source.simulation),
    actualEquipment: { ...equipment, heating: 'OTHER', ...(hotWater.boiler ? {} : { domesticHotWater: 'OTHER' }), ...(isCooled ? { cooling: 'OTHER' } : {}) },
    scenario: { kind: 'REFERENCE_EQUIPMENT', id: id + '-summer', equipment, deviations: [
      { service: 'heating', reason: wording[heatedBy] }, ...(hotWater.boiler ? [] : [{ service: 'domesticHotWater', reason: wording.HOT_WATER_REPRESENTED }]),
      ...(isCooled ? [{ service: 'cooling', reason: wording.COOLING_REPRESENTED }] : [])] },
    assumptions: [
      ...envelope.declaration.assumptions,
      { inputPath: 'installation', basis: 'SOURCE_DECLARATION', source: origin, description: 'Ventilation, air inlets, inertia, tank or boiler, and pipes as declared in the study file.' },
      { inputPath: 'installation.components', basis: 'CALLER_ASSUMPTION', source: 'Annexe III §4.6.3 and §13.5',
        description: (hotWater.boiler ? 'The radiators are represented' : 'Heating and the machine which heats the water are represented') + ', for Th-D only. They are not those of the study file.' }
    ],
    installation: {
      house: { dh: {
        inertia, siteAltitude: building.location.altitude, floorAboveGround: 0, windExposure: 'average',
        bayOpenings: !openable.length ? 'NONE' : { kind: openable.some(bay => bay.pmType !== undefined) ? 'MANUAL_WITH_PM1' : 'MANUAL_UNPROTECTED', groupId, bayIds,
          hygienicWindowAeration: 'NONE', initialTemperatureOnlyRatios: bayIds.map(bayId => ({ bayId, ratio: 0 })) },
        numericalStartupSeeds: [seed(288.15), seed(298.15)]
      } },
      components: [...(hotWater.boiler ? [] : [heatingOf(id, groupId)]), hotWater.component, ventilation, ...(isCooled ? [coolingOf(id, zoneId, groupId, reading.shab)] : [])],
      services: { ...(hotWater.boiler ? { HEATING: 'boiler', DOMESTIC_HOT_WATER: 'boiler' } : { HEATING: 'heating', DOMESTIC_HOT_WATER: 'hot-water' }), VENTILATION: 'ventilation', ...(isCooled ? { COOLING: 'cooling' } : {}) }
    }
  } as unknown as StudyDeclaration
  return { ...report, declaration }
}

/** The date in the file, or the first day of the regulation. Without limits in the study, it changes no result. */
function permitDate(ledger: Ledger, simulation: XmlNode): string {
  const written = ledger.text(simulation, 'Date_depot_PC') ?? ''
  return /^\d{4}-\d\d-\d\d$/.test(written) && !Number.isNaN(Date.parse(written)) ? written : '2022-01-01'
}
