// Which rules of the library's register `officialDifferences` this calculation knows, by their id. A test compares the two:
// a new rule in the register is in neither list, so the test fails until somebody decides.

/** Readings of the library for every calculation that the engine does not have as its own. AMB-219: people who overrule the control of a Venetian blind see night when no light falls on the window. AMB-499: the heat that a tank of heating water gives to a loop does not start its heaters in the same hour. AMB-315: the hot water of the last day of the year is that of the first week. AMB-168: an exchanger that no coil keeps from freezing stops in frost. What a calculation asks for itself comes after these, and counts. */
export const READINGS = ['venetian-blinds.day-of-an-overruled-window=the-light', 'tank-thermostat.water-for-a-loop=does-not-count', 'zone-schedules.last-day-of-the-year=week-1-of-january', 'balanced-ventilation-of-a-dwelling.frost-without-a-coil=stops']

/** Known, for the Bbio. The engine has a field with the same id for each (`engine/src/rules.rs`), but for those with a reason and for `bridge`: that asks the engine for an option under another name, or changes what goes in. */
export const supported = {
  WINDOWS_ALL_YEAR: 'engine',
  WINDOWS_ON_RETURN: 'engine',
  WINDOWS_WITH_BOTH_SEASONS: 'engine',
  BRIDGE_HORIZONTAL_SUN: 'engine',
  NO_HORIZON_ON_WALLS: 'engine',
  AIR_BETWEEN_STOREYS: 'engine',
  ROOF_LEAK_AT_ZONE_HEIGHT: 'engine',
  AIR_DENSITY_WITHOUT_HUMIDITY: 'engine',
  CROSSING_AS_ENTERED: 'bridge',
  ROOF_BY_SLOPE: 'engine',
  ASSUMED_SHUTTER_LIMITS: 'engine',
  COOLING_START_THRESHOLD: 'engine',
  HEATING_START_SUM: 'engine',
  HOUSE_HEIGHT_AS_ENTERED: 'engine',
  WINDOWS_TO_UNHEATED_SPACES: 'engine',
  WIND_SECTOR_LIMIT: 'engine',
  ROOF_WINDOWS_IN_WIND_SECTORS: 'engine',
  LAMPS_WARM_NEXT_HOUR: 'engine',
  SEASON_AT_8_UTC: 'engine',
  ROOM_DAYLIGHT_DIVIDED_TWICE: 'bridge',
  MEETING_ROOM_AT_500_LUX: 'bridge',
  BLIND_KEEPS_U_VALUE: 'bridge'
}

/** The engine has one rule of the library under another name. */
export const nameInEngine = id => id === 'DOUBLE_FLOW_AIR_MASS' ? 'SUPPLY_AIR_DENSITY_AT_20C' : id

/** Known, for the DH. */
export const supportedDh = {
  OPAQUE_WINTER_FACTOR: 'engine',
  WINDOW_FACTORS_BY_SEASON: 'engine',
  NO_HORIZON_ON_WALLS: 'engine',
  BRIDGE_HORIZONTAL_SUN: 'engine',
  SHUTTER_DAY_ENDS_AT_21_UTC: 'engine',
  WINDOWS_ON_RETURN: 'engine',
  WINDOWS_AT_SETPOINT: 'engine',
  WINDOWS_FOLLOW_NIGHT: 'engine',
  WINDOWS_IN_HEATING_SEASON: 'engine',
  AIR_BETWEEN_STOREYS: 'engine',
  ROOF_LEAK_AT_ZONE_HEIGHT: 'engine',
  AIR_DENSITY_WITHOUT_HUMIDITY: 'engine',
  DOUBLE_FLOW_AIR_MASS: 'engine',
  EVAPORATION_AS_PRINTED: 'engine',
  EXCHANGER_WITHOUT_BYPASS_STAYS_ON: 'bridge',
  DUCTS_LEAK_IN_EXTRA_VENTILATION: 'bridge',
  EXCHANGER_RUNS_IN_FROST: 'engine',
  NO_ASSUMED_HOT_WATER: 'bridge',
  CROSSING_AS_ENTERED: 'bridge',
  ROOF_BY_SLOPE: 'engine',
  ASSUMED_SHUTTER_LIMITS: 'engine',
  HOUSE_HEIGHT_AS_ENTERED: 'engine',
  WINDOWS_TO_UNHEATED_SPACES: 'engine',
  WIND_SECTOR_LIMIT: 'engine',
  ROOF_WINDOWS_IN_WIND_SECTORS: 'engine',
  LAMPS_WARM_NEXT_HOUR: 'engine',
  SEASON_AT_8_UTC: 'engine',
  FANS_AT_SETPOINT: 'engine',
  SLOW_STORAGE_STANDS_STILL: 'engine',
  ROOM_DAYLIGHT_DIVIDED_TWICE: 'bridge',
  MEETING_ROOM_AT_500_LUX: 'bridge',
  BLIND_AS_IN_BBIO: 'engine',
  BLIND_KEEPS_U_VALUE: 'bridge',
  HOT_WATER_AT_FULL_LOAD: 'engine',
  BOILER_HEAT_BY_SERVICE: 'engine',
  BOILER_EFFICIENCY_IN_USE: 'engine'
}
/** Known, for the Cep. `bridge`: it changes a product or a part of the building, before the engine begins. */
export const supportedCep = {
  WINDOWS_ON_RETURN: 'engine',
  WINDOWS_FOLLOW_NIGHT: 'engine',
  WINDOWS_IN_HEATING_SEASON: 'engine',
  WINDOWS_WITH_BOTH_SEASONS: 'engine',
  NO_HORIZON_ON_WALLS: 'engine',
  BRIDGE_HORIZONTAL_SUN: 'engine',
  AIR_BETWEEN_STOREYS: 'engine',
  ROOF_LEAK_AT_ZONE_HEIGHT: 'engine',
  AIR_DENSITY_WITHOUT_HUMIDITY: 'engine',
  DOUBLE_FLOW_AIR_MASS: 'engine',
  EVAPORATION_AS_PRINTED: 'engine',
  EXCHANGER_WITHOUT_BYPASS_STAYS_ON: 'bridge',
  DUCTS_LEAK_IN_EXTRA_VENTILATION: 'bridge',
  EXCHANGER_RUNS_IN_FROST: 'engine',
  NO_ASSUMED_HOT_WATER: 'bridge',
  ROOF_BY_SLOPE: 'engine',
  ASSUMED_SHUTTER_LIMITS: 'engine',
  HOUSE_HEIGHT_AS_ENTERED: 'engine',
  WINDOWS_TO_UNHEATED_SPACES: 'engine',
  WIND_SECTOR_LIMIT: 'engine',
  ROOF_WINDOWS_IN_WIND_SECTORS: 'engine',
  LAMPS_WARM_NEXT_HOUR: 'engine',
  COOLING_START_THRESHOLD: 'engine',
  HEATING_START_SUM: 'engine',
  SUMMER_SEASON_WITHOUT_COOLING: 'engine',
  SEASON_AT_8_UTC: 'engine',
  EQUIPMENT_FOLLOWS_AT_ONCE: 'engine',
  TANK_ROOM_20C: 'engine',
  TANK_EXCHANGER_BY_WHAT_IS_OWED: 'engine',
  HOT_WATER_AT_FULL_LOAD: 'engine',
  BOILER_ELECTRICITY_ON_ONE_LINE: 'engine',
  SMALL_HEAT_PUMP_IN_FROST: 'bridge',
  STANDBY_OF_COOLING_MODE: 'bridge',
  INVERTER_CURVE_POINTS: 'bridge',
  PANEL_TILT_AS_RADIANS: 'bridge',
  ROOM_DAYLIGHT_DIVIDED_TWICE: 'bridge',
  MEETING_ROOM_AT_500_LUX: 'bridge',
  NO_HALL_LIGHT: 'engine',
  TANK_REFILLED_COLD: 'engine',
  HOT_WATER_TIME_PER_MACHINE: 'engine',
  CAR_PARK_DETECTED_ALL_DAY: 'bridge',
  LIFT_TRIPS: 'bridge',
  GAS_HEATER_WITHOUT_DEFAULT_LOSS: 'bridge',
  WOOD_BOILER_LOSS_OF_2012: 'engine',
  WOOD_BOILER_IN_USE_OF_2012: 'engine',
  DRAW_BY_THE_SECOND_TANK: 'engine',
  BOILER_HEAT_BY_SERVICE: 'engine',
  BOILER_EFFICIENCY_IN_USE: 'engine'
}
const dh = 'only in DH'
const cep = 'only in Cep', year = 'only in DH and Cep'
/** Known to the library and not to this calculation, with the reason. A profile of the Bbio that has one is refused (RULE). */
export const unsupported = {
  OPAQUE_WINTER_FACTOR: dh, WINDOW_FACTORS_BY_SEASON: dh, SHUTTER_DAY_ENDS_AT_21_UTC: dh, BLIND_AS_IN_BBIO: dh, WINDOWS_AT_SETPOINT: dh,
  WINDOWS_FOLLOW_NIGHT: year, WINDOWS_IN_HEATING_SEASON: year, FANS_AT_SETPOINT: dh, SLOW_STORAGE_STANDS_STILL: dh,
  TANK_REFILLED_COLD: cep, NO_HALL_LIGHT: cep, DOUBLE_FLOW_AIR_MASS: year, EVAPORATION_AS_PRINTED: year, EXCHANGER_WITHOUT_BYPASS_STAYS_ON: year, DUCTS_LEAK_IN_EXTRA_VENTILATION: year, EXCHANGER_RUNS_IN_FROST: year, NO_ASSUMED_HOT_WATER: year, TANK_ROOM_20C: cep, TANK_EXCHANGER_BY_WHAT_IS_OWED: cep,
  HOT_WATER_TIME_PER_MACHINE: cep, CAR_PARK_DETECTED_ALL_DAY: cep, LIFT_TRIPS: cep, SMALL_HEAT_PUMP_IN_FROST: cep, GAS_HEATER_WITHOUT_DEFAULT_LOSS: cep, HOT_WATER_AT_FULL_LOAD: year, BOILER_HEAT_BY_SERVICE: year, BOILER_EFFICIENCY_IN_USE: year,
  EQUIPMENT_FOLLOWS_AT_ONCE: cep, SUMMER_SEASON_WITHOUT_COOLING: cep, STANDBY_OF_COOLING_MODE: cep, INVERTER_CURVE_POINTS: cep, PANEL_TILT_AS_RADIANS: cep, WOOD_BOILER_LOSS_OF_2012: cep, WOOD_BOILER_IN_USE_OF_2012: cep, BOILER_ELECTRICITY_ON_ONE_LINE: cep, DRAW_BY_THE_SECOND_TANK: cep
}
