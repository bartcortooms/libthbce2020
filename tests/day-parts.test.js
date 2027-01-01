// The day parts of hotels (uses 10 and 11 of Annexe III Tableau 4) and of health establishments (21), and airports (22), AMB-668. They go the way of
// offices, which have tests of their own, so only what differs stands here. Everything is invented.
import { expect, it } from 'vitest'
import { bbioCeilingOf, cepCeilingsOf, compileBioclimatic, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { useScenario } from '../dist/method/core/internal-gains/use-scenarios.js'
import { tripsOf } from '../dist/method/core/lifts.js'
import { roomLightingBaseWPerM2 } from '../dist/method/core/lighting/room-lighting.js'
import { calculateOfficeDhMaximum } from '../dist/method/core/regulatory/calculators/dh-maximum-office.js'
import { figure34UsageParameters } from '../dist/method/core/solar/gpm-constants.js'
import { blindFamilyOf } from '../dist/method/core/solar/gpm-families.js'
import { fanActivityRatio } from '../dist/method/core/thermal-model/dh-ceiling-fan.js'
import { resolveSurventilationTraversant } from '../dist/method/core/ventilation/surventilation-traversance.js'
import { bbioVentilationFlowsWithRooms } from '../dist/method/core/ventilation/tertiary-bbio-ventilation.js'
import { assumesHeaters, waterOfUse } from '../dist/method/simulation/office-hot-water.js'
import { loadFast } from '../fast/index.js'
import { part } from './part-of-offices.js'

const HOTEL = 10, LARGE_HOTEL = 11, HEALTH = 21, AIRPORT = 22, all = [HOTEL, LARGE_HOTEL, HEALTH, AIRPORT]
/** The Monday of the tenth week of the conventional year. */
const day = 7 * 9 + 1
const from = (first, last) => Array.from({ length: last - first + 1 }, (_, index) => first + index)
const near = values => values.map(value => expect.closeTo(value, 9))

it('has people, air and setpoints at the hours of chapter 15', () => {
  const hours = (use, what, more = 0) => from(0, 23).filter(hour => useScenario(use)[what](day + more, hour))
  const hotel = from(6, 19), health = from(7, 17)
  expect(all.map(use => hours(use, 'isOccupied'))).toEqual([hotel, hotel, health, from(6, 23)])
  expect(all.map(use => hours(use, 'isVentilated'))).toEqual([hotel, hotel, health, from(5, 23)])
  // Only the consulting rooms close, on Sunday.
  expect(all.map(use => hours(use, 'isOccupied', 6).length)).toEqual([14, 14, 0, 18])
  // An airport never goes below 16 °C.
  expect(all.map(use => [useScenario(use).heatingSetpoint(day, 11), useScenario(use).heatingSetpoint(day + 1, 3)])).toEqual([[19, 16], [19, 16], [21, 18], [19, 16]])
})

it('has the heat of its people and appliances', () => {
  const at = (use, hour) => { const { occupantsWPerM2, equipmentWPerM2 } = useScenario(use).gains(day, hour); return [occupantsWPerM2, equipmentWPerM2] }
  // By part of the floor and people per m²: offices and breakfast at 7 h, with the appliances of the bar at 12 %.
  expect(at(HOTEL, 7)).toEqual(near([90 * (0.1161 * 0.067 + 0.4019 * 0.5), 0.1161 * 16 + 0.4019 * 88.8]))
  expect(at(LARGE_HOTEL, 7)).toEqual(near([90 * (0.105 * 0.067 + 0.17 * 0.5), 0.105 * 16 + 0.17 * 44.3 + 0.0874 * 34.4 * 0.12]))
  // At 10 h half of the meeting rooms, and all of the offices, the workshop and the waiting rooms.
  expect(at(HEALTH, 10)).toEqual(near([105 * (0.15 * 0.42 * 0.5 + 0.2 * 0.57 + 0.05 * 0.14 + 0.25 * 0.4), 0.15 * 10 * 0.5 + 0.2 * 16 + 0.05 * 5]))
  // At noon. The workbook sets the people in the circulation to none in every week of the year.
  expect(at(AIRPORT, 12)).toEqual(near([105 * (0.42 * 0.25 * 0.8 + 0.109 * 0.12 * 0.8 + 0.143 * 0.1 * 0.57 + 0.105 * 0.2 * 0.3 + 0.043 * 0.33 * 0.8), 0.42 * 5 + 0.179 * 2 + 0.109 * 5 + 0.143 * 16 + 0.043 * 10]))
})

it('has the values of its use in the tables of the method', () => {
  const flow = (use, hour) => bbioVentilationFlowsWithRooms(use, 'a', 300, day, hour).supply
  // Tableau 56-1, pp. 334 and 335, with at least 60 m³/h.
  expect(all.map(use => [flow(use, 11), flow(use, 3)])).toEqual([near([2400, 60]), near([2100, 60]), near([1350, 60]), near([1200, 90])])
  // Tableau 78: 2 W/m² for each 100 lux, times C1.
  const light = (use, type) => roomLightingBaseWPerM2({ kind: 'COMPLETE_GROUP_AREA', locals: [{ id: 'a', type, areaRatio: 1, daylightAccessRatio: 0 }] }, use, 'room')
  const lit = { [HOTEL]: { OFFICE: 7.5, CIRCULATION: 1.5, SANITARY: 2.6, BREAKFAST_ROOM: 4 }, [LARGE_HOTEL]: { OFFICE: 8.5, CIRCULATION: 1.5, SANITARY: 2.6, BREAKFAST_ROOM: 4, MEETING_ROOM: 7.5, BAR: 4 },
    [HEALTH]: { MEETING_ROOM: 6.5, SHOWERS: 2.6, SANITARY: 2.6, CIRCULATION: 4, OFFICE: 8.5, PRODUCTION_AREA: 9.5, WAITING_ROOM: 10 },
    [AIRPORT]: { PASSENGER_AREA: 4, CIRCULATION: 2.25, SHOP: 6, OFFICE: 8.5, SANITARY: 2.6, SECURITY_CHECK: 10 } }
  for (const use of all) for (const [type, watts] of Object.entries(lit[use])) expect(light(use, type), `${use} ${type}`).toBeCloseTo(watts, 9)
  // Figure 34, and Tableaux 43, 310, 257, 277 and 279.
  const hotel = { pocc: 0.8, pderog: 0.25 }
  expect(all.map(use => figure34UsageParameters(use))).toEqual([hotel, hotel, { pocc: 0.5, pderog: 0.25 }, { pocc: 0.9, pderog: 0 }])
  expect(all.map(use => blindFamilyOf(use))).toEqual([3, 3, 3, 25].map(blindFamilyOf))
  expect(all.map(use => resolveSurventilationTraversant(use, { id: 'group' }))).toEqual([false, false, false, true])
  expect(all.map(use => tripsOf(use))).toEqual([2920, 2920, 2920, 7665])
  expect(all.map(use => [fanActivityRatio(use, 'DAY'), fanActivityRatio(use, 'NIGHT')])).toEqual([[0.5179, 0], [0.79, 0], [0.65, 0], [1, 0]])
  expect(all.map(use => [useScenario(use).hotWaterLitresPerM2AndWeek, waterOfUse(use).network.coldPlugsPerHour, assumesHeaters(use)])).toEqual([[5.694, 2, false], [4.76, 2, false], [25.2, 2, false], [0.24, 2, true]])
})

it('has the maxima of the regulation from 1 May 2026', () => {
  const maxima = (usage, climateZone, altitude, more = {}) => {
    const facts = { permitDepositDate: '2026-05-01', usage, climateZone, altitude, ...more }, { cep, cepNr } = cepCeilingsOf(facts)
    return [bbioCeilingOf(facts).maximum, cep.maximum, cepNr.maximum]
  }
  // III.I and III.II: the means and the term for the place. In category 3 a hotel has 0.3 more for its Bbio, and nothing for its Cep.
  expect(maxima(HOTEL, 'H2d', 500, { category: 3 })).toEqual(near([134 * 1.6, 252 * 1.15, 235 * 1.15]))
  expect(maxima(LARGE_HOTEL, 'H1b', 900, { category: 1 })).toEqual(near([163 * 1.5, 281 * 1.25, 234 * 1.25]))
  expect(maxima(AIRPORT, 'H1c', 900)).toEqual(near([248 * 0.95, 253 * 0.95, 191 * 0.95]))
  // Points and kWh/m² more or less by the area S: 22 − 0.008 S up to 2000 m² for the Bbio, and 49 − 0.026 S from there to 5000 m² and −78 above for the Cep,nr.
  for (const [referenceArea, points, kWh] of [[1000, 14, 0], [2000, 6, 0], [3000, 0, -29], [5000, 0, -81], [6000, 0, -78]]) {
    expect(maxima(HEALTH, 'H1a', 0, { referenceArea }), `${referenceArea} m²`).toEqual(near([133 * 1.05 + points, 180 * (1.05 + kWh / 165), 165 * 1.05 + kWh]))
  }
  const dh = (usage, category, facts = {}) => calculateOfficeDhMaximum({ usage, category, partId: 'part', permitDepositDate: '2026-05-01', climateZone: 'H1a', airConditioned: false, ...facts })?.dhMaxRaw
  for (const [usage, ...found] of [[HOTEL, 1300, 3300, 3400], [LARGE_HOTEL, 1300, 3300, 3400], [HEALTH, 1250, 3000, 3300], [AIRPORT, 12100, 21500, 21500]]) {
    expect([dh(usage, 1), dh(usage, 1, { climateZone: 'H3', airConditioned: true }), dh(usage, 2), dh(usage, 3)], `${usage}`).toEqual([...found, undefined])
  }
})

// Use 10 differs from 11 in its rooms and numbers only, which stand above.
it.each([LARGE_HOTEL, HEALTH, AIRPORT])('has a DH and a Cep with installed equipment (use %i), also in the fast calculation', async use => {
  const declaration = part(use)
  delete declaration.officeEquipment.start
  for (const window of declaration.building.envelope.windows) window.aouvMaxFraction = 0
  const study = compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), fast = await loadFast()
  const { bbio, dh, limits, office: { cep } } = await simulate(study, { indicators: ['bbio', 'dh', 'cep'] }), highest = { [LARGE_HOTEL]: 1300, [HEALTH]: 1250, [AIRPORT]: 12100 }[use]
  expect([bbio.value > 0, limits.dh.value.dhMaxRaw ?? limits.dh.value]).toEqual([true, highest])
  // By hand, Eq. 2493 and Tableau 335: 0.009 for each °C·h from 350 up to the highest DH, and 2.3 for electricity.
  expect(cep.detail.coolingLumpSum.finalKWhPerM2 * 2.3).toBeCloseTo(0.009 * Math.max(0, Math.min(dh.value, highest) - 350), 6)
  // The fast calculation has the same. The windows stay shut, so nothing drifts apart.
  for (const [figure, value] of Object.entries({ bbio: bbio.value, dh: dh.value, cep: cep.value })) expect(fast[figure](study)[figure], figure).toBeCloseTo(value, 7)
}, 90000)
