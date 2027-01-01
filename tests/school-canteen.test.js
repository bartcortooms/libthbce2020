// School canteens: uses 26 (one meal a day) and 27 (three meals) of Annexe III Tableau 4 (AMB-483, AMB-484). Everything is invented.
import { expect, it } from 'vitest'
import { compileBioclimatic, exampleBbioParts, schoolCanteenBbioCeiling, schoolCanteenCepCeilings, simulate, simulateBbioParts, simulateGroups, siteOf, teachingClimate } from 'libthbce2020'
import { occupancyForShutters } from '../dist/method/core/internal-gains/conventional-scenario.js'
import { useScenario } from '../dist/method/core/internal-gains/use-scenarios.js'
import { tripsOf } from '../dist/method/core/lifts.js'
import { calculateOfficeDhMaximum } from '../dist/method/core/regulatory/calculators/dh-maximum-office.js'
import { roomLightingBaseWPerM2 } from '../dist/method/core/lighting/room-lighting.js'
import { figure34UsageParameters } from '../dist/method/core/solar/gpm-constants.js'
import { atNight, blindFamilyOf } from '../dist/method/core/solar/gpm-families.js'
import { calculateOfficeCep } from '../dist/method/indicators/cep/office-cep.js'
import { bbioVentilationFlowsWithRooms } from '../dist/method/core/ventilation/tertiary-bbio-ventilation.js'
import { waterOfUse } from '../dist/method/simulation/office-hot-water.js'
import { loadFast } from '../fast/index.js'
import { part } from './part-of-offices.js'

const ONE = 26, THREE = 27, PRIMARY = 4
/** The first day of a week of the conventional year. Day 1 is a Monday. */
const monday = week => 7 * (week - 1) + 1
const from = (first, last) => Array.from({ length: last - first + 1 }, (_, index) => first + index)
const hoursWhen = test => from(0, 23).filter(test)

it('has people from 9 to 15 h, or from 6 to 15 and 16 to 20 h, on weekdays (chapter 15)', () => {
  const one = useScenario(ONE), three = useScenario(THREE), day = monday(10)
  expect([one.occupiedHoursOfWeek(), three.occupiedHoursOfWeek()]).toEqual([5 * 6, 5 * 13])
  expect(hoursWhen(hour => one.isOccupied(day, hour))).toEqual(from(9, 14))
  expect(hoursWhen(hour => one.isVentilated(day, hour))).toEqual(from(9, 14))
  expect(hoursWhen(hour => three.isOccupied(day, hour))).toEqual([...from(6, 14), ...from(16, 19)])
  // Air, light and setpoints: 5 to 14 h and 15 to 19 h.
  const ahead = [...from(5, 13), ...from(15, 18)]
  expect(hoursWhen(hour => three.isVentilated(day, hour))).toEqual(ahead)
  expect(hoursWhen(hour => three.lighting(day, hour) === 1)).toEqual(ahead)
  expect(hoursWhen(hour => three.heatingSetpoint(day, hour) === 19)).toEqual(ahead)
  for (const use of [one, three]) expect(hoursWhen(hour => use.isOccupied(day + 5, hour))).toEqual([])
})

it('lowers the setpoints at night to 16 °C, and to 7 °C from Friday afternoon to Monday morning', () => {
  const { heatingSetpoint, coolingSetpoint } = useScenario(ONE), day = monday(10)
  expect([heatingSetpoint(day + 1, 3), heatingSetpoint(day + 1, 10), heatingSetpoint(day + 1, 15)]).toEqual([16, 19, 16])
  expect([heatingSetpoint(day + 4, 14), heatingSetpoint(day + 4, 15), heatingSetpoint(day + 6, 12), heatingSetpoint(day + 7, 8), heatingSetpoint(day + 7, 9)]).toEqual([19, 7, 7, 7, 19])
  expect([coolingSetpoint(day + 1, 10), coolingSetpoint(day + 1, 3)]).toEqual([26, 30])
})

it('is closed in the holidays and all summer', () => {
  for (const use of [ONE, THREE]) {
    const { isOccupied, isVentilated, lighting, heatingSetpoint, gains } = useScenario(use)
    for (const week of [1, 5, 6, 15, 16, ...from(27, 35), 43, 52]) {
      const day = monday(week) + 1
      expect([isOccupied(day, 12), isVentilated(day, 12), lighting(day, 12), heatingSetpoint(day, 12), gains(day, 12).occupantsWPerM2], `${use} week ${week}`).toEqual([false, false, 0, 7, 0])
      expect(occupancyForShutters(use, day, 15)).toBe(-1)
    }
    for (const week of [2, 4, 7, 14, 17, 26, 36, 42, 44, 51]) expect(isOccupied(monday(week) + 1, 12), `${use} week ${week}`).toBe(true)
  }
})

it('has the heat of its guests and nothing from the kitchen', () => {
  // 0.77 people per m² in 0.7 of the floor. One meal: all of them from 12 to 13 h, half in the hour before and after, at 90 W and 55 g/h.
  const one = useScenario(ONE).gains, three = useScenario(THREE).gains, day = monday(10), people = 0.7 * 0.77
  expect([10, 11, 12, 13, 14].map(hour => one(day, hour).occupantsWPerM2 / 90 / people)).toEqual([0, 0.5, 1, 0.5, 0].map(share => expect.closeTo(share, 12)))
  expect(one(day, 12).occupantMoistureKgPerHPerM2).toBeCloseTo(0.055 * people, 12)
  // Three meals: a quarter in the morning and the evening, 0.8 at most at noon, at 105 W. At 5 h nobody is there yet.
  expect([5, 6, 11, 12, 16, 18].map(hour => three(day, hour).occupantsWPerM2 / 105 / people)).toEqual([0, 0.25, 0.8, 0.5, 0.25, 0.25].map(share => expect.closeTo(share, 12)))
  for (const gains of [one, three]) for (const hour of from(0, 23)) expect(gains(day, hour).equipmentWPerM2).toBe(0)
})

it('has the airflow of Tableau 56-1 and the light of Tableau 78', () => {
  for (const use of [ONE, THREE]) {
    const flow = (area, hour) => bbioVentilationFlowsWithRooms(use, 'a', area, monday(10), hour).supply
    expect([flow(300, 10), flow(300, 3), flow(100, 3)]).toEqual([2400, 90, 60])
    const room = type => roomLightingBaseWPerM2({ kind: 'COMPLETE_GROUP_AREA', locals: [{ id: 'a', type, areaRatio: 1, daylightAccessRatio: 0 }] }, use, 'room')
    // Eq. 782: 200 lux is 4 W/m², times C1.
    expect([room('RESTAURANT'), room('KITCHEN'), room('SERVICE_ROOM')]).toEqual([4, 4, expect.closeTo(0.2, 12)])
    expect(() => room('CLASSROOM')).toThrow(/unsupported lighting type/)
  }
})

it('has the blinds of restaurants (Figures 34, 37-1, 40-1 and 43-1)', () => {
  for (const use of [ONE, THREE]) {
    expect(figure34UsageParameters(use)).toEqual({ pocc: 0.9, pderog: 0.1 })
    const { volet, store_enroulable: roller, venetian } = blindFamilyOf(use)
    for (const { occ, inocc } of [volet.manual.nonMotorized, volet.manual.motorized]) {
      expect([occ.Eclman.winter, occ.Eclman.summer_above, atNight(occ.nightRprot, 'winter'), atNight(inocc.nightRprot, 'summer')]).toEqual([150000, 150000, 0.1, 0.9])
    }
    expect(volet.manual.nonMotorized.inocc.RprotDay).toEqual({ winter: 0.05, mid: 0.1, summer_below: 0.2, summer_above: 0.4 })
    expect(volet.manual.motorized.inocc.RprotDay.summer_above).toBe(0.5)
    expect(volet.manual.nonMotorized.occ.Rprot0).toEqual({ winter: 0.1, mid: 0.1, summer_below: 0.1, summer_above: 0.15 })
    expect([volet.derogation.sansDetecteur, volet.derogation.avecDetecteur].map(({ Eclman, nightRprot }) => [Eclman.summer_above, nightRprot])).toEqual([[150000, 0.1], [150000, 0.1]])
    expect([roller.manual.nonMotorized, roller.manual.motorized].map(({ occ, inocc }) => [occ.Eclman.winter, atNight(occ.nightRprot, 'mid'), atNight(inocc.nightRprot, 'mid')])).toEqual([[60000, 0.1, 0.8], [60000, 0.1, 0.9]])
    expect([atNight(roller.derogation.sansDetecteur.nightRprot, 'winter'), atNight(roller.derogation.sansDetecteur.nightRprot, 'summer'), atNight(roller.derogation.avecDetecteur.nightRprot, 'summer')]).toEqual([0.15, 0.2, 0.15])
    expect(venetian.summer).toEqual({ dayBelow: 0.2, dayAtOrAbove: 0.7, night: 0.2, inoccDay: 0.4, inoccNight: 0.4 })
  }
})

it('leaves the blinds as by day in the empty hour of the afternoon, with three meals (Eq. 52)', () => {
  const states = use => from(0, 23).map(hour => occupancyForShutters(use, monday(10), hour))
  expect(states(THREE)).toEqual([...Array(6).fill(-1), ...Array(9).fill(1), 0, ...Array(4).fill(1), ...Array(4).fill(-1)])
  expect(states(ONE)).toEqual([...Array(9).fill(-1), ...Array(6).fill(1), ...Array(9).fill(-1)])
})

it('has the highest Bbio of the regulation from 1 May 2026', () => {
  const at = (usage, facts = {}) => schoolCanteenBbioCeiling({ permitDepositDate: '2026-05-01', climateZone: 'H1a', altitude: 0, usage, ...facts }).maximum
  // III.I: 76 and 116 points. III.I.26 and 27: + 0.15 and + 0.10 in H1a, + 0.35 and + 0.30 in H2c above 800 m, − 0.05 in H2a.
  expect([at(ONE), at(THREE)]).toEqual([expect.closeTo(87.4, 10), expect.closeTo(127.6, 10)])
  expect([ONE, THREE].map(use => at(use, { climateZone: 'H2c', altitude: 900 }))).toEqual([expect.closeTo(102.6, 10), expect.closeTo(150.8, 10)])
  expect(at(ONE, { climateZone: 'H2a' })).toBeCloseTo(72.2, 10)
  expect(() => at(ONE, { permitDepositDate: '2026-04-30' })).toThrow(/1 May 2026/)
  expect(() => at(PRIMARY)).toThrow(/26, 27/)
})

it('has the highest DH, Cep and Cep,nr of the regulation from 1 May 2026 (AMB-646)', () => {
  const dh = (usage, category, facts = {}) => calculateOfficeDhMaximum({ usage, category, partId: 'part', permitDepositDate: '2026-05-01', climateZone: 'H1a', airConditioned: false, ...facts })?.dhMaxRaw
  const south = { climateZone: 'H3', airConditioned: true }
  for (const [usage, ...found] of [[ONE, 40, 170, 170], [THREE, 260, 650, 650]]) expect([dh(usage, 1), dh(usage, 1, south), dh(usage, 2), dh(usage, 3)]).toEqual([...found, undefined])
  expect(() => dh(ONE, 1, { permitDepositDate: '2026-04-30' })).toThrow(/school canteens needs a real filing date from 2026-05-01/)
  const at = (usage, facts = {}) => { const { cep, cepNr } = schoolCanteenCepCeilings({ permitDepositDate: '2026-07-01', climateZone: 'H1a', altitude: 0, usage, ...facts }); return [cep.maximum, cepNr.maximum] }
  // III.II: 251 and 119, 329 and 153 kWh/m². III.II.26 and 27: + 0.1 and + 0.05 in H1a, + 0.1 and + 0.1 in H3 above 800 m, − 0.15 and − 0.05 in H3 by the sea.
  const near = (...values) => values.map(value => expect.closeTo(value, 9))
  expect([at(ONE), at(THREE)]).toEqual([near(251 * 1.1, 119 * 1.1), near(329 * 1.05, 153 * 1.05)])
  expect([ONE, THREE].map(use => at(use, { climateZone: 'H3', altitude: 900 }))).toEqual([near(251 * 1.1, 119 * 1.1), near(329 * 1.1, 153 * 1.1)])
  expect([ONE, THREE].map(use => at(use, { climateZone: 'H3' }))).toEqual([near(251 * 0.85, 119 * 0.85), near(329 * 0.95, 153 * 0.95)])
  expect(() => at(ONE, { permitDepositDate: '2026-04-30' })).toThrow(/1 May 2026/)
})

it('has the hot water and the trips of its use (Tableaux 277, 279 and 310)', () => {
  // A full week in January: all shares of the hours and the factor of the week, 1, with 4.5 and 9.8 L/m².
  for (const [use, litres] of [[ONE, 4.5], [THREE, 9.8]]) {
    const { hotWaterLitresPerM2AndWeek, hotWaterFactors } = useScenario(use), week = from(monday(3), monday(3) + 6).flatMap(day => hoursWhen(() => true).map(hour => hotWaterFactors(day, hour)))
    expect(hotWaterLitresPerM2AndWeek).toBe(litres)
    expect(week.reduce((sum, { annual, weekly }) => sum + annual * weekly, 0)).toBeCloseTo(1, 2)
    expect(waterOfUse(use)).toEqual({ emitter: { usage: use }, network: { coldPlugsPerHour: 2 } })
  }
  expect([tripsOf(ONE), tripsOf(THREE)]).toEqual([402, 1206])
})

it('has the lump sum for cooling only where more than 350 °C·h are allowed (Eq. 2493 and Tableau 335)', () => {
  const none = { heating: 0, cooling: 0, hotWater: 0, lighting: 0, ventilation: 0, pumps: 0 }
  const cep = (usage, degreeHours, highestDegreeHours) => calculateOfficeCep({ usage, electricityWh: none, usefulAreaM2: 200, degreeHours, highestDegreeHours, climateZone: 'H1b', altitude: 0 }).cep
  expect([cep(ONE, 500, 40), cep(THREE, 500, 260), cep(ONE, 30, 40)]).toEqual([0, 0, 0])
  // By hand, in category 2 with three meals, where the highest DH is 650: 0.009 × 150 and 0.009 × 300.
  expect([cep(THREE, 500, 650), cep(THREE, 900, 650)]).toEqual([expect.closeTo(1.35, 12), expect.closeTo(2.7, 12)])
})

it.each([ONE, THREE])('has a DH and a Cep with installed equipment (use %i), as the calculation in Rust', async use => {
  const declared = more => { const own = part(use, more); delete own.officeEquipment.start; for (const window of own.building.envelope.windows) window.aouvMaxFraction = 0; return own }
  const declaration = declared(), climate = teachingClimate(siteOf(declaration)), study = own => compileBioclimatic(own, climate), fast = await loadFast()
  const { dh, limits, office: { cep, finalEnergy } } = await simulate(study(declaration), { indicators: ['dh', 'cep', 'finalEnergy'] })
  expect(dh.value).toBeGreaterThan(350)
  expect(limits.dh.value.dhMaxRaw ?? limits.dh.value).toBe(use === ONE ? 40 : 260)
  // The DH counts for the sum of Eq. 2493 up to the highest one allowed, which is below the 350 °C·h from which it counts. So nothing is added.
  expect(cep.detail.coolingLumpSum).toMatchObject({ degreeHours: dh.value, finalKWhPerM2: 0 })
  expect(cep.value).toBeCloseTo(2.3 * Object.values(finalEnergy.detail.uses).reduce((sum, value) => sum + value, 0) / declaration.building.zones[0].groups[0].area, 6)
  expect(fast.dh(study(declaration)).dh).toBeCloseTo(dh.value, 6)
  expect(fast.cep(study(declaration)).cep).toBeCloseTo(cep.value, 6)
  if (use === THREE) {
    // Two alike groups on one unit have the DH and the Cep of the whole.
    const groups = [['a', 0.3], ['b', 0.7]].map(([id, factor]) => declared({ id, factor, sharedAs: 'unit' })), together = await simulateGroups(groups.map(study), { indicators: ['dh', 'cep'] })
    for (const { dh: own } of together.groups) expect(own.value).toBeCloseTo(dh.value, 5)
    expect(together.cep.value).toBeCloseTo(cep.value, 5)
  }
  // §9.24.2 (p. 1294) has no canteen among the uses that get heaters by default.
  const without = declared()
  without.officeEquipment.hotWater = { kind: 'NONE_IN_THE_PROJECT' }
  expect(() => study(without)).toThrow(/assumes no hot water for a restaurant, a school canteen/)
}, 90000)

it('is a part of a school building', async () => {
  const { parts: [, work] } = exampleBbioParts(), climate = teachingClimate(siteOf(work.declaration)), permitDepositDate = '2026-06-01'
  const wing = (id, usage, kinds) => {
    const part = JSON.parse(JSON.stringify(work).replaceAll('office-', id + '-').replaceAll('"work"', `"${id}"`)), [zone] = part.declaration.building.zones
    zone.usage = usage
    zone.groups[0].roomLighting.locals.forEach((local, index) => { local.type = kinds[index] })
    return { ...part, regulatoryInput: { permitDepositDate } }
  }
  const canteen = usage => wing('canteen', usage, ['RESTAURANT', 'KITCHEN', 'SERVICE_ROOM', 'SERVICE_ROOM'])
  const run = (...parts) => simulateBbioParts({ buildingId: 'school', zoneIds: parts.map(part => part.declaration.building.zones[0].id), parts }, climate)
  const school = wing('school', PRIMARY, ['CLASSROOM', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY'])
  const report = await run(school, canteen(ONE))
  // H2b below 400 m, 80 m² each: 68 + 35 − 0.05 × 80 for the school and 76 for the canteen.
  expect(report.parts.map(({ rawMaxBbio }) => rawMaxBbio)).toEqual([expect.closeTo(99, 9), expect.closeTo(76, 9)])
  expect(report.rawMaxBbio).toBeCloseTo((99 + 76) / 2, 9)
  expect(report.totalBbio).toBeCloseTo((report.parts[0].totalBbio + report.parts[1].totalBbio) / 2, 9)
  // The lamps never have more than 2 W/m² for 100 lux: 0.7 × 4 + 0.3 × 0.2 W/m² on 80 m², in the hours of light of a year.
  const lit = from(1, 365).flatMap(day => hoursWhen(hour => useScenario(ONE).lighting(day, hour) === 1)).length
  const { lighting } = report.parts[1].annualEnergy
  expect(lighting).toBeLessThanOrEqual(80 * 2.86 * lit)
  expect(lighting).toBeGreaterThan(0)
  // Three meals: more hours of people, air and light. This canteen stands alone.
  const { declaration } = canteen(THREE)
  declaration.bbio.initialHumidity = [{ groupId: declaration.building.zones[0].groups[0].id, endHour: 0, humidity: 0.006 }]
  declaration.building.regulatoryReferenceSurface.scope = { kind: 'whole-building' }
  const { bbio, hours } = await simulate(compileBioclimatic(declaration, climate), { indicators: ['bbio'], hours: 'all' })
  expect(bbio.value).toBeGreaterThan(report.parts[1].totalBbio)
  // AMB-580, p. 263. In a warm room of a group that may be cooled, 0.9 of the people (Figure 34) open the windows in class BR1 until it is
  // 1 °C below the setpoint of the hour outside: up to 29 °C from 14 to 15 h and from 19 to 20 h, when the setpoint is 30 °C, and up to 25 °C before.
  const warm = hours.bbio.filter(({ groups: [group] }, hour) => group.occupied && group.coolingAuthorized && hours.bbio[hour - 1].groups[0].end.operativeC >= 25)
  const between25And29 = setpoint => warm.filter(({ outdoorC, groups: [group] }) => group.coolingSetpointC === setpoint && outdoorC > 25 && outdoorC < 29)
  expect([...new Set(between25And29(30).map(({ hourOfDay }) => hourOfDay))].sort()).toEqual([14, 19])
  for (const [setpoint, share] of [[30, 0.9], [26, 0]]) for (const { hour, groups: [group] } of between25And29(setpoint)) for (const { opening } of group.bays) expect(opening.rouv, `${setpoint} °C, hour ${hour}`).toBeCloseTo(share, 12)
  expect(between25And29(26).length).toBeGreaterThan(0)
  // AMB-581, Eqs. 57 to 61, 84 and 88. Cooling starts at 9 h on the day when four weeks have 40 °C·h above the limit, less when fewer people came than
  // the 65 h of an ordinary week. The limit is 0.33 × the running mean of the outdoor temperature + 20.8 °C, and at least the setpoint of the hour.
  const mean = [0], nine = day => hours.bbio.findIndex(({ dayOfYear, hourOfDay }) => dayOfYear === day && hourOfDay === 9)
  for (let day = 1; day < 183; day++) mean.push(0.8 * mean[day - 1] + 0.2 * hours.bbio.slice(24 * day - 24, 24 * day).reduce((sum, { outdoorC }) => sum + outdoorC, 0) / 24)
  const startsBy = setpointOf => from(8, 182).find(day => {
    const peopled = hours.bbio.slice(Math.max(nine(7), nine(day) - 672), nine(day)).filter(({ groups: [group] }) => group.occupied)
    const excess = peopled.reduce((sum, { hour, groups: [group] }) => sum + Math.max(0, group.freeOperativeC - Math.max(setpointOf(group), 0.33 * mean[Math.floor(hour / 24)] + 20.8)), 0)
    return excess >= 40 * Math.max(0.5, peopled.length / (4 * 65))
  })
  const start = hours.bbio.find(({ groups: [group] }) => group.coolingAuthorized)
  expect([start.dayOfYear, start.hourOfDay]).toEqual([startsBy(group => group.coolingSetpointC), 9])
  expect(startsBy(() => 26)).toBe(start.dayOfYear - 1)
  const early = canteen(ONE)
  early.regulatoryInput.permitDepositDate = '2026-04-30'
  await expect(run(early)).rejects.toThrow(/2026-05-01/)
}, 90000)
