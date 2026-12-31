// The Bbio of offices from a study file. The invented office has 100 m² of useful area in four kinds of rooms.
import { expect, it } from 'vitest'
import { loadFast } from '../fast/index.js'
import { compileBioclimatic, importRsee, importRseeEnergy, importRseeGroups, importRseeOffice, importRseeSummer, importRseeZones, inspectRsee, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { syntheticRsee } from './rsee-fixture.js'

const file = syntheticRsee({ buildings: [{ usage: 3, exact: true }] })
const change = (...pairs) => pairs.reduce((text, [from, to]) => {
  expect(text).toContain(from)
  return text.replace(from, to)
}, file)
const codes = notes => notes.map(({ code }) => code)
const refusal = (text, read = importRsee) => {
  try { read(text) } catch (error) { return error.code }
  throw new Error('Expected a refusal')
}
const bbioOf = ({ declaration }) => simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { hours: 'all' })

it('gives meeting rooms the light of the edition that holds for the permit (AMB-363)', async () => {
  const dated = date => importRsee(file.replace('</Simu>', `<Date_depot_PC>${date}</Date_depot_PC></Simu>`))
  const editionOf = ({ declaration }) => declaration.building.zones[0].groups[0].roomLighting.edition
  const light = ({ report }) => codes(report.approximated).filter(code => code.startsWith('MEETING_ROOM'))
  const [january, april, may] = ['2026-01-15', '2026-04-30', '2026-05-01'].map(dated)
  expect([january, april, may].map(editionOf)).toEqual([undefined, undefined, 'FROM_MAY_2026'])
  expect([january, april, may].map(light)).toEqual([['MEETING_ROOM_LIGHT'], ['MEETING_ROOM_LIGHT'], ['MEETING_ROOM_50_LUX']])
  const [before, after] = [await bbioOf(april), await bbioOf(may)]
  expect(before.bbio.value).toBe((await bbioOf(importRsee(file))).bbio.value)
  expect(after.bbio.detail.components.lightingNeeds).toBeLessThan(before.bbio.detail.components.lightingNeeds)
  expect(after.assumptions.some(({ source }) => source === 'AMB-363')).toBe(true)
}, 90000)

it('reads the useful area, the rooms and nothing of a home', () => {
  const { declaration: { building }, report } = importRsee(file)
  expect(inspectRsee(file).buildings[0]).toMatchObject({ importable: true, usages: [3], dwellings: 0, usefulM2: 100 })
  expect(report.building).toMatchObject({ usage: 3, dwellings: 0 })
  expect(building.regulatoryReferenceSurface).toMatchObject({ basis: 'SU', value: 100 })
  const [{ groups: [group], ...zone }] = building.zones
  expect(zone).toMatchObject({ usage: 3, isCooled: false, infiltrationGeometry: { hZone: 2.6, winterTraversant: true }, effectiveQ4PaSurf: 0.6 })
  expect(zone).not.toHaveProperty('dwellingInfo')
  expect(group).toMatchObject({ area: 100, volume: 250, customInertia: { Amq_surf: 2.5, Cmq_surf: 165 }, openingStackHeight: { kind: 'GENERAL' } })
  expect(group.roomLighting.kind).toBe('COMPLETE_GROUP_AREA')
  expect(group.roomLighting.locals.map(({ type, areaRatio, daylightAccessRatio }) => [type, areaRatio, daylightAccessRatio]))
    .toEqual([['OFFICE', 0.5, 0.8], ['MEETING_ROOM', 0.125, 1], ['CIRCULATION', 0.25, 0.25], ['SANITARY', 0.125, 0]])
  expect(codes(report.approximated)).toEqual(['ALTITUDE_CLASS', 'MEETING_ROOM_LIGHT'])
  expect(codes(report.mapped)).toContain('OFFICE_AIRFLOW')
  expect(report.unrecognised).toEqual([])
  expect(report).not.toHaveProperty('ceilings')
  const words = JSON.stringify({ building, ...report, defaults: [] })
  expect(words).not.toMatch(/dwelling[^s]|\bhomes?\b|\bflats?\b|MARKER/i)
})

it('has the light that follows by hand from the rooms, and the flows of the method', async () => {
  const report = await bbioOf(importRsee(file)), lit = report.hours.bbio.map(({ groups: [group] }) => group.lightingW)
  // Eq. 782 and Tableau 78, without daylight: 2 W/m² for 100 lux, times C1 of the room. 0.5 × 10 × 0.85 + 0.125 × 10 × 0.65 + 0.25 × 2 × 0.75 + 0.125 × 4 × 0.65.
  expect(Math.max(...lit) / 100).toBeLessThanOrEqual(5.7625 + 1e-9)
  expect(Math.max(...lit) / 100).toBeGreaterThan(4)
  const { value, detail: { components, referenceSurface } } = report.bbio
  expect(referenceSurface.value).toBe(100)
  expect(value).toBeCloseTo(2 * components.heatingNeeds + 2 * components.coolingNeeds + 5 * components.lightingNeeds, 9)
  // The flows and the lamps of the file do not count (AMB-361, and §7.1.3.1 for the lamps).
  const other = importRsee(change(['<Qv_occ_BBIO>400<', '<Qv_occ_BBIO>150<'], ['<Qv_inocc_BBIO>60<', '<Qv_inocc_BBIO>0<'], ['<Pecl_tot>9<', '<Pecl_tot>2<']))
  expect(codes(other.report.approximated)).toContain('OFFICE_AIRFLOW_DIFFERS')
  expect(other.report.approximated.find(({ code }) => code === 'OFFICE_AIRFLOW_DIFFERS').message).toMatch(/400 m³\/h.*60 m³\/h.*150 m³\/h and 0 m³\/h/)
  expect((await bbioOf(other)).bbio.value).toBe(value)
}, 90000)

it('takes each part of the floor as written when they do not make 100 % (AMB-362)', async () => {
  const less = importRsee(change(['<Rat_local>0.5<', '<Rat_local>0.46<']))
  const { roomLighting } = less.declaration.building.zones[0].groups[0]
  expect(roomLighting.kind).toBe('DECLARED_LOCAL_COLLECTION')
  expect(roomLighting.locals[0].areaRatio).toBe(0.46)
  expect(less.report.approximated.find(({ code }) => code === 'LIGHT_SHARES').message).toMatch(/ 96 %.*no lamps/)
  expect((await bbioOf(less)).bbio.detail.components.lightingNeeds).toBeLessThan((await bbioOf(importRsee(file))).bbio.detail.components.lightingNeeds)
  // Rounded parts may add up to a little more than the floor. Rooms that overlap may not.
  const more = importRsee(change(['<Rat_local>0.5<', '<Rat_local>0.5003<']))
  expect((await bbioOf(more)).bbio.value).toBeGreaterThan(0)
  expect(refusal(change(['<Rat_local>0.5<', '<Rat_local>0.51<']))).toBe('INVALID_FILE')
}, 90000)

it('refuses what it cannot read, with a code', () => {
  expect(refusal(change(['<Locaux_Bureau>0<', '<Locaux_Bureau>7<']))).toBe('UNSUPPORTED_ELEMENT')
  expect(refusal(change(['<SU>100<', '<SU>0<']))).toBe('UNSUPPORTED_ELEMENT')
  expect(refusal(file.replace(/<Eclairage_Collection>.*<\/Eclairage_Collection>/s, ''))).toBe('INVALID_FILE')
  const [zone] = file.match(/<Zone>.*<\/Zone>/s)
  expect(refusal(file.replace(zone, () => zone + zone))).toBe('SEVERAL_ZONES')
  // A home beside the offices is a building of two uses.
  expect(refusal(file.replace(zone, () => zone + zone.replace('<Usage>3<', '<Usage>2<')))).toBe('NOT_A_HOUSE')
})

it('reads several groups that share their air, for the Bbio only (AMB-470)', async () => {
  const [group] = file.match(/<Groupe>.*<\/Groupe>/s), sized = factor => group.replace(/<(SU|V|Ak|Ab|Ll)>([\d.]+)</g, (_, name, value) => `<${name}>${factor * value}<`)
  const holding = (...groups) => file.replace(group, () => groups.join('')), two = importRsee(holding(sized(3), sized(7)))
  const [{ groups, isCooled }] = two.declaration.building.zones
  expect(inspectRsee(holding(group, group)).buildings[0]).toMatchObject({ importable: true, usefulM2: 200 })
  expect(groups.map(({ id, area, regulatoryReferenceSurface: { value, basis } }) => [id, area, value, basis])).toEqual([['rsee-building-1-group-1', 300, 300, 'SU'], ['rsee-building-1-group-2', 700, 700, 'SU']])
  expect(two.declaration.building.envelope.windows.map(({ groupId }) => groupId)).toEqual(expect.arrayContaining(groups.map(({ id }) => id)))
  expect(isCooled).toBe(false)
  expect(codes(two.report.approximated)).toContain('OFFICE_GROUPS_NOT_COMPARED')
  // Alike groups pass no air to each other, so they have the needs of one group of their size.
  expect((await bbioOf(two)).bbio.value).toBeCloseTo((await bbioOf(importRsee(holding(sized(10))))).bbio.value, 8)
  // The group that the file marks is the Hall, with the airflow of its use, and two of them cannot be.
  const asHall = group.replace('<Is_Hall>0<', '<Is_Hall>1<'), withHall = importRsee(holding(group, asHall))
  expect(withHall.declaration.bbio.sharedZoneBbio).toMatchObject({ hall: 'REAL', hallGroupId: 'rsee-building-1-group-2' })
  expect(withHall.declaration.bbio.sharedZoneBbio).not.toHaveProperty('hallVentilationSystems')
  expect(withHall.report.mapped.find(({ code }) => code === 'HALL_GROUP').message).toMatch(/^Group 2, with 100 m² of useful area.*AMB-470/)
  expect(refusal(holding(asHall, asHall))).toBe('INVALID_FILE')
  // Alone it passes air to no other group, so the mark changes nothing (AMB-215).
  const marked = importRsee(file.replace('<Is_Hall>0<', '<Is_Hall>1<')), unmarked = importRsee(file)
  expect(marked.declaration).toEqual(unmarked.declaration)
  expect(marked.report.unrecognised).toEqual(unmarked.report.unrecognised)
  const { declaration, blockers } = importRseeOffice(holding(group, group))
  expect(declaration).toBeUndefined()
  expect(codes(blockers)).toEqual(['OFFICE_GROUPS'])
}, 90000)

it('has no DH and no Cep yet, and the fast calculation has its Bbio, with 500 lux in the meeting rooms', async () => {
  for (const read of [importRseeSummer, importRseeEnergy, importRseeGroups, importRseeZones]) expect(refusal(file, read), read.name).toBe('NOT_A_HOUSE')
  const { declaration } = importRsee(file), fast = await loadFast(), study = compileBioclimatic(declaration, teachingClimate(siteOf(declaration)))
  expect(fast.bbio(study).bbio).toBeCloseTo((await simulate(study, { indicators: ['bbio'] })).bbio.value, 6)
})
