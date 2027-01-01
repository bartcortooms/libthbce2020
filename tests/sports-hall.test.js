// Municipal and school sports halls: use 25 of Annexe III Tableau 4 (AMB-500 to AMB-503, AMB-643). Every building is invented.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { expect, it } from 'vitest'
import { bioclimaticDeclaration, compile, compileBioclimatic, exampleBbioParts, exampleShell, simulate, simulateBbioParts, simulateGroups, siteOf, sportsHallBbioCeiling, sportsHallCepCeilings, teachingClimate } from 'libthbce2020'
import { occupancyForShutters } from '../dist/method/core/internal-gains/conventional-scenario.js'
import { useScenario } from '../dist/method/core/internal-gains/use-scenarios.js'
import { tripsOf } from '../dist/method/core/lifts.js'
import { calculateOfficeDhMaximum } from '../dist/method/core/regulatory/calculators/dh-maximum-office.js'
import { roomLightingBaseWPerM2, roomLightingControlledWPerM2 } from '../dist/method/core/lighting/room-lighting.js'
import { addFluxes, groupDaylight, noFluxes } from '../dist/method/core/lighting/window-rooms.js'
import { figure34UsageParameters } from '../dist/method/core/solar/gpm-constants.js'
import { atNight, blindFamilyOf, secondBlindLimit } from '../dist/method/core/solar/gpm-families.js'
import { calculateOfficeCep } from '../dist/method/indicators/cep/office-cep.js'
import { resolveSurventilationTraversant } from '../dist/method/core/ventilation/surventilation-traversance.js'
import { bbioVentilationFlowsWithRooms } from '../dist/method/core/ventilation/tertiary-bbio-ventilation.js'
import { waterOfUse } from '../dist/method/simulation/office-hot-water.js'
import { loadFast } from '../fast/index.js'
import { part } from './part-of-offices.js'

const SPORTS = 25
/** The first day of a week of the conventional year. Day 1 is a Monday. */
const monday = week => 7 * (week - 1) + 1
const from = (first, last) => Array.from({ length: last - first + 1 }, (_, index) => first + index)
const hoursWhen = test => from(0, 23).filter(test)
const { isOccupied, isVentilated, lighting, heatingSetpoint, coolingSetpoint, gains, occupiedHoursOfWeek } = useScenario(SPORTS)

it('is open from 8 to 21 h, and to 18 h on Sunday (chapter 15)', () => {
  const day = monday(10)
  expect(occupiedHoursOfWeek()).toBe(6 * 13 + 10)
  for (const [when, last] of [[day, 20], [day + 5, 20], [day + 6, 17]]) {
    const open = from(8, last)
    expect(hoursWhen(hour => isOccupied(when, hour))).toEqual(open)
    expect(hoursWhen(hour => isVentilated(when, hour))).toEqual(open)
    expect(hoursWhen(hour => lighting(when, hour) === 1)).toEqual(open)
    expect(hoursWhen(hour => heatingSetpoint(when, hour) === 15)).toEqual(open)
    expect(hoursWhen(hour => coolingSetpoint(when, hour) === 26)).toEqual(open)
  }
  expect([heatingSetpoint(day, 3), coolingSetpoint(day, 3)]).toEqual([7, 30])
  expect(from(0, 23).map(hour => occupancyForShutters(SPORTS, day, hour))).toEqual(from(0, 23).map(hour => hour >= 8 && hour < 21 ? 1 : -1))
})

it('is closed in the last full week and the first of the year, and half full in two weeks of August', () => {
  for (const week of [1, 52]) expect([isOccupied(monday(week), 12), isVentilated(monday(week), 12), lighting(monday(week), 12), heatingSetpoint(monday(week), 12), gains(monday(week), 12).occupantsWPerM2]).toEqual([false, false, 0, 7, 0])
  for (const week of [2, 6, 16, 28, 43, 51]) expect(isOccupied(monday(week), 12)).toBe(true)
  // One person on 10 m², of 300 W in the hall (0.65 of the floor) and of 90 W in the changing rooms (0.15): 19.5 + 1.35 W/m².
  expect(gains(monday(10), 12).occupantsWPerM2).toBeCloseTo(20.85, 12)
  expect(gains(monday(10), 12).occupantMoistureKgPerHPerM2).toBeCloseTo(0.8 * 0.1 * 0.055, 12)
  expect(gains(monday(10), 12).equipmentWPerM2).toBe(0)
  // January to July have 4, 4, 5, 4, 5, 4 and 4 weeks, so the third and fourth of August are 33 and 34. The workbook has one of these halves as text.
  expect(from(31, 35).map(week => gains(monday(week), 12).occupantsWPerM2)).toEqual([20.85, 20.85, 10.425, 10.425, 20.85].map(heat => expect.closeTo(heat, 12)))
  expect(isOccupied(monday(33), 12)).toBe(true)
})

it('has 60 m³/h without people, whatever its area (Tableau 56-1, Eqs. 405 and 408)', () => {
  const flow = (area, hour) => bbioVentilationFlowsWithRooms(SPORTS, 'a', area, monday(10), hour).supply
  expect([flow(1000, 12), flow(1000, 3), flow(100, 3), flow(100, 12)]).toEqual([3000, 60, 60, 300])
})

it('has the light of Tableau 78', () => {
  const room = type => roomLightingBaseWPerM2({ kind: 'COMPLETE_GROUP_AREA', locals: [{ id: 'a', type, areaRatio: 1, daylightAccessRatio: 0 }] }, SPORTS, 'room')
  // Eq. 782: 2 W/m² for 100 lux, times C1: 6 × 0.85, 2 × 0.75, 4 × 0.65 twice and 4 × 0.05.
  expect(['SPORTS_HALL', 'CIRCULATION', 'SANITARY', 'SHOWERS', 'SERVICE_ROOM'].map(room)).toEqual([5.1, 1.5, 2.6, 2.6, 0.2].map(light => expect.closeTo(light, 12)))
  expect(() => room('CLASSROOM')).toThrow(/unsupported lighting type/)
})

it('has the blinds of the other uses (Figures 34, 37-3, 40-3 and 43-3)', () => {
  expect(figure34UsageParameters(SPORTS)).toEqual({ pocc: 0.9, pderog: 0 })
  const { volet, store_enroulable: roller, venetian } = blindFamilyOf(SPORTS), everySeason = { winter: 0.2, mid: 0.2, summer_below: 0.2, summer_above: 0.2 }
  for (const [{ manual, derogation }, night] of [[volet, 0.8], [roller, 0.2]]) {
    for (const { occ, inocc } of [manual.nonMotorized, manual.motorized]) {
      expect([occ.Rprot0, occ.RprotWithPm2, inocc.RprotDay]).toEqual([everySeason, everySeason, everySeason])
      expect([atNight(occ.nightRprot, 'winter'), atNight(inocc.nightRprot, 'summer'), occ.Eclman.summer_above]).toEqual([night, night, 200000])
    }
    for (const row of [derogation.sansDetecteur, derogation.avecDetecteur]) expect([row.Rprot0.mid, row.Eclman.mid, row.nightRprot]).toEqual([0.2, 200000, night])
  }
  expect(secondBlindLimit(SPORTS, { pmType: 'volet', gpmControl: 'manual', pmMotorized: true }, 'winter')).toBe(200000)
  expect(venetian).toEqual(blindFamilyOf(3).venetian)
  expect(resolveSurventilationTraversant(SPORTS, { id: 'group' })).toBe(true)
})

/** A group of 1000 m² with a hall on 0.6 and a hall for visitors on 0.4 of the floor. */
const rooms = (hall, others) => ({ kind: 'COMPLETE_GROUP_AREA', locals: [
  { id: 'hall', type: 'SPORTS_HALL', areaRatio: 0.6, daylightAccessRatio: hall }, { id: 'entrance', type: 'CIRCULATION', areaRatio: 0.4, daylightAccessRatio: others }] })
const daylightOf = (input, fluxes) => {
  const sums = noFluxes()
  for (const [lights, fit1, fit2, fit3] of fluxes) addFluxes(sums, lights, { fit1, fit2, fit3 })
  return groupDaylight(sums, 1000, true, { input, usage: SPORTS, context: 'hall' })
}

it('keeps the daylight of the hall and of the other rooms apart (Eqs. 783 and 784)', () => {
  // By hand, §7.1.3.4 with a reflection of 0.2 (floor), 0.5 (walls) and 0.5 (ceiling), and half as much wall as floor: 0.95 / 2.5 = 0.38.
  // Light between the walls: 0.38 / 0.62 / 4.5. The factors of a window are 0.4 and 0.8, and of evenly spread ones 0.8 and 0.9.
  const between = 0.38 / 0.62 / 4.5
  const hall = 1000 * 0.2 * between + 60000 * (0.4 + between) + 4000 * 0.5 * (0.8 + between), even = 3000 * 0.2 * between + 90000 * (0.8 + between) + 500 * 0.5 * (0.9 + between)
  // Ordinary rooms: (0.2 + 2.5 × 0.5 + 0.7) / 4.5 = 2.15 / 4.5, so 2.15 / 2.35 / 4.5.
  const ordinary = 2.15 / 2.35 / 4.5, entrance = 2000 * 0.2 * ordinary + 20000 * (0.4 + ordinary) + 1000 * 0.7 * (0.8 + ordinary)
  const wall = ['LARGE_ROOM', 1000, 60000, 4000], roof = ['LARGE_ROOM_EVENLY', 3000, 90000, 500], door = ['OTHER_ROOMS', 2000, 20000, 1000]
  const all = daylightOf(rooms(1, 0.5), [wall, roof, door])
  expect(all.large).toBeCloseTo((hall + even) / 600, 9)
  expect(all.others).toBeCloseTo(entrance / 200, 9)
  // A half of the hall gets the same light on half the area. The entrance does not notice.
  expect(daylightOf(rooms(0.5, 0.5), [wall, door])).toEqual({ large: expect.closeTo(hall / 300, 9), others: expect.closeTo(entrance / 200, 9) })
  expect(daylightOf(rooms(0, 1), [door])).toEqual({ large: 0, others: expect.closeTo(entrance / 400, 9) })
})

it('switches the lamps of each room by its own daylight (§7.1.3.6.6, Tableau 79)', () => {
  // 700 lux leaves 0.3 of the lamps on, and 100 lux all of them. The hall has 5.1 W/m² and the entrance 1.5.
  const lamps = (large, others, hall = 1) => roomLightingControlledWPerM2(rooms(hall, 1), SPORTS, { large, others }, 'hall')
  expect(lamps(700, 100)).toBeCloseTo(0.6 * 5.1 * 0.3 + 0.4 * 1.5, 12)
  expect(lamps(100, 700)).toBeCloseTo(0.6 * 5.1 + 0.4 * 1.5 * 0.3, 12)
  // Daylight on 0.8 of the hall: 2.5 × 0.8 − 1.5 = 0.5, so 1400 lux counts as 700.
  expect(lamps(1400, 0, 0.8)).toBeCloseTo(0.6 * 5.1 * 0.3 + 0.4 * 1.5, 12)
})

it('agrees with the specification on rooms of large volume', () => {
  const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/artificial-lighting-of-other-uses.json', import.meta.url), 'utf8'))
  // The Bbio has a switch by hand for daylight, and no control of its own for the part near the windows.
  const found = cases.filter(({ given }) => given.grand_volume.includes('yes') && given.Grad_ecl.every(control => control === '1') && given.Fr_Grad_ecl.every(zones => zones !== '2'))
  expect(found.length).toBeGreaterThan(10)
  for (const { id, given, expect: said } of found) {
    const input = { kind: 'DECLARED_LOCAL_COLLECTION', evidenceRef: id, locals: given.grand_volume.map((large, index) =>
      ({ id: String(index), type: large === 'yes' ? 'SPORTS_HALL' : 'CIRCULATION', areaRatio: given.Ratio_local[index], daylightAccessRatio: given.Ratio_ecl_nat[index] })) }
    const sums = noFluxes()
    for (const [type, lights] of ['LARGE_ROOM', 'LARGE_ROOM_EVENLY', 'OTHER_ROOMS'].entries()) addFluxes(sums, lights, { fit1: given['Flt1_' + type], fit2: given['Flt2_' + type], fit3: given['Flt3_' + type] })
    const daylight = groupDaylight(sums, given.A_gr, true, { input, usage: SPORTS, context: id })
    expect(daylight, id).toEqual({ large: expect.closeTo(said.Einat_0 + said.Einat_1, 8), others: expect.closeTo(said.Einat_2, 8) })
    const lit = input.locals.reduce((sum, { type, areaRatio, daylightAccessRatio: share }, index) =>
      sum + areaRatio * (type === 'SPORTS_HALL' ? 5.1 : 1.5) * (share * said.C2ae[index] + (1 - share) * said.C2pae[index]), 0)
    expect(roomLightingControlledWPerM2(input, SPORTS, daylight, id), id).toBeCloseTo(lit, 9)
  }
})

it('has the highest Bbio of the regulation from 1 May 2026', () => {
  const at = (facts = {}) => sportsHallBbioCeiling({ permitDepositDate: '2026-05-01', climateZone: 'H2b', altitude: 0, ...facts }).maximum
  // III.I: 94 points. III.I.25: nothing in H2b, + 0.55 in H3 and − 0.15 in H2a below 400 m, + 0.4 in H2d from 400 to 800 m and + 0.05 in H1a above.
  expect([at(), at({ climateZone: 'H3' }), at({ climateZone: 'H2a' }), at({ climateZone: 'H2d', altitude: 500 }), at({ climateZone: 'H1a', altitude: 900 })])
    .toEqual([94, 145.7, 79.9, 131.6, 98.7].map(points => expect.closeTo(points, 9)))
  expect(() => at({ permitDepositDate: '2026-04-30' })).toThrow(/1 May 2026/)
})

it('has the highest DH, Cep and Cep,nr of the regulation from 1 May 2026 (AMB-643)', () => {
  const dh = (category, facts = {}) => calculateOfficeDhMaximum({ usage: SPORTS, category, partId: 'part', permitDepositDate: '2026-05-01', climateZone: 'H1a', airConditioned: false, ...facts })?.dhMaxRaw
  expect([dh(1), dh(1, { climateZone: 'H3', airConditioned: true }), dh(2), dh(3)]).toEqual([2000, 4600, 5000, undefined])
  expect(() => dh(1, { permitDepositDate: '2026-04-30' })).toThrow(/sports halls needs a real filing date from 2026-05-01/)
  const at = (facts = {}) => { const { cep, cepNr } = sportsHallCepCeilings({ permitDepositDate: '2026-07-01', climateZone: 'H1a', altitude: 0, ...facts }); return [cep.maximum, cepNr.maximum] }
  // III.II: 116 and 94 kWh/m². III.II.25: nothing in H1a and + 0.4 in H2d below 400 m, − 0.05 in H2c from 400 to 800 m and + 0.15 in H1b above.
  expect([at(), at({ climateZone: 'H2d' }), at({ climateZone: 'H2c', altitude: 500 }), at({ climateZone: 'H1b', altitude: 900 })])
    .toEqual([1, 1.4, 0.95, 1.15].map(factor => [expect.closeTo(116 * factor, 9), expect.closeTo(94 * factor, 9)]))
  expect(() => at({ permitDepositDate: '2026-04-30' })).toThrow(/1 May 2026/)
})

it('has the hot water, the trips and the lump sum of its use (Tableaux 277, 279, 310 and 335)', () => {
  const { hotWaterLitresPerM2AndWeek, hotWaterFactors } = useScenario(SPORTS), week = from(monday(3), monday(3) + 6).flatMap(day => hoursWhen(() => true).map(hour => hotWaterFactors(day, hour)))
  expect(hotWaterLitresPerM2AndWeek).toBe(13.2)
  // A full week in January, whose factor is 1.2 in the sheet of chapter 15.
  expect(week.reduce((sum, { annual, weekly }) => sum + annual * weekly, 0)).toBeCloseTo(1.2, 2)
  expect(waterOfUse(SPORTS)).toEqual({ emitter: { usage: SPORTS }, network: { coldPlugsPerHour: 2 } })
  expect(tripsOf(SPORTS)).toBe(2680)
  const none = { heating: 0, cooling: 0, hotWater: 0, lighting: 0, ventilation: 0, pumps: 0 }
  const cep = degreeHours => calculateOfficeCep({ usage: SPORTS, electricityWh: none, usefulAreaM2: 200, degreeHours, highestDegreeHours: 2000, climateZone: 'H1b', altitude: 0 }).cep
  // By hand, from 350 up to the highest DH: 0.009 × 650 and 0.009 × 1650.
  expect([cep(300), cep(1000), cep(3000)]).toEqual([0, expect.closeTo(5.85, 12), expect.closeTo(14.85, 12)])
})

it('has a DH and a Cep with installed equipment, as the calculation in Rust', async () => {
  // Windows that stay shut: with open ones a difference in the last digit can grow (AMB-217).
  const declared = more => { const own = part(SPORTS, more); delete own.officeEquipment.start; for (const window of own.building.envelope.windows) window.aouvMaxFraction = 0; return own }
  const declaration = declared(), weather = teachingClimate(siteOf(declaration)), study = own => compileBioclimatic(own, weather), fast = await loadFast()
  const { dh, limits, office: { cep } } = await simulate(study(declaration), { indicators: ['dh', 'cep'] })
  expect(limits.dh.value.dhMaxRaw ?? limits.dh.value).toBe(2000)
  expect(dh.value).toBeGreaterThan(2000)
  // By hand: 0.009 × 1650 of primary energy, and 2.3 for electricity.
  expect(cep.detail.coolingLumpSum.finalKWhPerM2 * 2.3).toBeCloseTo(14.85, 6)
  expect(fast.dh(study(declaration)).dh).toBeCloseTo(dh.value, 6)
  expect(fast.cep(study(declaration)).cep).toBeCloseTo(cep.value, 6)
  // Two alike groups on one unit have the DH and the Cep of the whole.
  const groups = [['a', 0.3], ['b', 0.7]].map(([id, factor]) => declared({ id, factor, sharedAs: 'unit' })), together = await simulateGroups(groups.map(study), { indicators: ['dh', 'cep'] })
  for (const { dh: own } of together.groups) expect(own.value).toBeCloseTo(dh.value, 5)
  expect(together.cep.value).toBeCloseTo(cep.value, 5)
  // §9.24.2 (p. 1294) has no sports hall among the uses that get heaters by default.
  const without = declared()
  without.officeEquipment.hotWater = { kind: 'NONE_IN_THE_PROJECT' }
  expect(() => study(without)).toThrow(/assumes no hot water for a restaurant, a school canteen or a sports hall/)
}, 90000)

const { parts: [, work] } = exampleBbioParts(), climate = teachingClimate(siteOf(work.declaration))
const copy = value => JSON.parse(JSON.stringify(value))
/** A hall of 48 m² with changing rooms. The last window is a horizontal one in the roof. `edit` gets the windows and the rooms. */
function hall(edit) {
  const part = JSON.parse(JSON.stringify(work).replaceAll('office-', 'sports-').replaceAll('"work"', '"sports"')), { building } = part.declaration, [{ groups: [group] }] = building.zones
  building.zones[0].usage = SPORTS
  group.roomLighting.locals.forEach((local, index) => { local.type = ['SPORTS_HALL', 'CIRCULATION', 'SANITARY', 'SHOWERS'][index] })
  const { windows } = building.envelope
  windows.push({ ...copy(windows[0]), id: 'skylight', inclination: 0, orientation: 0 })
  for (const window of windows) window.lights = 'LARGE_ROOM'
  edit?.(windows, group.roomLighting.locals)
  return { ...part, regulatoryInput: { permitDepositDate: '2026-06-01' } }
}
const run = (...parts) => simulateBbioParts({ buildingId: 'site', zoneIds: parts.map(part => part.declaration.building.zones[0].id), parts }, climate)

it('is a part of a school, with less light from evenly spread roof windows', async () => {
  const school = { ...copy(work), regulatoryInput: { permitDepositDate: '2026-06-01' } }, [zone] = school.declaration.building.zones
  zone.usage = 4
  zone.groups[0].roomLighting.locals.forEach((local, index) => { local.type = ['CLASSROOM', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY'][index] })
  const report = await run(school, hall()), light = part => part.annualEnergy.lighting
  // H2b below 400 m, 80 m² each: 68 + 35 − 0.05 × 80 points for the school (AMB-479) and 94 for the hall.
  expect(report.parts.map(({ rawMaxBbio }) => rawMaxBbio)).toEqual([expect.closeTo(99, 9), expect.closeTo(94, 9)])
  expect(report.rawMaxBbio).toBeCloseTo((99 + 94) / 2, 9)
  const { parts: [evenly] } = await run(hall(windows => { windows.at(-1).lights = 'LARGE_ROOM_EVENLY' }))
  const { parts: [others] } = await run(hall(windows => { for (const window of windows) window.lights = 'OTHER_ROOMS' }))
  expect(light(evenly)).toBeLessThan(light(report.parts[1]))
  // A sloping roof has them too (p. 492 names saw-tooth roofs).
  await expect(run(hall(windows => { Object.assign(windows.at(-1), { inclination: 30, orientation: 'S', lights: 'LARGE_ROOM_EVENLY' }) }))).resolves.toBeDefined()
  // Windows of the changing rooms alone leave the hall dark: its lamps have 5.1 W/m² on 48 m² in all hours of light.
  const lit = from(1, 365).flatMap(day => hoursWhen(hour => lighting(day, hour) === 1)).length
  expect(light(others)).toBeGreaterThan(48 * 5.1 * lit)
  expect(light(report.parts[1])).toBeLessThan(48 * 5.1 * lit)
}, 90000)

it('may have a hall without any daylight', async () => {
  const { parts: [dark] } = await run(hall((windows, locals) => {
    windows.length = 0
    for (const local of locals) local.daylightAccessRatio = 0
  }))
  const lit = from(1, 365).flatMap(day => hoursWhen(hour => lighting(day, hour) === 1)).length
  // 0.6, 0.1, 0.25 and 0.05 of 80 m² with the lamps of the hall, the entrance, the changing rooms and the showers.
  expect(dark.annualEnergy.lighting).toBeCloseTo(80 * (0.6 * 5.1 + 0.1 * 1.5 + 0.25 * 2.6 + 0.05 * 2.6) * lit, 4)
}, 60000)

it('refuses a window that does not say what it lights, and says what to choose', async () => {
  const refusal = edit => run(hall(edit)).then(() => 'accepted', error => error.message)
  const last = 'parts[0].building.envelope.windows[4].lights'
  expect(await refusal(windows => { delete windows[4].lights })).toMatch(/windows\[4\]\.lights.*'skylight'.*LARGE_ROOM if.*OTHER_ROOMS if.*LARGE_ROOM_EVENLY if/)
  expect(await refusal(windows => { windows[4].lights = 'HALL' })).toMatch(/unknown value HALL.*LARGE_ROOM if/)
  expect(await refusal(windows => { windows[0].lights = 'LARGE_ROOM_EVENLY' })).toMatch(/only a roof window.*below 60°.*Choose LARGE_ROOM\./)
  expect(await refusal(windows => { Object.assign(windows[4], { inclination: 60, lights: 'LARGE_ROOM_EVENLY' }) })).toMatch(/only a roof window/)
  expect(await refusal(windows => { windows.push({ ...copy(windows[4]), id: 'other', lights: 'LARGE_ROOM_EVENLY' }) })).toMatch(/'other'.*another roof window.*Choose the same value/)
  expect(await refusal((windows, locals) => { windows[4].lights = 'LARGE_ROOM_EVENLY'; locals[0].daylightAccessRatio = 0.8 })).toMatch(/daylightAccessRatio of 1/)
  expect(await refusal((windows, locals) => { locals[0].type = 'SERVICE_ROOM' })).toMatch(/no room of the type SPORTS_HALL.*Choose OTHER_ROOMS/)
  expect(await refusal((windows, locals) => { for (const local of locals) local.type = 'SPORTS_HALL'; windows[4].lights = 'OTHER_ROOMS' })).toContain(last)
  // The windows of a home, an office or a school have no such field.
  await expect(run((() => { const office = copy(work); office.declaration.building.envelope.windows[1].lights = 'OTHER_ROOMS'; return office })())).rejects.toThrow(/windows\[1\]\.lights.*leave out `lights`/)
  const shell = exampleShell(), house = copy(bioclimaticDeclaration(compile(shell, teachingClimate(siteOf(shell)))))
  house.building.envelope.windows[0].lights = 'OTHER_ROOMS'
  await expect((async () => simulate(compileBioclimatic(house, climate)))()).rejects.toThrow(/windows\[0\]\.lights.*Leave out `lights` in a home/)
}, 60000)
