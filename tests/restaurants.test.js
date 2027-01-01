// Restaurants (uses 13 to 16 of Annexe III Tableau 4) and private sports buildings (use 28), AMB-662. They go the way of canteens and of school
// sports halls, which have tests of their own, so only what differs stands here. Everything is invented.
import { expect, it } from 'vitest'
import { compileBioclimatic, bbioCeilingOf, cepCeilingsOf, simulate, simulateGroups, siteOf, teachingClimate } from 'libthbce2020'
import { occupancyForShutters } from '../dist/method/core/internal-gains/conventional-scenario.js'
import { useScenario } from '../dist/method/core/internal-gains/use-scenarios.js'
import { tripsOf } from '../dist/method/core/lifts.js'
import { roomLightingBaseWPerM2 } from '../dist/method/core/lighting/room-lighting.js'
import { calculateOfficeDhMaximum } from '../dist/method/core/regulatory/calculators/dh-maximum-office.js'
import { figure34UsageParameters } from '../dist/method/core/solar/gpm-constants.js'
import { blindFamilyOf } from '../dist/method/core/solar/gpm-families.js'
import { fanActivityRatio } from '../dist/method/core/thermal-model/dh-ceiling-fan.js'
import { resolveSurventilationTraversant } from '../dist/method/core/ventilation/surventilation-traversance.js'
import { bbioVentilationFlowsWithRooms } from '../dist/method/core/ventilation/tertiary-bbio-ventilation.js'
import { waterOfUse } from '../dist/method/simulation/office-hot-water.js'
import { readSavedOffice } from '../dist/office.js'
import { loadFast } from '../fast/index.js'
import { part } from './part-of-offices.js'

const ALL_DAY = 13, ONE = 14, EVERY_DAY = 15, SIX_DAYS = 16, PRIVATE = 28, restaurants = [ALL_DAY, ONE, EVERY_DAY, SIX_DAYS]
/** The first day of a week of the conventional year. Day 1 is a Monday. */
const monday = week => 7 * (week - 1) + 1
const from = (first, last) => Array.from({ length: last - first + 1 }, (_, index) => first + index)
const hoursWhen = test => from(0, 23).filter(test)
const near = values => values.map(value => expect.closeTo(value, 9))

it('has people and air at the hours of chapter 15', () => {
  const day = monday(10), saturday = day + 5, sunday = day + 6
  const noon = from(10, 14), evening = from(17, 22), served = [...from(16, 21)]
  const hours = {
    // Use, hours with people, hours with air, light and the setpoint by day, days of a week.
    [ALL_DAY]: [from(6, 23), from(5, 23), 7], [ONE]: [from(9, 14), from(8, 13), 5],
    [EVERY_DAY]: [[...noon, ...evening], [...from(8, 13), ...served], 7], [SIX_DAYS]: [[...noon, ...evening], [...from(9, 13), ...served], 6]
  }
  for (const [usage, [people, air, days]] of Object.entries(hours)) {
    const use = useScenario(Number(usage))
    expect(use.occupiedHoursOfWeek(), usage).toBe(days * people.length)
    expect(hoursWhen(hour => use.isOccupied(day, hour)), usage).toEqual(people)
    expect(hoursWhen(hour => use.isVentilated(day, hour)), usage).toEqual(air)
    expect(hoursWhen(hour => use.lighting(day, hour) === 1), usage).toEqual(air)
    expect(hoursWhen(hour => use.heatingSetpoint(day, hour) === 19), usage).toEqual(air)
    expect(hoursWhen(hour => use.coolingSetpoint(day, hour) === 26), usage).toEqual(air)
    expect([saturday, sunday].map(when => use.isOccupied(when, 12)), usage).toEqual([days > 5, days > 6])
  }
  // Only the one with one meal closes: in the last week of the year and at the weekend, at 7 °C. Sunday is a short stop for the one of six days.
  expect(restaurants.map(use => useScenario(use).isOccupied(monday(52) + 1, 12))).toEqual([true, false, true, true])
  expect([useScenario(ONE).heatingSetpoint(sunday, 12), useScenario(SIX_DAYS).heatingSetpoint(sunday, 12)]).toEqual([7, 16])
  // Two empty hours in the afternoon leave the blinds as by day (Eq. 52).
  expect(from(14, 17).map(hour => occupancyForShutters(EVERY_DAY, day, hour))).toEqual([1, 0, 0, 1])
})

it('has the heat of its guests, at 105 W', () => {
  // 0.77 people per m² in 0.7 of the floor with one meal, and 0.59 in the others. All of them, or 0.8 and 0.25 of them.
  const at = (use, hour) => useScenario(use).gains(monday(10), hour)
  expect([11, 12, 13].map(hour => at(ONE, hour - 1).occupantsWPerM2)).toEqual(near([0.5, 1, 0.5].map(share => 105 * 0.7 * 0.77 * share)))
  for (const use of [ALL_DAY, EVERY_DAY, SIX_DAYS]) expect([12, 13, 20].map(hour => at(use, hour).occupantsWPerM2), `${use}`).toEqual(near([0.8, 0.25, 0.8].map(share => 105 * 0.7 * 0.59 * share)))
  expect(at(ALL_DAY, 23).occupantMoistureKgPerHPerM2).toBeCloseTo(0.055 * 0.7 * 0.59 * 0.25, 12)
  // Private sports: one person on 10 m², as in a school hall.
  expect(at(PRIVATE, 12).occupantsWPerM2).toBeCloseTo(0.1 * (0.65 * 300 + 0.15 * 90), 12)
})

it('has the values of its use in the tables of the method', () => {
  const flow = (use, hour) => bbioVentilationFlowsWithRooms(use, 'a', 300, monday(10), hour).supply
  const light = (use, type) => roomLightingBaseWPerM2({ kind: 'COMPLETE_GROUP_AREA', locals: [{ id: 'a', type, areaRatio: 1, daylightAccessRatio: 0 }] }, use, 'room')
  // Tableaux 56-1 (10 and 0.5 m³/h), 78 (200 lux is 4 W/m², times C1), 43, 310 and 257.
  for (const use of restaurants) {
    expect([flow(use, 12), flow(use, 3)]).toEqual([3000, 150])
    expect(['RESTAURANT', 'KITCHEN', 'SERVICE_ROOM'].map(type => light(use, type))).toEqual(near([4, 4, 0.2]))
    expect([figure34UsageParameters(use), blindFamilyOf(use)]).toEqual([{ pocc: 0.9, pderog: 0.1 }, blindFamilyOf(26)])
    expect(resolveSurventilationTraversant(use, { id: 'group' })).toBe(false)
  }
  expect([flow(PRIVATE, 12), flow(PRIVATE, 3), light(PRIVATE, 'SPORTS_HALL')]).toEqual(near([900, 60, 5.1]))
  expect([figure34UsageParameters(PRIVATE), blindFamilyOf(PRIVATE)]).toEqual([{ pocc: 0.9, pderog: 0 }, blindFamilyOf(25)])
  expect(resolveSurventilationTraversant(PRIVATE, { id: 'group' })).toBe(true)
  const all = [...restaurants, PRIVATE]
  expect(all.map(use => tripsOf(use))).toEqual([2190, 510, 1460, 1248, 2680])
  expect(all.map(use => [fanActivityRatio(use, 'DAY'), fanActivityRatio(use, 'NIGHT')])).toEqual([[0.7, 0.7], [0.7, 0], [0.7, 0], [0.7, 0], [0.75, 0]])
  // Tableaux 277 and 279. The workbook has 4.7 L/m² for use 16, where Tableau 277 prints 19.5 again. The shares of a full week add up to 1.
  expect(all.map(use => useScenario(use).hotWaterLitresPerM2AndWeek)).toEqual([19.5, 2.2, 5.3, 4.7, 33.9])
  expect(all.map(use => waterOfUse(use).network.coldPlugsPerHour)).toEqual([2, 2, 2, 3, 2])
  for (const use of restaurants) expect(from(0, 167).reduce((sum, hour) => sum + useScenario(use).hotWaterFactors(monday(10) + Math.floor(hour / 24), hour % 24).weekly, 0)).toBeCloseTo(1, 9)
})

it('has the maxima of the regulation from 1 May 2026', () => {
  const place = (usage, climateZone, altitude) => ({ permitDepositDate: '2026-05-01', usage, climateZone, altitude })
  // III.I: the mean of each use, and its term for the place.
  const bbio = [[ALL_DAY, 'H1b', 0, 245 * 1.1], [ONE, 'H3', 900, 100 * 1.2], [EVERY_DAY, 'H2c', 900, 206 * 1.15], [SIX_DAYS, 'H2a', 0, 177 * 0.95], [PRIVATE, 'H3', 0, 94 * 1.55]]
  for (const [usage, zone, altitude, points] of bbio) expect(bbioCeilingOf(place(usage, zone, altitude)).maximum, `${usage}`).toBeCloseTo(points, 9)
  // III.II: the means of Cep and Cep,nr, and one term for both.
  const energy = [[ALL_DAY, 'H2d', 0, 578, 282, 1.2], [ONE, 'H1c', 900, 275, 132, 1.35], [EVERY_DAY, 'H1b', 500, 446, 219, 1.1], [SIX_DAYS, 'H3', 500, 412, 214, 1], [PRIVATE, 'H2d', 0, 148, 112, 1.35]]
  for (const [usage, zone, altitude, cep, cepNr, factor] of energy) {
    const found = cepCeilingsOf(place(usage, zone, altitude))
    expect([found.cep.maximum, found.cepNr.maximum], `${usage}`).toEqual(near([cep * factor, cepNr * factor]))
  }
  const dh = (usage, category, facts = {}) => calculateOfficeDhMaximum({ usage, category, partId: 'part', permitDepositDate: '2026-05-01', climateZone: 'H1a', airConditioned: false, ...facts })?.dhMaxRaw
  for (const [usage, ...found] of [[ALL_DAY, 2500, 5000, 5000], [ONE, 250, 650, 650], [EVERY_DAY, 1600, 3500, 3500], [SIX_DAYS, 1250, 2500, 2500], [PRIVATE, 2000, 4600, 5000]]) {
    expect([dh(usage, 1), dh(usage, 1, { climateZone: 'H2d', airConditioned: true }), dh(usage, 2), dh(usage, 3)], `${usage}`).toEqual([...found, undefined])
  }
  expect(() => bbioCeilingOf({ ...place(ONE, 'H1a', 0), permitDepositDate: '2026-04-30' })).toThrow(/1 May 2026/)
  expect(() => cepCeilingsOf(place(2, 'H1a', 0))).toThrow(/13, 14, 15, 16/)
})

it('tells a restaurant from an office that version 0.16 saved with the same number', () => {
  const saved = (field, ...types) => { const zone = { usage: SIX_DAYS, groups: [{ [field]: { locals: types.map(type => ({ type })) } }] }; readSavedOffice(zone); return zone.usage }
  expect([saved('roomLighting', 'OFFICE', 'SANITARY'), saved('bureauxLighting', 'MEETING_ROOM'), saved('roomLighting', 'RESTAURANT', 'KITCHEN')]).toEqual([3, 3, SIX_DAYS])
})

it.each([ALL_DAY, PRIVATE])('has a DH and a Cep with installed equipment (use %i), also in the fast calculation', async use => {
  const declared = more => { const own = part(use, more); delete own.officeEquipment.start; for (const window of own.building.envelope.windows) window.aouvMaxFraction = 0; return own }
  const declaration = declared(), climate = teachingClimate(siteOf(declaration)), study = own => compileBioclimatic(own, climate), fast = await loadFast()
  const { bbio, dh, limits, office: { cep } } = await simulate(study(declaration), { indicators: ['bbio', 'dh', 'cep'] })
  const highest = { [ALL_DAY]: 2500, [PRIVATE]: 2000 }[use]
  expect([bbio.value > 0, limits.dh.value.dhMaxRaw ?? limits.dh.value]).toEqual([true, highest])
  // By hand, Eq. 2493 and Tableau 335: 0.009 for each °C·h from 350 up to the highest DH, and 2.3 for electricity.
  expect(cep.detail.coolingLumpSum.finalKWhPerM2 * 2.3).toBeCloseTo(0.009 * (Math.min(dh.value, highest) - 350), 6)
  // Two groups on one unit that are alike have the DH and the Cep of the whole.
  const groups = [['a', 0.3], ['b', 0.7]].map(([id, factor]) => declared({ id, factor, sharedAs: 'unit' })), together = await simulateGroups(groups.map(study), { indicators: ['dh', 'cep'] })
  for (const { dh: own } of together.groups) expect(own.value).toBeCloseTo(dh.value, 5)
  expect(together.cep.value).toBeCloseTo(cep.value, 5)
  // The fast calculation has the same. The windows stay shut, so nothing drifts apart.
  for (const [figure, value] of Object.entries({ bbio: bbio.value, dh: dh.value, cep: cep.value })) expect(fast[figure](study(declaration))[figure], figure).toBeCloseTo(value, 7)
  // §9.24.2 (p. 1294) has neither among the uses that get heaters by default.
  const without = declared()
  without.officeEquipment.hotWater = { kind: 'NONE_IN_THE_PROJECT' }
  expect(() => study(without)).toThrow(/assumes no hot water for a restaurant/)
}, 90000)
