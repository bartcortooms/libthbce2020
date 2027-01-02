// The equipment of offices in a study file: the lamps, the ventilation, the hot water and the slow inertia which their DH depends on, beside the envelope of `importRsee`,
// and the heating and car parks that their Cep needs too.
//
// What the file does not settle, or this library does not calculate, is a blocker with a code, and then there is no declaration.
// Other equipment gives a note, and then the study has a DH and no Cep.
import { isOfBoiler } from './method/simulation/office-boiler.js'
import { assumesHeaters } from './method/simulation/office-hot-water.js'
import { isSportsUse, type UsageType } from './method/core/building/types.js'
import type { RoomLightingInput } from './method/core/lighting/room-lighting.js'
import { areAutomaticOpeningSettings, type AutomaticOpeningSettings, type AutomaticWindow } from './method/core/ventilation/automatic-bay-opening.js'
import { hasConventionalLamps, type DaylightControl, type OfficeLamps, type PresenceControl } from './method/core/lighting/office-lamps.js'
import { cubicMetersPerHour } from './method/utils/units.js'
import { DEFAULT_DUCT_M2_PER_M3H, fanOfGroup, type ExtraVentilationSettings, type OfficeAirSide, type OfficeBalancedUnit, type OfficeExtraVentilation, type OfficeFan, type OfficeRecirculation, type OfficeRoomCoils, type OfficeVentilation } from './method/core/ventilation/office-ventilation.js'
import type { OfficeEquipment, OfficeHeatingEmitter } from './method/simulation/office-dh.js'
import type { GroupsOptions } from './groups.js'
import type { BioclimaticDeclaration } from './house.js'
import type { OfficeDhFiling } from './office-dh.js'
import { sharedHeatersOf } from './method/simulation/shared-heaters-of-offices.js'
import { groupsOf, importRsee, refuse, zonesOf, type RseeImport, type RseeImportOptions } from './rsee.js'
import { Ledger } from './rsee-account.js'
import { officeFansOf } from './rsee-fans.js'
import { isHumidity } from './method/core/ventilation/winter-humidifier.js'
import { NoteLines, Records } from './rsee-records.js'
import { roomsOf, saidOf } from './rsee-office.js'
import { assumedOfCarParks, carParkNotes } from './rsee-car-park.js'
import { roomsOfUnits } from './rsee-office-circuits.js'
import { humidifiesInWinter, isElectricCoil, readPlant, type WarmService } from './rsee-coils.js'
import { servesOthers } from './rsee-office-network.js'
import { officeEnergyOf, type OfficeEnergyEquipment, type OfficeEnergyGap } from './rsee-office-energy.js'
import { officeHotWaterOf } from './rsee-office-water.js'
import { inertiaOf, inletLawOf, Lines, type RseeSummerCode } from './rsee-summer.js'
import { coldAroundDucts, leakageClasses, missingSpaces, overrunOf } from './rsee-ventilation.js'
import type { XmlNode } from './rsee-xml.js'

const wording = {
  // Carried as written.
  OFFICE_LAMPS: 'The installed lamps of each kind of room: their power, their control by presence and by daylight, and the light that the project asks for on the desks (Annexe III §7.1.3.2).',
  OFFICE_VENTILATION: 'The installed ventilation: the airflows while the offices are in use and while they are empty, the ducts, the fans and the heat exchanger (Annexe III §6.2.3 and §6.3).',
  EXTRA_VENTILATION: 'Extra ventilation against heat, with its hours, temperatures and airflow (Annexe III §6.12).',
  EVAPORATIVE_COOLING: 'Water that evaporates in the stale air before the heat exchanger, above the indoor temperature in the file (Annexe III §6.3.3.4).',
  OFFICE_HOT_WATER: 'Hot water from electric tanks. Its pipes warm the rooms, and so do the tanks that stand in them (Annexe III §9.5 to §9.10, AMB-396).',
  AIRING_BY_HAND: 'Fresh air through windows that people open, for the rooms without a system (Annexe III §6.2.3).',
  OFFICE_HEATERS: 'Electric heaters, with their regulation and what starts them again after a night or a weekend (Annexe III §8.1, §8.5 and §8.18, AMB-398, AMB-410).',
  OFFICE_AIR_MACHINES: 'Air-to-air machines that only heat, with the fans of their indoor units (Annexe III §8.23.3 and §8.1.3.8, AMB-411). The status of the auxiliary power is read as in homes (AMB-090).',
  OFFICE_AIR_UNITS: 'A reversible machine on outdoor air with the fans and coils of its indoor units, and electric heaters in the rooms without a unit (Annexe III §8.1.3, §8.3.3 and §8.23.3, AMB-494).',
  OFFICE_HEAT_NETWORK: 'A heat network: the substation, the pipes and pumps of the radiators, and the coil that warms the supplied air (Annexe III §8.7 to §8.12 and §8.28, AMB-251 and AMB-412).',
  OFFICE_WATER_HEATERS: 'Hot water from electric heaters without a tank, which warm it at the moment of use. Its pipes warm the rooms (Annexe III §8.18 and §9.7, AMB-681).',
  OFFICE_CIRCUITS: 'Machines on outdoor air that warm the water of radiators, fan coils, floors and the ventilation unit, and cool that of fan coils and the unit, each with its pipes and pumps. They may also warm the tank for the taps, and electric heaters may stand beside them, or behind them for the same water (Annexe III §8.1.3, §8.7 to §8.12, §8.23 and §9.14, AMB-422 to AMB-425, AMB-676 and AMB-680).',
  OFFICE_LIFTS_COUNTED: 'The lifts of the building, with the trips of the people who work there (Annexe III §10.1, AMB-421).',
  FROST_COIL: 'The coil that warms the fresh air before the heat exchanger, so that this does not freeze (Annexe III §6.3.3.4.6.4, AMB-425).',
  OFFICE_BOILER: 'Gas or wood boilers: the pipes and pumps of the radiators, the coil that warms the supplied air, and the hot water with its tank if they make it. No study of such a building with a boiler was compared (Annexe III §8.7 to §8.12, §8.19 and §9.14, AMB-650).',
  OFFICE_MACHINE: 'One machine on outdoor air that warms the water of a floor and that of the taps, and cools the floor in summer if the offices are cooled (Annexe III §8.7 to §8.10, §8.23.3 and §9.14, AMB-415 to AMB-419).',
  OFFICE_PANELS: 'Solar panels on the building, or those of a project with this building alone. They cover a part of every use of electricity in the hour in which they make it (Annexe III §13.4.3, AMB-413 and AMB-682).',
  OFFICE_ELECTRIC_COIL: 'Electricity warms the fresh air in a coil of the ventilation unit. It counts as heating. No study with such a coil was compared (Annexe III §8.11 and §8.18, AMB-660).',
  OFFICE_HUMIDIFIER: 'A humidifier that moistens the supplied air in the heating season. The heat of its steam counts as heating. Water that evaporates cools the air, and its pump counts with the fans. No study with such a humidifier was compared (Annexe III §6.3.3.4.9.2, AMB-661).',
  PREHEATING_COIL: 'The coil that warms the supplied air in the heating season (Annexe III §6.3.3.4.9.1).',
  OFFICE_CAR_PARKS: 'The light and the fans of car parks and bicycle parks, by the share of the floor area (Annexe III §10.3 and §10.4).',
  SHARED_UNIT: 'One balanced ventilation unit for several groups. Each has its own outlets and ducts, and the fans are those of the whole unit (AMB-486).',
  SHARED_EXTRACTION: 'A system that only draws air out of several groups. Each has its own outlets and ducts, and a part of the fan by the air that it gives (Annexe III Eq. 642, AMB-586). No study with such a system has been compared.',
  OFFICE_RECIRCULATION: 'An air handling unit with a constant flow that blows air from the rooms in again (type 2, Annexe III §6.3.3.4.3). How much of its air is fresh follows from the hour and the temperatures (Eqs. 432 to 441, AMB-587). No study with such a unit has been compared.',
  OFFICE_UNIT_BY_NEED: 'An air handling unit that heats or cools the rooms by their need, with the temperature of its air (type 3) or with its flow (type 4). In the period in which DH is counted there is no heating and no cooling, so the first calculation of the hour is enough (Annexe III §6.3.3.1.5, AMB-595). The Cep has the second one too, with the coils (§6.3.3.5, AMB-658). No study with such a unit has been compared.',
  FRESH_SHARE_CONTRADICTED: 'An air handling unit has a share of fresh air (T_aux_AN) that differs from the one that follows from its flows. The text of 2020 does not use that field, so the flows count (Annexe III Eq. 393, AMB-587).',
  OFFICE_UNIT_CODE_UNUSED: 'A balanced unit with fresh air alone (type 1) and the code Type_CTA_DAC 1. Annexe III speaks of a CTA DAC for a unit that blows air from the rooms in again, and has nothing more to calculate for a unit of type 1. So the code is left out (AMB-601).',
  OFFICE_AIR_INLETS: 'Air inlets with their total module and what they let out again (Annexe III Eqs. 141 to 149, AMB-585). No study without homes that has them has been compared.',
  // Carried with a stated simplification.
  ...carParkNotes,
  CONTROL_CONTRADICTED: 'Outlets have the code of a control by presence or by the number of people, and beside it the factor 1 of outlets without control. The code counts, so their airflow is 0.9 or 0.8 of the design. With the factor 1 there would be more fresh air in every hour with people (Annexe III Tableau 57, AMB-488).',
  RUN_OPTION: 'The file asks its program for an option (Simu/Option_Sensibilite) that neither the published format nor Annexe III explains. It is not used (AMB-488).',
  TEACHING_DH_ONE_STUDY: 'The DH of only one building for higher education has been compared with this calculation (AMB-485).',
  SCHOOL_YEAR_NOT_COMPARED: 'No DH or Cep of a school has been compared with this calculation yet (AMB-570).',
  OFFICE_FANS_NOT_COMPARED: 'Ceiling fans in a building without homes. They follow the text, and no study with such fans has been compared (AMB-659).',
  CANTEEN_YEAR_NOT_COMPARED: 'No DH or Cep of a school canteen has been compared with this calculation yet (AMB-642).',
  RESTAURANT_YEAR_NOT_COMPARED: 'No DH or Cep of a restaurant has been compared with this calculation yet (AMB-662).',
  USE_YEAR_NOT_COMPARED: 'No DH or Cep of this use has been compared with this calculation yet (AMB-664, AMB-666, AMB-668, AMB-670, AMB-672 and AMB-674).',
  SPORTS_HALL_YEAR_NOT_COMPARED: 'No DH or Cep of a sports hall has been compared with this calculation yet (AMB-644).',
  NO_NOISE_CATEGORY: 'The file does not give the category of external constraint (Categorie_CE), so the highest DH allowed is not known. The date of the permit is still used (AMB-571).',
  NO_CEP_OF_GROUPS: 'Another group of the zone has equipment whose energy is not calculated. The groups share their air and perhaps their equipment, so none of them has a Cep.',
  SHARED_PLANT: 'Electric heaters or a hot water tank that serve several groups. Each group has its part of the electricity by what it asks for in the hour, and of the heat that a tank loses by floor area (Annexe III Eqs. 988 to 998, AMB-492).',
  WATER_PIPE_LENGTHS: 'The hot water pipes have the code of the default length, and beside it another length. The code counts: 0.05 m for each m² of floor (Annexe III Eq. 1729, AMB-194).',
  OFFICE_COOLING_CELLS: 'The file gives values for the cooling of the machine at other temperatures than those that it says to have chosen. The values are used at the temperatures where they stand, and the others follow from them by the default ratios (Annexe III §8.23.3.5.1 and Tableau 195, AMB-418).',
  SEVERAL_UNITS: 'Several balanced ventilation units for the same rooms. Each is calculated on its own, and their air and electricity add up. No study with such units has been compared (AMB-573).',
  OFFICE_CODES: 'The file does not document its codes for the lamps, the outlets and the ducts. They are read in the order of Annexe III Tableaux 57, 58, 59, 78 and 79 (AMB-392).',
  DUCT_AREA_DEFAULT: 'The file has no area for the ducts. It is 0.05 m² for each m³/h, the default for offices (Annexe III Eq. 424 and Tableau 60, AMB-392).',
  HEATING_REPRESENTED: 'Heating is represented by electric heaters on the wall. What heats the offices has no effect in the period in which DH is counted (Annexe III §4.6.3 and §13.5, AMB-393).',
  ROOMS_WITHOUT_EMITTER: 'The emitters of the file serve less than the whole floor. The method lets those that are there give all the heat of the offices (Annexe III Eqs. 797 and 798, AMB-258).',
  OFFICE_ENERGY_NOT_COUNTED: 'The building has equipment whose energy is not calculated yet: heating or cooling by something else than electric heaters, air-to-air machines, a heat network, one machine for a floor and the taps or machines on outdoor air with water circuits, a humidifier whose values are missing, escalators, solar panels without all their values, or hot water that is not calculated. It has no Cep.',
  HOT_WATER_ASSUMED: 'The file has no hot water. The text then assumes electric tanks of 15 litres with their pipes (Annexe III §9.24, AMB-397).',
  OUTDOOR_PLANT: 'Equipment outside the heated volume, for which the file names no unheated space. It is taken to stand outdoors (AMB-223, AMB-330).',
  HOT_WATER_NOT_COUNTED: 'The hot water comes from something else than electric tanks or the machine of the heating, or its values are missing. Its heat in the rooms is not counted, which gives a DH that is a little too low (AMB-390).',
  COOLING_SWITCHED_OFF: 'The offices have cooling. DH is calculated as if they had none (Annexe III §13.5.3.1).',
  WINTER_AIR_TREATMENT: 'The ventilation unit warms the fresh air without saying at which temperatures, or moistens it in winter without saying how much. This is not counted, as it stops long before DH is counted (AMB-393).',
  OFFICE_HUMIDIFIER_UNUSED: 'A ventilation unit that heats or cools the rooms by their need has a humidifier for winter. In Annexe III such a unit never moistens its air in winter (p. 380 and Eq. 600, AMB-661). So it is not counted.',
  SUPPLY_COOLING_OFF: 'The ventilation unit can cool the fresh air. That is cooling, which is switched off for DH (Annexe III §13.5.3.1).',
  AUTOMATIC_WINDOWS: 'Windows that open automatically, by the default settings of Annexe III: day and night, also when nobody is there (§5.13.3.1.3, AMB-394).',
  AUTOMATIC_WINDOWS_OWN: 'Windows that open automatically by the settings of the file for each season (§5.13.3.1.3). The six numbers are read in the order of table 37 of the 2012 method, and no study with such windows has been compared (AMB-584).',
  AUTOMATIC_WINDOWS_CODE: 'The file asks for the default settings of windows that open automatically, and has other numbers beside that code. The default settings of Annexe III count (AMB-584).',
  EXTRACTION_KEEPS_ITS_FLOW: 'A system that only draws air out has settings for extra ventilation. It keeps its usual airflow (AMB-395).',
  // No Cep.
  OFFICE_HEATING: 'Heating by something else than one sort of electric heaters, of air-to-air machines, of radiators on a heat network or behind gas or wood boilers, of one machine that warms a floor and the taps, or of machines on outdoor air behind radiators, fan coils and floors, or with values that are missing.',
  OFFICE_PREHEATING: 'A coil that warms the supplied air, without electricity, or the circuit of a heat network, of boilers or of machines on outdoor air, behind it, or without its temperatures. A coil in a ventilation unit for several groups has this code too (AMB-573).',
  OFFICE_WATER: 'Hot water from something else than electric tanks, electric heaters without a tank or the machine of the heating, or with values that are missing. Or offices of more than 750 m² without hot water, for which the text needs the area of each storey. Or a use for which the text assumes no heaters, such as a school canteen, a crèche or a sports hall, in a project without hot water (§9.24.2, p. 1294).',
  OFFICE_COOLING: 'Cooling of the supplied air, or of the rooms, by something else than machines on outdoor air that also heat them.',
  OFFICE_AIR_TREATMENT: 'A ventilation unit that moistens the air in winter without saying how much, or that does so with steam, or protects its exchanger from frost, without a circuit of warm water that can be calculated.',
  OFFICE_UNIT_COILS: 'An air handling unit that heats or cools the rooms by their need, with coils that are not calculated: without water from machines on outdoor air, without the rooms that they serve or a temperature, in a second such unit, or in a unit for several groups (Annexe III §6.3.3.5, AMB-658).',
  OFFICE_LIFTS: 'Escalators, or a lift whose values are missing.',
  OFFICE_SOLAR_VALUES: 'Solar panels with values that are missing or not recognised, or that several buildings of a project share (Annexe III Eq. 2525, AMB-682).',
  OFFICE_CAR_PARK_VALUES: 'Car parks with values that are missing or not recognised.',
  OFFICE_OTHER_PLANT: 'A plant of another kind (PCAD in the file).',
  // No DH.
  OFFICE_GROUPS: 'Offices in several groups that share their air. This reads one group. importRseeOfficeGroups reads several.',
  OFFICE_LAMP_VALUES: 'Lamps whose power is missing or whose control has a code that Annexe III Tableaux 78 and 79 do not know.',
  OFFICE_VENTILATION_SYSTEM: 'Ventilation other than balanced units, air handling units, systems that only draw air out and airing by hand: a ground heat exchanger, a humidifier in the fresh air for summer or a cooler of outdoor air. Or natural or hybrid ventilation through ducts, which Annexe III has for homes only (pp. 411 and 417).',
  OFFICE_UNIT_CODE: 'An air handling unit of another type than 1 with the code Type_CTA_DAC. The published format does not explain this code. Its effect is not known, so the unit is not calculated (AMB-601).',
  OFFICE_VENTILATION_VALUES: 'Airflows, ducts, fans, an exchanger or settings of the ventilation which are missing or contradict each other.',
  OFFICE_WINDOW_SETTINGS: 'Windows that open automatically whose settings cannot be used: the file does not say whether they are its own or the default ones, a season is missing or the temperatures are out of order (AMB-584).',
  OFFICE_CEILING_FANS: 'Ceiling fans that are not calculated: in a cooled group, for day and night together or at a time when Annexe III Tableau 257 has nobody, without readable values, in rooms of 3 m or more on average, or in more rooms than Annexe III Tableau 257 counts as in use (§8.32, AMB-659).',
  OFFICE_SUNLIT_SPACE: 'A sunlit unheated space, such as a glazed hall. The Bbio counts it, and the DH and the Cep of buildings without homes do not have it yet.',
  OFFICE_PROTECTION: 'Bays with an automatic protection without its settings, a second protection or a type which is not recognised.',
  OFFICE_CONTENT: 'The thermal input holds content which the importer does not recognise.'
} as const

type OfficeCode = keyof typeof wording
export type RseeOfficeCode = OfficeCode | RseeSummerCode
/** One line of the report. `count` is the number of file records concerned, when that says something. */
export interface RseeOfficeNote { readonly code: RseeOfficeCode, readonly message: string, readonly count?: number,
  /** The numbers of the unheated spaces that are missing, for `VENTILATION_SPACE_MISSING`. */
  readonly spaces?: readonly number[] }

export interface RseeOfficeImport {
  /** The envelope import of the same offices, with its own report. */
  readonly envelope: RseeImport
  /** The study with its equipment, for Bbio and DH. Absent when `blockers` holds anything. */
  readonly declaration?: BioclimaticDeclaration
  readonly mapped: readonly RseeOfficeNote[]
  readonly approximated: readonly RseeOfficeNote[]
  /** The equipment for which no Cep is calculated. Empty when the declaration has all that a Cep needs, or when `blockers` holds anything. */
  readonly withoutCep: readonly RseeOfficeNote[]
  /** Why no DH can be calculated for the declarations of this file. */
  readonly blockers: readonly RseeOfficeNote[]
}

class OfficeLines extends NoteLines<OfficeCode> { constructor() { super(wording) } }
/** How a group is read in `importRseeOfficeGroups`: `energy` when all groups of the zone have equipment whose energy is calculated, `tanks` when the hot water of all of them is. */
interface AmongGroups { readonly energy: boolean, readonly tanks: boolean }
interface Reading { readonly inGroups?: AmongGroups, readonly records: Records, readonly mapped: OfficeLines, readonly approximated: OfficeLines, readonly blockers: OfficeLines, readonly withoutCep: OfficeLines }

/** The lamps of each room, in the order of the rooms of the envelope import. */
function lampsOf({ records, mapped, blockers }: Reading, usage: number, rooms: RoomLightingInput): RoomLightingInput {
  const found = records.list(records.group, 'Eclairage_Collection', 'Eclairage')
  const code = (record: XmlNode | undefined, name: string) => [0, 1, 2, 3, 4].find(value => value === (records.number(record, name) ?? 0))
  const locals = rooms.locals.map((room, i) => {
    if (hasConventionalLamps(usage, room.type)) return room // Whatever the file says of them (AMB-672).
    const record = found[i], power = records.amount(record, 'Pecl_tot'), presence = code(record, 'Gest_Ecl'), daylight = code(record, 'Grad_Ecl')
    if (power === undefined || presence === undefined || daylight === undefined) {
      blockers.add('OFFICE_LAMP_VALUES')
      return room
    }
    const lamps: OfficeLamps = { powerWPerM2: power, controlPowerWPerM2: records.amount(record, 'Pecl_aux') ?? 0, presenceControl: presence as PresenceControl, daylightControl: daylight as DaylightControl,
      separateDaylightControl: records.number(record, 'Fr_Grad_Ecl') === 2,
      // The file has W/m² for 100 lux. Lamps on desks count in offices alone (§7.1.3.2.3).
      ...(usage === 3 && room.type === 'OFFICE' ? { desk: { illuminanceLux: records.amount(record, 'Eiproj') ?? 0, wattsPerM2PerLux: (records.amount(record, 'Eff_ecl_immo_projet') ?? 0) / 100 } } : {}) }
    return { ...room, lamps }
  })
  mapped.add('OFFICE_LAMPS', locals.length)
  return { ...rooms, locals }
}

type Direction = 'rep' | 'souf'
const controls = ['NONE', 'PRESENCE', 'COUNT_OR_CO2'] as const, controlFactors = [1, 0.9, 0.8] as const

/** Tableau 57: the code, or the factor that the file writes. A code beside the factor 1 counts, and the report says so (AMB-488). Other contradictions are refused. */
function controlOf({ records, approximated }: Reading, mouth: XmlNode) {
  const code = records.number(mouth, 'Type_Regul_Non_Res') ?? 0, control = controls[code], written = records.amount(mouth, 'Cndbnr_Value')
  if (control === undefined) return undefined
  if (!written || written === controlFactors[code]) return control
  if (written === 1) {
    approximated.add('CONTROL_CONTRADICTED')
    return control
  }
  return code === 0 && written <= 1 ? written : undefined
}

/** Ratfuitevc of each outlet. Those with another share than the first have ducts of their own, as each loses heat by itself (Eqs. 469 and 562, AMB-420). Undefined where one is missing, or where they differ and a file without areas does not say how much duct each has. */
function sharesInside(records: Records, mouths: readonly XmlNode[], areas: readonly number[]): { readonly first: number; readonly of: readonly number[] } | undefined {
  const of = mouths.map(mouth => records.amount(mouth, 'Ratfuitevc') ?? NaN), [first] = of;
  return of.every(share => share <= 1) && (of.every(share => share === first) || areas.some(area => area > 0)) ? { first: first!, of } : undefined;
}

/** The fresh air of an outlet of a unit that blows air from the rooms in again: at least that of empty hours, and no more than all. Undefined when the flows are missing or contradict each other. */
function freshFlowOf(records: Records, mouth: XmlNode, direction: Direction, all: number | undefined, both: boolean): { readonly freshFlowInUse?: number } | undefined {
  if (!all) return undefined
  if (direction === 'rep' && !both) return {}
  const freshFlowInUse = records.amount(mouth, `Qv_${direction}_ZN_occ`)
  return freshFlowInUse === undefined || Math.max(freshFlowInUse, records.amount(mouth, `Qv_${direction}_ZN_inocc`) ?? 0) > all ? undefined : { freshFlowInUse }
}

/** The outlets of one direction of a system, with the ducts of equal shares in the heated volume as one. Undefined when a value is missing. */
function sideOf(reading: Reading, mouths: readonly XmlNode[], direction: Direction, recirculation?: OfficeBalancedUnit['recirculation']): OfficeAirSide | undefined {
  const [first] = mouths, { records, approximated } = reading
  if (!first) return undefined
  const shared = (name: string) => mouths.every(mouth => records.amount(mouth, name) === records.amount(first, name)) ? records.amount(first, name) : undefined
  const leakageClass = leakageClasses[shared('Classe_Etancheite') ?? -1], resistance = shared('R_' + direction)
  // Code 0 of the selector is the default area (Eq. 424), whatever stands beside it, as in homes (AMB-656).
  const areaOf = (mouth: XmlNode) => {
    const area = records.amount(mouth, 'A_cond_' + direction) ?? 0;
    if (area === 0 || records.number(mouth, 'valeur_surface_conduit_' + direction) !== 0) return area;
    return DEFAULT_DUCT_M2_PER_M3H * (records.amount(mouth, `Qv_${direction}_${recirculation === undefined ? 'occ' : 'CH'}`) ?? 0);
  };
  const areas = mouths.map(areaOf), withArea = areas.filter(area => area > 0).length
  const shares = sharesInside(records, mouths, areas)
  if (!leakageClass || shares === undefined || resistance === undefined || (withArea > 0 && withArea < areas.length)) return undefined
  const terminals = mouths.map((mouth, i) => {
    const recirculates = recirculation !== undefined, [use, empty] = recirculates ? ['CH', 'ZN_inocc'] : ['occ', 'inocc'], flowInUse = records.amount(mouth, `Qv_${direction}_${use}`), flowWhenEmpty = records.amount(mouth, `Qv_${direction}_${empty}`)
    // p. 337: people do not control the flow of a unit that blows air from the rooms in again.
    const excess = overrunOf(records, mouth), control = recirculates ? 'NONE' : controlOf(reading, mouth), fresh = recirculates ? freshFlowOf(records, mouth, direction, flowInUse, recirculation.follows === 'FLOW') : {}
    const plain = records.off(mouth, `Qv_${direction}_pointe`, `Qv_${direction}_base`, 'Id_Et')
    if (!plain || flowInUse === undefined || flowWhenEmpty === undefined || !excess || control === undefined || !fresh) return undefined
    const extraFlow = records.amount(mouth, `Qspec_${direction}_rafnoc`) ?? 0
    return { id: direction + '-' + (i + 1), flowInUse, flowWhenEmpty, control, excess: excess.factor, extraFlow, ...(shares.of[i] === shares.first ? {} : { ownDucts: { areaM2: areas[i]!, shareInHeatedVolume: shares.of[i]! } }), ...fresh }
  })
  if (terminals.includes(undefined)) return undefined
  if (withArea === 0) approximated.add('DUCT_AREA_DEFAULT')
  return { terminals: terminals.map(terminal => terminal!),
    ducts: { leakageClass, areaM2: withArea ? areas.reduce((sum, area, i) => shares.of[i] === shares.first ? sum + area : sum, 0) : 'DEFAULT', shareInHeatedVolume: shares.first, resistanceM2KPerW: resistance } }
}

const withoutExtra = (side: OfficeAirSide): OfficeAirSide => ({ ...side, terminals: side.terminals.map(terminal => ({ ...terminal, extraFlow: 0 })) })

function fanOf(records: Records, system: XmlNode, direction: Direction, recirculation?: OfficeBalancedUnit['recirculation']): OfficeFan {
  const power = (name: string) => records.amount(system, name) ?? 0, recirculates = recirculation !== undefined
  return { inUseW: power(`Pvent_${direction}_${recirculates ? 'CH' : 'occ'}`), whenEmptyW: power(`Pvent_${direction}_${recirculates ? 'ZN_inocc' : 'inocc'}`), extraW: power('Pvent_rafnoc_' + direction),
    ...(recirculation?.follows === 'FLOW' ? { freshInUseW: power(`Pvent_${direction}_ZN_occ`) } : {}) }
}

/** Six numbers: the first and the last hour, start above, stop below, smallest difference and lowest outdoor temperature (§6.12, AMB-392). */
function settingsOf(text: string | undefined): ExtraVentilationSettings | undefined {
  const values = (text ?? '').trim().split(/\s+/).map(value => Number(value.replace(',', '.')))
  const [startHour, endHour, startsAboveC, stopsBelowC, smallestDifferenceK, outdoorAboveC] = values
  if (values.length !== 6 || !values.every(Number.isFinite) || [startHour, endHour].some(hour => hour! < 0 || hour! > 23)) return undefined
  return { startHour: startHour!, endHour: endHour!, startsAboveC: startsAboveC!, stopsBelowC: stopsBelowC!, smallestDifferenceK: smallestDifferenceK!, outdoorAboveC: outdoorAboveC! }
}

const extraTimes = [undefined, 'SUMMER_NIGHTS', 'NIGHTS', 'SUMMER', 'ALWAYS'] as const
function extraVentilationOf(records: Records, system: XmlNode): 'NONE' | OfficeExtraVentilation | undefined {
  const code = records.number(system, 'Is_Rafnoc') ?? 0, when = extraTimes[code]
  if (code === 0) return 'NONE'
  const summer = settingsOf(records.text(system, 'Param_Rafnoc_Ete')), restOfYear = settingsOf(records.text(system, 'Param_Rafnoc_MiSaison'))
  return when && summer && restOfYear ? { when, summer, restOfYear } : undefined
}

/** p. 346: 0 declared by the maker, 1 justified and 2 certified. */
const efficiencyStatuses = ['DECLARED', 'JUSTIFIED', 'CERTIFIED'] as const
function exchangerOf(records: Records, system: XmlNode): OfficeBalancedUnit['exchanger'] | undefined {
  if (records.off(system, 'Type_Echangeur')) return 'NONE'
  const efficiency = records.amount(system, 'Epsilon'), efficiencyStatus = efficiencyStatuses[records.number(system, 'Certificat_Efficacite_Echangeur') ?? -1]
  const passes = records.number(system, 'Is_ByPass') ?? 0
  const limits = (season: 'hiver' | 'ete') => ({ outdoorAboveC: records.number(system, 'T_ext_bp_' + season) ?? NaN, indoorAboveC: records.number(system, 'T_int_bp_' + season) ?? NaN })
  const heatingSeason = limits('hiver'), restOfYear = limits('ete')
  if (!efficiency || efficiency > 1 || !efficiencyStatus || !records.off(system, 'Type_Echangeur_Detaille') || ![0, 1].includes(passes)) return undefined
  if (passes === 1 && ![heatingSeason, restOfYear].flatMap(Object.values).every(Number.isFinite)) return undefined
  // Without a coil a limit of 0 °C is no value, as in homes (AMB-168). The calculation then has that of Tableau 62.
  const frostLimitC = records.number(system, 'T_sec_h_rep_LIM'), hasLimit = records.off(system, 'Is_Antigel') && frostLimitC !== undefined && frostLimitC !== 0 && Math.abs(frostLimitC) <= 10
  return { efficiency, efficiencyStatus, electricalPowerW: records.amount(system, 'P_elec_ech') ?? 0, ...(hasLimit ? { frostLimitC } : {}), bypass: passes === 1 ? { heatingSeason, restOfYear } : 'NONE' }
}

const sourceOf = (records: Records, system: XmlNode, coil: WarmService) => isElectricCoil(records, system, coil) ? { heatedBy: 'ELECTRICITY' as const } : {}
/** The coil that warms the supplied air, when the file says at which temperatures. */
function preheatingOf(records: Records, system: XmlNode): OfficeBalancedUnit['preheating'] {
  const outdoorBelowC = records.number(system, 'T_ex_prechaud'), supplyC = records.number(system, 'T_cons_prechaud')
  return records.off(system, 'Is_Prechaud') || outdoorBelowC === undefined || supplyC === undefined ? undefined : { outdoorBelowC, supplyC, ...sourceOf(records, system, 'Is_Prechaud') }
}

/** The coil that keeps frost out of the exchanger: the limit is −10 to 10 °C (Tableau 61). */
function frostProtectionOf(records: Records, system: XmlNode): OfficeBalancedUnit['frostProtection'] {
  const staleAirAboveC = records.number(system, 'T_sec_h_rep_LIM')
  return records.off(system, 'Is_Antigel') || records.off(system, 'Type_Echangeur') || staleAirAboveC === undefined || Math.abs(staleAirAboveC) > 10 ? undefined : { staleAirAboveC, ...sourceOf(records, system, 'Is_Antigel') }
}
/** The humidifier that works in winter, when the file says how moist it makes the air. Type_Humidification 0 is steam and 1 is water that evaporates (p. 381, AMB-661). */
function humidifierOf(records: Records, system: XmlNode): OfficeBalancedUnit['humidifier'] {
  const by = (['STEAM', 'EVAPORATION'] as const)[records.number(system, 'Type_Humidification') ?? -1], humidity = records.number(system, 'W_cons')
  if (!humidifiesInWinter(records, system) || !by || !isHumidity(humidity)) return undefined
  return by === 'STEAM' ? { by, humidity, ...sourceOf(records, system, 'Is_ChaudHR') } : { by, humidity }
}
/** The coil that cools the supplied air. Its surface is 2 K above `Theta_dim_fr`, and it cannot cool below that. */
function precoolingOf(records: Records, system: XmlNode): OfficeBalancedUnit['precooling'] {
  const [outdoorAboveC, supplyC, coilWaterC] = ['T_ex_prefroid', 'T_cons_prefroid', 'Theta_dim_fr'].map(name => records.number(system, name))
  return records.off(system, 'Is_Prefroid') || outdoorAboveC === undefined || supplyC === undefined || coilWaterC === undefined || supplyC < coilWaterC + 2 ? undefined : { outdoorAboveC, supplyC, coilWaterC }
}
const hasRoomCoils = (records: Records, system: XmlNode) => [3, 4].includes(records.number(system, 'Type_Ventilation_Mecanique') ?? 0)
function coilsOf(records: Records, system: XmlNode): Pick<OfficeBalancedUnit, 'preheating' | 'frostProtection' | 'humidifier' | 'precooling'> {
  // Annexe III has the first and the last for a unit that does not follow the need of the rooms alone (pp. 380 and 383).
  const follows = hasRoomCoils(records, system), preheating = follows ? undefined : preheatingOf(records, system), frostProtection = frostProtectionOf(records, system), precooling = follows ? undefined : precoolingOf(records, system), humidifier = humidifierOf(records, system)
  return { ...(preheating ? { preheating } : {}), ...(frostProtection ? { frostProtection } : {}), ...(humidifier ? { humidifier } : {}), ...(precooling ? { precooling } : {}) }
}

function noteAirTreatment({ records, mapped, approximated }: Reading, system: XmlNode) {
  const { preheating, frostProtection, humidifier } = coilsOf(records, system)
  if (preheating) mapped.add('PREHEATING_COIL')
  if (frostProtection) mapped.add('FROST_COIL')
  if (preheating?.heatedBy ?? frostProtection?.heatedBy) mapped.add('OFFICE_ELECTRIC_COIL')
  if (humidifier) mapped.add('OFFICE_HUMIDIFIER')
  else if (!records.off(system, 'Is_ChaudHR')) approximated.add(humidifiesInWinter(records, system) ? 'WINTER_AIR_TREATMENT' : 'OFFICE_HUMIDIFIER_UNUSED')
  if (!records.off(system, ...(preheating || hasRoomCoils(records, system) ? [] : ['Is_Prechaud']), ...(frostProtection ? [] : ['Is_Antigel']))) approximated.add('WINTER_AIR_TREATMENT')
  if (!records.off(system, 'Is_Prefroid')) approximated.add('SUPPLY_COOLING_OFF')
  if (!records.off(system, 'Is_Rafnoc')) mapped.add('EXTRA_VENTILATION')
  if (!records.off(system, 'Type_Humidification_Ete')) mapped.add('EVAPORATIVE_COOLING')
}

/** Types 2 to 4 of p. 353, by what the unit changes for the need of the rooms. */
const followedBy = { 2: undefined, 3: 'TEMPERATURE', 4: 'FLOW' } as const
const isRecirculating = (records: Records, system: XmlNode) => (records.number(system, 'Type_Ventilation_Mecanique') ?? 0) in followedBy
/** AMB-658: the coils that heat or cool the rooms. The format has no other fields for them than those of the coils of types 1 and 2. */
function roomCoilsIn(records: Records, system: XmlNode, follows: 'TEMPERATURE' | 'FLOW'): Pick<OfficeRecirculation, 'coils'> {
  const nominal = (side: 'chaud' | 'froid') => follows === 'FLOW' ? { supplyC: records.number(system, 'Theta_souf_nom_' + side) } : {}, isGiven = (coil: { supplyC?: number | undefined }) => follows !== 'FLOW' || coil.supplyC !== undefined
  const warm = nominal('chaud'), cold = nominal('froid'), coilWaterC = records.amount(system, 'Theta_dim_fr')
  const heating = !records.off(system, 'Is_Prechaud') && isGiven(warm) ? warm : undefined, cooling = !records.off(system, 'Is_Prefroid') && isGiven(cold) && coilWaterC !== undefined ? { ...cold, coilWaterC } : undefined
  return heating ?? cooling ? { coils: { ...(heating && { heating }), ...(cooling && { cooling }) } as OfficeRoomCoils } : {}
}
/** How a unit of types 2 to 4 takes its fresh air (Tableau 61): Type_Regulation 0 is standard and 1 optimised. */
function recirculationOf(records: Records, system: XmlNode): OfficeBalancedUnit['recirculation'] {
  const follows = followedBy[records.number(system, 'Type_Ventilation_Mecanique') as keyof typeof followedBy], control = (['STANDARD', 'OPTIMISED'] as const)[records.number(system, 'Type_Regulation') ?? 0], leastFreshAirUpToC = records.number(system, 'T_ENC'), allFreshAirAtC = records.number(system, 'T_ENF')
  return control && leastFreshAirUpToC !== undefined && allFreshAirAtC !== undefined && leastFreshAirUpToC <= allFreshAirAtC ? { control, leastFreshAirUpToC, allFreshAirAtC, ...(follows ? { follows, ...roomCoilsIn(records, system, follows) } : {}) } : undefined
}
/** Above which temperature of the rooms water evaporates, and for a variable flow how that flow then rises. 'NONE' without water, and undefined when a value is missing. */
function evaporationOf(records: Records, system: XmlNode, recirculation: OfficeBalancedUnit['recirculation']): OfficeBalancedUnit['evaporativeCooling'] | undefined {
  if (records.number(system, 'Type_Humidification_Ete') !== 2) return 'NONE'
  const roomsAboveC = records.number(system, 'Theta_i_base'), startsAfterK = records.amount(system, 'Delta_Theta_i_1'), overK = records.amount(system, 'Delta_Theta_i_2')
  if (roomsAboveC === undefined) return undefined
  if (recirculation?.follows !== 'FLOW') return { roomsAboveC }
  return startsAfterK === undefined || overK === undefined ? undefined : { roomsAboveC, flow: { startsAfterK, overK } }
}
function noteRecirculation({ records, approximated }: Reading, system: XmlNode, { terminals }: OfficeAirSide, { follows }: OfficeRecirculation) {
  const total = (flow: (terminal: OfficeAirSide['terminals'][number]) => number) => terminals.reduce((sum, terminal) => sum + flow(terminal), 0)
  const written = records.amount(system, 'T_aux_AN') ?? 0, share = total(terminal => terminal.freshFlowInUse ?? 0) / total(terminal => terminal.flowInUse)
  approximated.add(follows ? 'OFFICE_UNIT_BY_NEED' : 'OFFICE_RECIRCULATION')
  // The format does not say whether it is a part or a percentage.
  if (written && [written, written / 100].every(value => Math.abs(value - share) > 0.01)) approximated.add('FRESH_SHARE_CONTRADICTED')
}

function unitOf(reading: Reading, system: XmlNode, mouthsOf: (direction: Direction) => readonly XmlNode[]): OfficeBalancedUnit | undefined {
  const { records } = reading, recirculates = isRecirculating(records, system), recirculation = recirculates ? recirculationOf(records, system) : undefined
  const supply = sideOf(reading, mouthsOf('souf'), 'souf', recirculation), extract = sideOf(reading, mouthsOf('rep'), 'rep', recirculation)
  if (recirculates && !recirculation) return undefined
  const exchanger = exchangerOf(records, system), extraVentilation = extraVentilationOf(records, system), ductAmbientReductionFactor = coldAroundDucts(records, system)
  const evaporativeCooling = evaporationOf(records, system, recirculation)
  if (ductAmbientReductionFactor === undefined || ductAmbientReductionFactor > 1) return undefined
  if (!supply || !extract || !exchanger || !extraVentilation || !evaporativeCooling) return undefined
  // Annexe III refuses a unit with both (Eq. 388, AMB-388).
  if (evaporativeCooling !== 'NONE' && !records.off(system, 'Is_Prefroid')) return undefined
  noteAirTreatment(reading, system)
  if (recirculation) noteRecirculation(reading, system, supply, recirculation)
  const plain = extraVentilation === 'NONE' ? withoutExtra : (side: OfficeAirSide) => side
  return { supply: plain(supply), extract: plain(extract), ductAmbientReductionFactor, exchanger, extraVentilation, ...(recirculation ? { recirculation } : {}),
    fans: { supply: fanOf(records, system, 'souf', recirculation), extract: fanOf(records, system, 'rep', recirculation) }, evaporativeCooling, ...coilsOf(records, system) }
}

/** Whether the file has only what `OfficeVentilation` can say: balanced units of types 1 to 4 (§6.3), extraction alone and airing by hand. */
function isKnownVentilation(records: Records, systems: readonly XmlNode[], mouths: readonly XmlNode[]) {
  const kind = (system: XmlNode) => records.number(system, 'Type_Ventilation_Mecanique') ?? 0
  const link = (mouth: XmlNode) => systems.find(system => records.number(system, 'Index') === records.number(mouth, 'Id_Systeme_Mecanique'))
  return !records.any(records.group, 'Ventilation_Naturelle_Hybride_Collection', 'Emission_Rafraichissement_Direct_Collection') &&
    !records.any(records.zone, 'Puits_Climatique_Collection', 'Puits_Hydraulique_Collection') &&
    systems.every(system => [0, 1, 2, 3, 4].includes(kind(system)) && [0, 2].includes(records.number(system, 'Type_Humidification_Ete') ?? 0) && records.off(system, 'Id_Puits_Climatique', 'Id_Puits_Hydraulique')) &&
    mouths.every(mouth => {
      const system = link(mouth), direction = records.number(mouth, 'Type_Bouche_Conduit') ?? 0
      return system !== undefined && (direction === 0 || (direction === 1 && kind(system) !== 0))
    })
}

function airingOf({ records, mapped }: Reading): OfficeVentilation['airingByHand'] | undefined {
  const all = records.list(records.group, 'Aeration_Collection', 'Aeration')
  const total = (name: string) => all.reduce((sum, item) => sum + (records.amount(item, name) ?? NaN), 0), flowInUse = total('Qv_occ'), flowWhenEmpty = total('Qv_inocc')
  if (!Number.isFinite(flowInUse + flowWhenEmpty) || !all.every(item => records.off(item, 'Id_Et'))) return undefined
  if (flowInUse + flowWhenEmpty === 0) return 'NONE'
  mapped.add('AIRING_BY_HAND')
  return { flowInUse, flowWhenEmpty }
}

/**
 * AMB-585: the air inlets of the group as one. Their flows add up when only the modules differ (Eqs. 141 to 146). All groups of the zone need the same pressures (p. 150).
 */
function airInletsOf({ records, approximated }: Reading, common: Lines): Pick<OfficeVentilation, 'airInlets'> | undefined {
  const lawsOf = (each: Records) => each.list(each.group, 'Entree_Air_Collection', 'Entree_Air').map(inlet => inletLawOf(each, inlet)).filter(law => law === undefined || law.module > 0 || law.kind !== 'fixed-exterior')
  const own = lawsOf(records), shapeOf = (law: ReturnType<typeof inletLawOf>, more: object) => JSON.stringify({ ...law, module: 0, highPressureModule: 0, ...more })
  const all = [...own, ...records.others().flatMap(lawsOf)], alike = (laws: typeof own, more: object) => laws.every(law => law !== undefined && shapeOf(law, more) === shapeOf(laws[0], more))
  const [first] = own
  if (!alike(all, { reverseFlowFactor: 0 }) || !alike(own, {})) return void common.add('AIR_INLET_TYPE')
  if (first === undefined) return {}
  approximated.add('OFFICE_AIR_INLETS', own.length)
  const module = cubicMetersPerHour(own.reduce((sum, law) => sum + law!.module, 0))
  return { airInlets: first.kind === 'fixed-exterior' ? { ...first, module } : { ...first, module, highPressureModule: cubicMetersPerHour(own.reduce((sum, law) => sum + (law!.highPressureModule ?? 0), 0)) } }
}

/** The fan of a system that only draws air out. Of a system for several groups this one has its part (Eq. 642). Undefined when the outlets of another group cannot be read. */
function fanOfExtraction(reading: Reading, system: XmlNode, own: OfficeAirSide): OfficeFan | undefined {
  const { records } = reading, index = records.number(system, 'Index'), fan = { ...fanOf(records, system, 'rep'), extraW: 0 }
  const others = records.others().flatMap(other => {
    const mouths = other.list(other.group, 'Bouche_Conduit_Collection', 'Bouche_Conduit').filter(mouth => other.number(mouth, 'Id_Systeme_Mecanique') === index)
    // What is said of their outlets stands in the report of that group.
    return mouths.length ? [sideOf({ ...reading, records: other, approximated: new OfficeLines() }, mouths, 'rep')] : []
  })
  if (others.length === 0) return fan
  if (others.includes(undefined)) return undefined
  reading.approximated.add('SHARED_EXTRACTION')
  return { ...fanOfGroup(fan, [own, ...others.map(side => side!)], 0), extraW: 0 }
}

/** `common` takes the reasons that homes have too. */
function ventilationOf(reading: Reading, common: Lines): OfficeVentilation | undefined {
  const { records, mapped, approximated, blockers } = reading
  const mouths = records.list(records.group, 'Bouche_Conduit_Collection', 'Bouche_Conduit'), used = new Set(mouths.map(mouth => records.number(mouth, 'Id_Systeme_Mecanique')))
  const systems = records.list(records.zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique').filter(system => used.has(records.number(system, 'Index')))
  const isShared = servesOthers(records)
  // AMB-601: a unit of type 1 has nothing that this code could change.
  const coded = systems.filter(system => !records.off(system, 'Type_CTA_DAC')), isPlain = (system: XmlNode) => records.number(system, 'Type_Ventilation_Mecanique') === 1 && records.number(system, 'Type_CTA_DAC') === 1
  const isUnexplained = !coded.every(isPlain), isKnown = isKnownVentilation(records, systems, mouths)
  if (isUnexplained) blockers.add('OFFICE_UNIT_CODE')
  if (!isKnown) blockers.add('OFFICE_VENTILATION_SYSTEM')
  if (isUnexplained || !isKnown) return undefined
  if (coded.length) approximated.add('OFFICE_UNIT_CODE_UNUSED', coded.length)
  const mouthsOf = (system: XmlNode) => (direction: Direction) => mouths.filter(mouth => records.number(mouth, 'Id_Systeme_Mecanique') === records.number(system, 'Index') &&
    (records.number(mouth, 'Type_Bouche_Conduit') ?? 0) === (direction === 'souf' ? 1 : 0))
  const isBalanced = (system: XmlNode) => records.number(system, 'Type_Ventilation_Mecanique') === 1 || isRecirculating(records, system), balanced = systems.filter(isBalanced)
  const missing = missingSpaces(records, balanced)
  if (missing.length) return void common.add('VENTILATION_SPACE_MISSING', undefined, missing)
  const units = balanced.map(system => {
    const own = unitOf(reading, system, mouthsOf(system))
    return own && isShared(system) ? { sharedAs: 'unit-' + records.number(system, 'Index'), ...own } : own
  }), airingByHand = airingOf(reading), inlets = airInletsOf(reading, common)
  if (!inlets) return undefined
  const extractOnly = systems.filter(system => !isBalanced(system)).map((system, i) => {
    const side = sideOf(reading, mouthsOf(system)('rep'), 'rep')
    if (!records.off(system, 'Is_Rafnoc')) approximated.add('EXTRACTION_KEEPS_ITS_FLOW')
    const fan = side && fanOfExtraction(reading, system, side)
    return side && fan && { ...withoutExtra(side), id: 'extraction-' + (i + 1), fan }
  })
  if (units.some(unit => unit?.sharedAs)) mapped.add('SHARED_UNIT')
  if (units.length > 1) approximated.add('SEVERAL_UNITS', units.length)
  if (units.includes(undefined) || !airingByHand || extractOnly.includes(undefined)) return void blockers.add('OFFICE_VENTILATION_VALUES')
  mapped.add('OFFICE_VENTILATION', systems.length)
  approximated.add('OFFICE_CODES')
  const [unit = 'NONE', ...otherUnits] = units.map(own => own!)
  return { unit, ...(otherUnits.length ? { otherUnits } : {}), extractOnly: extractOnly.map(system => system!), airingByHand, ...inlets }
}

/** The hot water of the group. What several groups share is left out of all when it cannot be read for one of them. */
function hotWaterOf(reading: Reading, usage: number, areaM2: number, zoneAreaM2: number): Pick<OfficeEquipment, 'hotWater'> {
  const { approximated, inGroups } = reading, hotWater = officeHotWaterOf(reading, areaM2, assumesHeaters(usage) ? zoneAreaM2 : 'NOT_ASSUMED', code => approximated.add(code))
  if (hotWater === 'UNKNOWN') return {}
  const own = hotWater.kind === 'ELECTRIC_WITHOUT_TANK' || (hotWater.kind === 'ELECTRIC_TANKS' && hotWater.sharedAs === undefined)
  return own || inGroups?.tanks !== false ? { hotWater } : {}
}
function noteHotWater({ mapped, approximated }: Reading, hotWater: OfficeEquipment['hotWater']) {
  // The machine for everything and the boilers have the hot water in their own line.
  if (hotWater?.kind === 'TANK_OF_THE_MACHINE' || isOfBoiler(hotWater)) return
  if (!hotWater) approximated.add('HOT_WATER_NOT_COUNTED')
  else if (hotWater.kind === 'ELECTRIC_TANKS') {
    mapped.add('OFFICE_HOT_WATER', hotWater.count)
    if (hotWater.sharedAs) mapped.add('SHARED_PLANT')
  } else if (hotWater.kind === 'ELECTRIC_WITHOUT_TANK') mapped.add('OFFICE_WATER_HEATERS')
  else approximated.add('HOT_WATER_ASSUMED')
}

const notes = { ELECTRIC: 'OFFICE_HEATERS', AIR_TO_AIR: 'OFFICE_AIR_MACHINES', HEAT_NETWORK: 'OFFICE_HEAT_NETWORK', BOILER: 'OFFICE_BOILER', AIR_TO_WATER: 'OFFICE_MACHINE', AIR_TO_WATER_CIRCUITS: 'OFFICE_CIRCUITS', REVERSIBLE_AIR_TO_AIR: 'OFFICE_AIR_UNITS' } as const
const isGaps = (found: OfficeEnergyEquipment | readonly OfficeEnergyGap[]): found is readonly OfficeEnergyGap[] => Array.isArray(found)
/** The heaters of the file with all that Cep needs, or the heater that stands for them in DH. */
function heatingOf({ records, mapped, approximated, withoutCep, inGroups }: Reading, others: Parameters<typeof officeEnergyOf>[1]): OfficeEnergyEquipment {
  const found = officeEnergyOf(records, others, code => approximated.add(code))
  if (isGaps(found)) {
    for (const gap of found) withoutCep.add(gap)
    approximated.add('HEATING_REPRESENTED')
    approximated.add('OFFICE_ENERGY_NOT_COUNTED')
    return { heatingEmitter }
  }
  if (inGroups?.energy === false) {
    approximated.add('HEATING_REPRESENTED')
    approximated.add('NO_CEP_OF_GROUPS')
    return { heatingEmitter }
  }
  mapped.add(notes[found.heating!.kind])
  if (sharedHeatersOf(found.heating)) mapped.add('SHARED_PLANT')
  if ([...records.list(records.group, 'Emetteur_Collection', 'Emetteur'), ...roomsOfUnits(records)].reduce((sum, item) => sum + (records.number(item, 'Rat_s_ch') ?? 0), 0) < 0.999) approximated.add('ROOMS_WITHOUT_EMITTER')
  if (Array.isArray(found.lifts)) mapped.add('OFFICE_LIFTS_COUNTED', found.lifts.length)
  if (found.photovoltaic) mapped.add('OFFICE_PANELS')
  if (found.carParks) {
    mapped.add('OFFICE_CAR_PARKS', found.carParks.parks.length)
    for (const code of assumedOfCarParks(found.carParks)) approximated.add(code)
  }
  return found
}

/** AMB-393: the heater that stands for what the file has. */
const heatingEmitter: OfficeHeatingEmitter = { convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: 'TOTAL_SHUTOFF' }

const runOption = 'Simu/Option_Sensibilite='
function compareEnvelope({ declaration, report }: RseeImport, { approximated, blockers, inGroups }: Reading) {
  const lines = new Map([...report.approximated, ...report.dropped].map(line => [line.code as string, line.count]))
  if (['AUTOMATIC_PROTECTION', 'VENETIAN_SETTINGS', 'VENETIAN_BLIND', 'VENETIAN_SLATS', 'SECOND_PROTECTION', 'UNKNOWN_PROTECTION'].some(code => lines.has(code))) blockers.add('OFFICE_PROTECTION')
  const unread = report.unrecognised.filter(({ name }) => !inGroups || !name.startsWith(runOption))
  if (unread.length < report.unrecognised.length) approximated.add('RUN_OPTION')
  if (unread.length) blockers.add('OFFICE_CONTENT', unread.length)
  if (declaration.building.solarizedBuffers?.length) blockers.add('OFFICE_SUNLIT_SPACE')
  if (declaration.building.zones[0]!.isCooled) approximated.add('COOLING_SWITCHED_OFF')
}

/**
 * AMB-584: the six numbers of one season, as Tableau 37 (p. 240) of the 2012 method lists them: Δθop_1, Δθop_2, θop_base, Δθext_int, θei_seuil_bas and θei_seuil_haut.
 * Its Eq. 343 (p. 241) makes of them the four temperatures of Figure 62.
 */
function windowSettings(numbers: string | undefined): AutomaticOpeningSettings | undefined {
  const values = (numbers ?? '').trim().split(/\s+/).map(Number), [first, second, base, outdoorColderByK, outdoorShutAtC, outdoorOpenAtC] = values as [number, number, number, number, number, number]
  const settings = { shutAtC: base, shutsBelowC: base + second, opensAboveC: base + first, openAtC: base + first + second, outdoorShutAtC, outdoorOpenAtC, outdoorColderByK }
  return values.length === 6 && areAutomaticOpeningSettings(settings) ? settings : undefined
}

/**
 * AMB-394 and AMB-584: the windows with an automatic control, by the ids that importRsee gives. Six zeros, or no settings, stand for the default ones.
 */
function automaticWindowsOf({ records, mapped, approximated, blockers }: Reading, windows: readonly { readonly id: string, readonly aouvMaxFraction?: number }[]): (string | AutomaticWindow)[] {
  const open = new Map(windows.filter(bay => (bay.aouvMaxFraction ?? 0) > 0).map(bay => [bay.id.replace(/^.*-bay-/, ''), bay.id]))
  const bays = records.list(records.group, 'Baie_Collection', 'Baie').map((node, i) => ({ node, id: open.get(String(i + 1)) }))
    .filter(({ node, id }) => id !== undefined && records.number(node, 'Has_Gestion_Auto_Ouverture') === 1)
  const lines = { byDefault: 0, own: 0, otherNumbers: 0, unusable: 0 }
  const windowsWithControl = bays.map(({ node, id }) => {
    const written = ['Param_OuvBaie_Hiver', 'Param_OuvBaie_MiSaison', 'Param_OuvBaie_Ete'].map(name => records.text(node, name)), code = records.number(node, 'Valeur_Declaree_Defaut_Ouverture_Baie_Auto')
    const empty = written.every(numbers => /^[\s0.]*$/.test(numbers ?? '')), [heatingSeason, betweenSeasons, coolingSeason] = written.map(windowSettings)
    if (code === 1 && heatingSeason && betweenSeasons && coolingSeason) {
      lines.own++
      return { id: id!, heatingSeason, betweenSeasons, coolingSeason }
    }
    if (!empty) lines[code === 2 ? 'otherNumbers' : 'unusable']++
    lines.byDefault++
    return id!
  })
  if (lines.unusable) blockers.add('OFFICE_WINDOW_SETTINGS', lines.unusable)
  if (lines.byDefault) mapped.add('AUTOMATIC_WINDOWS', lines.byDefault)
  if (lines.own) approximated.add('AUTOMATIC_WINDOWS_OWN', lines.own)
  if (lines.otherNumbers) approximated.add('AUTOMATIC_WINDOWS_CODE', lines.otherNumbers)
  return windowsWithControl
}

/** The date of the permit, and the category of external constraint when the file has it. The date alone still says which edition holds (AMB-571). */
function filingOf({ records, approximated }: Reading, simulation: XmlNode): OfficeDhFiling | undefined {
  const date = records.text(simulation, 'Date_depot_PC') ?? '', category = ([1, 2, 3] as const).find(value => value === records.number(records.group, 'Categorie_CE'))
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || Number.isNaN(Date.parse(date))) return undefined
  if (category === undefined) approximated.add('NO_NOISE_CATEGORY')
  return { permitDepositDate: date, ...(category && { category }) }
}

/** On how few studies the DH and the Cep of a use rest. Nothing for offices. */
const fewComparedOf = (usage: UsageType) => usage === 7 ? 'TEACHING_DH_ONE_STUDY' : usage === 4 || usage === 5 ? 'SCHOOL_YEAR_NOT_COMPARED' : usage === 26 || usage === 27 ? 'CANTEEN_YEAR_NOT_COMPARED'
  : usage >= 13 && usage <= 16 ? 'RESTAURANT_YEAR_NOT_COMPARED' : isSportsUse(usage) ? 'SPORTS_HALL_YEAR_NOT_COMPARED' : usage === 3 ? undefined : 'USE_YEAR_NOT_COMPARED'
const areaOf = ({ declaration }: RseeImport) => declaration.building.zones[0]!.groups.reduce((sum, { area }) => sum + area, 0)

/**
 * Import what the Bbio and the DH of one building of offices depend on. The envelope is the one of `importRsee`, and the same options apply.
 * Offices whose DH cannot be calculated from their own declarations come back with the reasons in `blockers` and without a declaration.
 */
export function importRseeOffice(xml: string, options: RseeImportOptions = {}): RseeOfficeImport {
  const envelope = importRsee(xml, options)
  const rooms = roomsOf(envelope.report.building.usage)
  if (rooms !== 3) refuse('UNSUPPORTED_ELEMENT', (rooms ? 'This building is for ' + saidOf(rooms) + '.' : 'This building has homes.') + ' importRseeOffice reads offices, importRseeOfficeGroups every other use without homes, and importRseeSummer the DH of homes.')
  if (envelope.declaration.building.zones[0]!.groups.length > 1) {
    const blockers = new OfficeLines()
    blockers.add('OFFICE_GROUPS', envelope.declaration.building.zones[0]!.groups.length)
    return { envelope, mapped: [], approximated: [], blockers: blockers.list(), withoutCep: [] }
  }
  const ledger = new Ledger(), source = readPlant(xml, ledger), node = source.buildings[envelope.report.building.position]!, zone = zonesOf(ledger, node)[0]!
  return studyOf(envelope, source.simulation, new Records(source.input, node, zone, groupsOf(ledger, zone)[0]!), areaOf(envelope))
}

/** The ceiling fans of the group (AMB-659). */
function ceilingFansOf({ records, approximated, blockers }: Reading, notes: { readonly mapped: Lines, readonly approximated: Lines }, { zones: [zone] }: RseeImport['declaration']['building']) {
  const fans = officeFansOf({ records, ...notes }, zone!.groups[0]!, zone!)
  if (fans === 'REFUSED') blockers.add('OFFICE_CEILING_FANS')
  else if (fans.length) approximated.add('OFFICE_FANS_NOT_COMPARED')
  return fans === 'REFUSED' ? [] : fans
}

/** One group with its equipment, beside its envelope. */
function studyOf(envelope: RseeImport, simulation: XmlNode, records: Records, zoneAreaM2: number, inGroups?: AmongGroups): RseeOfficeImport {
  const reading: Reading = { records, ...(inGroups ? { inGroups } : {}), mapped: new OfficeLines(), approximated: new OfficeLines(), blockers: new OfficeLines(), withoutCep: new OfficeLines() }
  const shared = { mapped: new Lines(), approximated: new Lines(), blockers: new Lines() }
  compareEnvelope(envelope, reading)
  const declaration = globalThis.structuredClone(envelope.declaration), building = declaration.building, group = building.zones[0]!.groups[0]!
  const automaticWindows = automaticWindowsOf(reading, building.envelope.windows)
  const { usage } = building.zones[0]!, ventilation = ventilationOf(reading, shared.blockers), lighting = lampsOf(reading, usage, group.roomLighting!)
  const hotWater = hotWaterOf(reading, usage, group.area, zoneAreaM2), equipment = { ...hotWater, ...heatingOf(reading, { ...hotWater, ...(ventilation ? { ventilation } : {}) }) }
  const ceilingFans = ceilingFansOf(reading, shared, building)
  noteHotWater(reading, equipment.hotWater)
  const few = fewComparedOf(usage)
  if (few) reading.approximated.add(few)
  const inertia = inertiaOf({ ...shared, records: reading.records, shab: group.area }, { inertiaClass: group.inertiaClass, ...(group.customInertia ? { customInertia: group.customInertia } : {}) })
  for (const bay of building.envelope.windows as { hasSecondPM?: boolean, protectedAssembledSolarFactors?: { c?: object, e?: object } }[]) {
    bay.hasSecondPM ??= false
    const closed = bay.protectedAssembledSolarFactors
    if (!closed?.c || closed.e) continue
    closed.e = { ...closed.c }
    shared.approximated.add('SHUTTER_SOLAR_FACTORS')
  }
  const dhFiling = filingOf(reading, simulation)
  const lists = (kind: keyof typeof shared) => [...reading[kind].list(), ...shared[kind].list()]
  const report = { envelope, mapped: lists('mapped'), approximated: lists('approximated'), blockers: lists('blockers'), withoutCep: [] as readonly RseeOfficeNote[] }
  if (report.blockers.length || !ventilation || !inertia) return report

  const { sequential, annual, sequentialExchangeAreaRatio, annualExchangeAreaRatio } = inertia
  const officeEquipment = { ventilation, ...equipment, floorAboveGround: 0, windExposure: 'average', ...(automaticWindows.length ? { automaticWindows } : {}), ...(ceilingFans.length ? { ceilingFans } : {}),
    slowInertia: { sequential, annual, sequentialExchangeAreaRatio, annualExchangeAreaRatio } } as unknown as OfficeEquipment
  Object.assign(group, { roomLighting: lighting })
  return { ...report, withoutCep: reading.withoutCep.list(), declaration: { ...declaration, officeEquipment, ...(dhFiling ? { dhFiling } : {}), assumptions: [...declaration.assumptions,
    { inputPath: 'officeEquipment', basis: 'SOURCE_DECLARATION', source: 'RSEE thermal input, engine version ' + envelope.report.engineVersion, description: 'Lamps, ventilation, hot water, heaters and inertia as declared in the study file.' },
    ...(equipment.heating ? [] : [{ inputPath: 'officeEquipment.heatingEmitter', basis: 'CALLER_ASSUMPTION', source: 'AMB-393', description: wording.HEATING_REPRESENTED }])] } as unknown as BioclimaticDeclaration }
}

export interface RseeOfficeGroupsImport {
  /** The envelope of the whole building, for its Bbio. */
  readonly envelope: RseeImport
  /** Each group in the order of the file, with its study. A Cep needs an empty `withoutCep` in every group. When one of them has a blocker, none has a DH, because they share their air. */
  readonly groups: readonly RseeOfficeImport[]
  /** What `simulateGroups` needs besides the studies: the group that the file marks as the hall (AMB-470). */
  readonly options: Pick<GroupsOptions, 'hall'>
}

/** The envelope of one group as that of a whole building. Cooling belongs to a group (i_clim, §8.4, AMB-495). */
function envelopeOfGroup(whole: RseeImport, place: number, isCooled: boolean): RseeImport {
  const { declaration, report } = whole, { building, bbio } = declaration, zone = building.zones[0]!, group = zone.groups[place]!, { envelope: surfaces } = building
  if (zone.groups.length === 1) return whole
  const own = <T extends { groupId?: string }>(items: readonly T[]) => items.filter(item => item.groupId === group.id)
  const { sharedZoneBbio, ...rest } = bbio, [air] = [sharedZoneBbio!].flat()
  const alone = {
    ...declaration, id: group.id + '-study',
    assumptions: declaration.assumptions.filter(({ inputPath }) => !inputPath.startsWith('bbio.sharedZoneBbio') || inputPath.endsWith(`.initialHumidity[${place}].humidity`))
      .map(item => item.inputPath.startsWith('bbio.sharedZoneBbio') ? { ...item, inputPath: 'bbio.initialHumidity[0].humidity' } : item),
    building: { ...building, regulatoryReferenceSurface: { ...building.regulatoryReferenceSurface, value: group.area }, zones: [{ ...zone, isCooled, groups: [group] }],
      envelope: { ...surfaces, walls: own(surfaces.walls), windows: own(surfaces.windows), floors: own(surfaces.floors), roofs: own(surfaces.roofs),
        linearThermalBridges: surfaces.linearThermalBridges.filter(({ groupIds }) => (groupIds as readonly string[]).includes(group.id)) } },
    bbio: { ...rest, initialHumidity: own(air!.initialHumidity) }
  } as unknown as BioclimaticDeclaration
  const said = { ...report }
  delete said.fileResults
  return { declaration: globalThis.structuredClone(alone), report: said }
}

/**
 * Import a building of offices, a school, a restaurant, a shop, a library, a crèche, changing rooms, a hotel, residential care, a health establishment, an airport, industry, a school canteen, a sports hall or a building for higher education in one or several groups, for the DH of each and for the Cep. Give the declarations of all groups together to
 * `simulateGroups` with `options`: they share the air of their zone, and perhaps a ventilation unit, heaters or a tank. The envelope is the one of `importRsee`, and the same options apply.
 */
export const importRseeOfficeGroups = (xml: string, options: RseeImportOptions = {}): RseeOfficeGroupsImport => officeGroupsIn(xml, options)
/** The same of one use of a building. `onCommonPlant`: what heats its rooms also serves another use, which is not in this file. */
export function officeGroupsIn(xml: string, options: RseeImportOptions, onCommonPlant = false): RseeOfficeGroupsImport {
  const envelope = importRsee(xml, options), rooms = roomsOf(envelope.report.building.usage)
  if (!rooms) refuse('UNSUPPORTED_ELEMENT', 'This building has homes. importRseeOfficeGroups reads the uses without homes.')
  const ledger = new Ledger(), source = readPlant(xml, ledger), node = source.buildings[envelope.report.building.position]!, zone = zonesOf(ledger, node)[0]!, nodes = groupsOf(ledger, zone)
  const read = (among: AmongGroups) => nodes.map((group, i) => {
    const records = new Records(source.input, node, zone, group, onCommonPlant)
    return studyOf(envelopeOfGroup(envelope, i, records.number(group, 'Is_Climatise') === 1), source.simulation, records, areaOf(envelope), among)
  })
  const whole = read({ energy: true, tanks: true }), energy = whole.every(({ withoutCep }) => !withoutCep.length), tanks = whole.every(({ approximated }) => !approximated.some(({ code }) => code === 'HOT_WATER_NOT_COUNTED'))
  const hallGroupId = [envelope.declaration.bbio.sharedZoneBbio ?? []].flat()[0]?.hallGroupId
  return { envelope, groups: energy && tanks ? whole : read({ energy, tanks }), options: hallGroupId === undefined ? {} : { hall: { groupId: hallGroupId } } }
}
