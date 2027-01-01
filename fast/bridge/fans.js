// Ceiling fans, for the DH and the Cep.
import { raw } from './layout.js'
import { refuse } from './refusal.js'

const KELVIN = 273.15
const FAN = new Set(['kind', 'fanTypeId', 'groupId', 'count', 'mounting', 'usage', 'servedRoom', 'servedRooms', 'maxFlow', 'maxPower', 'flowStatus', 'powerStatus',
  'period', 'undividedDayNightPremises', 'control', 'thresholds', 'absoluteTrigger', 'declaration'])
const placeIn = (list, value) => {
  refuse(!list.includes(value), 'FANS', String(value))
  return list.indexOf(value)
}
const PROVEN = ['CERTIFIED', 'JUSTIFIED', 'DECLARED']

/** One type of fan, with the area of the rooms that it hangs in. */
function fanOf(fan, homes) {
  refuse(fan.kind !== 'RESIDENTIAL_CEILING_FAN' || !['INDIVIDUAL_HOUSE', 'COLLECTIVE_HOUSING'].includes(fan.usage), 'FANS', fan.kind)
  for (const name of Object.keys(fan)) refuse(!FAN.has(name), 'UNKNOWN_FIELD', name)
  const { count, servedRooms = [fan.servedRoom], thresholds = {}, absoluteTrigger } = fan
  const { stopDrop = 0, maximumRise = 0, startRise = 0 } = thresholds
  return [homes * count, homes * servedRooms.reduce((sum, { area }) => sum + area, 0), placeIn(['NIGHT', 'DAY', 'DAY_NIGHT'], fan.period), placeIn(['MANUAL', 'THERMOSTAT', 'FULLY_AUTOMATIC'], fan.control),
    stopDrop, maximumRise, startRise, absoluteTrigger === undefined ? 0 : absoluteTrigger - KELVIN, fan.maxPower, placeIn(PROVEN, fan.powerStatus), fan.maxFlow, placeIn(PROVEN, fan.flowStatus)].map(raw)
}

/** The same for offices, teaching, canteens and sports halls, whose fans are for the day. */
export const officeFansOf = (fans = []) => [fans.length, ...fans.flatMap(({ count, roomsAreaM2, control, differences = {}, startsAtC = 0, maxPowerW, powerStatus, maxFlowM3PerHour, flowStatus }) =>
  [count, roomsAreaM2, 1, placeIn(['MANUAL', 'THERMOSTAT', 'FULLY_AUTOMATIC'], control), differences.stopDropK ?? 0, differences.fullSpeedRiseK ?? 0, differences.startRiseK ?? 0, startsAtC, maxPowerW, placeIn(PROVEN, powerStatus), maxFlowM3PerHour, placeIn(PROVEN, flowStatus)])]

/** What `fans` in the engine reads. `installed`: nothing, one type of fan, or several types that each have their own rooms. `homes`: how many have them, where flats declare the fans of all of them together (AMB-229). */
export function fansOf(installed, homes = 1) {
  if (installed === undefined || installed === 'NONE') return [0]
  const several = installed.kind === 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE'
  const types = several ? installed.types : [installed]
  return [types.length, ...types.flatMap(fan => fanOf(fan, homes / (installed.homes ?? 1)))]
}
