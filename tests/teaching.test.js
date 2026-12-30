// Teaching: use 7 of Annexe III Tableau 4 (higher education, research and unusual teaching), and the timetables of uses 4 and 5. Everything is invented.
import { expect, it } from 'vitest'
import { loadFast } from '../fast/index.js'
import { compileBioclimatic, higherEducationBbioCeiling, importRsee, importRseeOffice, importRseeSummer, inspectRsee, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { occupancyForShutters } from '../dist/method/core/internal-gains/conventional-scenario.js'
import { useScenario } from '../dist/method/core/internal-gains/use-scenarios.js'
import { bbioVentilationFlowsWithRooms } from '../dist/method/core/ventilation/tertiary-bbio-ventilation.js'
import { syntheticRsee } from './rsee-fixture.js'

const HIGHER = 7, PRIMARY = 4, SECONDARY = 5
/** 100 m²: half classrooms, a lecture hall, circulation and toilets. Their numbers follow the rooms of chapter 15 (AMB-473). */
const numbers = [2, 4, 1, 7]
const file = [['<Usage>3<', '<Usage>7<'], [/<Locaux_Bureau>(\d)<\/Locaux_Bureau>/g, (_, office) => `<Locaux_Universite>${numbers[office]}</Locaux_Universite>`],
  ['<Qv_occ_BBIO>400<', '<Qv_occ_BBIO>740<'], ['</Simu>', '<Date_depot_PC>2026-07-06</Date_depot_PC></Simu>']].reduce((text, [from, to]) => {
  expect(text).toMatch(from)
  return text.replace(from, to)
}, syntheticRsee({ buildings: [{ usage: 3, exact: true }] }))
const codes = notes => notes.map(({ code }) => code)
const refusal = (text, read = importRsee) => {
  try { read(text) } catch (error) { return error }
  throw new Error('Expected a refusal')
}
const study = declaration => compileBioclimatic(declaration, teachingClimate(siteOf(declaration)))

it('has people from 7 to 19 h on weekdays and until noon on Saturday, all year', () => {
  const { isOccupied, isVentilated, lighting, occupiedHoursOfWeek, normalSetpoints, heatingSetpoint, coolingSetpoint } = useScenario(HIGHER)
  // Five days of 12 hours and one of 5.
  expect(occupiedHoursOfWeek()).toBe(65)
  expect(normalSetpoints()).toEqual({ heating: 19, cooling: 26 })
  // Day 9 is Tuesday 9 January, day 13 the Saturday and day 14 the Sunday after it. Day 219 is Tuesday 7 August.
  for (const [day, first, last] of [[9, 7, 18], [13, 7, 11], [219, 7, 18]]) {
    for (let hour = 0; hour < 24; hour++) {
      const present = hour >= first && hour <= last
      expect([isOccupied(day, hour), isVentilated(day, hour), lighting(day, hour)], `${day} ${hour}`).toEqual([present, present, present ? 1 : 0])
      expect([heatingSetpoint(day, hour), coolingSetpoint(day, hour)], `${day} ${hour}`).toEqual(present ? [19, 26] : [16, 30])
    }
  }
  expect(isOccupied(14, 10)).toBe(false)
  expect(() => isOccupied(9, 24)).toThrow(/from 0 to 23/)
})

it('has the heat of people and equipment that follows by hand from the rooms of the scenario', () => {
  const { gains } = useScenario(HIGHER), day = gains(9, 10), night = gains(9, 2)
  // Share × people per m², in the hour from 10 h of a full week: offices, classrooms, library, lecture hall, computers, and half in the meeting rooms.
  const people = 0.1 * 0.1 + 0.25 * 0.67 + 0.05 * 0.1 + 0.15 * 0.33 + 0.05 * 0.335 + 0.05 * 0.42 * 0.5
  expect(people).toBeCloseTo(0.25925, 12)
  expect(day.occupantsWPerM2).toBeCloseTo(90 * 0.25925, 10)
  expect(day.occupantMoistureKgPerHPerM2).toBeCloseTo(0.055 * 0.25925, 12)
  // 1.6 + 0.125 + 0.25 + 1.5 + 1.28975 + 0.25 W/m².
  expect(day.equipmentWPerM2).toBeCloseTo(5.01475, 10)
  // At night 0.11111 of the offices and the library, and 0.111 of the computers.
  expect(night.equipmentWPerM2).toBeCloseTo(1.85 * 0.11111 + 1.28975 * 0.111, 10)
  expect(night.occupantsWPerM2).toBe(0)
  // In the first week of January there are no lessons. The offices, the library and the meeting rooms are in use.
  expect(gains(2, 10).occupantsWPerM2).toBeCloseTo(90 * (0.01 + 0.005 + 0.0105), 10)
})

it('has the airflow of Tableau 56-1', () => {
  const flow = (area, hour) => bbioVentilationFlowsWithRooms(HIGHER, 'a', area, 9, hour).supply
  expect(flow(300, 10)).toBeCloseTo(7.4 * 300, 8)
  expect(flow(300, 3)).toBeCloseTo(180, 8)
  expect(flow(50, 3)).toBe(60)
})

it('has holidays in schools, with the setpoint of a long absence (Tableau 5)', () => {
  // January has 4 weeks in the conventional year, so day 38 is Wednesday of the second week of February: a holiday in uses 4 and 5.
  for (const use of [PRIMARY, SECONDARY]) {
    const { isOccupied, heatingSetpoint, coolingSetpoint, gains } = useScenario(use)
    expect([isOccupied(38, 10), heatingSetpoint(38, 10), coolingSetpoint(38, 10)], use).toEqual([false, 7, 30])
    expect(gains(38, 10).occupantsWPerM2).toBe(0)
    expect([isOccupied(9, 10), heatingSetpoint(9, 10)], use).toEqual([true, 19])
  }
})

it('leaves the blinds in their state of the night whenever nobody is there (Eqs. 50 to 53)', () => {
  expect(occupancyForShutters(HIGHER, 9, 10)).toBe(1)
  for (const [day, hour] of [[9, 3], [9, 20], [13, 14], [14, 12]]) expect(occupancyForShutters(HIGHER, day, hour), `${day} ${hour}`).toBe(-1)
})

it('reads a building of higher education from a study file', () => {
  const { declaration: { building }, report } = importRsee(file), [{ groups: [group], ...zone }] = building.zones
  expect(inspectRsee(file).buildings[0]).toMatchObject({ importable: true, usages: [7], usefulM2: 100 })
  expect(report.building).toMatchObject({ usage: 7, dwellings: 0 })
  expect(zone).toMatchObject({ usage: 7, isCooled: false })
  expect(group.roomLighting.locals.map(({ type, areaRatio }) => [type, areaRatio])).toEqual([['CLASSROOM', 0.5], ['LECTURE_HALL', 0.125], ['CIRCULATION', 0.25], ['SANITARY', 0.125]])
  expect(codes(report.mapped)).toContain('OFFICE_AIRFLOW')
  expect(codes(report.approximated)).toContain('TEACHING_NOT_COMPARED')
  expect(codes(report.approximated)).not.toContain('MEETING_ROOM_LIGHT')
  expect(report.unrecognised).toEqual([])
  expect(JSON.stringify([report.mapped, report.approximated, report.dropped])).not.toMatch(/\boffices?\b|\bhomes?\b/i)
})

it('has a Bbio with the light of its rooms', async () => {
  const { bbio, hours } = await simulate(study(importRsee(file).declaration), { hours: 'all' }), lit = hours.bbio.map(({ groups: [group] }) => group.lightingW / 100)
  // Eq. 782 and Tableau 78 without daylight: 2 W/m² for 100 lux, times C1. 0.5 × 6 × 0.90 + 0.125 × 6 × 0.75 + 0.25 × 2 × 0.55 + 0.125 × 4 × 0.65.
  const most = Math.max(...lit)
  expect(most).toBeLessThanOrEqual(3.8625 + 1e-9)
  expect(most).toBeGreaterThan(3)
  const { heatingNeeds, coolingNeeds, lightingNeeds } = bbio.detail.components
  expect(bbio.value).toBeCloseTo(2 * heatingNeeds + 2 * coolingNeeds + 5 * lightingNeeds, 9)
}, 90000)

it('refuses what is not calculated for teaching', async () => {
  const other = (from, to) => { expect(file).toContain(from); return file.replace(from, to) }
  expect(refusal(other('<Usage>7<', '<Usage>4<'))).toMatchObject({ code: 'NOT_A_HOUSE', message: expect.stringMatching(/school/) })
  expect(refusal(other('2026-07-06', '2026-04-30')).code).toBe('UNSUPPORTED_ELEMENT')
  expect(refusal(other('<Locaux_Universite>4<', '<Locaux_Universite>8<')).code).toBe('UNSUPPORTED_ELEMENT')
  expect(refusal(file, importRseeOffice).code).toBe('UNSUPPORTED_ELEMENT')
  expect(refusal(file, importRseeSummer).code).toBe('NOT_A_HOUSE')
  const { declaration } = importRsee(file), school = globalThis.structuredClone(declaration)
  school.building.zones[0].usage = PRIMARY
  expect(refusal(school, study).message).toMatch(/Schools \(usages 4 and 5\)/)
  expect(refusal({ ...declaration, officeEquipment: {} }, study).message).toMatch(/Only a study of offices/)
  const lamp = globalThis.structuredClone(declaration)
  lamp.building.zones[0].groups[0].roomLighting.locals[0].type = 'KITCHEN'
  expect(refusal(lamp, study).message).toMatch(/KITCHEN/)
  expect((await loadFast()).bbio(study(declaration)).refused).toBe('NOT_A_HOUSE')
})

it('has the highest Bbio of the regulation', () => {
  const at = (facts = {}) => higherEducationBbioCeiling({ permitDepositDate: '2026-07-06', climateZone: 'H1c', altitude: 0, category: 1, ...facts }).maximum
  // III.I: 122 points on average. III.I.7: + 0.2 in H1c, + 0.6 in H1b above 800 m, − 0.05 in H2a, and + 0.2 in H2c for category 3.
  expect(at()).toBeCloseTo(146.4, 10)
  expect(at({ climateZone: 'H1b', altitude: 900 })).toBeCloseTo(195.2, 10)
  expect(at({ climateZone: 'H2a' })).toBeCloseTo(115.9, 10)
  expect(at({ climateZone: 'H2c', category: 3 })).toBeCloseTo(146.4, 10)
  expect(() => at({ permitDepositDate: '2026-04-30' })).toThrow(/1 May 2026/)
  expect(() => at({ climateZone: 'H4' })).toThrow(/H1a/)
})
