// What the readers of the heating and hot water of a study file share: the codes of the report, and the parts that every installation has.
import { laterPermit } from './rsee.js'
import { NoteLines, Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'
import type { RseeSummerCode, Sharing } from './rsee-summer.js'
import type { Building } from './method/core/building/types.js'

export type RseeEnergyCode = keyof typeof wording
export interface RseeEnergyNote { readonly code: RseeEnergyCode | RseeSummerCode, readonly message: string, readonly count?: number,
  /** The numbers of the unheated spaces that are missing, for `VENTILATION_SPACE_MISSING`. */
  readonly spaces?: readonly number[] }

export const wording = {
  // Carried as written.
  HEAT_PUMP: 'Air/water heat pump for heating and hot water, with its performance matrices, compressor and auxiliaries (Annexe III §8.23).',
  EXTRACT_AIR_HEAT_PUMP: 'Heat pump in each home that takes its heat from the air of the ventilation, for heating and hot water, with its performance, compressor and auxiliaries (Annexe III §16.6, AMB-374).',
  RADIATORS: 'Radiators with their spatial and temporal variation, water law, flow, pump and pipes (Annexe III §§8.1, 8.7 and 8.8).',
  ELECTRIC_HEATERS: 'Electric heaters with their spatial and temporal variation and their power (Annexe III §8.1).',
  PRESENCE_DETECTION: 'Electric heaters that follow the presence of people room by room: 0.15 K less in the setpoint of their part of the floor (Annexe III Tableau 81 and Eq. 799, AMB-183).',
  SHARED_GAS_BOILER: 'Gas boilers for all homes, outside the heated volume, that heat the radiators and a tank for hot water: their number, power, efficiencies, loss at rest and auxiliaries (Annexe III §§8.19 and 9.14, AMB-218, AMB-221 and AMB-222).',
  SHARED_WOOD_BOILER: 'Wood boilers for all homes, outside the heated volume, that heat the radiators and a tank for hot water: their number, power, efficiencies, loss at rest and auxiliaries (Annexe III §§8.19 and 9.14, AMB-280).',
  HEAT_NETWORK: 'Substation of a heat network that heats the radiators and the hot water of all homes, in a tank or at the moment of use: the number and the power, the losses, and the renewable part of the heat of the network, which stands with the building (Annexe III §8.28 and Tableau 333, AMB-251).',
  HOT_WATER_SUBSTATION: 'Substation of the heat network that heats the hot water alone, beside the one for the rooms: its number, power and losses, which count all year (Annexe III §8.28, AMB-497).',
  HEAT_PUMP_BEFORE_SUBSTATION: 'Heat pumps on the extracted air that warm the shared hot-water tank first, and the substation of the heat network after them: number, performance, limits, compressor and auxiliaries, and the place of both in the tank (Annexe III §§8.23 and 9.14, AMB-498).',
  EXCHANGER_BESIDE_TANK: 'A shared tank of heating water with an exchanger beside it that makes the hot water: its power, its flow and its pump. The tank is kept at 60 °C when it serves several homes, and at 55 °C otherwise (Annexe III §9.12 and Tableau 288, AMB-499).',
  SHARED_HEATING_PIPES: 'Heating pipes between the boilers and the homes: their length, the loss of the pipes and the pump (Annexe III §§8.9 and 8.10, AMB-218).',
  ELECTRIC_TANK: 'Hot-water tank that an electric element alone heats, with its power, thermostat and hours (Annexe III §§8.18 and 9.14).',
  WATER_HEATER: 'Heat pump water heater on outdoor or extracted air, with its performance, limits and auxiliaries (Annexe III §8.23).',
  HEATING_PUMP: 'Heat pumps on outdoor air that heat water for the rooms alone: their number, performance, operating limits, compressor and auxiliaries (Annexe III §8.23, AMB-348 and AMB-350).',
  HEATED_FLOOR: 'Heated floors with their variation in time, water law, flow, pump and pipes, also beside radiators with a circuit of their own (Annexe III §§8.1, 8.7 and 8.8, AMB-350 and AMB-635).',
  COOLED_FLOOR: 'Floors that the heat pump also cools: its performance, limits, compressor and auxiliaries in that mode, the variation in time, and the flow, pumps and pipes of the cold water. Of the departure and the return, only the one that the water law keeps is used (Annexe III §§8.2, 8.7 to 8.10 and 8.23, AMB-352).',
  ELECTRIC_EMITTER: 'One electric emitter with its own generator, for its share of the floor area (Annexe III §8.1.3.2, AMB-089).',
  HEATING_BACKUP: 'Electric backup of the heating, after the heat pump (Annexe III §8.18).',
  TANK: 'Hot-water storage with its thermostat, its hours of operation and its electric element when it has one (Annexe III §9.14).',
  CAR_PARK: 'The car parks of the project: their light, and their fans when they have any. The house carries its part by floor area (Annexe III §§10.3 and 10.4, AMB-091 and AMB-092).',
  SOLAR_PANELS: 'The solar panels on the building, or of a project with this building alone, with their inverters: number, power, temperature values, tilt and direction. Their electricity goes to all homes of the building (Annexe III chapter 12, AMB-224, AMB-225 and AMB-682).',
  SHARED_HEAT_PUMP: 'Heat pumps on outdoor air for the radiators of a whole building and a tank for its hot water: their number, performance, operating limits, compressor and auxiliaries (Annexe III §§8.23 and 9.14, AMB-226 and AMB-228).',
  BOILER_BEHIND_PUMP: 'Gas condensing boilers behind the heat pumps, for the tank or a second one and for the radiators: their number, power, efficiencies, loss at rest and auxiliaries (Annexe III §§8.19 and 9.14, AMB-227, AMB-228 and AMB-283).',
  LIFTS: 'The lifts of the building: kind, load, speed, height, floors, balance and standby. The building carries their electricity (Annexe III §10.1, AMB-202 to AMB-204).',
  SHARED_AIR_MACHINES: 'Reversible air-to-air machines that serve all flats of the building, with its indoor units: their number, performance for heating and cooling, limits, compressor and auxiliaries (Annexe III §§8.17.3.7.2 and 8.23, AMB-261).',
  AIR_UNITS: 'A reversible air-to-air machine in each home with its indoor units: its performance for heating and cooling, limits, compressor and auxiliaries (Annexe III §8.23).',
  AIR_HEATING: 'An air-to-air machine that only heats, in each home, with its indoor units: its performance, limits, compressor and auxiliaries (Annexe III §8.23, AMB-278).',
  ROOM_AND_WATER_MACHINE: 'One outdoor unit in each home that heats the air of the rooms and the tank, and cools the rooms if the file says so: its performance for each use, limits, compressor and auxiliaries. Hot water comes first in each hour (Annexe III §8.23.3.7, AMB-300 to AMB-302).',
  WOOD_STOVE: 'A wood stove with a thermostat, and electric heaters in the rooms around it and in the bathrooms: their parts of the floor, shares of the heat and powers, and the efficiency and auxiliaries of the stove (Annexe III §§8.2.4.1 and 8.22, AMB-201).',
  // Carried with a stated reading or convention.
  FILE_WITHOUT_HOT_WATER: 'The results in the file count no hot water, although the file describes taps. This calculation counts it, so its Cep cannot be compared with the one in the file (AMB-338).',
  STOVE_LEVELS: 'The file enters the stove twice, once as serving one level and once as serving two. One stove has one variation in space (Annexe III Tableau 83), so it is taken as serving two levels, with 1.4 K (AMB-201).',
  AIR_UNIT_ROOMS: 'The file gives the part of the floor of the air units and of the electric heaters, not the rooms or the number of units. Each gives all the heat of its own rooms (Annexe III §8.2.3), the heaters are taken as those of the bathrooms, and a unit serves at most 100 m² (AMB-186).',
  AIR_UNIT_CLASS: 'The file gives an air-to-air machine the emitter class of fan coils (3) and not that of air systems (4). It is used as entered: 6 minutes to warm up after a stop instead of 2 (Annexe III Tableau 216, p. 809, AMB-278).',
  CONDENSER: 'The file does not describe the heat exchange between the heat pump and the water of the tank. It takes the conventional value of a water heater (AMB-063).',
  WATER_COMPRESSOR: 'The file gives the heat pump water heater a compressor of variable speed, and it is calculated as one (Annexe III §8.23.3.7.4.2). The text supposes that a machine measured by the usual test switches on and off (Eq. 2260, p. 1288). The file is followed (AMB-243).',
  EXTRACTED_AIR_PATH: 'The lowest temperature of the extracted air behind the water heater is taken as written, also when it is 0 °C. Ducts for which the file names no unheated space run outdoors (AMB-184).',
  EXTRACT_AIR_WITHOUT_LIMIT: 'The method gives no lowest temperature for the extracted air behind a heat pump that heats the rooms and the water, so its heat is not limited by the airflow. A limit in the file has no effect. Cep may be a little too favourable (AMB-375). Ducts for which the file names no unheated space run outdoors.',
  EXTRACT_AIR_PUMP_AT_REST: 'The file says that the heat pump on extracted air uses nothing at rest. That is taken as written, because the method lets this share be 0. Its default would be 2 % of the power of the heat pump (Annexe III pp. 1451 and 1471, AMB-379).',
  EXTRACTED_AIR_ELSEWHERE: 'The file lets a heat pump water heater take its heat from the ventilation unit of other flats of the building. It gets the air, the ducts and the fan of that unit, and the air is taken to be as warm as in its own flats, because each part of the building is calculated by itself (AMB-286). If the number of the unit is a mistake in the study, Cep differs a little.',
  EXTRACTED_AIR_SHARED: 'Several water heaters take their heat from the air of one ventilation unit. Each is calculated with all the air of that unit, as Annexe III Eq. 1453 is printed. The same air can then give its heat more than once, so Cep may be a little too favourable (AMB-213).',
  CHARGE_EXCHANGER: 'The file does not describe the exchanger between the heat pump and the tank. It is 6 W/K per litre of tank (AMB-060).',
  WATER_LAW: 'The lowest departure temperature and the outdoor limit of the water law are not in the file. They are 20 °C and 15 °C, the defaults of Annexe III Tableau 95.',
  AIR_MACHINES_SHARED: 'The machines on outdoor air serve all flats. Each flat gets an equal part of their power, and the machines share each demand by their nominal power (Annexe III Eqs. 1017 to 1028). The flats are calculated as one group, so heat never goes from a flat that is cooled to one that is heated (AMB-261).',
  INDOOR_FANS: 'Indoor units with ducts have fans of their own. The power in the file is read as that of all units of the record. The cold coils are at 9 °C and also dry the air, which takes more cold (Annexe III §§8.1.3.8 and 8.3.3, AMB-262).',
  INDOOR_FANS_MODULATED: 'Indoor units with ducts have fans of their own. The power and the airflow in the file are read as those of all units of the record. The cold coil of each is only as cold as the need of the hour asks, at least 9 °C, and dries the air when it is cold enough (Annexe III Eqs. 819 and 820, AMB-270).',
  AIR_GENERATIONS: 'The indoor units hang on several machines, or on one that also serves another group of the zone. Each machine gets the need of its own units, by their part of the floor, and the groups share what it uses by what they ask (AMB-271).',
  SORTS_OF_HEATERS: 'The rooms without an indoor unit have electric heaters of two sorts. Each heats its own part of the floor (AMB-272).',
  WRITTEN_SHARES: 'Air units and electric heaters share rooms. Each gives the part of the heat that the file writes for it, divided by the sum of all of them (Annexe III Eqs. 796 to 799, AMB-303).',
  SHARES_NOT_OF_TABLE: 'The parts of the heat that the file writes for air units and electric heaters are not those of the table for this climate zone (Annexe III p. 532), or they do not add up to the whole. They are calculated as written (AMB-304).',
  PART_COOLED: 'The file cools a part of the floor. The method cools the whole group all the same, and lets the units that are there give all the cold (Annexe III Eqs. 797 and 798, AMB-305).',
  COOLING_NOT_USED: 'The machine can cool, but the file says that the building has no air conditioning. It then only heats the rooms and the water (AMB-306).',
  AUXILIARY_DEFAULT: 'The file marks the auxiliary power of the air-to-air machine as the default, and also gives a share. The default of 2 % is used, not that share (AMB-273). If the machine also cools, the calculation closest to official results takes the power at rest of the cooling mode in cooling (AMB-318).',
  AUXILIARY_ZERO: 'The file gives the heat pump a certified auxiliary power of 0, so no standby electricity is counted by the text. Its cooling mode uses code 2 for a default, so 0 is not read as a default (AMB-263). In cooling, the calculation closest to official results does count standby electricity, that of the cooling mode (AMB-318).',
  AUXILIARY_STATUS: 'Status 0 of the auxiliary power of the heat pump is read as a certified value (Annexe III §8.23.3.6.1), although one nomenclature table gives 0 for the default (AMB-090). A share of 0 beside it then means no electricity at rest, where the default would count 2 % of the power (AMB-476).',
  SHARED_ELECTRIC_GENERATOR: 'The electric emitter has a generation which the file attaches to another building. An electric generator consumes what it supplies (Annexe III Eqs. 1065 to 1070), so the house gets one of its own, with the whole power of the shared one. It keeps its own heating season. When the shared generator has a permanent connection, the text heats every building on it for as long as one of them is in its season (Eqs. 839 and 840), so the Cep can be up to about 1 % too low here. `importRseeBuildings` and `simulateBuildings` calculate such buildings together, with that season (AMB-621).',
  ROOMS_WITHOUT_EMITTER: 'The emitters of the file serve less than the whole floor. The method still heats the whole group, and lets the emitters that are there give all the heat (Annexe III Eq. 797, p. 520, AMB-258).',
  TANK_SHARE_ZERO: 'The file gives the electric element or the boiler behind the heat pump a share of 0 of the hot-water tank. That would leave the upper part of the tank without water, so the tank is calculated with four equal layers (AMB-275).',
  RADIATORS_WITH_COMPUTERS: 'Radiators that heat with computers (Annexe III §16.14). Most of the electricity of the computing counts nowhere, as the method says. Two readings of the text matter: on standby the radiators give no heat that nobody asked for (AMB-332), and each generation gives the heat of its own part of the floor (AMB-333).',
  HEATERS_JOINED: 'Electric heaters with several generations, such as one for the bathrooms. They are calculated as one with the sum of the powers. The result differs only in hours when one of them is too weak (AMB-205).',
  MACHINES_OF_HOUSES: 'The file counts one tank with its machine for each house, in one generation for all of them. Each house gets its own, instead of a part of all by demand (AMB-234). The heat that all tanks lose is shared by floor area (AMB-367).',
  WATER_HEATERS_BY_HOMES: 'The file counts one water heater, or one heat pump with its tank, for each flat in a generation that serves several groups. Each group gets those of its own flats, instead of a part of all by demand (AMB-286). The heat that all tanks lose is shared by floor area (AMB-367).',
  EMITTER_CLASS_CORRECTED: 'The class of emitters which the file gives to the heat pump is not that of a radiator, though it heats radiators: 1 is for heavy floors and 4 for air (Annexe III pp. 752 and 809). The text sets the class by the emitters, so 2 is used, that of radiators (AMB-287).',
  RADIATOR_CLASS: 'The file gives the radiators a class of variation in space that the text lists for blown air. The class is a choice of the study, so it is used as entered. Under a ceiling below 4 m it counts 0 K, and the class of radiant emitters 0.2 K, so Cep may be a little too favourable (Annexe III Tableau 82, p. 514, AMB-331).',
  WATER_BELOW_NEED: 'The heat pump makes water of one constant temperature, and that is below what the radiators need at their design point. The text calls such an installation inconsistent (Annexe III Eq. 983, p. 665). The heat pump is calculated at the temperature in the file, as Eq. 1010 says. Its COP, and so Cep, can be too favourable. Check both temperatures in the study (AMB-287).',
  ZONES_SHARE_HEATERS: 'The electric heaters of both zones of the building, or of all groups of a zone, have one generation. Each gets a part of its power by floor area, which counts only in hours when the heaters are too weak. When the file says that the generation is always connected, they have the same heating season (Annexe III Eqs. 839 and 840, AMB-206 and AMB-233).',
  SHARED_BOILER_READING: 'The file writes the efficiencies of the boilers on the lower heating value. They are divided by 1.11 (Annexe III Tableau 116). More than 100 % at part load shows that the boilers condense. The lowest water temperature in the file is not used, because the text fixes it (AMB-223).',
  WOOD_BOILER_READING: 'The file writes the efficiencies of the wood boilers on the lower heating value. They are divided by 1.08 (Annexe III Tableau 116). The electric power at part load is not in the file, so it is the default for the way in which the boiler gets its wood. The lowest water temperature in the file is not used, because the text fixes it at 70 °C (AMB-281).',
  WOOD_BOILER_DEFAULT_LOSS: 'The file gives the loss at rest of the wood boilers the status of a default. With the default as printed (Annexe III Equation 1074 and Tableau 118) the published Cep is probably far too high, because of this loss: it was 72 and 80 % too high in the two buildings of the only study compared. The calculation closest to official results takes the default of the 2012 method for boilers loaded by hand. That was found on the same study, so a close Cep confirms nothing, and the file may say that its boilers load themselves (AMB-281, AMB-339).',
  HEATER_ORDER: 'The file gives the heat pumps and the boilers behind them the same order for the rooms. The method calls one after the other. The heat pumps come first, because the file names them as the main heater of the tank and the boilers as its backup (Annexe III Tableau 291, AMB-228).',
  SOLAR_PANEL_LOSS_SIGN: 'The file writes the temperature coefficient of the solar panels as a negative number, as data sheets do: the change of power for each degree. Annexe III Tableau 327 has it as a loss, from 0 to 0.006 for each kelvin. It is used without its sign (AMB-373).',
  SOLAR_PANEL_READING: 'The file gives the kind of cells, the status of the values and the space behind solar panels as codes. The kind of cells is read in the order of the text. The other two have the codes that the text gives for the panels of a water heater (AMB-225).',
  HEAT_NETWORK_READING: 'The file writes the kind of heat network and the insulation class of the substation as numbers that the published format does not explain. 0 to 3 are read as the rows of Annexe III Tableau 247, from low-temperature water, and 1 to 4 as its columns, from class 4 to class 1. They only change the losses of the substation (AMB-252).',
  OUTDOOR_PLANT: 'The shared boilers, a tank, or pipes outside the heated volume, for which the file names no unheated space. They are taken to stand outdoors (AMB-223, AMB-330).',
  CAR_PARK_DETECTION: 'Hours of presence detection in a car park. They are assumed to be pairs of a first and a last hour, as the text writes such hours (Annexe III p. 1331, AMB-091). The file does not say so, and results printed in such files look like those of detection at every hour. The light of the car park, and so Cep, can be higher here.',
  CAR_PARK_VENTILATION: 'A ventilated car park. Its fans follow Annexe III §10.3 as printed, but no real study with one has been set beside the result.',
  LATER_PERMIT: laterPermit,
  LIGHTING_POWER: 'The file writes a lighting power which is not the 1 W/m² that this library uses for a dwelling in every mode (Annexe III §7.1.3). The lighting is that of the method.',
  HEAT_PUMPS_OF_HOMES: 'Homes of one group with heat pumps of several sorts, each with its own tank. The group has one temperature. The radiators of each sort give their part of the heat by the floor area that they serve (Annexe III Eqs. 797 and 810), and each heat pump works for its own radiators and taps (AMB-431).',
  // No Cep.
  PERMIT_DATE: 'The date of the building permit is missing, or before 2022, when these rules did not apply yet. Cep needs the edition of the regulation. Pass permitDepositDate when the file holds none.',
  HEATING_SYSTEM: 'Heating or hot water other than one shared air/water heat pump on outdoor air or on extracted air, with at most one electric backup and one separate electric generator, or one gas condensing boiler in each home that also heats the water without a tank, or electric heaters, also radiators with computers, or one reversible air-to-air machine in each home with heat pump water heaters, or gas condensing boilers or wood boilers outside the heated volume, or the substation of a heat network, that heat a whole building and a tank for its hot water, or heat pumps on outdoor air that only heat floors or radiators, or that do so with a tank, alone, with electric backups, or with gas condensing boilers behind them outside the heated volume, or one wood stove in a house with electric heaters and a heat pump water heater.',
  UNLIKE_HEAT_PUMPS: 'Homes of one group with different heat pumps for heating and hot water, which are not one heat pump with one tank and radiators in each home. Or homes with other emitters beside such radiators, or that share their heat pump with another group (AMB-431).',
  HEATING_EMITTERS: 'Emitters other than radiators on the heat pump or the boiler, or than floors on a heat pump that only heats, with a heat pump also beside electric heaters that blow or radiate, or electric heaters that blow or radiate and together serve the whole floor. Or emitters whose values are missing or contradict each other, or radiators with presence detection. Or several sets of radiators that differ in more than their size (AMB-276). Or radiators with computers that are not entered as wall heaters of class B3 which radiate (Annexe III page 1667). Or a wood stove without a thermostat, for more than 100 m², or with other shares than those of Annexe III page 533.',
  HEATING_CIRCUIT: 'A heating circuit with branches between groups, or with missing or contradicting values. Or homes with their own radiators for unequal parts of the floor, on a variable flow with a minimum: the mean home does not follow that (AMB-208).',
  AIR_CONDITIONED: 'Air conditioning other than by indoor units that are the same everywhere, but for the power of their fans, and share no room with a heater. Or units whose values are missing, or whose fans are set by hand.',
  HEATING_PROGRAMME: 'A programme for heating or cooling, or a generation control which is not recognised.',
  WATER_TOO_COOL: 'The boiler makes water of one constant temperature, and that is below what the radiators need at their design point. The text does not allow this, and a constant temperature is only calculated for heat pumps (Annexe III Eq. 983, p. 665, with pp. 597 and 618).',
  EMITTER_CLASS: 'The class of emitters which the file gives to the heat pump does not match the emitters that it heats or cools: 1 is for heavy floors, 2 for radiators, 3 for fan coils and the default for water, 4 for air (Annexe III Tableau 216, p. 809, AMB-178).',
  HEAT_PUMP_VALUES: 'Performances, limits, compressor or auxiliaries of the heat pump which are missing or in a form which is not carried. A table of performance must have the rows and columns that Annexe III prints for its use and its air (figures 117, 118, 126, 132 and 133, tableaux 364 and 372).',
  WATER_HEATER_VALUES: 'Performance, limits, compressor, auxiliaries or air of the heat pump water heater which are missing or in a form which is not carried. A table of performance must have the rows and columns that Annexe III prints for its air: 7 and 5 for outdoor air (figure 126), 7 and 6 for extracted air (figure 127).',
  EXTRACTED_AIR_BALANCED: 'A heat pump on the stale air of balanced ventilation. Whether it gets the air before or behind the heat exchanger changes the result, and neither the text nor the file says which.',
  EXTRACTED_AIR_UNITS: 'A heat pump on extracted air from a ventilation unit whose ducts differ in class or insulation. What the air loses on its way to the machine depends on both, and a mean does not follow it (AMB-189).',
  SHARED_BOILER_VALUES: 'Values of the shared gas or wood boilers, heat pumps or substation, of their pipes or of their hot-water loop which are missing or in a form which is not carried, or pipes that also serve another building. `importRseeBuildings` reads buildings on one plant together.',
  TANK_CONTROL: 'Hot-water tank control or electric element with missing values, or a setpoint other than 55 °C.',
  ZONES_SHARE_PLANT: 'A tank, a boiler or a heat pump serves several zones or groups. Its hours depend on the needs of all together (AMB-206 and AMB-233). Only electric heaters are read for several, water heaters that both zones use by their floor area (AMB-347), heat pumps that only heat the rooms (AMB-350), and gas boilers, wood boilers or heat pumps with a tank for all homes of the building.',
  AIR_UNIT_COIL: 'Balanced ventilation with a coil on hot water, a coil with missing values, or a humidifier. It works in winter, and its energy is not calculated for homes yet. An electric coil is. DH does not depend on it (AMB-433).',
  HOT_WATER_NETWORK: 'A hot-water loop, another network that several homes or groups share, or the substation of a heat network that heats the water and not the rooms. It is read for DH, and for Cep only behind gas boilers, wood boilers, heat pumps or a heat network for the heating and hot water of the whole building.',
  HOT_WATER_PIPES_OUTSIDE: 'Hot-water pipes to the taps that run outside the heated volume, with missing values or behind other equipment than heat pumps that heat the rooms and the water. DH leaves them out, because what they lose there warms no room. Cep would need it (AMB-266).',
  ELECTRICITY_PRODUCTION: 'Solar panels that the project shares out among its buildings (Annexe III Eq. 2525), or those of a row of houses or of homes in several groups.',
  SOLAR_PANEL_VALUES: 'Solar panels with missing values, with values in a form which is not carried, with obstacles around them, or several sorts of panels behind one inverter.',
  SHARED_SERVICES: 'An escalator. Its electricity goes to every zone it serves (Annexe III §10.2). This library does not calculate it.',
  LIFT_VALUES: 'A lift with values which are missing or not recognised, or one for which the method has no numbers: in a house, or between two levels only (Annexe III §10.1).',
  CAR_PARK_VALUES: 'A car park with values which are missing or not recognised.',
  PROJECT_AREAS: 'The project has a car park, which its zones share by floor area, and the area or the use of a zone is missing.',
  FANS_BESIDE_HEATING: 'Ceiling fans beside a stove or another heating with which this library does not calculate them (AMB-106).',
  EQUIPMENT_VALUES: 'Equipment values which this library refuses together.'
} as const

export class Lines extends NoteLines<RseeEnergyCode> { constructor() { super(wording) } }

export interface Reading { readonly records: Records, readonly mapped: Lines, readonly approximated: Lines, readonly blockers: Lines, /** Homes described together. */ readonly homes: number, /** Whether they are flats. */ readonly flats: boolean, /** The living area of all of them, m². */ readonly area: number, /** What the zone shares with the other one of its building. */ readonly sharing?: Sharing }
export interface Names { readonly id: string, readonly buildingId: string, readonly zoneId: string, readonly groupId: string, readonly generationId: string, readonly generatorId: string }

export const file = 'RSEE thermal input'
export const statuses = ['CERTIFIED', 'JUSTIFIED'] as const
export const programmes = ['PERMANENT', 'NIGHT_ONLY', 'DAY_ONLY'] as const
export const positive = (value: number | undefined): value is number => value !== undefined && value > 0
export const zone = (value: number | undefined) => value !== undefined && Number.isInteger(value) && value >= 1 && value <= 4

/** The record of a heat pump on extracted air with a tank (Annexe III §16.6), named after its maker as the method names it. */
export const extractPump = 'T5_Nibe_PAC_AirExtrait_Eau'
export const heaterName = 'Generateur_Effet_Joule'
export const tanksOf = (records: Records, generation: XmlNode | undefined) => records.list(generation, 'Production_Stockage_ECS_Collection', 'Production_Stockage')

/** The electric generators of a generation, or undefined when it holds any other. */
export function heatersOf(records: Records, generation: XmlNode | undefined, count = 1): XmlNode[] | undefined {
  const all = records.child(generation, 'Generateur_Collection')?.children ?? []
  const usable = all.every(item => item.name === heaterName && records.number(item, 'Rdim') === count && records.number(item, 'Id_Fou_Gen') === 1 && positive(records.number(item, 'Pmax')))
  return usable ? [...all] : undefined
}

export const pipesOf = (records: Records, emitter: XmlNode | undefined) => records.child(emitter, 'Distribution_Groupe_Chaud')

/** The generations of the building. */
export function generationsOf(records: Records): XmlNode[] {
  const index = records.number(records.building, 'Index')
  return records.list(records.input, 'Generation_Collection', 'Generation').filter(item => index !== undefined && records.number(item, 'Id_Bat') === index)
}

/** The generation behind an emitter, when no pipes run between groups on the way (Annexe III Tableau 100). */
export function generationOf(records: Records, emitter: XmlNode | undefined, generations: readonly XmlNode[], side: 'Chaud' | 'Froid' = 'Chaud') {
  const link = records.number(records.child(emitter, 'Distribution_Groupe_' + side), 'Id_Dist_1re')
  const branch = records.list(records.input, `Distribution_Intergroupe_${side}_Collection`, 'Distribution_Intergroupe_' + side)
    .find(item => link !== undefined && records.number(item, 'Index') === link)
  if (!branch || !records.off(branch, 'Lvc_Prim', 'Lhvc_Prim', side === 'Chaud' ? 'Pcirc_Prim_Ch' : 'Pcirc_Prim_Fr')) return undefined
  return generations.find(item => records.number(item, 'Index') === records.number(branch, 'Id_Gen'))
}

/** Classe_Variation_Spatiale_Chaud in the order of Annexe III Tableau 82. */
export const spatialClasses = ['A', 'B1', 'B2', 'B3', 'C'] as const

/** Without a measured value (status 2) a heater has the default of Tableau 87: 1.8 K when its regulation can stop all heat, and 2 K when it cannot (p. 518, codes p. 1667). */
function defaultControlOf(records: Records, emitter: XmlNode, written: number | undefined, side: 'Chaud' | 'Froid' = 'Chaud') {
  const place = records.number(emitter, 'Couple_Regulateur_Emetteur_' + side), shutoff = place === 0 ? 'NO_TOTAL_SHUTOFF' as const : place === 1 ? 'TOTAL_SHUTOFF' as const : undefined
  // A written value that is not that default says something else.
  return shutoff && (!written || written === (shutoff === 'TOTAL_SHUTOFF' ? 1.8 : 2)) ? { status: 'SOURCE_DEFAULT' as const, shutoff } : undefined
}

/** The variation in time by its status (Annexe III §8.1.3.1.6). The method adds 0.5 K to a justified value, and writes that of cooling as negative. */
export function temporalControlOf(records: Records, emitter: XmlNode, side: 'Chaud' | 'Froid') {
  const status = statuses[records.number(emitter, 'Statut_Variation_Temporelle_' + side) ?? -1], written = records.number(emitter, side === 'Chaud' ? 'Delta_Temp_vt_ch' : 'Delta_Temp_vt_fr')
  if (side === 'Chaud' && records.number(emitter, 'Statut_Variation_Temporelle_Chaud') === 2) return defaultControlOf(records, emitter, written)
  if (side === 'Froid' && records.number(emitter, 'Statut_Variation_Temporelle_Froid') === 2) return defaultControlOf(records, emitter, written === undefined ? undefined : Math.abs(written), side)
  if (!status || written === undefined || (side === 'Chaud' && written < 0)) return undefined
  const kelvin = side === 'Chaud' ? written : -Math.abs(written)
  return status === 'CERTIFIED' ? { status, variationK: kelvin } : { status, measuredVariationK: kelvin }
}

/** What both emitters declare, or undefined when one value is missing or not carried. `energy` is the share of the heat of its rooms that it must give. */
export function emissionOf(records: Records, emitter: XmlNode, share = records.number(emitter, 'Rat_s_ch'), energy = 1, typology = 2) {
  const spatialClass = spatialClasses[(records.number(emitter, 'Classe_Variation_Spatiale_Chaud') ?? 0) - 1]
  const temporalControl = temporalControlOf(records, emitter, 'Chaud')
  // Typology 2 is a wall emitter which radiates, with 0.70 of its heat by convection in Tableau 85. So are hot-water radiators.
  if (records.number(emitter, 'Is_emetteur_chaud') !== 1 || records.number(emitter, 'Typologie_Emetteur_Chaud') !== typology || !spatialClass || !temporalControl ||
      !positive(share) || records.number(emitter, 'Rat_t_ch') !== energy ||
      !records.off(emitter, 'Per_dos', 'Carac_Haut_Plafond', 'Is_emetteur_froid')) return undefined
  return { share, emission: { spatialClass, ceilingBand: 'BELOW_4' as const, temporalControl } }
}

export const matrixOf = (text: string | undefined) => (text ?? '').split(';').map(row => row.trim().split(/\s+/).filter(Boolean).map(value => Number(value.replace(',', '.'))))

/** The end of the field names of a machine: heating, cooling or hot water of a shared one, or a water heater of its own. */
export type Mode = '_Ch' | '_Fr' | '_Ecs' | ''

/**
 * One performance mode as three matrices: COP or EER, absorbed power in kW and the status of each value.
 * `size`: the rows and columns that the text prints for this machine. Which temperature a column of a table of another size stands for is not known, so such a table has no values.
 */
export function tables(records: Records, machine: XmlNode, mode: Mode, size: readonly [rows: number, columns: number], coefficient = 'Performance' + mode) {
  const read = (name: string) => matrixOf(records.text(machine, name + mode))
  const cop = matrixOf(records.text(machine, coefficient)), power = read('Pabs'), status = read('COR')
  const fits = (table: readonly (readonly number[])[]) => { const rows = table.filter(row => row.length); return rows.length === size[0] && rows.every(row => row.length === size[1]) }
  if (![cop, power, status].every(fits)) return () => undefined
  return (row: number, column: number) => {
    const values = { cop: cop[row]?.[column], watts: 1000 * (power[row]?.[column] ?? 0), status: statuses[(status[row]?.[column] ?? 0) - 1] }
    return positive(values.cop) && positive(values.watts) && values.status ? { cop: values.cop, watts: values.watts, status: values.status } : undefined
  }
}

/** Without measured values: the declared pivot, or the default COP with the declared power (Annexe III §8.23.3.1). */
export function pivotOf(records: Records, machine: XmlNode, mode: Mode) {
  const choice = records.number(machine, 'Statut_Val_Pivot' + mode), cop = records.number(machine, 'Val_Cop' + mode)
  const watts = 1000 * (records.amount(machine, 'Val_Pabs' + mode) ?? 0)
  if (!positive(watts)) return undefined
  if (choice === 1 && positive(cop)) return { kind: 'DECLARED_COP', declaredCopPivot: cop, absorbedPowerPivotW: watts }
  return choice === 2 ? { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: watts } : undefined
}

export function limitsOf(records: Records, machine: XmlNode, mode: Mode) {
  const selector = ['NONE', 'EITHER', 'BOTH'][records.number(machine, 'Lim_Theta' + mode) ?? 0]
  const outdoor = records.number(machine, 'Theta_Min_Am' + mode), water = records.number(machine, 'Theta_Max_Av' + mode)
  if (!selector || selector === 'NONE') return selector && { selector }
  if (outdoor === undefined || water === undefined) return undefined
  return { selector, minimumOutdoorAirC: outdoor, [mode === '_Ch' ? 'maximumDepartureWaterC' : 'maximumDownstreamWaterC']: water }
}

/** The classes of emitters of Tableau 216. The start-up loss of the machine depends on them. */
const emitterClasses: readonly number[] = [1, 2, 3, 4]
/** Whether the machine has one of the classes that `fitting` lists for its emitters. A class that Tableau 216 does not know is for `compressorIn`. */
export function fitsEmitters({ records, blockers }: Reading, machine: XmlNode, mode: Mode, fitting: readonly number[]) {
  const given = records.number(machine, 'Typo_Emetteur' + mode)
  if (given === undefined || !emitterClasses.includes(given) || fitting.includes(given)) return true
  blockers.add('EMITTER_CLASS')
  return false
}

/** Annexe III §8.23.3.6.3: on and off, or continuous down to a lowest load. `declared` names the field which says that the file gives it. */
export function compressorIn(records: Records, machine: XmlNode, mode: Mode, declared: string, emitterTypology = records.number(machine, 'Typo_Emetteur' + mode)) {
  const known = records.number(machine, declared), kind = records.number(machine, 'Fonctionnement_Compresseur' + mode)
  // 2 is the default (p. 1451). On and off has no value of its own, so nothing is missing then. For a compressor of variable speed the text does not say what holds.
  if ((known !== 1 && (known !== 2 || kind !== 2)) || emitterTypology === undefined || !emitterClasses.includes(emitterTypology)) return undefined
  if (kind === 2) return { kind: 'ON_OFF', emitterTypology }
  const continuous = kind === 1 ? continuousIn(records, machine, mode) : undefined
  return continuous && { kind: 'VARIABLE', emitterTypology, continuous }
}

/** Statut_fonct_continu of a compressor of variable speed (pp. 751, 809 and 810): 0 certified, 1 justified, 2 the default. */
export function continuousIn(records: Records, machine: XmlNode, mode: Mode) {
  const status = records.number(machine, 'Statut_Fonctionnement_Continu' + mode)
  if (status === 2) return { status: 'SOURCE_DEFAULT' }
  const lowest = records.number(machine, 'LRcontmin' + mode), ratio = records.number(machine, 'CCP_LRcontmin' + mode)
  if (!statuses[status ?? -1] || !positive(lowest) || !positive(ratio)) return undefined
  return { status: statuses[status!], minimumLoadingRatio: lowest, copRatioAtMinimum: ratio }
}

/** The compressor of a machine that only heats water. No emitter is involved: the 26 min of Tableau 216 are for hot water. */
export function waterCompressorIn(records: Records, machine: XmlNode) {
  const kind = records.number(machine, 'Fonctionnement_Compresseur')
  // 2 is the default. As in `compressorIn`, on and off has no value of its own that could be missing.
  const declared = records.number(machine, 'Valeur_Declaree_Defaut')
  if (declared !== 1 && !(declared === 2 && kind === 2)) return undefined
  if (kind === 2) return { compressorControl: 'ON_OFF' }
  const continuous = kind === 1 ? continuousIn(records, machine, '') : undefined
  return continuous && { compressorControl: 'VARIABLE', continuous }
}

/** Statut_Taux (AMB-090): 0 certified, 1 justified. The text gives 2 and 3 for a default, but also 2 for a declared value, which is then not carried. */
export function auxiliariesOf({ records, approximated }: Reading, machine: XmlNode, mode: Mode) {
  const status = records.number(machine, 'Statut_Taux' + mode), ratio = records.amount(machine, 'Taux' + mode)
  if (status === 3 || (status === 2 && !positive(ratio))) return { status: 'SOURCE_DEFAULT' }
  // An entered share can be 0: the text lets it be from 0 to 1 (§8.23.3.6.1, p. 808, AMB-476).
  if (!statuses[status ?? -1] || ratio === undefined) return undefined
  if (status === 0) approximated.add('AUXILIARY_STATUS')
  return { status: statuses[status!], ratio }
}

/**
 * The share of the cooling mode itself, as entered (AMB-318). Nothing for a default, whatever number stands beside it, or for what is no share.
 * The record of a machine for rooms and hot water has no such field: an entered share is then that of the whole machine (AMB-560).
 */
export function auxiliariesOfCooling({ records }: Reading, machine: XmlNode) {
  if (records.number(machine, 'Statut_Taux_Fr') === undefined && statuses[records.number(machine, 'Statut_Taux_Ch') ?? -1]) return { idleRatio: { status: 'THAT_OF_THE_MACHINE' } }
  const status = statuses[records.number(machine, 'Statut_Taux_Fr') ?? -1], ratio = records.amount(machine, 'Taux_Fr')
  return status && ratio !== undefined && ratio >= 0 && ratio <= 0.9 ? { idleRatio: { status, ratio } } : {}
}

/** Statut_Delta_Theta of Annexe III §9.14: 1 entered, 2 the default of 2 K. */
export function hysteresisOf(records: Records, tank: XmlNode, name: 'Base' | 'Appoint') {
  const status = records.number(tank, 'Statut_Delta_Theta_' + name), kelvin = records.amount(tank, 'Delta_Theta_' + name.toLowerCase())
  if (status === 2) return { status: 'SOURCE_DEFAULT_2K' }
  return status === 1 && kelvin !== undefined ? { status: 'ENTERED', kelvin } : undefined
}

/**
 * The share of a tank that its second heater warms. In a file `Statut_faux` is 0 for the default of a half, whatever number stands beside it, and 1 for an entered share (AMB-496).
 * An entered share of 0 leaves the two upper layers without water. The tank then has its four equal layers, which are those of the default too (p. 1091, AMB-275).
 */
function heatedShareOf(records: Records, tank: XmlNode) {
  const status = records.number(tank, 'Statut_faux'), fraction = records.number(tank, 'f_aux')
  if (status === 0) return { share: { status: 'SOURCE_DEFAULT_HALF' }, zero: false }
  if (status !== 1 || fraction === undefined || fraction < 0) return undefined
  return { share: fraction === 0 ? { status: 'SOURCE_DEFAULT_HALF' } : { status: 'ENTERED', fraction }, zero: fraction === 0 }
}

/** Where the second heater of a tank stands, and its thermostat and hours. */
export function backupControlOf({ records, approximated }: Reading, tank: XmlNode) {
  const zones = [records.number(tank, 'z_appoint'), records.number(tank, 'z_reg_appoint')]
  const relativeHeight = records.amount(tank, 'hech_appoint'), programming = programmes[records.number(tank, 'type_gest_th_appoint') ?? -1]
  const hysteresis = hysteresisOf(records, tank, 'Appoint'), heatedFraction = heatedShareOf(records, tank)
  if (!zones.every(zone) || relativeHeight === undefined || !programming || !hysteresis || !heatedFraction) return undefined
  if (heatedFraction.zero) approximated.add('TANK_SHARE_ZERO')
  return { zone: zones[0], sensorZone: zones[1], relativeHeight, programming, hysteresis, heatedFraction: heatedFraction.share, source: file, basis: 'ACTUAL_DECLARATION' }
}

function elementOf(reading: Reading, tank: XmlNode, id: string) {
  const { records } = reading, elements = records.child(tank, 'Source_Ballon_Appoint_Collection')?.children ?? [], element = elements[0]
  const power = records.number(element, 'Pmax'), control = backupControlOf(reading, tank)
  if (elements.length !== 1 || element!.name !== 'Source_Ballon_Appoint_Effet_Joule' || records.number(element, 'Rdim') !== 1 || !positive(power) || !control) return undefined
  return { kind: 'INTEGRATED_TANK_JOULE_BACKUP', generatorId: id + '-tank-element', nominalPowerW: 1000 * power, identicalGenerators: 1, ...control }
}

/** How the tank is warmed: its thermostat, its hours and the electric element when it has one. With `boiler`, its second heater is one that the caller reads. */
export function tankControlOf(reading: Reading, tank: XmlNode, id: string, boiler = false, /** Another one is only that of a tank of heating water (Table 288, AMB-499). */ setpointC = 55) {
  const { records, mapped, blockers } = reading, type = records.number(tank, 'Type_prod_stockage'), maximum = records.number(tank, 'Theta_Max'), relativeHeight = records.amount(tank, 'hech_base')
  const programming = programmes[records.number(tank, 'type_gest_th_base') ?? -1], hysteresis = hysteresisOf(records, tank, 'Base'), sensor = records.number(tank, 'z_reg_base')
  const element = type === 1 && !boiler ? elementOf(reading, tank, id) : undefined
  if (records.number(tank, 'Theta_Cons') !== setpointC || !positive(maximum) || relativeHeight === undefined || !programming || !hysteresis || !zone(sensor) ||
      (type === 1 && !boiler && !element)) return void blockers.add('TANK_CONTROL')
  mapped.add('TANK')
  return { element, maximumTemperature: maximum + 273.15, relativeHeight, controller: { baseSensorZone: sensor, programming, hysteresis } }
}

/**
 * Type_Pgrm_Ch of Annexe III Tableau 92, and Idraccord_Reseau_Gen of §8.4.2, for what heats the rooms. That of the water heaters has no effect (AMB-214).
 * `needed` is the mean temperature of the water that the radiators ask for. A constant temperature is calculated for heat pumps alone (AMB-287). Elsewhere, below the highest one that they need the text does not allow it (Eq. 983).
 */
export function programmeOf({ records, blockers }: Reading, generation: XmlNode, needed?: number, constantCalculated = false) {
  const kind = ['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'OPTIMIZER'][(records.number(records.group, 'Type_Pgrm_Ch') ?? 0) - 1]
  const connection = ['ISOLATABLE', 'PERMANENT'][records.number(generation, 'Idraccord_Reseau_Gen') ?? 0]
  const control = records.number(generation, 'Type_Gestion_Chaud_Gen'), constant = control === 1 ? records.number(generation, 'Theta_Wm_Ch') : undefined
  if (!constantCalculated && needed !== undefined && constant !== undefined && constant < needed) return void blockers.add('WATER_TOO_COOL')
  if (!kind || !connection || (control !== 2 && !(constantCalculated && positive(constant)))) return void blockers.add('HEATING_PROGRAMME')
  return { kind, connection }
}

export type HotWater = { readonly system: { readonly emitter?: object, readonly secondary?: object, readonly generator?: object, readonly tank: Readonly<Record<string, unknown>>,
  readonly tanksPerHome?: number, readonly others?: readonly { readonly generator?: object, readonly tank: Readonly<Record<string, unknown>> }[] } }
/** The parts of the Th-D study which are read here. `importRseeSummer` wrote them. */
export interface SummerStudy {
  readonly building: Building
  readonly assumptions: readonly { readonly inputPath: string }[]
  readonly installation: {
    readonly house: { readonly dh: { readonly siteAltitude: number, readonly floorAboveGround: number, readonly windExposure: string,
      readonly bayOpenings: 'NONE' | { readonly bayIds: readonly string[], readonly initialTemperatureOnlyRatios?: unknown } } }
    readonly components: readonly { readonly id: string }[]
  }
}

/** AMB-034: the year starts with 19 °C in the air and 18 °C in the mass. */
export const roomsAtStart = { endHour: 0, air: 292.15, resolution: 292.15, mass: 291.15 }

/** An installation as it was read, for the study. */
export interface Installed {
  readonly programme: { readonly kind: string, readonly connection: string }
  readonly equipment: { readonly heating: string, readonly domesticHotWater: string, readonly cooling?: string }
  /** What the group shares with another is all in these components, and `simulateGroups` divides it. */
  readonly sharesRead?: boolean
  readonly services: { readonly HEATING: string, readonly DOMESTIC_HOT_WATER: string, readonly COOLING?: string }
  /** That the pipes to the taps outside the heated volume are in it, if there are any. */ readonly pipesOutside?: true
  /** What the assumptions of the study say of each component. */
  readonly described: readonly string[]
  /** The components with their state at the start, and what the state of the house has for them. */
  readonly start: (study: SummerStudy) => { readonly components: readonly object[], readonly state?: object }
}
