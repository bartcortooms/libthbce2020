// Which rules of the library's register `officialDifferences` this calculation knows, by their id. A test compares the two:
// a new rule in the register is in neither list, so the test fails until somebody decides.

/** Known, for the Bbio. The engine has a field with the same id for each (`engine/src/rules.rs`), but for the one with a reason. */
export const supported = {
  WINDOWS_ALL_YEAR: 'engine',
  BRIDGE_HORIZONTAL_SUN: 'engine',
  AIR_BETWEEN_STOREYS: 'engine',
  ROOF_BY_SLOPE: 'engine',
  ASSUMED_SHUTTER_LIMITS: 'engine',
  COOLING_START_THRESHOLD: 'engine',
  HOUSE_HEIGHT_AS_ENTERED: 'engine',
  WINDOWS_TO_UNHEATED_SPACES: 'engine',
  BLIND_KEEPS_U_VALUE: 'changes nothing: it is about automatic Venetian blinds, and a house with one is refused (VENETIAN_BLIND)'
}

/** Known, for the DH. */
export const supportedDh = {
  OPAQUE_WINTER_FACTOR: 'engine',
  NO_HORIZON_ON_WALLS: 'engine',
  BRIDGE_HORIZONTAL_SUN: 'engine',
  SHUTTER_DAY_ENDS_AT_21_UTC: 'engine',
  WINDOWS_AT_SETPOINT: 'engine',
  WINDOWS_FOLLOW_NIGHT: 'engine',
  AIR_BETWEEN_STOREYS: 'engine',
  ROOF_BY_SLOPE: 'engine',
  ASSUMED_SHUTTER_LIMITS: 'engine',
  HOUSE_HEIGHT_AS_ENTERED: 'engine',
  WINDOWS_TO_UNHEATED_SPACES: 'engine',
  FANS_AT_SETPOINT: 'changes nothing: a house with ceiling fans is refused (FANS)',
  BLIND_AS_IN_BBIO: 'changes nothing: a house with a Venetian blind is refused (VENETIAN_BLIND)',
  BLIND_KEEPS_U_VALUE: 'changes nothing: a house with a Venetian blind is refused (VENETIAN_BLIND)'
}
const dh = 'only in DH'
const cep = 'only in Cep, which this bridge does not calculate yet'
/** Known to the library and not to this calculation, with the reason. A profile of the Bbio that has one is refused (RULE). */
export const unsupported = {
  OPAQUE_WINTER_FACTOR: dh, NO_HORIZON_ON_WALLS: dh, SHUTTER_DAY_ENDS_AT_21_UTC: dh, BLIND_AS_IN_BBIO: dh, WINDOWS_AT_SETPOINT: dh,
  WINDOWS_FOLLOW_NIGHT: dh, FANS_AT_SETPOINT: dh,
  TANK_REFILLED_COLD: cep, NO_HALL_LIGHT: cep, DOUBLE_FLOW_AIR_MASS: cep, EXTRACT_AIR_DENSITY: cep, TANK_ROOM_20C: cep,
  HOT_WATER_TIME_PER_MACHINE: cep, CAR_PARK_DETECTED_ALL_DAY: cep, SMALL_HEAT_PUMP_IN_FROST: cep, GAS_HEATER_WITHOUT_DEFAULT_LOSS: cep,
  EQUIPMENT_FOLLOWS_AT_ONCE: cep, INVERTER_CURVE_POINTS: cep, PANEL_TILT_AS_RADIANS: cep
}
