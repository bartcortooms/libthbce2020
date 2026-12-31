// School canteens: uses 26 (one meal a day) and 27 (three meals) of Annexe III Tableau 4 (AMB-483, AMB-484). Everything is invented.
import { expect, it } from 'vitest'
import { compileBioclimatic, exampleBbioParts, schoolCanteenBbioCeiling, simulate, simulateBbioParts, siteOf, teachingClimate } from 'libthbce2020'
import { occupancyForShutters } from '../dist/method/core/internal-gains/conventional-scenario.js'
import { useScenario } from '../dist/method/core/internal-gains/use-scenarios.js'
import { roomLightingBaseWPerM2 } from '../dist/method/core/lighting/room-lighting.js'
import { figure34UsageParameters } from '../dist/method/core/solar/gpm-constants.js'
import { atNight, blindFamilyOf } from '../dist/method/core/solar/gpm-families.js'
import { bbioVentilationFlowsWithRooms } from '../dist/method/core/ventilation/tertiary-bbio-ventilation.js'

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
  expect(() => at(PRIMARY)).toThrow(/usage 26/)
})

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
