// Which rules of the library's register `officialDifferences` this calculation knows, by their id. A test compares the two:
// a new rule in the register is in neither list, so the test fails until somebody decides.

/** Readings of the library for every calculation that the engine does not have as its own. AMB-219: people who overrule the control of a Venetian blind see night when no light falls on the window.
 * AMB-081: in a restart a boiler behind a heat pump loses nothing among the rooms for their heating. */
export const READINGS = ['venetian-blinds.day-of-an-overruled-window=the-light', 'combustion-boiler.losses-for-heating-in-a-restart=taken-off']

/** Known, for the Bbio. The engine has a field with the same id for each (`engine/src/rules.rs`), but for those with a reason and for `bridge`: that asks the engine for an option under another name, or changes what goes in. */
export const supported = {
  WINDOWS_ALL_YEAR: 'engine',
  WINDOWS_ON_RETURN: 'engine',
  WINDOWS_WITH_BOTH_SEASONS: 'engine',
  BRIDGE_HORIZONTAL_SUN: 'engine',
  NO_HORIZON_ON_WALLS: 'engine',
  AIR_BETWEEN_STOREYS: 'engine',
  ROOF_BY_SLOPE: 'engine',
  ASSUMED_SHUTTER_LIMITS: 'engine',
  COOLING_START_THRESHOLD: 'engine',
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
  BLIND_KEEPS_U_VALUE: 'bridge'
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
  ROOF_BY_SLOPE: 'engine',
  ASSUMED_SHUTTER_LIMITS: 'engine',
  HOUSE_HEIGHT_AS_ENTERED: 'engine',
  WINDOWS_TO_UNHEATED_SPACES: 'engine',
  WIND_SECTOR_LIMIT: 'engine',
  ROOF_WINDOWS_IN_WIND_SECTORS: 'engine',
  LAMPS_WARM_NEXT_HOUR: 'engine',
  COOLING_START_THRESHOLD: 'engine',
  SUMMER_SEASON_WITHOUT_COOLING: 'engine',
  SEASON_AT_8_UTC: 'engine',
  EQUIPMENT_FOLLOWS_AT_ONCE: 'engine',
  TANK_ROOM_20C: 'engine',
  HOT_WATER_AT_FULL_LOAD: 'engine',
  BOILER_ELECTRICITY_ON_ONE_LINE: 'engine',
  SMALL_HEAT_PUMP_IN_FROST: 'bridge',
  STANDBY_OF_COOLING_MODE: 'bridge',
  INVERTER_CURVE_POINTS: 'bridge',
  PANEL_TILT_AS_RADIANS: 'bridge',
  ROOM_DAYLIGHT_DIVIDED_TWICE: 'bridge',
  MEETING_ROOM_AT_500_LUX: 'bridge',
  NO_HALL_LIGHT: 'engine',
  TANK_REFILLED_COLD: 'changes nothing: hot water that runs round behind a heat pump is refused (RULE), and in a home of its own always (EQUIPMENT)',
  HOT_WATER_TIME_PER_MACHINE: 'bridge',
  CAR_PARK_DETECTED_ALL_DAY: 'bridge',
  GAS_HEATER_WITHOUT_DEFAULT_LOSS: 'bridge',
  WOOD_BOILER_LOSS_OF_2012: 'changes nothing: a wood boiler with the default loss is refused (RULE)',
  DRAW_BY_THE_SECOND_TANK: 'changes nothing: a second tank for which it matters is refused (RULE)'
}
const dh = 'only in DH'
const cep = 'only in Cep', year = 'only in DH and Cep'
/** Known to the library and not to this calculation, with the reason. A profile of the Bbio that has one is refused (RULE). */
export const unsupported = {
  OPAQUE_WINTER_FACTOR: dh, WINDOW_FACTORS_BY_SEASON: dh, SHUTTER_DAY_ENDS_AT_21_UTC: dh, BLIND_AS_IN_BBIO: dh, WINDOWS_AT_SETPOINT: dh,
  WINDOWS_FOLLOW_NIGHT: year, WINDOWS_IN_HEATING_SEASON: year, FANS_AT_SETPOINT: dh, SLOW_STORAGE_STANDS_STILL: dh,
  TANK_REFILLED_COLD: cep, NO_HALL_LIGHT: cep, DOUBLE_FLOW_AIR_MASS: dh, EXTRACT_AIR_DENSITY: dh, TANK_ROOM_20C: cep,
  HOT_WATER_TIME_PER_MACHINE: cep, CAR_PARK_DETECTED_ALL_DAY: cep, SMALL_HEAT_PUMP_IN_FROST: cep, GAS_HEATER_WITHOUT_DEFAULT_LOSS: cep, HOT_WATER_AT_FULL_LOAD: cep,
  EQUIPMENT_FOLLOWS_AT_ONCE: cep, SUMMER_SEASON_WITHOUT_COOLING: cep, STANDBY_OF_COOLING_MODE: cep, INVERTER_CURVE_POINTS: cep, PANEL_TILT_AS_RADIANS: cep, WOOD_BOILER_LOSS_OF_2012: cep, BOILER_ELECTRICITY_ON_ONE_LINE: cep, DRAW_BY_THE_SECOND_TANK: cep
}
