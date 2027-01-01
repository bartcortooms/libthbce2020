// Teaching: uses 4 and 5 (schools) and 7 (higher education, research and unusual teaching) of Annexe III Tableau 4. Everything is invented.
import { expect, it } from 'vitest'
import { bbioCeilingOf, cepCeilingsOf, compileBioclimatic, higherEducationBbioCeiling, importRsee, importRseeOffice, importRseeSummer, inspectRsee, schoolBbioCeiling, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { UsageType } from '../dist/method/core/building/types.js'
import { occupancyForShutters } from '../dist/method/core/internal-gains/conventional-scenario.js'
import { useScenario } from '../dist/method/core/internal-gains/use-scenarios.js'
import { roomLightingBaseWPerM2 } from '../dist/method/core/lighting/room-lighting.js'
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
const { declaration } = importRsee(file)
const refusal = (input, read = importRsee) => {
  try { read(input) } catch (error) { return error }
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

/** The first day of a week of the conventional year, whose months have 4 weeks, and 5 in March, May, August and November. Day 1 is a Monday. */
const monday = week => 7 * (week - 1) + 1
const at = (use, day, hour) => {
  const { isOccupied, isVentilated, lighting, heatingSetpoint, coolingSetpoint, gains } = useScenario(use), { occupantsWPerM2, equipmentWPerM2 } = gains(day, hour)
  return { people: isOccupied(day, hour), air: isVentilated(day, hour), light: lighting(day, hour), heating: heatingSetpoint(day, hour), cooling: coolingSetpoint(day, hour), occupantsWPerM2, equipmentWPerM2 }
}

it('has the school days of §2.1.1.3: 8 to 17 h in primary schools, 8 to 18 h and Saturday morning in secondary schools', () => {
  expect(useScenario(PRIMARY).occupiedHoursOfWeek()).toBe(5 * 9)
  expect(useScenario(SECONDARY).occupiedHoursOfWeek()).toBe(5 * 10 + 4)
  const open = (use, day) => Array.from({ length: 24 }, (_, hour) => hour).filter(hour => useScenario(use).isOccupied(day, hour))
  const from = (first, last) => Array.from({ length: last - first + 1 }, (_, index) => first + index)
  for (let day = monday(10); day < monday(10) + 5; day++) {
    expect(open(PRIMARY, day), String(day)).toEqual(from(8, 16))
    expect(open(SECONDARY, day), String(day)).toEqual(from(8, 17))
  }
  expect([open(PRIMARY, monday(10) + 5), open(SECONDARY, monday(10) + 5)]).toEqual([[], from(8, 11)])
  expect([open(PRIMARY, monday(11) - 1), open(SECONDARY, monday(11) - 1)]).toEqual([[], []])
})

it('has the heat of people and equipment in schools that follows by hand from the rooms of the scenario', () => {
  const primary = useScenario(PRIMARY).gains, secondary = useScenario(SECONDARY).gains, day = monday(10)
  // Share × people per m²: offices, classrooms and half in the meeting rooms at 10 h. From 13 to 16 h the rest rooms are in use too.
  const morning = 0.1 * 0.067 + 0.55 * 0.66 + 0.05 * 0.42 * 0.5
  expect(morning).toBeCloseTo(0.3802, 12)
  expect(primary(day, 10).occupantsWPerM2).toBeCloseTo(90 * 0.3802, 10)
  expect(primary(day, 14).occupantsWPerM2).toBeCloseTo(90 * (0.3802 + 0.15 * 0.66), 10)
  expect(primary(day, 10).occupantMoistureKgPerHPerM2).toBeCloseTo(0.055 * 0.3802, 12)
  // On Wednesday only the offices have people.
  expect(primary(day + 2, 10).occupantsWPerM2).toBeCloseTo(90 * 0.0067, 10)
  // Offices 1.6 and meeting rooms 0.25 W/m². At night 0.11111 of the offices.
  expect(primary(day, 10).equipmentWPerM2).toBeCloseTo(1.85, 10)
  expect(primary(day, 2).equipmentWPerM2).toBeCloseTo(1.6 * 0.11111, 10)
  // Offices, classrooms, half in the meeting rooms, documentation, half in the staff room, computers, and half in the conference room.
  expect(secondary(day, 10).occupantsWPerM2).toBeCloseTo(90 * (0.01 + 0.1675 + 0.021 + 0.005 + 0.01675 + 0.01675 + 0.02475), 10)
  // 1.6 + 0.5 + 0.25 + 1.28975 + 1.5 W/m².
  expect(secondary(day, 10).equipmentWPerM2).toBeCloseTo(5.13975, 10)
})

it('closes schools in the school holidays outside summer, with the setpoints of a long absence (§2.1.1.3 and Tableau 5)', () => {
  // The first week of January, two in February, two in April, one from October into November and the last of December.
  for (const use of [PRIMARY, SECONDARY]) {
    for (const week of [1, 5, 6, 15, 16, 43, 44, 52]) {
      expect(at(use, monday(week) + 1, 10), `${use} week ${week}`)
        .toEqual({ people: false, air: false, light: 0, heating: 7, cooling: 30, occupantsWPerM2: 0, equipmentWPerM2: 0 })
    }
    // The weeks on either side are school weeks. Those of summer follow in the next test.
    for (const week of [2, 4, 7, 14, 17, 42, 45, 50]) {
      expect(at(use, monday(week) + 1, 10), `${use} week ${week}`).toMatchObject({ people: true, air: true, light: 1, heating: 19, cooling: 26 })
    }
  }
})

it('has half the people and equipment in July and August, with full air, light and setpoints (AMB-480)', () => {
  for (const [use, people, equipment] of [[PRIMARY, 90 * 0.3802, 1.85], [SECONDARY, 90 * 0.26175, 5.13975]]) {
    // Weeks 27 to 35 are July and August. June and September around them are full.
    for (const [week, part] of [[26, 1], [27, 0.5], [31, 0.5], [35, 0.5], [36, 1]]) {
      const found = at(use, monday(week), 10)
      expect(found, `${use} week ${week}`).toMatchObject({ people: true, air: true, light: 1, heating: 19, cooling: 26 })
      expect(found.occupantsWPerM2, `${use} week ${week}`).toBeCloseTo(part * people, 10)
      expect(found.equipmentWPerM2, `${use} week ${week}`).toBeCloseTo(part * equipment, 10)
    }
    expect(bbioVentilationFlowsWithRooms(use, 'a', 1000, monday(31), 10).supply).toBe(bbioVentilationFlowsWithRooms(use, 'a', 1000, monday(26), 10).supply)
  }
})

it('keeps the oddities in the sheets of schools (AMB-471)', () => {
  // The third week of December.
  expect(at(PRIMARY, monday(51), 10)).toMatchObject({ people: false, air: true, light: 1, heating: 7, cooling: 30, occupantsWPerM2: 0 })
  expect(at(SECONDARY, monday(51), 10)).toMatchObject({ people: true, air: true, light: 1, heating: 7, cooling: 30 })
  // Friday from 16 to 17 h.
  expect(at(PRIMARY, monday(10) + 4, 16)).toMatchObject({ people: true, heating: 7, cooling: 26 })
  expect(at(SECONDARY, monday(10) + 4, 16)).toMatchObject({ people: true, heating: 19, cooling: 26 })
})

it('has the airflow of schools in Tableau 56-1', () => {
  const flow = (use, area, hour) => bbioVentilationFlowsWithRooms(use, 'a', area, monday(10), hour).supply
  expect(flow(PRIMARY, 300, 10)).toBeCloseTo(7.2 * 300, 8)
  expect(flow(SECONDARY, 300, 10)).toBeCloseTo(4.7 * 300, 8)
  for (const use of [PRIMARY, SECONDARY]) {
    expect(flow(use, 300, 3)).toBeCloseTo(0.38 * 300, 8)
    expect(flow(use, 100, 3)).toBe(60)
  }
})

it('has the light of each room of a school in Tableau 78 (AMB-478)', () => {
  // Eq. 782: 2 W/m² for 100 lux, times C1 of a switch with a clock.
  const rows = {
    [PRIMARY]: { CLASSROOM: 6 * 0.9, OFFICE: 10 * 0.85, MEETING_ROOM: 6 * 0.75, REST_ROOM: 6 * 0.75, CIRCULATION: 2 * 0.55, SANITARY: 4 * 0.65 },
    [SECONDARY]: { CLASSROOM: 6 * 0.9, MEETING_ROOM: 6 * 0.75, COMPUTER_ROOM: 6 * 0.9, MULTIPURPOSE_ROOM: 6 * 0.75, OFFICE: 10 * 0.85, LIBRARY: 10 * 0.75,
      STAFF_ROOM: 6 * 0.75, CIRCULATION: 2 * 0.55, SANITARY: 4 * 0.65 }
  }
  const room = (use, type) => roomLightingBaseWPerM2({ kind: 'COMPLETE_GROUP_AREA', locals: [{ id: 'a', type, areaRatio: 1, daylightAccessRatio: 0 }] }, use, 'room')
  for (const use of [PRIMARY, SECONDARY]) for (const [type, power] of Object.entries(rows[use])) expect(room(use, type), `${use} ${type}`).toBeCloseTo(power, 10)
  for (const [use, type] of [[PRIMARY, 'LIBRARY'], [PRIMARY, 'STAFF_ROOM'], [SECONDARY, 'REST_ROOM'], [SECONDARY, 'LECTURE_HALL'], [HIGHER, 'STAFF_ROOM'], [UsageType.OFFICE, 'CLASSROOM']]) {
    expect(() => room(use, type), `${use} ${type}`).toThrow(/unsupported lighting type/)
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
  expect(codes(report.approximated)).toContain('TEACHING_ONE_STUDY')
  expect(codes(report.approximated)).not.toContain('MEETING_ROOM_LIGHT')
  expect(report.unrecognised).toEqual([])
  expect(JSON.stringify([report.mapped, report.approximated, report.dropped])).not.toMatch(/\boffices?\b|\bhomes?\b/i)
})

/** The same building as a school. Each entry of `numbers` is the room for the number of an office room. */
const schoolFile = (usage, field, numbers, flow, permit = '2022-07-01') => syntheticRsee({ buildings: [{ usage: 3, exact: true }] })
  .replace('<Usage>3<', `<Usage>${usage}<`).replace(/<Locaux_Bureau>(\d)<\/Locaux_Bureau>/g, (_, office) => `<${field}>${numbers[office]}</${field}>`)
  .replace('<Qv_occ_BBIO>400<', `<Qv_occ_BBIO>${flow}<`).replace('</Simu>', `<Date_depot_PC>${permit}</Date_depot_PC></Simu>`)
const primary = (numbers = [2, 5, 1, 6], permit) => schoolFile(PRIMARY, 'Locaux_Enseignement_Primaire', numbers, 720, permit)
const secondary = (numbers = [2, 4, 5, 7]) => schoolFile(SECONDARY, 'Locaux_Secondaire_Jour', numbers, 470)
const roomsIn = text => importRsee(text).declaration.building.zones[0].groups[0].roomLighting.locals.map(({ type }) => type)

it('reads a school from a study file, with the numbers of the rooms in the order of chapter 15 (AMB-473)', () => {
  expect(roomsIn(primary())).toEqual(['CLASSROOM', 'REST_ROOM', 'CIRCULATION', 'SANITARY'])
  expect(roomsIn(primary([0, 3, 1, 6]))).toEqual(['OFFICE', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY'])
  expect(roomsIn(secondary())).toEqual(['CLASSROOM', 'LIBRARY', 'STAFF_ROOM', 'MULTIPURPOSE_ROOM'])
  expect(roomsIn(secondary([0, 3, 6, 8]))).toEqual(['OFFICE', 'MEETING_ROOM', 'COMPUTER_ROOM', 'SANITARY'])
  for (const text of [primary(), secondary()]) {
    const { report } = importRsee(text)
    // The airflow of the file is that of Tableau 56-1: 7.2 and 4.7 m³/h for each m².
    expect(codes(report.mapped)).toContain('OFFICE_AIRFLOW')
    expect(codes(report.approximated)).toContain('SCHOOL_NOT_COMPARED')
    expect(report.unrecognised).toEqual([])
    expect(JSON.stringify([report.mapped, report.approximated, report.dropped])).not.toMatch(/\boffices\b|\bhomes?\b/i)
    expect(refusal(text, importRseeOffice).message).toMatch(/schools/)
    expect(refusal(text, importRseeSummer).code).toBe('NOT_A_HOUSE')
  }
  // The format has no number 4 in primary schools and none above 8 in secondary schools.
  for (const text of [primary([2, 4, 1, 6]), primary([2, 7, 1, 6]), secondary([2, 9, 1, 8])]) expect(refusal(text).code).toBe('UNSUPPORTED_ELEMENT')
  expect(refusal(primary(undefined, '2022-06-30')).message).toMatch(/1 July 2022/)
})

it('has a Bbio with the light of its rooms', async () => {
  const { bbio, hours } = await simulate(study(declaration), { hours: 'all' }), lit = hours.bbio.map(({ groups: [group] }) => group.lightingW / 100)
  // Eq. 782 and Tableau 78 without daylight: 2 W/m² for 100 lux, times C1. 0.5 × 6 × 0.90 + 0.125 × 6 × 0.75 + 0.25 × 2 × 0.55 + 0.125 × 4 × 0.65.
  const most = Math.max(...lit)
  expect(most).toBeLessThanOrEqual(3.8625 + 1e-9)
  expect(most).toBeGreaterThan(3)
  const { heatingNeeds, coolingNeeds, lightingNeeds } = bbio.detail.components
  expect(bbio.value).toBeCloseTo(2 * heatingNeeds + 2 * coolingNeeds + 5 * lightingNeeds, 9)
}, 90000)

it('has a Bbio for schools', async () => {
  for (const [use, kind, power] of [[PRIMARY, 'REST_ROOM', 4.5], [SECONDARY, 'LIBRARY', 7.5]]) {
    const school = globalThis.structuredClone(declaration), [zone] = school.building.zones
    zone.usage = use
    for (const local of zone.groups[0].roomLighting.locals) if (local.type === 'LECTURE_HALL') local.type = kind
    const { bbio, hours } = await simulate(study(school), { hours: 'all' })
    const lit = hours.bbio.map(({ groups: [group] }) => group.lightingW / 100), most = Math.max(...lit)
    expect(most).toBeLessThanOrEqual(0.5 * 5.4 + 0.125 * power + 0.25 * 1.1 + 0.125 * 2.6 + 1e-9)
    expect(most).toBeGreaterThan(3)
    // The second Tuesday of February is in the holidays: no light at all.
    const holiday = hours.bbio.flatMap(({ groups: [group] }, index) => Math.floor(index / 24) === monday(6) ? [group.lightingW] : [])
    expect(holiday).toHaveLength(24)
    expect(Math.max(...holiday)).toBe(0)
    const { heatingNeeds, coolingNeeds, lightingNeeds } = bbio.detail.components
    expect(bbio.value).toBeCloseTo(2 * heatingNeeds + 2 * coolingNeeds + 5 * lightingNeeds, 9)
  }
}, 90000)

it('refuses what is not calculated for teaching', async () => {
  const other = (from, to) => { expect(file).toContain(from); return file.replace(from, to) }
  expect(refusal(other('<Usage>7<', '<Usage>29<')).code).toBe('NOT_A_HOUSE')
  expect(refusal(other('2026-07-06', '2026-04-30')).code).toBe('UNSUPPORTED_ELEMENT')
  expect(refusal(other('<Locaux_Universite>4<', '<Locaux_Universite>8<')).code).toBe('UNSUPPORTED_ELEMENT')
  expect(refusal(file, importRseeOffice).code).toBe('UNSUPPORTED_ELEMENT')
  expect(refusal(file, importRseeSummer).code).toBe('NOT_A_HOUSE')
  expect(refusal({ ...declaration, officeEquipment: {} }, study).message).toMatch(/officeEquipment.ventilation/)
  const lamp = globalThis.structuredClone(declaration)
  lamp.building.zones[0].groups[0].roomLighting.locals[0].type = 'KITCHEN'
  expect(refusal(lamp, study).message).toMatch(/KITCHEN/)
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

it('has the highest Bbio of schools', () => {
  const at = (facts = {}) => schoolBbioCeiling({ permitDepositDate: '2022-07-01', climateZone: 'H1c', altitude: 0, usage: PRIMARY, referenceArea: 1500, ...facts }).maximum
  // III.I: 68 points on average. III.I.4: + 0.25 in H1c, + 0.5 in H2d, + 0.3 in H2a above 800 m.
  expect(at()).toBeCloseTo(85, 10)
  expect(at({ climateZone: 'H2d', usage: SECONDARY })).toBeCloseTo(102, 10)
  expect(at({ climateZone: 'H2a', altitude: 900 })).toBeCloseTo(88.4, 10)
  // Primary: 35 − 0.05 S points up to 500 m², 20 − 0.02 S up to 1000 m². Secondary: 45 − 0.045 S up to 1000 m².
  for (const [usage, referenceArea, more] of [[PRIMARY, 200, 25], [PRIMARY, 500, 10], [PRIMARY, 800, 4], [PRIMARY, 1000, 0], [SECONDARY, 200, 36], [SECONDARY, 600, 18], [SECONDARY, 1001, 0]]) {
    expect(at({ usage, referenceArea }), `${usage} ${referenceArea}`).toBeCloseTo(85 + more, 10)
  }
  expect(() => at({ permitDepositDate: '2022-06-30' })).toThrow(/1 July 2022/)
  expect(() => at({ usage: HIGHER })).toThrow(/usage 4/)
  expect(() => at({ referenceArea: 0 })).toThrow(/useful area/)
})

// The annex to article R. 172-4, by hand. III.II: Cep and Cep,nr share one factor, and its term for the area is divided by the mean of Cep,nr for both.
const near = values => values.map(value => expect.closeTo(value, 9))
const energyOf = facts => { const { cep, cepNr } = cepCeilingsOf(facts); return [cep.maximum, cepNr.maximum] }
it('has the highest Cep and Cep,nr of schools', () => {
  const school = (usage, referenceArea, more = {}) => ({ permitDepositDate: '2022-07-01', climateZone: 'H1b', altitude: 0, usage, referenceArea, category: 1, ...more })
  // III.II.4: + 0.15 in H1b, + 0.15 in H3 above 800 m, 12.5 − 0.025 S up to 500 m², and + 0.05 in category 2.
  expect(energyOf(school(PRIMARY, 100))).toEqual(near([72 * (1.15 + 10 / 65), 74.75 + 10]))
  expect(energyOf(school(PRIMARY, 100, { category: 2 }))).toEqual(near([72 * (1.2 + 10 / 65), 78 + 10]))
  for (const area of [500, 501, 5000]) expect(energyOf(school(SECONDARY, area, { climateZone: 'H3', altitude: 900 })), `${area} m²`).toEqual(near([82.8, 72.45]))
  expect(cepCeilingsOf(school(PRIMARY, 100, { category: 2 })).cepNr.coefficients).toEqual({ geography: 0.15, noise: 0.05, area: expect.closeTo(10 / 65, 9) })
  expect(() => cepCeilingsOf(school(PRIMARY, 100, { category: 3 }))).toThrow(/category 1 or 2/)
  expect(() => cepCeilingsOf(school(PRIMARY, 100, { category: undefined }))).toThrow(/category/)
  expect(() => cepCeilingsOf(school(PRIMARY, 100, { permitDepositDate: '2022-06-30' }))).toThrow(/1 July 2022/)
  // The category changes nothing for the Bbio, and may be there.
  const { category, ...facts } = school(SECONDARY, 200)
  expect([bbioCeilingOf(facts), bbioCeilingOf({ ...facts, category })]).toEqual([schoolBbioCeiling(facts), schoolBbioCeiling(facts)])
})

it('has the highest Cep and Cep,nr of higher education', () => {
  const at = (climateZone, category, altitude = 0) => ({ permitDepositDate: '2026-05-01', climateZone, altitude, usage: HIGHER, category })
  // III.II.7: + 0.2 in H2d, + 0.1 in H2c above 800 m, no term for the area, and + 0.05 for category 3 in H2d and H3 alone.
  expect([at('H2d', 2), at('H2d', 3), at('H2c', 3, 900), at('H3', 3, 900)].map(energyOf)).toEqual([near([134.4, 122.4]), near([140, 127.5]), near([123.2, 112.2]), near([117.6, 107.1])])
  const { usage, ...facts } = at('H2c', 3)
  expect(bbioCeilingOf({ ...facts, usage })).toEqual(higherEducationBbioCeiling(facts))
  expect(() => cepCeilingsOf({ ...at('H2d', 1), permitDepositDate: '2026-04-30' })).toThrow(/1 May 2026/)
  expect(() => cepCeilingsOf({ ...at('H2d', 1), referenceArea: 800 })).toThrow(/referenceArea/)
})

it('has the highest Bbio, Cep and Cep,nr of offices', () => {
  const office = (referenceArea, more = {}) => ({ permitDepositDate: '2024-12-31', climateZone: 'H1c', altitude: 0, usage: 3, referenceArea, category: 1, ...more })
  // III.I.3: 95 × 1.2 in H1c, and the points for the area by the year of the permit. Above 10,000 m² they stay the same. Category 3 has 0.4 more.
  for (const [year, ...points] of [[2022, 12, -6, -6.09, -9.15, -10.05, -14.55], [2025, 12, -6, -6.22, -13.7, -14.7, -19.7], [2028, 12, -6, -6.44, -21.4, -21.4, -21.4]]) {
    expect([200, 500, 600, 4000, 5000, 12000].map(area => bbioCeilingOf(office(area, { permitDepositDate: `${year}-07-01` })).maximum), `${year}`).toEqual(near(points.map(more => 114 + more)))
  }
  expect(bbioCeilingOf(office(200, { category: 3 })).maximum).toBeCloseTo(126 + 38, 9)
  // III.II.3: + 0.1 in H1c. 18 − 0.032 S up to 500 m², 6 − 0.008 S up to 1500 m², then −6. The category changes nothing.
  for (const [area, more] of [[250, 10], [500, 2], [501, 1.992], [1000, -2], [1500, -6], [1501, -6], [9000, -6]]) {
    for (const category of [1, 3]) expect(energyOf(office(area, { category })), `${area} m²`).toEqual(near([85 * (1.1 + more / 75), 82.5 + more]))
  }
  expect(() => bbioCeilingOf(office(200, { category: undefined }))).toThrow(/category/)
  expect(() => cepCeilingsOf(office(0))).toThrow(/useful area/)
  expect(() => bbioCeilingOf(office(200, { permitDepositDate: '2022-06-30' }))).toThrow(/1 July 2022/)
})
