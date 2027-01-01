// Industry and crafts in three shifts and by day (uses 23 and 24 of Annexe III Tableau 4), AMB-670. They go the way of offices, which have tests of
// their own, so only what differs stands here. Everything is invented.
import { expect, it } from 'vitest'
import { bbioCeilingOf, cepCeilingsOf, compileBioclimatic, simulate, siteOf, teachingClimate, withBbioProfile } from 'libthbce2020'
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

const SHIFTS = 23, DAY = 24, both = [SHIFTS, DAY]
/** The Monday of the tenth week of the conventional year, and that of the last one. */
const day = 7 * 9 + 1, lastWeek = 7 * 51 + 1
const from = (first, last) => Array.from({ length: last - first + 1 }, (_, index) => first + index)
const near = values => values.map(value => expect.closeTo(value, 9))
const gains = (use, when, hour) => { const { occupantsWPerM2, equipmentWPerM2 } = useScenario(use).gains(when, hour); return [occupantsWPerM2, equipmentWPerM2] }

it('works day and night in three shifts, and from 8 to 18 h by day', () => {
  const hours = (use, what, more = 0) => from(0, 23).filter(hour => useScenario(use)[what](day + more, hour))
  for (const what of ['isOccupied', 'isVentilated']) {
    expect(both.map(use => hours(use, what)), what).toEqual([from(0, 23), from(8, 17)])
    expect(both.map(use => hours(use, what, 6).length), what).toEqual([24, 0])
  }
  expect(both.map(use => [useScenario(use).heatingSetpoint(day, 11), useScenario(use).heatingSetpoint(day + 5, 11)])).toEqual([[15, 15], [15, 7]])
  // By part of the floor: people and appliances of the offices and of the production hall. At night the offices are empty, with 11.111 % of their appliances on.
  const hall = [105 * 0.6 * 0.14, 0.6 * 2], offices = [105 * 0.1 * 0.1, 0.1 * 16], whole = near([hall[0] + offices[0], hall[1] + offices[1]])
  expect([gains(SHIFTS, day, 10), gains(DAY, day, 10), gains(SHIFTS, day, 3), gains(DAY, day, 3)]).toEqual([whole, whole, near([hall[0], hall[1] + 0.11111 * offices[1]]), near([0, 0.11111 * offices[1]])])
})

it('has half of the people in the last week of December, and is heated and aired as in any week', () => {
  for (const use of both) {
    const scenario = useScenario(use)
    expect(gains(use, lastWeek, 10), `${use}`).toEqual(near(gains(use, day, 10).map(watts => watts / 2)))
    expect([scenario.isOccupied(lastWeek, 10), scenario.isVentilated(lastWeek, 10), scenario.heatingSetpoint(lastWeek, 10)]).toEqual([true, true, 15])
  }
})

it('has the values of its use in the tables of the method', () => {
  // Tableau 56-1, p. 335, with at least 60 m³/h.
  const flow = (use, hour) => bbioVentilationFlowsWithRooms(use, 'a', 300, day, hour).supply
  expect(both.map(use => [flow(use, 11), flow(use, 3)])).toEqual([near([930, 930]), near([930, 60])])
  // Tableau 78: 2 W/m² for each 100 lux, times C1.
  const light = (use, type) => roomLightingBaseWPerM2({ kind: 'COMPLETE_GROUP_AREA', locals: [{ id: 'a', type, areaRatio: 1, daylightAccessRatio: 0 }] }, use, 'room')
  const lit = { OFFICE: 8.5, PRODUCTION_HALL: 6, CIRCULATION: 1.5, SANITARY: 2.6, SHOWERS: 2.6, SERVICE_ROOM: 0.2 }
  for (const use of both) for (const [type, watts] of Object.entries(lit)) expect(light(use, type), `${use} ${type}`).toBeCloseTo(watts, 9)
  // Figure 34, and Tableaux 43, 310, 257, 277 and 279.
  expect(both.map(use => figure34UsageParameters(use))).toEqual(both.map(() => ({ pocc: 0.7, pderog: 0.1 })))
  expect(both.map(use => blindFamilyOf(use))).toEqual([25, 25].map(blindFamilyOf))
  expect(both.map(use => resolveSurventilationTraversant(use, { id: 'group' }))).toEqual([true, true])
  expect(both.map(use => tripsOf(use))).toEqual([2190, 1040])
  expect(both.map(use => [fanActivityRatio(use, 'DAY'), fanActivityRatio(use, 'NIGHT')])).toEqual([[0.7, 0.6], [0.7, 0]])
  for (const use of both) expect([useScenario(use).hotWaterLitresPerM2AndWeek, waterOfUse(use).network.coldPlugsPerHour, assumesHeaters(use)]).toEqual([0.24, 2, true])
})

it('has the maxima of the regulation from 1 May 2026', () => {
  const facts = (usage, referenceArea, more = {}) => ({ permitDepositDate: '2026-05-01', usage, climateZone: 'H1a', altitude: 0, referenceArea, ...more })
  const energy = given => { const { cep, cepNr } = cepCeilingsOf(given); return [cep.maximum, cepNr.maximum] }
  // III.I and III.II: 50 − 0.01 S points, and 15 − 0.003 S kWh/m², up to 5000 m².
  for (const [area, points, kWh] of [[1000, 40, 12], [5000, 0, 0], [9000, 0, 0]]) {
    expect([bbioCeilingOf(facts(SHIFTS, area)).maximum, ...energy(facts(SHIFTS, area))], `${area} m²`).toEqual(near([257 * 1.05 + points, 365 * (1.05 + kWh / 290), 290 * 1.05 + kWh]))
  }
  const high = { climateZone: 'H2c', altitude: 900 }
  expect(bbioCeilingOf(facts(DAY, 1000, high)).maximum).toBeCloseTo(69 * 1.15 + 65 - 13, 9)
  // A classed network changes the term for the area of use 24, until the permits of 2028.
  const byDay = (network, more) => energy(facts(DAY, 1000, { ...(network ? { heatNetwork: network } : {}), ...more })), least = near([116 * (1.05 + 212 / 94), 94 * 1.05 + 212])
  expect([byDay('NONE'), byDay('CONNECTED'), byDay(undefined, { permitDepositDate: '2028-01-01' })]).toEqual([least, least, least])
  expect(byDay('CLASSED')).toEqual(near([116 * (1.05 + 292 / 94), 94 * 1.05 + 292]))
  expect(() => byDay()).toThrow(/heatNetwork/)
  expect(() => energy(facts(SHIFTS, 1000, { heatNetwork: 'NONE' }))).toThrow(/heatNetwork/)
  const dh = (usage, category, more = {}) => calculateOfficeDhMaximum({ usage, category, partId: 'part', permitDepositDate: '2026-05-01', climateZone: 'H1a', airConditioned: false, ...more })?.dhMaxRaw
  for (const [usage, ...found] of [[SHIFTS, 3200, 8000, 8000], [DAY, 900, 2200, 2200]]) {
    expect([dh(usage, 1), dh(usage, 1, { climateZone: 'H3', airConditioned: true }), dh(usage, 2), dh(usage, 3)], `${usage}`).toEqual([...found, undefined])
  }
})

it('asks of each window whether it lights the production hall, and only where there is one', () => {
  const unsaid = part(DAY), offices = part(DAY)
  delete unsaid.building.envelope.windows[0].lights
  expect(() => compileBioclimatic(unsaid, teachingClimate(siteOf(unsaid)))).toThrow(/lights.*production hall/s)
  for (const room of offices.building.zones[0].groups[0].roomLighting.locals) if (room.type === 'PRODUCTION_HALL') room.type = 'OFFICE'
  expect(() => compileBioclimatic(offices, teachingClimate(siteOf(offices)))).toThrow(/PRODUCTION_HALL/)
})

// The two differ in hours and in numbers, which stand above.
it('has a DH and a Cep with installed equipment, also in the fast calculation', async () => {
  const declaration = part(SHIFTS)
  delete declaration.officeEquipment.start
  for (const window of declaration.building.envelope.windows) window.aouvMaxFraction = 0
  const study = compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), fast = await loadFast()
  const { bbio, dh, limits, office: { cep } } = await simulate(study, { indicators: ['bbio', 'dh', 'cep'] })
  expect([bbio.value > 0, limits.dh.value.dhMaxRaw ?? limits.dh.value]).toEqual([true, 3200])
  // By hand, Eq. 2493 and Tableau 335: 0.009 for each °C·h from 350 up to the highest DH, and 2.3 for electricity.
  expect(cep.detail.coolingLumpSum.finalKWhPerM2 * 2.3).toBeCloseTo(0.009 * Math.max(0, Math.min(dh.value, 3200) - 350), 6)
  // The fast calculation has the same. The windows stay shut, so nothing drifts apart.
  for (const [figure, value] of Object.entries({ bbio: bbio.value, dh: dh.value, cep: cep.value })) expect(fast[figure](study)[figure], figure).toBeCloseTo(value, 7)
  // Closest to official results the daylight of industry without a production hall is divided among its rooms, as in a small shop (AMB-510).
  const offices = part(SHIFTS), [{ groups: [{ roomLighting: { locals } }] }] = offices.building.zones
  for (const room of locals) if (room.type === 'PRODUCTION_HALL') room.type = 'OFFICE'
  locals[0].daylightAccessRatio = 0.5
  for (const window of offices.building.envelope.windows) { delete window.lights; window.aouvMaxFraction = 0 }
  const official = withBbioProfile(compileBioclimatic(offices, teachingClimate(siteOf(offices))), 'closest')
  expect(fast.bbio(official).bbio).toBeCloseTo((await simulate(official, { indicators: ['bbio'] })).bbio.value, 7)
}, 90000)
