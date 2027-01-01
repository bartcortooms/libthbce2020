// A study file of a school, its canteen or a sports hall with its equipment, for the DH and the Cep (AMB-570, AMB-571, AMB-642 and AMB-644). Everything is invented.
import { expect, it } from 'vitest'
import { compileBioclimatic, importRseeOffice, importRseeOfficeGroups, simulateGroups, siteOf, teachingClimate } from '../dist/index.js'
import { equipped } from './rsee-office-groups-file.js'
import { roomsFile, usedAs } from './rsee-teaching-file.js'

const codes = notes => notes.map(({ code }) => code), copy = value => globalThis.structuredClone(value)
const school = (usage, date = '2023-03-06', shares = [1]) => usedAs(equipped(...shares), usage, date)
const read = text => importRseeOfficeGroups(text).groups
async function yearOf(groups, indicators = ['dh', 'finalEnergy', 'cep']) {
  const declarations = groups.map(({ declaration }) => declaration), climate = teachingClimate(siteOf(declarations[0]))
  return simulateGroups(declarations.map(declaration => compileBioclimatic(declaration, climate)), { indicators })
}
/** The rooms that stand for the offices, meeting rooms, circulation and toilets of the invented file. */
const rooms = { 4: ['CLASSROOM', 'REST_ROOM', 'CIRCULATION', 'SANITARY'], 5: ['CLASSROOM', 'LIBRARY', 'STAFF_ROOM', 'MULTIPURPOSE_ROOM'],
  25: ['SPORTS_HALL', 'SHOWERS', 'CIRCULATION', 'SANITARY'], 26: ['RESTAURANT', 'KITCHEN', 'SERVICE_ROOM', 'SERVICE_ROOM'], 27: ['RESTAURANT', 'KITCHEN', 'SERVICE_ROOM', 'SERVICE_ROOM'],
  16: ['RESTAURANT', 'KITCHEN', 'SERVICE_ROOM', 'SERVICE_ROOM'], 28: ['SPORTS_HALL', 'SHOWERS', 'CIRCULATION', 'SANITARY'],
  17: ['LARGE_SALES_AREA', 'SALES_AREA', 'CIRCULATION', 'SANITARY'], 6: ['LIBRARY', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY'],
  12: ['PLAYROOM', 'REST_ROOM', 'CIRCULATION', 'SANITARY'], 18: ['SHOWERS', 'SANITARY', 'CIRCULATION', 'SANITARY'],
  10: ['BREAKFAST_ROOM', 'BREAKFAST_ROOM', 'CIRCULATION', 'SANITARY'], 11: ['MEETING_ROOM', 'BAR', 'CIRCULATION', 'SANITARY'], 21: ['WAITING_ROOM', 'PRODUCTION_AREA', 'CIRCULATION', 'SANITARY'], 22: ['PASSENGER_AREA', 'SECURITY_CHECK', 'CIRCULATION', 'SANITARY'],
  24: ['PRODUCTION_HALL', 'SHOWERS', 'CIRCULATION', 'SANITARY'] }

const used = { 17: ['Shop', '2026-07-06', 'USE_YEAR_NOT_COMPARED'], 6: ['Library', '2026-07-06', 'USE_YEAR_NOT_COMPARED'],
  12: ['Crèche', '2026-07-06', 'USE_YEAR_NOT_COMPARED'], 18: ['Changing rooms', '2026-07-06', 'USE_YEAR_NOT_COMPARED'],
  10: ['Hotel by day', '2026-07-06', 'USE_YEAR_NOT_COMPARED'], 11: ['Hotel by day', '2026-07-06', 'USE_YEAR_NOT_COMPARED'], 21: ['Health establishment by day', '2026-07-06', 'USE_YEAR_NOT_COMPARED'], 22: ['Airport', '2026-07-06', 'USE_YEAR_NOT_COMPARED'], 24: ['Industrial building', '2026-07-06', 'USE_YEAR_NOT_COMPARED'], 16: ['Restaurant', '2026-07-06', 'RESTAURANT_YEAR_NOT_COMPARED'], 28: ['Sports hall', '2026-07-06', 'SPORTS_HALL_YEAR_NOT_COMPARED'],
  25: ['Sports hall', '2026-07-06', 'SPORTS_HALL_YEAR_NOT_COMPARED'], 4: ['School', '2023-03-06', 'SCHOOL_YEAR_NOT_COMPARED'], 5: ['School', '2023-03-06', 'SCHOOL_YEAR_NOT_COMPARED'], 26: ['Canteen', '2026-07-06', 'CANTEEN_YEAR_NOT_COMPARED'], 27: ['Canteen', '2026-07-06', 'CANTEEN_YEAR_NOT_COMPARED'] }
it.each([4, 5, 6, 10, 11, 12, 16, 17, 18, 21, 22, 24, 25, 26, 27, 28])('reads the equipment of use %i as that of the same offices', usage => {
  const [name, date, note] = used[usage], [{ declaration, approximated, blockers, withoutCep }] = read(school(usage, date)), office = copy(importRseeOffice(equipped(1)).declaration)
  expect([blockers, withoutCep]).toEqual([[], []])
  expect(codes(approximated)).toContain(note)
  expect(codes(approximated)).not.toContain('TEACHING_DH_ONE_STUDY')
  expect(declaration.dhFiling).toEqual({ permitDepositDate: date, category: 1 })
  expect(declaration.officeEquipment).toEqual(office.officeEquipment)
  // By hand: the use and its rooms are the only difference, and lamps on desks are for offices alone (AMB-393).
  const [zone] = office.building.zones, places = { OFFICE: 0, MEETING_ROOM: 1, CIRCULATION: 2, SANITARY: 3 }
  zone.usage = usage
  zone.name = zone.groups[0].name = name
  for (const room of zone.groups[0].roomLighting.locals) {
    room.type = rooms[usage][places[room.type]]
    delete room.lamps.desk
  }
  // The file says it of each window (AMB-505).
  if ([17, 24, 25, 28].includes(usage)) office.building.envelope.windows.forEach((window, i) => { window.lights = i === 0 ? 'LARGE_ROOM' : 'OTHER_ROOMS' })
  expect(declaration.building).toEqual(office.building)
})

it('gives two alike groups the DH and the Cep of the whole, and each permit the edition of its date', async () => {
  const [whole, split] = [await yearOf(read(school(5))), await yearOf(read(school(5, '2023-03-06', [0.25, 0.75])))]
  for (const { dh, limits } of split.groups) {
    expect(dh.value).toBeCloseTo(whole.groups[0].dh.value, 6)
    expect(limits.dh.value.dhMaxRaw ?? limits.dh.value).toBe(900)
  }
  expect(split.cep.value).toBeCloseTo(whole.cep.value, 6)
  // The date still counts without the category of external constraint, and then there is no maximum.
  const recent = read(school(5, '2026-05-01').replace(/<Categorie_CE>\d<\/Categorie_CE>/, ''))
  expect(recent[0].declaration.dhFiling).toEqual({ permitDepositDate: '2026-05-01' })
  expect(codes(recent[0].approximated)).toContain('NO_NOISE_CATEGORY')
  const later = await yearOf(recent)
  expect(later.groups[0].limits.dh).toBeUndefined()
  expect(later.groups[0].dh.value).toBeGreaterThan(900)
  // By hand: 0.016 and 0.009 from 350 up to 900 °C·h, where the sum stops (Tableau 335). This place has the factor 1.
  expect(whole.cep.value - later.cep.value).toBeCloseTo((0.016 - 0.009) * (900 - 350), 9)
}, 90000)

it('has no Cep for a canteen, a restaurant or a sports hall without hot water, for which the text assumes none (§9.24.2)', () => {
  const dry = (usage, date) => read(school(usage, date).replace(/<Emetteur_ECS_Collection>.*?<\/Emetteur_ECS_Collection>/s, ''))[0]
  expect(dry(5).withoutCep).toEqual([])
  const { declaration, approximated, withoutCep } = dry(26, '2026-07-06')
  expect(codes(withoutCep)).toEqual(['OFFICE_WATER'])
  for (const usage of [13, 25]) expect(codes(dry(usage, '2026-07-06').withoutCep)).toEqual(['OFFICE_WATER'])
  expect(codes(approximated)).toContain('HOT_WATER_NOT_COUNTED')
  expect(declaration.officeEquipment.hotWater).toBeUndefined()
})

it('names what a school file lacks', () => {
  const [{ declaration, blockers }] = read(roomsFile(4))
  expect(declaration).toBeUndefined()
  expect(blockers.length).toBeGreaterThan(0)
  expect(() => importRseeOffice(school(4))).toThrow(/importRseeOfficeGroups every other use without homes/)
})
