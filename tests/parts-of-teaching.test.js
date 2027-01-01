// Schools, higher education and offices as parts of one building, and the light of meeting rooms by the date of the permit. Everything is invented.
import { describe, expect, it } from 'vitest'
import { bioclimaticDeclaration, closestToOfficialResults, compileBioclimatic, exampleBbioParts, simulate, simulateBbioParts, siteOf, teachingClimate } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { equipment, office } from './office-of-the-specification.js'
import { c2Generic } from '../dist/method/core/lighting/einat.js'
import { saidOf } from '../examples/studio/rule-words.ts'
import { roomLightingBaseWPerM2 } from '../dist/method/core/lighting/room-lighting.js'

const clone = value => globalThis.structuredClone(value)
const lesson = exampleBbioParts(), work = lesson.parts[1]
const climate = teachingClimate(siteOf(work.declaration))
const roomsOfTeaching = { OFFICE: 'CLASSROOM', MEETING_ROOM: 'CLASSROOM' }
/** The office wing of 80 m² as a part with another use. */
function wing(id, usage, regulatoryInput) {
  const part = JSON.parse(JSON.stringify(work).replaceAll('office-', id + '-').replaceAll('"work"', `"${id}"`))
  const zone = part.declaration.building.zones[0]
  zone.usage = usage
  if (usage !== 3) for (const local of zone.groups[0].roomLighting.locals) local.type = roomsOfTeaching[local.type] ?? local.type
  return { ...part, regulatoryInput }
}
const together = (...parts) => ({ buildingId: 'campus', zoneIds: parts.map(part => part.declaration.building.zones[0].id), parts })
const filed = (permitDepositDate, constraintCategory) => ({ permitDepositDate, ...(constraintCategory && { constraintCategory }) })
/** The water that a part has without a declared start: 6 g/kg. */
const start = groupId => [{ groupId, endHour: 0, humidity: 0.006 }]
const run = (...parts) => simulateBbioParts(together(...parts), climate)

describe('teaching as a part of a building', () => {
  it('has the maximum of each use, weighted by floor area', async () => {
    const day = '2026-05-01'
    const report = await run(wing('school', 4, filed(day)), wing('college', 5, filed(day)), wing('faculty', 7, filed(day, 3)), wing('office', 3, filed(day, 1)))
    // R172-4, III.I.3, 4 and 7, in H2b below 400 m, where Mbgéo is 0. Each part has 80 m².
    const maxima = [68 + 35 - 0.05 * 80, 68 + 45 - 0.045 * 80, 122 * (1 + 0.15), 95 + 24 - 0.06 * 80]
    for (const [i, part] of report.parts.entries()) expect(part.rawMaxBbio, part.partId).toBeCloseTo(maxima[i], 9)
    expect(report.rawMaxBbio).toBeCloseTo(maxima.reduce((sum, value) => sum + value) / 4, 9)
    expect(report.totalBbio).toBeCloseTo(report.parts.reduce((sum, { totalBbio }) => sum + totalBbio, 0) / 4, 9)
    expect(new Set(report.parts.map(({ totalBbio }) => totalBbio)).size).toBe(4)
    // The school is calculated as if it stood alone.
    const alone = clone(wing('school', 4).declaration)
    alone.bbio.initialHumidity = start('school-group')
    alone.building.regulatoryReferenceSurface.scope = { kind: 'whole-building' }
    const { bbio } = await simulate(compileBioclimatic(alone, climate), { indicators: ['bbio'] })
    expect(bbio.value).toBeCloseTo(report.parts[0].totalBbio, 9)
  }, 90000)

  it('stands beside a home', async () => {
    const home = clone(lesson.parts[0])
    const { parts, rawMaxBbio } = await run(home, wing('school', 4, filed('2025-03-01')), wing('office', 3, filed('2026-05-01', 1)))
    expect(parts.map(({ usage }) => usage)).toEqual([1, 4, 3])
    expect(parts[1].rawMaxBbio).toBeCloseTo(99, 9)
    // The office came by a later permit, so it alone has the light of May 2026 (FAQ RE2020 015). The home keeps the maximum of 2025.
    expect(parts.map(({ assumptions }) => assumptions.some(({ source }) => source === 'AMB-363'))).toEqual([false, false, true])
    expect(rawMaxBbio).toBeCloseTo((76 * parts[0].rawMaxBbio + 80 * (99 + 114.2)) / 236, 9)
  }, 90000)

  it.each([
    ['a school without a date', () => [wing('school', 4, { permitYear: 2025 })], /Unexpected declaration field/],
    ['a school before its first maximum', () => [wing('school', 4, filed('2022-06-30'))], /2022-07-01/],
    ['a school with a category', () => [wing('school', 4, filed('2025-01-01', 1))], /Unexpected declaration field/],
    ['higher education before May 2026', () => [wing('faculty', 7, filed('2026-04-30', 1))], /2026-05-01/],
    ['higher education without a category', () => [wing('faculty', 7, filed('2026-05-01'))], /constraintCategory/],
    ['a date that does not exist', () => [wing('office', 3, filed('2026-02-30', 1))], /YYYY-MM-DD/],
    ['a year alone from 2026', () => [wing('office', 3, { permitYear: 2026, constraintCategory: 1 })], /permitDepositDate/],
    ['a maximum for one part only', () => [wing('office', 3, filed('2026-05-01', 1)), wing('school', 4)], /every part/],
    ['the light of another date', () => {
      const office = wing('office', 3, filed('2026-05-01', 1))
      office.declaration.building.zones[0].groups[0].roomLighting.edition = 'BEFORE_MAY_2026'
      return [office]
    }, /date of the permit asks for FROM_MAY_2026/]
  ])('is refused with %s', async (label, parts, message) => {
    await expect(run(...parts().map(part => JSON.parse(JSON.stringify(part)))), label).rejects.toThrow(message)
  })
})

describe('the light of meeting rooms in offices (AMB-363)', () => {
  const { roomLighting } = work.declaration.building.zones[0].groups[0]

  it('needs 2 W/m² for each 100 lux', () => {
    // Eq. 782 and C1 of Tableau 78. Offices 500 lux on 60 % of the floor, meeting rooms on 10 %, corridors 100 lux on 25 % and toilets 200 lux on 5 %.
    const others = 0.6 * 10 * 0.85 + 0.25 * 2 * 0.75 + 0.05 * 4 * 0.65
    expect(roomLightingBaseWPerM2(roomLighting, 3, 'a')).toBeCloseTo(others + 0.1 * 10 * 0.65, 12)
    expect(roomLightingBaseWPerM2({ ...roomLighting, edition: 'FROM_MAY_2026' }, 3, 'a')).toBeCloseTo(others + 0.1 * 1 * 0.65, 12)
    expect(() => roomLightingBaseWPerM2({ ...roomLighting, edition: 'FROM_MAY_2026' }, 7, 'a')).toThrow()
  })

  it('leaves the lamps on up to the 50 lux that the room needs, then dims or switches off (AMB-482)', () => {
    const lux = [0, 50, 50.1, 99, 100, 100.1]
    expect(lux.map(light => c2Generic(light, 2, 50))).toEqual([1, 1, 0.15, 0.15, 0.15, 0])
    expect(lux.map(light => c2Generic(light, 4, 50))).toEqual([1, 1, 0, 0, 0, 0])
    // From 100 lux on the printed points are in order: halfway between 100 and 500 lux.
    expect(c2Generic(300, 2, 500)).toBeCloseTo((1 + 0.15) / 2, 12)
  })

  it('follows the date of the permit of offices with equipment too', () => {
    const editionOf = permitDepositDate => bioclimaticDeclaration(compileBioclimatic(
      { ...office, officeEquipment: equipment, dhFiling: { permitDepositDate, category: 1 } }, teachingClimate(siteOf(office)))).building.zones[0].groups[0].roomLighting.edition
    expect(['2026-04-30', '2026-05-01'].map(editionOf)).toEqual([undefined, 'FROM_MAY_2026'])
  })

  it('changes on 1 May 2026, and the report says so', async () => {
    const [year, april, may] = [
      await run(wing('office', 3, { permitYear: 2025, constraintCategory: 1 })), await run(wing('office', 3, filed('2026-04-30', 1))), await run(wing('office', 3, filed('2026-05-01', 1)))]
    expect(april.totalBbio).toBe(year.totalBbio)
    expect(may.annualEnergy.lighting).toBeLessThan(april.annualEnergy.lighting)
    // Less heat of lamps.
    expect(may.annualEnergy.heating).toBeGreaterThan(april.annualEnergy.heating)
    const notes = ({ parts }) => parts[0].assumptions.filter(({ source }) => source === 'AMB-363')
    expect([year, april, may].map(report => notes(report).length)).toEqual([0, 0, 1])
    expect(notes(may)[0].description).toMatch(/50 lux.*misprint.*500 lux/)
    // A declaration without a date can name the edition itself.
    const own = clone(wing('office', 3).declaration)
    own.building.regulatoryReferenceSurface.scope = { kind: 'whole-building' }
    own.building.zones[0].groups[0].roomLighting.edition = 'FROM_MAY_2026'
    own.bbio.initialHumidity = start('office-group')
    const study = compileBioclimatic(own, climate), report = await simulate(study, { indicators: ['bbio'] })
    expect(report.bbio.value).toBeCloseTo(may.totalBbio, 9)
    // The calculation in Rust, written from the specification alone (docs/fast.md).
    const fast = await loadFast(), inParts = date => fast.bbioParts(together(wing('office', 3, filed(date, 1))), climate)
    expect(fast.bbio(study).bbio).toBeCloseTo(may.totalBbio, 6)
    expect(inParts('2026-05-01').parts[0].bbio).toBeCloseTo(may.totalBbio, 6)
    expect(inParts('2026-04-30').parts[0].bbio).toBeCloseTo(april.totalBbio, 6)
    expect(report.assumptions.some(({ source }) => source === 'AMB-363')).toBe(true)
  }, 90000)

  it('has 500 lux for every date under the rules closest to official results, in the Bbio and the DH', async () => {
    // Lamps that dim with the daylight: in the DH the light that a room needs counts for these alone.
    const studyOf = (permitDepositDate, change) => {
      const own = clone(office), { roomLighting } = own.building.zones[0].groups[0]
      for (const local of roomLighting.locals) if (local.type === 'MEETING_ROOM') local.lamps.daylightControl = 2
      return change(compileBioclimatic({ ...own, officeEquipment: equipment, dhFiling: { permitDepositDate, category: 1 } }, teachingClimate(siteOf(own))))
    }
    const figures = async (date, change) => {
      const { bbio, dh, assumptions } = await simulate(studyOf(date, change), { indicators: ['bbio', 'dh'] })
      return { values: [bbio.value, dh.value], note: assumptions.find(({ source }) => source === 'AMB-363')?.description }
    }
    const [april, may] = [await figures('2026-04-30', closestToOfficialResults), await figures('2026-05-01', closestToOfficialResults)]
    expect(may.values).toEqual(april.values)
    expect(april.note).toBeUndefined()
    expect(may.note).toMatch(/500 lux, by our rule/)
    // By the text the date changes both.
    const [before, after] = [await figures('2026-04-30', study => study), await figures('2026-05-01', study => study)]
    expect(after.values[0]).not.toBe(before.values[0])
    expect(after.values[1]).not.toBe(before.values[1])
    expect(after.note).toMatch(/lit at 50 lux/)
  }, 90000)

  it('names the rule on the page only for offices with a meeting room and a permit from that day', () => {
    const said = edition => {
      const { building } = clone(work.declaration)
      if (edition) building.zones[0].groups[0].roomLighting.edition = edition
      return ['bbio', 'dh', 'cep'].map(figure => saidOf[figure].MEETING_ROOM_AT_500_LUX({ building, installations: [] }).length)
    }
    expect([undefined, 'BEFORE_MAY_2026', 'FROM_MAY_2026'].map(said)).toEqual([[0, 0, 0], [0, 0, 0], [1, 1, 1]])
  })
})
