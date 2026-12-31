// Which rules of the library's register `officialDifferences` this calculation knows, by their id. A test compares the two:
// a new rule in the register is in neither list, so the test fails until somebody decides.

/** Known, for the Bbio. The engine has a field with the same id for each (`engine/src/rules.rs`), but for the one with a reason. */
export const supported = {
  WINDOWS_ALL_YEAR: 'engine',
  WINDOWS_ON_RETURN: 'engine',
  BRIDGE_HORIZONTAL_SUN: 'engine',
  NO_HORIZON_ON_WALLS: 'engine',
  AIR_BETWEEN_STOREYS: 'engine',
  ROOF_BY_SLOPE: 'engine',
  ASSUMED_SHUTTER_LIMITS: 'engine',
  COOLING_START_THRESHOLD: 'engine',
  HOUSE_HEIGHT_AS_ENTERED: 'engine',
  WINDOWS_TO_UNHEATED_SPACES: 'engine',
  WIND_SECTOR_LIMIT: 'engine',
  LAMPS_WARM_NEXT_HOUR: 'engine',
  SEASON_AT_8_UTC: 'engine',
  ROOM_DAYLIGHT_DIVIDED_TWICE: 'changes nothing in homes. Where a room of offices, teaching or a canteen has daylight in a part of it, the study is refused (RULE)',
  MEETING_ROOM_AT_500_LUX: 'changes nothing in homes. Offices with a meeting room at 500 lx are refused (RULE)',
  BLIND_KEEPS_U_VALUE: 'changes nothing: it is about automatic Venetian blinds, and a home with one is refused (VENETIAN_BLIND)'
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
  LAMPS_WARM_NEXT_HOUR: 'engine',
  SEASON_AT_8_UTC: 'engine',
  FANS_AT_SETPOINT: 'engine',
  SLOW_STORAGE_STANDS_STILL: 'engine',
  ROOM_DAYLIGHT_DIVIDED_TWICE: 'changes nothing in homes. Where a room of offices or teaching has daylight in a part of it, the study is refused (RULE)',
  MEETING_ROOM_AT_500_LUX: 'changes nothing in homes. Offices with a meeting room at 500 lx and lamps that follow the daylight are refused (RULE)',
  BLIND_AS_IN_BBIO: 'changes nothing: a building with a Venetian blind is refused (VENETIAN_BLIND)',
  BLIND_KEEPS_U_VALUE: 'changes nothing: a building with a Venetian blind is refused (VENETIAN_BLIND)'
}
/** Known, for the Cep. `bridge`: it changes a product, before the engine begins. */
export const supportedCep = {
  WINDOWS_ON_RETURN: 'engine',
  WINDOWS_FOLLOW_NIGHT: 'engine',
  WINDOWS_IN_HEATING_SEASON: 'engine',
  NO_HORIZON_ON_WALLS: 'engine',
  AIR_BETWEEN_STOREYS: 'engine',
  ROOF_BY_SLOPE: 'engine',
  ASSUMED_SHUTTER_LIMITS: 'engine',
  HOUSE_HEIGHT_AS_ENTERED: 'engine',
  WINDOWS_TO_UNHEATED_SPACES: 'engine',
  WIND_SECTOR_LIMIT: 'engine',
  LAMPS_WARM_NEXT_HOUR: 'engine',
  COOLING_START_THRESHOLD: 'engine',
  SEASON_AT_8_UTC: 'engine',
  EQUIPMENT_FOLLOWS_AT_ONCE: 'engine',
  TANK_ROOM_20C: 'engine',
  HOT_WATER_AT_FULL_LOAD: 'engine',
  BOILER_ELECTRICITY_ON_ONE_LINE: 'engine',
  SMALL_HEAT_PUMP_IN_FROST: 'bridge',
  STANDBY_OF_COOLING_MODE: 'bridge',
  INVERTER_CURVE_POINTS: 'bridge',
  PANEL_TILT_AS_RADIANS: 'bridge',
  ROOM_DAYLIGHT_DIVIDED_TWICE: 'changes nothing: it is about rooms of offices, teaching and canteens, and only houses are calculated (NOT_A_HOUSE)',
  MEETING_ROOM_AT_500_LUX: 'changes nothing: it is about offices, and only houses are calculated (NOT_A_HOUSE)',
  NO_HALL_LIGHT: 'changes nothing: it is about flats, and only houses are calculated (NOT_A_HOUSE)',
  TANK_REFILLED_COLD: 'changes nothing: hot water that runs round is refused (EQUIPMENT)',
  HOT_WATER_TIME_PER_MACHINE: 'bridge',
  CAR_PARK_DETECTED_ALL_DAY: 'changes nothing: a car park is refused (EQUIPMENT)',
  GAS_HEATER_WITHOUT_DEFAULT_LOSS: 'bridge',
  WOOD_BOILER_LOSS_OF_2012: 'changes nothing: a wood boiler is refused (EQUIPMENT)',
  DRAW_BY_THE_SECOND_TANK: 'changes nothing: a second tank is refused (EQUIPMENT)'
}
const dh = 'only in DH'
const cep = 'only in Cep', year = 'only in DH and Cep'
/** Known to the library and not to this calculation, with the reason. A profile of the Bbio that has one is refused (RULE). */
export const unsupported = {
  OPAQUE_WINTER_FACTOR: dh, WINDOW_FACTORS_BY_SEASON: dh, SHUTTER_DAY_ENDS_AT_21_UTC: dh, BLIND_AS_IN_BBIO: dh, WINDOWS_AT_SETPOINT: dh,
  WINDOWS_FOLLOW_NIGHT: year, WINDOWS_IN_HEATING_SEASON: year, FANS_AT_SETPOINT: dh, SLOW_STORAGE_STANDS_STILL: dh,
  TANK_REFILLED_COLD: cep, NO_HALL_LIGHT: cep, DOUBLE_FLOW_AIR_MASS: dh, EXTRACT_AIR_DENSITY: dh, TANK_ROOM_20C: cep,
  HOT_WATER_TIME_PER_MACHINE: cep, CAR_PARK_DETECTED_ALL_DAY: cep, SMALL_HEAT_PUMP_IN_FROST: cep, GAS_HEATER_WITHOUT_DEFAULT_LOSS: cep, HOT_WATER_AT_FULL_LOAD: cep,
  EQUIPMENT_FOLLOWS_AT_ONCE: cep, STANDBY_OF_COOLING_MODE: cep, INVERTER_CURVE_POINTS: cep, PANEL_TILT_AS_RADIANS: cep, WOOD_BOILER_LOSS_OF_2012: cep, BOILER_ELECTRICITY_ON_ONE_LINE: cep, DRAW_BY_THE_SECOND_TANK: cep
}
