// Libraries (use 6 of Annexe III Tableau 4), crèches (12) and changing rooms (18), AMB-666. They go the way of offices and teaching, which have tests
// of their own, so only what differs stands here. Everything is invented.
import { expect, it } from 'vitest'
import { bbioCeilingOf, cepCeilingsOf, compileBioclimatic, simulate, simulateGroups, siteOf, teachingClimate } from 'libthbce2020'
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
import { assumesHeaters, waterOfUse } from '../dist/method/simulation/office-hot-water.js'
import { loadFast } from '../fast/index.js'
import { part } from './part-of-offices.js'

const LIBRARY = 6, CRECHE = 12, CHANGING = 18, all = [LIBRARY, CRECHE, CHANGING]
/** The first day of a week of the conventional year. Day 1 is a Monday. */
const monday = week => 7 * (week - 1) + 1
const from = (first, last) => Array.from({ length: last - first + 1 }, (_, index) => first + index)
const hoursWhen = test => from(0, 23).filter(test)
const near = values => values.map(value => expect.closeTo(value, 9))

it('has people, air and light at the hours of chapter 15', () => {
  const day = monday(10), week = use => from(0, 6).map(more => hoursWhen(hour => useScenario(use).isOccupied(day + more, hour)))
  const visits = [...from(9, 11), ...from(14, 18)], sport = from(8, 20)
  expect(week(LIBRARY)).toEqual([visits, visits, visits, visits, [...from(9, 11), ...from(14, 22)], from(9, 11), []])
  expect(week(CRECHE)).toEqual([...Array(5).fill(from(7, 18)), [], []])
  expect(week(CHANGING)).toEqual([...Array(6).fill(sport), from(8, 17)])
  expect(all.map(use => useScenario(use).occupiedHoursOfWeek())).toEqual([4 * 8 + 12 + 3, 60, 6 * 13 + 10])
  // Air and light come an hour before the children. Changing rooms have air for an hour longer in the workbook.
  const hours = (use, what) => hoursWhen(hour => useScenario(use)[what](day, hour))
  expect([hours(LIBRARY, 'isVentilated'), hours(CRECHE, 'isVentilated'), hours(CRECHE, 'lighting'), hours(CHANGING, 'isVentilated'), hours(CHANGING, 'lighting')]).toEqual([visits, from(6, 17), from(6, 17), from(8, 21), sport])
  // 21 °C for children. The pause of a library at noon is a short one for its blinds (Eq. 52).
  expect(all.map(use => [useScenario(use).heatingSetpoint(day, 11), useScenario(use).heatingSetpoint(day + 1, 3), useScenario(use).coolingSetpoint(day, 11)])).toEqual([[19, 16, 26], [21, 18, 26], [19, 16, 26]])
  expect(from(11, 14).map(hour => occupancyForShutters(LIBRARY, day, hour))).toEqual([1, 0, 0, 1])
  // Nobody comes in the last week of December. A crèche never closes.
  expect(all.map(use => useScenario(use).isOccupied(monday(52) + 1, 11))).toEqual([false, true, false])
})

it('has the heat of its people and appliances', () => {
  const at = (use, hour, week = 10) => useScenario(use).gains(monday(week), hour)
  // From 10 to 11 h, by part of the floor, people per m² and how many of them are there: offices, meeting, reading and multi-purpose rooms.
  expect([at(LIBRARY, 10).occupantsWPerM2, at(LIBRARY, 10).equipmentWPerM2]).toEqual(near([90 * (0.05 * 0.1 + 0.1 * 0.42 * 0.5 + 0.6 * 0.1 + 0.05 * 0.26), 0.05 * 16 + 0.1 * 10 * 0.5 + 0.6 * 5 + 0.05 * 10]))
  // From 13 to 14 h all children sleep or play: 105 W each. In August half of them come.
  const people = 105 * (0.15 * 0.067 + 0.1 * 0.42 * 0.5 + 0.3 * 0.25 + 0.2 * 0.66), appliances = 0.15 * 16 + 0.1 * 10 * 0.5
  expect([at(CRECHE, 13), at(CRECHE, 13, 33)].flatMap(one => [one.occupantsWPerM2, one.equipmentWPerM2])).toEqual(near([people, appliances, people / 2, appliances / 2]))
  expect([at(CHANGING, 11).occupantsWPerM2, at(CHANGING, 11).equipmentWPerM2]).toEqual(near([90 * 0.5 * 0.1, 0]))
})

it('has the values of its use in the tables of the method', () => {
  const flow = (use, hour) => bbioVentilationFlowsWithRooms(use, 'a', 300, monday(10), hour).supply
  // Tableau 56-1, pp. 334 and 335.
  expect(all.map(use => [flow(use, 11), flow(use, 3)])).toEqual([near([1680, 138]), near([1410, 225]), near([2010, 2010])])
  // Tableau 78: 2 W/m² for each 100 lux, times C1.
  const light = (use, type) => roomLightingBaseWPerM2({ kind: 'COMPLETE_GROUP_AREA', locals: [{ id: 'a', type, areaRatio: 1, daylightAccessRatio: 0 }] }, use, 'room')
  const lit = { [LIBRARY]: { LIBRARY: 7.5, MULTIPURPOSE_ROOM: 4.5, MEETING_ROOM: 4.5, OFFICE: 8.5, CIRCULATION: 1.5, SANITARY: 2.6, SERVICE_ROOM: 0.2 },
    [CRECHE]: { PLAYROOM: 5.4, REST_ROOM: 4.5, MEETING_ROOM: 7.5, OFFICE: 8.5, CIRCULATION: 1.1, SANITARY: 2.6 }, [CHANGING]: { SHOWERS: 2.6, SANITARY: 2.6, CIRCULATION: 1.5 } }
  for (const use of all) for (const [type, watts] of Object.entries(lit[use])) expect(light(use, type), `${use} ${type}`).toBeCloseTo(watts, 9)
  // Figure 34, and Tableaux 43, 310, 257, 277 and 279.
  expect(all.map(use => figure34UsageParameters(use))).toEqual([{ pocc: 0.7, pderog: 0.4 }, { pocc: 0.7, pderog: 0.4 }, { pocc: 0.9, pderog: 0 }])
  expect(all.map(use => blindFamilyOf(use))).toEqual([blindFamilyOf(3), blindFamilyOf(7), blindFamilyOf(25)])
  expect(all.map(use => resolveSurventilationTraversant(use, { id: 'group' }))).toEqual([false, false, true])
  expect(all.map(use => tripsOf(use))).toEqual([1608, 924, 402])
  expect(all.map(use => [fanActivityRatio(use, 'DAY'), fanActivityRatio(use, 'NIGHT')])).toEqual([[0.75, 0], [0.728, 0], [0.75, 0]])
  expect(all.map(use => [useScenario(use).hotWaterLitresPerM2AndWeek, waterOfUse(use).network.coldPlugsPerHour, assumesHeaters(use)])).toEqual([[0.2, 3, true], [0.714, 2, false], [79, 2, false]])
})

it('has the maxima of the regulation from 1 May 2026', () => {
  const place = (usage, climateZone, altitude, category) => ({ permitDepositDate: '2026-05-01', usage, climateZone, altitude, ...(category ? { category } : {}) })
  // III.I and III.II: the means, the term for the place, and in category 3 that for noise.
  const rows = [[LIBRARY, 'H1b', 0, 1, 117 * 1.2, 105 * 1.15, 93 * 1.15], [LIBRARY, 'H3', 900, 3, 117 * 1.3, 105 * 1.35, 93 * 1.35], [CRECHE, 'H2b', 0, 2, 139, 182, 150], [CRECHE, 'H2d', 500, 3, 139 * 1.35, 182 * 1.3, 150 * 1.3],
    [CHANGING, 'H2c', 0, undefined, 225 * 0.9, 306 * 0.95, 242 * 0.95], [CHANGING, 'H1a', 900, undefined, 225 * 1.55, 306 * 1.3, 242 * 1.3]]
  for (const [usage, zone, altitude, category, bbio, cep, cepNr] of rows) {
    const facts = place(usage, zone, altitude, category), energy = cepCeilingsOf(facts)
    expect([bbioCeilingOf(facts).maximum, energy.cep.maximum, energy.cepNr.maximum], `${usage} ${zone}`).toEqual(near([bbio, cep, cepNr]))
  }
  const dh = (usage, category, facts = {}) => calculateOfficeDhMaximum({ usage, category, partId: 'part', permitDepositDate: '2026-05-01', climateZone: 'H1a', airConditioned: false, ...facts })?.dhMaxRaw
  for (const [usage, ...found] of [[LIBRARY, 900, 2200, 2400], [CRECHE, 550, 1600, 1600], [CHANGING, 1000, 2200, 2200]]) {
    expect([dh(usage, 1), dh(usage, 1, { climateZone: 'H3', airConditioned: true }), dh(usage, 2), dh(usage, 3)], `${usage}`).toEqual([...found, undefined])
  }
})

it.each([LIBRARY, CRECHE, CHANGING])('has a DH and a Cep with installed equipment (use %i), also in the fast calculation', async use => {
  const declared = more => { const own = part(use, more); delete own.officeEquipment.start; for (const window of own.building.envelope.windows) window.aouvMaxFraction = 0; return own }
  const declaration = declared(), climate = teachingClimate(siteOf(declaration)), study = own => compileBioclimatic(own, climate), fast = await loadFast()
  // The workbook has no hour for a lift beside changing rooms (AMB-666).
  if (use === CHANGING) declaration.officeEquipment.lifts = [{ id: 'lift', kind: 'OTHER', loadKg: 630, speedMPerS: 1, travelM: 6, floors: 2, balance: 'DEFAULT', standby: 'DEFAULT' }]
  const { bbio, dh, limits, office: { cep } } = await simulate(study(declaration), { indicators: ['bbio', 'dh', 'cep'] })
  const highest = { [LIBRARY]: 900, [CRECHE]: 550, [CHANGING]: 1000 }[use]
  expect([bbio.value > 0, limits.dh.value.dhMaxRaw ?? limits.dh.value]).toEqual([true, highest])
  if (use === CHANGING) expect(cep.detail.finalKWhPerM2.lifts).toBeGreaterThan(0)
  // By hand, Eq. 2493 and Tableau 335: 0.009 for each °C·h from 350 up to the highest DH, and 2.3 for electricity.
  expect(cep.detail.coolingLumpSum.finalKWhPerM2 * 2.3).toBeCloseTo(0.009 * Math.max(0, Math.min(dh.value, highest) - 350), 6)
  // The fast calculation has the same. The windows stay shut, so nothing drifts apart.
  for (const [figure, value] of Object.entries({ bbio: bbio.value, dh: dh.value, cep: cep.value })) expect(fast[figure](study(declaration))[figure], figure).toBeCloseTo(value, 7)
  // §9.24.2 (p. 1294) names libraries among the uses that get heaters by default, and neither of the others.
  const without = declared()
  without.officeEquipment.hotWater = { kind: 'NONE_IN_THE_PROJECT' }
  if (use === LIBRARY) return expect(() => study(without)).not.toThrow()
  expect(() => study(without)).toThrow(/assumes no hot water/)
  if (use === CHANGING) return
  // Two groups on one unit that are alike have the DH and the Cep of the whole.
  const groups = [['a', 0.3], ['b', 0.7]].map(([id, factor]) => declared({ id, factor, sharedAs: 'unit' })), together = await simulateGroups(groups.map(study), { indicators: ['dh', 'cep'] })
  for (const { dh: own } of together.groups) expect(own.value).toBeCloseTo(dh.value, 5)
  expect(together.cep.value).toBeCloseTo(cep.value, 5)
}, 90000)
