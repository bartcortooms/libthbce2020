// A study file of a primary or secondary school with its equipment, for the DH and the Cep (AMB-570 and AMB-571). Everything is invented.
import { expect, it } from 'vitest'
import { compileBioclimatic, importRsee, importRseeOffice, importRseeOfficeGroups, simulateGroups, siteOf, teachingClimate } from '../dist/index.js'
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
const rooms = { 4: ['CLASSROOM', 'REST_ROOM', 'CIRCULATION', 'SANITARY'], 5: ['CLASSROOM', 'LIBRARY', 'STAFF_ROOM', 'MULTIPURPOSE_ROOM'] }

it.each([4, 5])('reads the equipment of a school of use %i as that of the same offices', usage => {
  const [{ declaration, approximated, blockers, withoutCep }] = read(school(usage)), office = copy(importRseeOffice(equipped(1)).declaration)
  expect([blockers, withoutCep]).toEqual([[], []])
  expect(codes(approximated)).toContain('SCHOOL_YEAR_NOT_COMPARED')
  expect(codes(approximated)).not.toContain('TEACHING_DH_ONE_STUDY')
  expect(declaration.dhFiling).toEqual({ permitDepositDate: '2023-03-06', category: 1 })
  expect(declaration.officeEquipment).toEqual(office.officeEquipment)
  // By hand: the use and its rooms are the only difference, and lamps on desks are for offices alone (AMB-393).
  const [zone] = office.building.zones, places = { OFFICE: 0, MEETING_ROOM: 1, CIRCULATION: 2, SANITARY: 3 }
  zone.usage = usage
  zone.name = zone.groups[0].name = 'School'
  for (const room of zone.groups[0].roomLighting.locals) {
    room.type = rooms[usage][places[room.type]]
    delete room.lamps.desk
  }
  expect(declaration.building).toEqual(office.building)
})

it.each([4, 5])('gives two alike groups of a school of use %i the DH and the Cep of the whole', async usage => {
  const [whole, split] = [await yearOf(read(school(usage))), await yearOf(read(school(usage, '2023-03-06', [0.25, 0.75])))]
  for (const { dh, limits } of split.groups) {
    expect(dh.value).toBeCloseTo(whole.groups[0].dh.value, 6)
    expect(limits.dh.value.dhMaxRaw ?? limits.dh.value).toBe(900)
  }
  expect(split.cep.value).toBeCloseTo(whole.cep.value, 6)
}, 90000)

it('takes the edition of the permit in the file, also without the category of external constraint', async () => {
  const without = date => read(school(5, date).replace(/<Categorie_CE>\d<\/Categorie_CE>/, '')), [before, after] = [without('2026-04-30'), without('2026-05-01')]
  expect(before[0].declaration.dhFiling).toEqual({ permitDepositDate: '2026-04-30' })
  expect(codes(before[0].approximated)).toContain('NO_NOISE_CATEGORY')
  const [old, recent] = [await yearOf(before), await yearOf(after)], [{ dh, limits }] = old.groups
  expect(limits.dh).toBeUndefined()
  expect(dh.value).toBeGreaterThan(900)
  // By hand: 0.016 and 0.009 from 350 up to 900 °C·h, where the sum stops (Tableau 335). This place has the factor 1.
  expect(old.cep.value - recent.cep.value).toBeCloseTo((0.016 - 0.009) * (900 - 350), 9)
}, 90000)

it('names what a school file lacks, and leaves canteens and sports halls to their Bbio', () => {
  const [{ declaration, blockers }] = read(roomsFile(4))
  expect(declaration).toBeUndefined()
  expect(blockers.length).toBeGreaterThan(0)
  for (const usage of [25, 26, 27]) {
    expect(importRsee(roomsFile(usage)).declaration.building.zones[0].usage).toBe(usage)
    expect(() => read(roomsFile(usage))).toThrow(/Only its Bbio is calculated/)
  }
  expect(() => importRseeOffice(school(4))).toThrow(/importRseeOfficeGroups schools/)
})
