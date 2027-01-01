// The Th-D part of a study file: the ventilation, air inlets, inertia, openings, shutters and hot-water
// storage which its DH depends on, for the same house or row of houses that `importRsee` reads.
//
// What the file does not settle, or this library does not calculate, is a blocker with a code, and a
// blocked house gets no declaration. The study which comes out can calculate DH only: it declares no
// Th-C state, because heating and the machine which heats the water are represented, not imported.
import { importHousing, groupsOf, zonesOf, type RseeImport, type RseeImportOptions } from './rsee.js'
import { Ledger } from './rsee-account.js'
import { NoteLines, Records } from './rsee-records.js'
import { alike, wholeFloor } from './rsee-row.js'
import { balancedUnitsOf, isBalanced, suppliedAtStart } from './rsee-balanced.js'
import { readHomes, type WinterSide } from './rsee-coils.js'
import { leakageClasses, lineOfAll, meanExtract, missingSpaces, overrunOf, peakHoursOf, steady, type Extract } from './rsee-ventilation.js'
import { unlikeForSummer, unlikeHomesIn } from './rsee-unlike-homes.js'
import { boilerForSummer, boilerOfHomes, boilerValues } from './rsee-boiler.js'
import { directSubstationForSummer, waterSubstationOf } from './rsee-direct-substation.js'
import { generationsOf } from './rsee-equipment.js'
import { fansOf, placed } from './rsee-fans.js'
import { reachesFurther } from './rsee-sunspace.js'
import { generationsBehindTaps, pipesOf, tankComponent, tanksOf, type GroupTaps, type Taps } from './rsee-tanks.js'
import { getDailyInertiaParameters } from './method/core/building/thermal-inertia.js'
import type { DhEcsApplianceClass } from './method/core/thermal-model/dh-ecs-demand.js'
import { meanHome } from './method/authoring/mean-home.js'
import type { ResidentialBuildingDeclaration } from './method/authoring/residential-evaluation-types.js'
import type { XmlNode } from './rsee-xml.js'
import type { StudyDeclaration } from './house.js'

export type RseeSummerCode = keyof typeof wording

/** One line of the report. `count` is the number of file records concerned, when that says something. */
export interface RseeSummerNote { readonly code: RseeSummerCode, readonly message: string, readonly count?: number,
  /** The numbers of the unheated spaces that are missing, for `VENTILATION_SPACE_MISSING`. */
  readonly spaces?: readonly number[] }

export interface RseeSummerImport {
  /** The envelope import of the same house, with its own report. */
  readonly envelope: RseeImport
  /** A study for DH alone. Absent when `blockers` holds anything, and for homes on a plant that other uses share. */
  readonly declaration?: StudyDeclaration
  readonly mapped: readonly RseeSummerNote[]
  readonly approximated: readonly RseeSummerNote[]
  /** Why no DH can be calculated for the declarations of this file. */
  readonly blockers: readonly RseeSummerNote[]
}

const wording = {
  // Carried as written.
  VENTILATION: 'Extract ventilation with its airflows, the overrun coefficient of its technical assessment (Annexe III Tableau 58) and its ducts.',
  ELECTRIC_AIR_COIL: 'An electric coil in balanced ventilation that warms the fresh air or protects the heat exchanger from frost, in the heating season (Annexe III §6.3.3.4.6.4, §6.3.3.4.9.1 and §8.11, AMB-435). Its electricity counts as heating.',
  BALANCED_VENTILATION: 'Ventilation that draws air out and blows air in, with its airflows, ducts, fans, heat exchanger and bypass (Annexe III §6.2.3 and §6.3).',
  AIR_INLETS: 'Air inlets with their total module and reverse-flow coefficient (Annexe III Eqs. 141 and 146).',
  INERTIA: 'Daily, sequential and annual inertia (Annexe III §5.21.3.3).',
  HOT_WATER_STORAGE: 'Hot-water storage with its volume, its loss coefficient and the pipes in the heated volume.',
  WATER_HEATERS_OF_HOMES: 'Water heaters of several sorts, each for its own homes. Each sort is calculated with the taps and pipes on it, and the building has their sum (AMB-193).',
  HOT_WATER_LOOP: 'Hot-water loop between what heats the water and the homes: its length, the loss of its pipes and its pump. It loses heat day and night, and the homes get a part of what it loses in the heated volume (Annexe III §9.8.3.2, AMB-195).',
  GAS_BOILER: 'Gas condensing boiler of each home for heating and hot water, with its power, efficiencies, loss at rest and auxiliaries (Annexe III §8.19), and the hot-water pipes in the heated volume. The home has no tank.',
  CEILING_FANS_READ: 'Ceiling fans, with their control, number, airflow, power and the part of the floor area that they serve (Annexe III §8.32, AMB-229).',
  SUBSTATION_WITHOUT_TANK: 'Substation of a heat network that heats the water of all homes at the moment of use, with the hot-water pipes in the heated volume. The substation warms no room (Annexe III Eq. 1480).',
  // Carried with a stated simplification.
  HOT_WATER_NETWORK_MISSING: 'The taps name a hot-water network between the homes and what heats the water, and the file does not hold it. The substation is all that can heat the water, so the taps are led to it directly, without pipes on the way (Annexe III §9.7.3). If there are such pipes, they lose heat that is not counted, and Cep is too low (AMB-337).',
  MEAN_HOME: 'Several homes described together. They are calculated as their mean home: DH and the consumption per m² are those of all of them (AMB-177 for houses, AMB-180 for flats).',
  TANKS_AND_HOMES: 'The number of equal tanks is not that of the homes on them. Each tank gets an equal part of their hot water (Annexe III Eq. 1952, AMB-193).',
  TANKS_OUTSIDE: 'The shared tanks stand outside the heated volume. They and what heats them warm no room, so DH does not depend on them (Annexe III §9.14.3.2.6).',
  WATER_PIPES_OUTSIDE: 'Hot-water pipes to the taps run partly outside the heated volume. What they lose there warms no room (Annexe III Eqs. 1732 and 1733), so DH leaves that part out. Cep counts it for heat pumps that heat the rooms and the water. For other equipment it is not calculated (AMB-266).',
  TANKS_OF_GROUPS: 'Hot-water tanks serve several groups or both zones. Each has a part of them by floor area, with its own hot water (Annexe III Eqs. 988 and 2362, AMB-231).',
  LOOP_WITHOUT_LOSS: 'The file gives the pipes of the hot-water loop a loss of zero. It is taken as written, although every pipe loses heat (AMB-252).',
  LOOP_OF_BUILDINGS: 'The hot-water loop serves several buildings, zones or groups. This one has its part by floor area (Annexe III Eq. 1737).',
  HEATING_REPRESENTED: 'Heating is represented by one electric emitter for the whole house. Heating is never authorised in the adaptive comfort period (Annexe III §4.6.3), and DH is only counted there (§13.5).',
  HOT_WATER_REPRESENTED: 'The machine which heats the water is represented by an outdoor-air one which holds the stored water at 55 °C day and night. DH depends on the heat the tanks and the pipes lose indoors, which come from the file.',
  ELECTRIC_TANK_REPRESENTED: 'The element of a tank that electricity alone heats is represented by an outdoor-air machine which is at least as strong. The thermostat and its hours come from the file (AMB-236).',
  ELECTRIC_TANK_DEFAULT: 'The file says that the loss of the tank is the default, and that it is an electric tank which stands or lies. It is the one of that row of Tableau 282 (Annexe III p. 1091), also when a heat pump warms the tank. If the file writes another loss beside it, that number is not used. The published format does not explain its numbers: 1 for a tank that lies and 2 for one that stands is our reading (AMB-236 and AMB-311).',
  SUBSTATION_RADIATORS_REPRESENTED: 'What heats the rooms is represented by radiators on the heat network with water at 40 °C, without pipes and pump. Heating is never authorised in the adaptive comfort period (Annexe III §4.6.3), and DH is only counted there (§13.5).',
  RADIATORS_REPRESENTED: 'The radiators of the boiler are represented by ones with water at 40 °C, without pipes and pump. Heating is never authorised in the adaptive comfort period (Annexe III §4.6.3), and DH is only counted there (§13.5).',
  BOILERS_OF_BOTH_ZONES: 'One record holds the gas boilers of all homes of both zones, one in each. The method lets equal boilers of one generation each do an equal part of its work (Annexe III Eq. 1081), so the homes of both zones have the same part, and what the boilers lose warms the rooms by floor area (AMB-370).',
  UNLIKE_HOMES: 'Homes of one group with different equipment: gas boilers of several sorts, or boilers in some homes and electric heaters with electric tanks in others. The group has one temperature. Each emitter gives its part of the heat by the floor area that it serves (Annexe III Eqs. 797 and 810), and each generation works for its own emitters and taps (AMB-372).',
  BOILER_READING: 'The file writes the efficiencies of the boiler on the lower heating value. They are divided by 1.11 (Annexe III Tableau 116). It has no code for a condensing boiler that agrees with the text: an efficiency above 100 % at part load shows one (AMB-188).',
  COOLING_REPRESENTED: 'The air conditioning is switched off for DH, as the method asks (Annexe III §13.5.3.1). It is represented by a machine that never runs.',
  HOMES_ON_TAPS: 'The numbers of homes on the taps do not add up to those of the building. Each record of taps keeps its own number, as in Annexe III §9.6.3.2.2.2: a home can have several (AMB-187).',
  BALANCED_CODES: 'The file does not document its codes for balanced ventilation. An outlet with code 1 blows air in, and the efficiency of the exchanger is declared, justified or certified for 0, 1 and 2, as Annexe III p. 346 prints it. Ducts outside the heated volume are in the unheated space that the file names for the unit, or else in the open air. No real study with such a unit in each home has been set beside our results yet (AMB-432).',
  BALANCED_UNITS_OF_HOMES: 'Balanced ventilation units with different airflows, ducts or fans, all with the same heat exchanger. Every home has their mean, which is very close to the sum of all but not the same (AMB-432).',
  BALANCED_BESIDE_EXTRACTION: 'Flats with extraction, and balanced ventilation for other rooms of the same group, such as a common room. The method has one air temperature for the whole group, so the airflows of both add up (AMB-434).',
  AIR_UNIT_IN_WINTER: 'The balanced ventilation has a coil on hot water, a coil with missing values, or a humidifier. This is not counted for DH, because it stops with the heating (AMB-433).',
  FROST_LIMIT_ZERO: 'The heat exchanger of the balanced ventilation is kept from frost with a lowest temperature of 0 °C for the stale air. The file may mean by 0 that no value was given. Annexe III has 5 °C as the default for homes (Tableau 62, p. 379), and the coil then uses more (AMB-436).',
  OUTLETS_OF_HOME: 'One home with several outlets or ventilation units. Their airflows, duct leaks and fan powers are added up. These are the same in every hour, so one outlet with the sum gives the same air (Annexe III Eqs. 403, 412 and 641, AMB-607).',
  VENTILATION_OF_MEAN_HOME: 'Several ventilation units, or outlets which differ. Every home is given their mean airflow, duct leaks and fan power. These are the same in every hour, so the results are those of the building (AMB-189).',
  BOILER_LEFT_OUT: 'A gas boiler behind the heat pumps stands among the heated rooms. DH by itself has the losses of the tanks, whose water stays at 55 °C, and leaves out those of the boiler. A study with Cep has both, as the plant works (AMB-307).',
  ANNUAL_INERTIA_CODE: 'The file has a code for the annual inertia that Annexe III §5.21.3.3 (p. 313) does not know. It enters the same capacity as for the sequential inertia, so the default, which takes that one, and the entered value give the same (AMB-209).',
  ANNUAL_INERTIA_CLASS: 'The file has code 3 or 4 for the annual inertia. Annexe III §5.21.3.3 (p. 313) knows only 0 and 1, so these codes have no meaning there. Beside the code the file writes the capacity and the exchange area of a class of the Th-Bat rules: 2000 kJ/(K·m²) for light or 6000 for medium, with 1 m²/m². These values are read as entered ones, as for code 0 (AMB-284).',
  SEQUENTIAL_AREA: 'The file gives a class of sequential inertia with another exchange area than the Th-Bat rules have for that class (Tableaux 89 and 110). In those rules the class decides the area, so that one is used and not the number in the file (AMB-099).',
  LEAKAGE_CLASS: 'The leakage class of the ducts is read in the order of Annexe III Tableau 59: 0 to 3 for A, B, C and the default. The file does not document its codes.',
  OVERRUN_LINE: 'Outlets without an evaluation of their own. When others have one, each outlet keeps its own coefficient, weighed by its airflow. The code of the overrun coefficient is read in the order of Annexe III Tableau 58: 0 for the default, 1.30, and 1 for certified self-regulating outlets, 1.15 (AMB-198). The file does not document its codes.',
  PEAK_DURATION_CODE: 'The time spent at the high airflow follows the control of the outlets, read in the order of Annexe III Tableau 57 (p. 336): 0 by hand, 14 h a week, and 1 with a timer, 7 h. The file does not document these codes. Hours beside them, 28 a week, are those of hybrid ventilation and are not used (AMB-198).',
  PEAK_DURATION: 'The time spent at the high airflow is not in the file. It is 14 h a week, the default of Annexe III Tableau 57.',
  CEILING_FAN_CODES: 'The control of the ceiling fans and the status of their airflow and power are codes that the file does not document. They are read from 0 up in the order of Annexe III §8.32: 0 is worked by hand, 1 has a thermostat and 2 is fully automatic, and 0 to 2 are certified, justified and declared values. The rooms with fans are taken as high as the group on average (AMB-229).',
  CEILING_FAN_SHARE: 'Ceiling fans whose part of the floor area in use is 0 or missing in the file (Rat_Us). It is read as not filled in: the value of Annexe III Tableau 257 for this use of the building counts (AMB-443).',
  CEILING_FAN_CONTROLS: 'Ceiling fans with a thermostat or a fully automatic control. Their three differences are read in the order of Annexe III §8.32.3.2.4: how far below the start they stop, how far above it they run at full speed, and how far the start lies above the comfort limit or the temperature that is set. The study files that this import was checked with have no such fans (AMB-401).',
  SHUTTER_SOLAR_FACTORS: 'The file has one set of solar factors for a bay with its shutter closed. It is used for winter and for summer conditions.',
  // No DH.
  TWO_ZONES: 'The building is described as two zones. Its Bbio is calculated, but DH belongs to each zone, so one study cannot hold it. importRseeZones reads each zone with its equipment (AMB-206).',
  SEVERAL_GROUPS: 'The homes are described as several groups of one zone, each with its own temperatures. Their Bbio is calculated. DH belongs to each group, so one study cannot hold it. importRseeGroups reads each group with its equipment (AMB-230).',
  ZONES_SHARE_GENERATION: 'A boiler alone, or another machine without a tank, stands among the heated rooms and serves both zones of the building, and it is not a gas boiler in each home. What it loses there depends on the use of both, so neither zone can be calculated by itself (AMB-206).',
  SHARED_GENERATION_ELSEWHERE: 'A tank, a boiler or another machine among the heated rooms serves this zone and another one. What it loses there depends on the use of both, so this zone cannot be calculated by itself.',
  HOMES_OF_GROUPS: 'The file does not say how many homes are in each group: the homes on the hot-water taps of the groups are missing or do not add up to those of the building. The groups share their air, so none of them has a DH.',
  AUTOMATIC_SETTINGS: 'Automatic shutters or roller blinds without the settings of their control. Annexe III Tableau 33 gives no conventional value. Pass automaticProtection to calculate them.',
  PROTECTION: 'Bays with a protection which is not carried: a Venetian blind without usable tables of its slats or with a control that cannot be read, a screen against glare without a shutter or blind before it, or a type which is not recognised.',
  AUTOMATIC_OPENING: 'Bays which open automatically.',
  CEILING_FANS: 'Ceiling fans that this calculation does not take: for day and night together, in rooms of 3 m high or more or in more than the part of the floor area in use, beside air conditioning, or with settings or other values missing (Annexe III §8.32).',
  SUNLIT_SPACE_SHARED: 'A sunlit unheated space, such as a veranda, touches groups of several houses, which are not calculated together. Its temperature depends on all of them, which is calculated for Bbio alone (AMB-246, AMB-371).',
  UNRECOGNISED_CONTENT: 'The thermal input holds content which the importer does not recognise.',
  VENTILATION_SYSTEM: 'Ventilation which is neither mechanical extraction nor balanced ventilation: both beside each other in one home or in houses, natural or hybrid ventilation, window aeration, night overventilation or a ground heat exchanger.',
  BALANCED_PART: 'Balanced ventilation with a part that is not calculated for homes: extra ventilation against heat, cooling of the fresh air, a ground heat exchanger, a heat exchanger described in detail, a coil at an outlet, air inlets beside it, or one unit for several groups.',
  BALANCED_VALUES: 'Airflows, ducts, fans or a heat exchanger of balanced ventilation which are missing or contradict each other, or units whose heat exchangers, duct airtightness, insulation or surroundings differ.',
  VENTILATION_SPACE_MISSING: 'Balanced ventilation whose unit names an unheated space that the building does not have. How cold it is around the ducts outside the heated volume depends on that space, and nothing is assumed for it. Describe the space in the software that wrote the file, or correct its number (`Id_Et`).',
  VENTILATION_UNITS: 'Several ventilation units in one home, of which at least one follows humidity. The evaluation of a humidity-controlled system does not say how to add another (AMB-155).',
  VENTILATION_VALUES: 'Ventilation airflows, fan powers or ducts which are missing or contradict each other.',
  OVERRUN_CODE: 'The overrun coefficient of the ventilation is missing or contradicts its code, or default and certified self-regulating outlets of Annexe III Tableau 58 stand together without any that has an evaluation.',
  AIR_INLET_TYPE: 'Air inlets that are neither fixed nor self-regulating, whose values are missing or give a flow that falls with the pressure, or several that differ in more than their modules.',
  INERTIA_VALUES: 'Sequential or annual inertia which is missing, stores heat through an exchange area of zero, or has a code that Annexe III §5.21.3.3 does not know beside another capacity than the sequential one. The codes 3 and 4 are read only beside the values of the annual classes light and medium of the Th-Bat rules (AMB-284).',
  HOT_WATER_SYSTEM: 'Hot water which does not come from heat-pump tanks in the heated volume, alone or with an electric element, or from electric tanks there, each with its own taps, or from tanks behind a hot-water loop, or from one gas condensing boiler there which also heats the home and has no tank, or from the substation of a heat network without a tank, with or without a loop.',
  HOT_WATER_LOOP_VALUES: 'A hot-water loop with an electric heater in it, without a length of its pipes or any value for their loss, or beside another network for the same homes.',
  BOILER_VALUES: 'Powers, efficiencies, losses or auxiliaries of the gas boiler, or values of the substation of a heat network without a tank, which are missing or in a form which is not carried.',
  HOT_WATER_VALUES: 'Hot-water taps, pipes or a tank which are missing or contradict each other. Or pipes to the taps that run outside the heated volume from a boiler in the home. Or an electric tank with a default loss for which we cannot read whether it stands or lies: the default depends on that, and the published format does not explain the code (AMB-236).'
} as const

export class Lines extends NoteLines<RseeSummerCode> { constructor() { super(wording) } }

export interface Reading { readonly records: Records, readonly mapped: Lines, readonly approximated: Lines, readonly blockers: Lines
  /** Homes described together, and the mean floor area of one. */
  readonly homes: number, readonly shab: number, readonly flats: boolean
  /** The part of the group in what a generation loses among the heated rooms, when other groups have the rest. */
  readonly partOf?: ((generation: XmlNode) => number) | undefined
  /** What the tanks of a generation lose for this group, divided by what its own tanks lose (AMB-367). 1 when no other group is served. */
  readonly lossShareOf?: ((generation: XmlNode) => number | undefined) | undefined
  /** What the zone has together with the other one of its building. */
  readonly sharing?: Sharing }

/** @internal */
export const isFlats = ({ report }: RseeImport) => report.building.usage === 2

/** @internal Why only the Bbio of this building can be calculated: it has two zones, or a zone with several groups. Undefined for one group. */
export function dividedInto({ declaration }: RseeImport): readonly RseeSummerNote[] | undefined {
  const { zones } = declaration.building, blockers = new Lines()
  if (zones.length > 1) blockers.add('TWO_ZONES')
  const groups = zones.reduce((sum, zone) => sum + zone.groups.length, 0)
  if (groups > zones.length) blockers.add('SEVERAL_GROUPS', groups)
  const list = blockers.list()
  return list.length ? list : undefined
}

/** What the envelope import already says and what stands in the way of a DH. */
function envelopeBlockers({ declaration, report }: RseeImport, blockers: Lines, together: readonly string[]) {
  const lines = new Map([...report.approximated, ...report.dropped].map(line => [line.code, line.count]))
  if (lines.has('AUTOMATIC_PROTECTION')) blockers.add('AUTOMATIC_SETTINGS', lines.get('AUTOMATIC_PROTECTION'))
  for (const code of ['VENETIAN_SETTINGS', 'VENETIAN_BLIND', 'VENETIAN_SLATS', 'SECOND_PROTECTION', 'UNKNOWN_PROTECTION']) {
    if (lines.has(code)) blockers.add('PROTECTION')
  }
  if (lines.has('AUTOMATIC_OPENING')) blockers.add('AUTOMATIC_OPENING', lines.get('AUTOMATIC_OPENING'))
  if (reachesFurther(declaration.building, together)) blockers.add('SUNLIT_SPACE_SHARED')
  if (report.unrecognised.length) blockers.add('UNRECOGNISED_CONTENT', report.unrecognised.length)
}

const mouthsIn = ({ records }: Reading) => records.list(records.group, 'Bouche_Conduit_Collection', 'Bouche_Conduit')
const unitsIn = ({ records }: Reading) => records.list(records.zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique')
/** Fresh air that comes in other ways than through mechanical ventilation and its inlets. */
const otherAir = ({ records: { zone, group }, records }: Reading) =>
  records.any(group, 'Aeration_Collection', 'Ventilation_Naturelle_Hybride_Collection', 'Emission_Rafraichissement_Direct_Collection') ||
  records.any(zone, 'Puits_Climatique_Collection', 'Puits_Hydraulique_Collection')

/** Some or all of the ventilation units of a group, with their outlets. */
interface Circuits { readonly mouths: readonly XmlNode[], readonly systems: readonly XmlNode[] }

/** The outlets and extract units of the group, or undefined after naming what is in the way. */
function circuitsOf(reading: Reading, { mouths, systems }: Circuits) {
  const { records, blockers, homes } = reading
  if (otherAir(reading) || !mouths.length || !systems.length ||
      !systems.every(system => records.off(system, 'Type_Ventilation_Mecanique', 'Is_Rafnoc', 'Id_Puits_Climatique', 'Id_Puits_Hydraulique')) ||
      !mouths.every(mouth => records.off(mouth, 'Type_Bouche_Conduit', 'Qv_souf_pointe', 'Qv_souf_base', 'Qv_souf_CH', 'A_cond_souf', 'Qspec_rep_rafnoc', 'Qspec_souf_rafnoc'))) {
    blockers.add('VENTILATION_SYSTEM')
    return undefined
  }
  // The evaluation of a humidity-controlled system holds for a whole home, so one home has one (AMB-155). It can have several outlets, and units without an evaluation add up (AMB-607).
  if (homes === 1 && systems.length > 1 && mouths.some(mouth => overrunOf(records, mouth)?.line === 'EVALUATION')) {
    blockers.add('VENTILATION_UNITS', Math.max(mouths.length, systems.length))
    return undefined
  }
  return { mouths, systems }
}

/** One unit with one outlet for each home, or one for all of them. The fan is that of the whole building. */
function extractOfOne(reading: Reading, mouth: XmlNode, system: XmlNode, part: number): Extract | undefined {
  const { records, homes } = reading, share = (value: number | undefined, factor: number) => value === undefined ? undefined : value * factor
  const base = share(records.amount(mouth, 'Qv_rep_base'), part), peak = share(records.amount(mouth, 'Qv_rep_pointe'), part), overrun = overrunOf(records, mouth)?.factor
  const extractBaseW = share(records.amount(system, 'Pvent_base_rep'), 1 / homes), extractPeakW = share(records.amount(system, 'Pvent_pointe_rep'), 1 / homes)
  const leakageClass = leakageClasses[records.number(mouth, 'Classe_Etancheite') ?? -1], ducts = ductsOf(reading, mouth, part), { hours, from } = peakHoursOf(records, mouth)
  if (!base || !peak || base > peak || !leakageClass || !ducts || extractBaseW === undefined || extractPeakW === undefined) return undefined
  return { base, peak, overrun: overrun ?? 0, leakageClass, ducts, fans: { extractBaseW, extractPeakW }, peakHoursPerWeek: hours, hoursFrom: from }
}

/** The extraction of the mean home, or undefined after naming what is in the way. */
function extractOf(reading: Reading, own: Circuits) {
  const { records, blockers, homes, flats, shab } = reading, circuits = circuitsOf(reading, own)
  if (!circuits) return undefined
  const { mouths, systems } = circuits, [mouth] = mouths, [system] = systems
  const simple = systems.length === 1 && (mouths.length === 1 || (mouths.length === homes && alike(mouths)))
  const overruns = mouths.map(item => overrunOf(records, item)), line = lineOfAll(overruns)
  const printed = overruns.filter(item => item && item.line !== 'EVALUATION').length
  if (!line) {
    blockers.add('OVERRUN_CODE')
    if (!simple) return undefined
  }
  const extract = simple ? extractOfOne(reading, mouth!, system!, mouths.length / homes) : meanExtract(records, mouths, systems, { homes, flats, area: shab * homes })
  if (!extract) return void blockers.add('VENTILATION_VALUES')
  if (!simple) reading.approximated.add(homes === 1 ? 'OUTLETS_OF_HOME' : 'VENTILATION_OF_MEAN_HOME', Math.max(mouths.length, systems.length))
  const varies = systems.some(item => records.amount(item, 'Pvent_base_rep') !== records.amount(item, 'Pvent_pointe_rep')) || mouths.some(item => records.amount(item, 'Qv_rep_base') !== records.amount(item, 'Qv_rep_pointe'))
  if (varies) reading.approximated.add(extract.hoursFrom === 'DEFAULT' ? 'PEAK_DURATION' : 'PEAK_DURATION_CODE')
  if (printed) reading.approximated.add('OVERRUN_LINE', printed)
  if (line === undefined || line === 'EVALUATION') return { ...extract, line: 'EVALUATION' as const }
  return { ...steady(extract), line }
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

/** What the equipment list calls a ventilation: with an evaluation it follows humidity. */
export const labelOf = (ventilation: { readonly kind?: string } | undefined) => 
  ventilation?.kind === 'FIXED_SINGLE_FLOW_VENTILATION' ? 'FIXED_SINGLE_FLOW' : ventilation?.kind === 'FIXED_DOUBLE_FLOW_VENTILATION' ? 'FIXED_DOUBLE_FLOW' : 'HYGRO_SINGLE_FLOW'

const usageOf = ({ flats }: Reading) => flats ? 'COLLECTIVE_HOUSING' : 'INDIVIDUAL_HOUSE'

/** Annexe III Table 21: a fixed inlet has a module M. A self-regulating one has M up to ΔP1 and M′ above ΔP2 (AMB-200). */
export function inletLawOf(records: Records, inlet: XmlNode) {
  const type = records.number(inlet, 'Type_entree_air'), reverseFlowFactor = records.amount(inlet, 'R_f'), module = records.amount(inlet, type === 1 ? 'Module_1' : 'Module')
  if (reverseFlowFactor === undefined || reverseFlowFactor > 1 || module === undefined) return undefined
  if (type === 0) return { kind: 'fixed-exterior' as const, module, reverseFlowFactor }
  const highPressureModule = records.amount(inlet, 'Module_2'), lowerThresholdPa = records.amount(inlet, 'Delta_P1_AR'), upperThresholdPa = records.amount(inlet, 'Delta_P2_AR')
  // The curve may not go down (p. 148).
  if (type !== 1 || !highPressureModule || lowerThresholdPa === undefined || upperThresholdPa === undefined || upperThresholdPa <= lowerThresholdPa ||
      highPressureModule < module * Math.sqrt(lowerThresholdPa / upperThresholdPa)) return undefined
  return { kind: 'pressure-regulating-exterior' as const, module, reverseFlowFactor, highPressureModule, lowerThresholdPa, upperThresholdPa }
}

/** The inlets of a home as one. Their flows add up when only the modules differ (Eqs. 141 to 146). */
function inletsOf(reading: Reading, groupId: string) {
  const { records, mapped, blockers, homes } = reading
  const inlets = records.list(records.group, 'Entree_Air_Collection', 'Entree_Air')
  if (!inlets.length) return 'NONE'
  const laws = inlets.map(item => inletLawOf(records, item)), [first] = laws
  const shape = (law: typeof first) => JSON.stringify({ ...law, module: 0, highPressureModule: 0 })
  if (!first || laws.some(law => !law || shape(law) !== shape(first))) {
    blockers.add('AIR_INLET_TYPE')
    return 'NONE'
  }
  mapped.add('AIR_INLETS', inlets.length)
  const total = (moduleOf: (law: NonNullable<typeof first>) => number) => laws.reduce((sum, law) => sum + moduleOf(law!), 0) / homes
  return { ...first, usage: usageOf(reading), groupId, module: total(law => law.module),
    ...(first.kind === 'fixed-exterior' ? {} : { highPressureModule: total(law => law.highPressureModule ?? 0) }) }
}

const file = 'RSEE thermal input'

/** The coils that are calculated (AMB-435), and the winter side that is left out (AMB-433). */
function noteWinter({ records, mapped, approximated }: Reading, winter: WinterSide | undefined, units: readonly XmlNode[]) {
  if (!winter) return approximated.add('AIR_UNIT_IN_WINTER')
  if (winter.preheating !== 'NONE' || winter.frostProtection !== 'NONE') mapped.add('ELECTRIC_AIR_COIL', units.length)
  if (winter.frostProtection !== 'NONE' && units.some(unit => records.number(unit, 'T_sec_h_rep_LIM') === 0)) approximated.add('FROST_LIMIT_ZERO')
}

/** The balanced ventilation of all homes as that of their mean home (AMB-432), or undefined after naming what is in the way. */
function balancedOf(reading: Reading, id: string, groupId: string, airInlets: ReturnType<typeof inletsOf>, { mouths, systems: units }: Circuits, beside?: object) {
  const { records, mapped, approximated, blockers, homes, flats, shab } = reading, usage = usageOf(reading), systemId = id + '-balanced'
  const found = airInlets === 'NONE' || beside ? balancedUnitsOf(records, units, mouths, { homes, flats, area: shab * homes }) : 'PART'
  const missing = found === 'VALUES' ? missingSpaces(records, units) : []
  if (missing.length) return void blockers.add('VENTILATION_SPACE_MISSING', undefined, missing)
  if (typeof found === 'string') return void blockers.add(found === 'PART' ? 'BALANCED_PART' : 'BALANCED_VALUES')
  mapped.add('BALANCED_VENTILATION', units.length)
  approximated.add('BALANCED_CODES')
  approximated.add('LEAKAGE_CLASS')
  if (found.differ) approximated.add('BALANCED_UNITS_OF_HOMES', units.length)
  if (found.varies) approximated.add(found.hoursFrom === 'DEFAULT' ? 'PEAK_DURATION' : 'PEAK_DURATION_CODE')
  if (found.printed) approximated.add('OVERRUN_LINE', found.printed)
  noteWinter(reading, found.winter, units)
  const owner = { groupId, systemId, usage }
  return { id: 'ventilation', kind: 'FIXED_DOUBLE_FLOW_VENTILATION', airInlets,
    system: { ...found.system, ...owner, supply: { ...owner, mouthId: systemId + '-supply', ...found.system.supply }, extract: { ...owner, mouthId: systemId + '-extract', ...found.system.extract }, ...(beside ? { besideExtraction: beside } : {}) } }
}

function ventilationOf(reading: Reading, id: string, groupId: string) {
  const { records, approximated, homes, flats } = reading, airInlets = inletsOf(reading, groupId), systems = unitsIn(reading), mouths = mouthsIn(reading), balanced = systems.filter(unit => isBalanced(records, unit))
  if (!balanced.length || otherAir(reading) || (balanced.length < systems.length && !(flats && homes > 1))) return extractionOf(reading, id, groupId, airInlets, { mouths, systems })
  if (balanced.length === systems.length) return balancedOf(reading, id, groupId, airInlets, { mouths, systems })
  // AMB-434: flats with extraction, and balanced ventilation for other rooms of the group.
  const links = new Set(balanced.map(unit => records.number(unit, 'Index'))), ofUnit = (mouth: XmlNode) => links.has(records.number(mouth, 'Id_Systeme_Mecanique'))
  const extraction = extractionOf(reading, id, groupId, airInlets, { mouths: mouths.filter(mouth => !ofUnit(mouth)), systems: systems.filter(unit => !balanced.includes(unit)) })
  if (!extraction) return undefined
  approximated.add('BALANCED_BESIDE_EXTRACTION', balanced.length)
  return balancedOf(reading, id, groupId, airInlets, { mouths: mouths.filter(ofUnit), systems: balanced }, extraction.system)
}

/** Extraction alone, or the extraction beside a balanced unit. */
function extractionOf(reading: Reading, id: string, groupId: string, airInlets: ReturnType<typeof inletsOf>, own: Circuits) {
  const { mapped, approximated } = reading, extract = extractOf(reading, own)
  if (!extract) return undefined
  const { base, peak, overrun, fans, leakageClass, ducts, peakHoursPerWeek, hoursFrom, line } = extract
  mapped.add('VENTILATION')
  approximated.add('LEAKAGE_CLASS')
  const systemId = id + '-extract', assessmentId = id + '-assessment'
  const extras = { mechanicalSupply: 'NONE', heatRecovery: 'NONE', exhaustAirRecovery: 'NONE', climaticWell: 'NONE', hydraulicWell: 'NONE',
    mechanicalOverventilation: 'NONE', recirculation: 'NONE' }
  if (line !== 'EVALUATION') {
    return { id: 'ventilation', kind: 'FIXED_SINGLE_FLOW_VENTILATION', airInlets,
      system: { kind: 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', systemId, groupId, usage: usageOf(reading), fans: { ...fans, peakHoursPerWeek }, extras,
        extract: { groupId, systemId, mouthId: systemId + '-mouth', usage: usageOf(reading), systemKind: 'SINGLE_FLOW', direction: 'EXTRACT', baseFlow: base, peakFlow: peak, overrun: line, leakageClass, ducts } } }
  }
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
          installedCompositionReference: file, inletCharacteristicReference: file, durationReference: hoursFrom === 'CONTROL_CODE' ? 'Annexe III Tableau 57, by the control of the outlet' : 'Annexe III Tableau 57, default'
        }
      },
      fans: { ...fans, peakHoursPerWeek },
      extras
    },
    airInlets,
    assessedVentilationYear: { assessmentId, applicability: 'FULL_EVALUATED_YEAR', applicabilityReference: file, fanPowerReference: file,
      inletCharacteristicReference: file, inletTopology: airInlets === 'NONE' ? 'NONE' : airInlets.kind }
  }
}

/** Cms_surf of Annexe III Tableau 54 in kJ/(K·m²), for the classes with a value of their own. The class light has 260 in the Th-Bat rules (AMB-099). */
const sequentialCapacity: Record<number, readonly number[]> = { 3: [250, 260], 4: [500], 5: [850] }
/** Ams_surf of the Th-Bat rules, Tableaux 89 and 110, in m²/m². The classes without a line take that of the daily inertia. */
const sequentialAreas: Record<number, number> = { 3: 2, 4: 2.5, 5: 3 }
type DeclaredInertia = { readonly inertiaClass: number, readonly customInertia?: { readonly Amq_surf: number, readonly Cmq_surf: number } }
type Daily = ReturnType<typeof getDailyInertiaParameters>
const dailyOf = ({ inertiaClass, customInertia: own }: DeclaredInertia): Daily =>
  getDailyInertiaParameters(inertiaClass, own && { amqSurf: own.Amq_surf, cmqSurf: own.Cmq_surf })
/** AMB-209: whether both ways to read an unknown code of the annual inertia give one capacity, that of the sequential inertia (Eq. 316) and the entered one. */
function sameCapacity(sequential: number | undefined, cms: number | undefined, cma: number | undefined, daily: Daily) {
  if (!cma || cms !== cma) return false
  // The classes 1 and 2 have the capacity of the daily inertia (Tableau 54).
  if (sequential === 1 || sequential === 2) return cma === daily.cmqSurf
  return sequential === 0 || (sequentialCapacity[sequential ?? -1] ?? []).includes(cma)
}
/** AMB-284: capacity in kJ/(K·m²) of the annual classes light and medium of the Th-Bat rules, by the code that files write beside it. Both exchange heat through 1 m²/m². */
const annualClasses: Record<number, number> = { 3: 2000, 4: 6000 }
const isAnnualClass = (annual: number | undefined, cma: number | undefined, area: number | undefined) => cma !== undefined && annualClasses[annual ?? -1] === cma && area === 1
/** The two codes of p. 313. An entered capacity must be there. Without it the annual node stores nothing, and its exchange area has no effect (Eqs. 316 and 332). */
const isReadable = (code: number | undefined, cma: number | undefined, area: number) => code === 1 || (code === 0 && !!cma && area !== 0)
/** AMB-099: the exchange area of the class, when the file has another one. Without capacity beyond the daily one the area has no effect. */
function areaOfClass(sequential: number, area: number, daily: Daily) {
  const usual = sequentialAreas[sequential]
  return usual === undefined || area === usual || Math.max(...sequentialCapacity[sequential]!) <= daily.cmqSurf ? undefined : usual
}

/** AMB-336: an area of zero has no effect in the classes 1 and 2, which have the capacity of the daily inertia (Tableau 54 and Eq. 331). */
const sequentialAreaFits = (sequential: number, area: number | undefined): area is number => area !== undefined && (area > 0 || sequential === 1 || sequential === 2)

/** @internal Annexe III §5.21.3.3: the file uses the selectors of Tableaux 53 and 54 and of the annual inertia. */
export function inertiaOf({ records, mapped, approximated, blockers, shab }: Omit<Reading, 'homes' | 'flats'>, declared: DeclaredInertia) {
  const node = records.child(records.group, 'Inertie'), daily = dailyOf(declared)
  const sequential = records.number(node, 'Type_Inertie_Sequentielle'), annual = records.number(node, 'Type_Inertie_Annuelle')
  const sequentialArea = records.amount(node, 'Ams_surf'), annualArea = records.amount(node, 'Ama_surf')
  const cms = records.amount(node, 'Cms_surf'), cma = records.amount(node, 'Cma_surf'), ofTable = isAnnualClass(annual, cma, annualArea)
  const written = annual === 2 && sameCapacity(sequential, cms, cma, daily) ? 1 : ofTable ? 0 : annual
  if (sequential === undefined || ![0, 1, 2, 3, 4, 5].includes(sequential) || !sequentialAreaFits(sequential, sequentialArea) || (sequential === 0 && !cms) ||
      annualArea === undefined || !isReadable(written, cma, annualArea)) {
    blockers.add('INERTIA_VALUES')
    return undefined
  }
  if (annual === 2) approximated.add('ANNUAL_INERTIA_CODE')
  if (ofTable) approximated.add('ANNUAL_INERTIA_CLASS')
  const ofClass = areaOfClass(sequential, sequentialArea, daily)
  if (ofClass) approximated.add('SEQUENTIAL_AREA')
  mapped.add('INERTIA')
  return { daily: declared, sequential: sequential === 0 ? { type: 0, capacityPerArea: cms } : { type: sequential },
    annual: written === 0 ? { type: 0, capacityPerArea: cma } : { type: 1 },
    sequentialExchangeAreaRatio: ofClass ?? sequentialArea, annualExchangeAreaRatio: annualArea, area: shab }
}

/** `app_ecs` counts the four rows of Tableau 275 (p. 1047), not the three codes of p. 1044 (AMB-313). */
export const appliances: Partial<Record<number, DhEcsApplianceClass>> = { 1: 'SHOWERS_ONLY', 2: 'SMALL_BATH', 3: 'STANDARD_OR_OTHER', 4: 'LARGE_BATH' }

/** @internal How many homes one record of taps serves: what the file says, or one when each home has its record. */
export function homesOnTaps(records: Records, flats: boolean, emitters: readonly XmlNode[]): readonly number[] | undefined {
  const served = emitters.map(emitter => (flats ? records.number(emitter, 'nb_lgt_gr_em_e') : records.number(emitter, 'nb_maison_gr_e')) ?? (flats ? undefined : 1))
  return served.every(count => count !== undefined && Number.isInteger(count) && count > 0) ? served as number[] : undefined
}

/**
 * The length of all the pipes of one record. An entered length is multiplied by the number of networks of the record (p. 1071), which need not be that of its homes. The default is 6 m for 80 m²
 * of the useful area (Eq. 1729), which is the living area in a file without one. The file counts the other way round from the text:
 * delta_lvc is 1 for the default and 0 for an entered length (AMB-194).
 */
function pipeLength({ records, homes, shab }: Reading, pipes: XmlNode | undefined, share: number) {
  const usual = records.number(pipes, 'delta_lvc'), length = records.amount(pipes, 'l_vc_2nd_e'), networks = records.number(pipes, 'nb_dist_2nd_e')
  if (usual === 1) return networks === 1 ? 6 * (records.amount(records.group, 'SU') || shab * homes) * share / 80 : undefined
  return usual === 0 && length !== undefined && networks !== undefined && Number.isInteger(networks) && networks > 0 ? length * networks : undefined
}

/**
 * AMB-266: whether the pipes to the taps can be read when a part of them runs outside the heated volume. That part warms no room
 * (Eq. 1733, p. 1073), so DH leaves it out. A boiler in the home works harder for it, and that does warm the home.
 */
function pipeOutside({ records, approximated, homes, sharing }: Reading, pipes: XmlNode | undefined) {
  if (records.off(pipes, 'l_hvc_2nd_e')) return true
  if (records.amount(pipes, 'l_hvc_2nd_e') === undefined || boilerOfHomes(records, generationsOf(records), homes, sharing) || unlikeHomesIn(records)) return false
  approximated.add('WATER_PIPES_OUTSIDE')
  return true
}

/** One record of taps with its pipes, for the homes that it serves. */
function recordOfTaps(reading: Reading, emitter: XmlNode, served: number, areaShare: number): Taps | undefined {
  const { records } = reading, pipes = records.child(emitter, 'Distribution_Groupe_ECS'), part = (name: string) => records.amount(emitter, 'part_em_e_' + name) ?? 0
  const mixingShares = { ordinary: part('melangeurs'), economic: part('mitigeur_thermo'), timed: part('temporisateur') }
  const length = pipeLength(reading, pipes, areaShare), diameterMm = records.amount(pipes, 'd_int_2nd_e'), applianceClass = appliances[records.number(emitter, 'app_ecs') ?? 0]
  if (!applianceClass || Math.abs(mixingShares.ordinary + mixingShares.economic + mixingShares.timed - 1) > 1e-9 || length === undefined || !diameterMm ||
      !pipeOutside(reading, pipes) || !records.off(emitter, 'Nb_douches_bains_relies')) return undefined
  return { homes: served, areaShare, length, diameterM: diameterMm / 1000, applianceClass, mixingShares }
}

/** The taps of the group. When the homes differ, each record keeps its own taps and floor area (AMB-187). */
function tapsOf(reading: Reading, id: string, groupId: string): GroupTaps | undefined {
  const { records, blockers, approximated, homes, flats, shab } = reading
  const emitters = records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS'), parts = emitters.map(item => records.number(item, 'Rat_em_e'))
  const counted = homesOnTaps(records, flats, emitters), said = counted?.reduce((sum, count) => sum + count, 0), whole = wholeFloor(parts), sum = parts.reduce<number>((total, part) => total + (part ?? 0), 0)
  const taps = counted && whole ? emitters.map((item, i) => recordOfTaps(reading, item, counted[i]!, parts[i]! / sum)) : [], [first] = taps
  if (!first || taps.includes(undefined)) return void blockers.add('HOT_WATER_VALUES')
  const all = taps as Taps[], same = alike(emitters) && all.every(item => Math.abs(item.areaShare / item.homes - 1 / homes) < 1e-4)
  const owner = { servedAreaShare: 1, servedDwellingCount: 1, greywaterRecovery: 'NONE', emitterId: id + '-taps', groupId, secondaryNetworkId: id + '-water-network', usage: flats ? 2 : 1, groupArea: shab }
  const meanEmitter = { kind: 'MEAN_HOME_ECS_EMITTER', ...owner, outlets: all.map(({ homes, areaShare, mixingShares, applianceClass }) => ({ homes, areaShare, mixingShares, applianceClass })), ...(said === homes ? {} : { groupHomes: homes }) }
  if (said !== homes) approximated.add('HOMES_ON_TAPS')
  return { records: all, meanEmitter,
    emitter: same ? { kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER', ...owner, mixingShares: first.mixingShares, applianceClass: first.applianceClass } : meanEmitter }
}

/** The component that heats the water, and whether it is a boiler that heats the home too. */
function hotWaterOf(reading: Reading, id: string, groupId: string) {
  const unlike = reading.sharing ? undefined : unlikeHomesIn(reading.records)
  if (unlike) {
    const taps = tapsOf(reading, id, groupId)
    return { boiler: true, component: taps && unlikeForSummer(reading, unlike, taps, id, groupId) }
  }
  const { records, mapped, approximated, blockers, homes } = reading
  const boiler = boilerOfHomes(records, generationsOf(records), homes, reading.sharing), taps = tapsOf(reading, id, groupId), substation = waterSubstationOf(records)
  if (substation) return { boiler: true, network: true, component: taps && directSubstationForSummer(reading, substation, { emitter: taps.emitter, pipes: pipesOf(taps.records, homes) }, id, groupId) }
  const own = records.number(boiler?.generation, 'Index')
  if (!boiler || !generationsBehindTaps(reading).every(number => number !== undefined && number === own)) {
    const tanks = tanksOf(reading)
    return { boiler: false, component: tanks && taps && tankComponent(reading, tanks, taps, id, groupId) }
  }
  const values = boilerValues(records, boiler)
  if (!values) blockers.add('BOILER_VALUES')
  if (!values || !taps) return { boiler: true }
  mapped.add('GAS_BOILER')
  approximated.add('BOILER_READING')
  const { sharing } = boiler
  if (sharing) approximated.add('BOILERS_OF_BOTH_ZONES', sharing.homes)
  return { boiler: true, component: boilerForSummer(values, { emitter: taps.emitter, pipes: pipesOf(taps.records, homes) }, sharing?.generationId ?? id, groupId, sharing?.homes) }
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
    // A screen against glare without a first protection is reported by the importer, and such a house is blocked.
    bay.hasSecondPM ??= false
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
  const envelope = importHousing(xml, options)
  const divided = dividedInto(envelope)
  if (divided) return { envelope, mapped: [], approximated: [], blockers: divided }
  const ledger = new Ledger(), source = readHomes(xml, ledger), node = source.buildings[envelope.report.building.position]!, zone = zonesOf(ledger, node)[0]!
  return equipmentBeside(envelope, { records: new Records(source.input, node, zone, groupsOf(ledger, zone)[0]!), permitDate: permitDate(ledger, source.simulation) })
}

/** @internal The records of one zone, and what it shares with the other zone of its building (AMB-206). */
export interface Place { readonly records: Records, readonly permitDate: string, readonly sharing?: Sharing, readonly partOf?: Reading['partOf'], readonly lossShareOf?: Reading['lossShareOf']
  /** The groups that are calculated together with this one, and itself. */
  readonly together?: readonly string[] }
/** @internal The generations behind all zones of a building or all groups of a zone, and the part of this one in the floor area behind them (Annexe III Eq. 988). */
export interface Sharing { readonly generations: ReadonlySet<XmlNode>, readonly part: number, readonly generationId: string
  /** The building with all of them, how many they are, and all their homes. */
  readonly building: XmlNode, readonly members: number, readonly homes: number
  /** Whether they hold more than electric heaters, and those that do and stand among the heated rooms. */
  readonly more: boolean, readonly inside: readonly XmlNode[]
  /** Whether each of those is a heat pump with the tank of both zones. */ readonly divisible: boolean
  /** The plant that also serves other buildings, with all its zones and homes (AMB-257). */ readonly plant?: PlantOfBuildings }
/** @internal */
export interface PlantOfBuildings { readonly generation: XmlNode, readonly generationId: string, readonly members: number, readonly homes: number }

/** The part of a zone in the tanks among the rooms of both (AMB-231). The losses of a boiler there are not divided, but for those of a boiler in each home (AMB-370). */
function partInZones(blockers: Lines, sharing: Sharing | undefined, records: Records, homes: number): Reading['partOf'] {
  if (!sharing?.inside.length || boilerOfHomes(records, generationsOf(records), homes, sharing)?.sharing) return undefined
  if (!sharing.divisible) blockers.add('ZONES_SHARE_GENERATION')
  return item => sharing.inside.includes(item) ? sharing.part : 1
}

/** What heats the rooms and the water in the study for Th-D, and what the report says of its radiators or heaters. */
function heatOf({ boiler, network }: { readonly boiler: boolean, readonly network?: boolean }) {
  if (network) return { heatedBy: 'SUBSTATION_RADIATORS_REPRESENTED', names: { heating: 'HEAT_NETWORK', domesticHotWater: 'INSTANTANEOUS_HEAT_NETWORK' } } as const
  return boiler ? { heatedBy: 'RADIATORS_REPRESENTED', names: { heating: 'GAS_CONDENSING', domesticHotWater: 'INSTANTANEOUS_GAS_BOILER' } } as const
    : { heatedBy: 'HEATING_REPRESENTED', names: { heating: 'DIRECT_JOULE', domesticHotWater: 'HEAT_PUMP_STORAGE' } } as const
}

const waterReason = (approximated: Lines) => wording[approximated.has('HOT_WATER_REPRESENTED') ? 'HOT_WATER_REPRESENTED' : 'ELECTRIC_TANK_REPRESENTED']

/** @internal */
export function equipmentBeside(envelope: RseeImport, { records, permitDate, sharing, partOf, lossShareOf, together }: Place): RseeSummerImport {
  const mapped = new Lines(), approximated = new Lines(), blockers = new Lines()
  const { id } = envelope.declaration, thermal = envelope.declaration.building.zones[0]!.groups[0]!, groupId = thermal.id
  const homes = envelope.report.building.dwellings
  const reading: Reading = { records, mapped, approximated, blockers, homes, shab: thermal.area / homes, flats: isFlats(envelope), partOf: partOf ?? partInZones(blockers, sharing, records, homes), lossShareOf, ...(sharing ? { sharing } : {}) }
  if (homes > 1) approximated.add('MEAN_HOME', homes)
  envelopeBlockers(envelope, blockers, together ?? [groupId])
  const ventilation = ventilationOf(reading, id, groupId), hotWater = hotWaterOf(reading, id, groupId)
  const inertia = inertiaOf(reading, { inertiaClass: thermal.inertiaClass, ...(thermal.customInertia ? { customInertia: thermal.customInertia } : {}) })
  const building = buildingFor(envelope, approximated), { id: zoneId, isCooled } = envelope.declaration.building.zones[0]!
  const fans = placed(fansOf(reading, id, { groupId, area: reading.shab, volume: thermal.volume / homes }, isCooled))
  const { heatedBy } = heatOf(hotWater)
  approximated.add(heatedBy)
  if (isCooled) approximated.add('COOLING_REPRESENTED')
  const report = { envelope, mapped: mapped.list(), approximated: approximated.list(), blockers: blockers.list() }
  if (report.blockers.length) return report

  const openable = building.envelope.windows.filter(bay => (bay.aouvMaxFraction ?? 0) > 0), bayIds = openable.map(bay => bay.id)
  const equipment = { ...heatOf(hotWater).names, ventilation: labelOf(ventilation), cooling: isCooled ? 'INDEPENDENT_COOLING_ONLY' : 'NONE', ceilingFans: fans.label }
  const origin = 'RSEE thermal input, engine version ' + envelope.report.engineVersion
  const declaration = {
    id, building, bbio: envelope.declaration.bbio, permitDepositDate: permitDate,
    actualEquipment: { ...equipment, heating: 'OTHER', ...(hotWater.boiler ? {} : { domesticHotWater: 'OTHER' }), ...(isCooled ? { cooling: 'OTHER' } : {}) },
    scenario: { kind: 'REFERENCE_EQUIPMENT', id: id + '-summer', equipment, deviations: [
      { service: 'heating', reason: wording[heatedBy] }, ...(hotWater.boiler ? [] : [{ service: 'domesticHotWater', reason: waterReason(approximated) }]),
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
        numericalStartupSeeds: [288.15, 298.15].map(kelvin => ({ ...seed(kelvin), ...suppliedAtStart(ventilation) }))
      } },
      components: [...(hotWater.boiler ? [] : [heatingOf(id, groupId)]), hotWater.component, ventilation, ...(isCooled ? [coolingOf(id, zoneId, groupId, reading.shab)] : []), ...fans.components],
      services: { ...(hotWater.boiler ? { HEATING: 'boiler', DOMESTIC_HOT_WATER: 'boiler' } : { HEATING: 'heating', DOMESTIC_HOT_WATER: 'hot-water' }), VENTILATION: 'ventilation', ...(isCooled ? { COOLING: 'cooling' } : {}), ...fans.services }
    }
  } as unknown as StudyDeclaration
  return { ...report, declaration }
}

/** The date in the file, or the first day of the regulation. Without limits in the study, it changes no result. */
/** @internal */
export function permitDate(ledger: Ledger, simulation: XmlNode): string {
  const written = ledger.text(simulation, 'Date_depot_PC') ?? ''
  return /^\d{4}-\d\d-\d\d$/.test(written) && !Number.isNaN(Date.parse(written)) ? written : '2022-01-01'
}
