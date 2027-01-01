// Offices in several groups that share the air of their zone, in Bbio (AMB-470).
import { beforeAll, expect, it } from 'vitest'
import { compileBioclimatic, importRsee, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { bbioVentilationFlowsWithRooms } from '../dist/method/core/ventilation/tertiary-bbio-ventilation.js'
import { loadFast } from '../fast/index.js'
import { syntheticRsee } from './rsee-fixture.js'

const { declaration: alone } = importRsee(syntheticRsee({ buildings: [{ usage: 3, exact: true }] }))
const surfaces = ['walls', 'windows', 'floors', 'roofs', 'linearThermalBridges', 'pointThermalBridges']
/** `factor` times the offices of 100 m², with everything that belongs to them. `change` alters a surface. */
function scaled(factor, groupId, change = item => item) {
  const { building } = globalThis.structuredClone(alone), [{ groups: [group], ...zone }] = building.zones
  const own = item => change({ ...item, id: groupId + item.id, ...(item.groupId ? { groupId } : {}), ...(item.groupIds ? { groupIds: [groupId] } : {}),
    ...(item.area ? { area: factor * item.area } : {}), ...(item.length ? { length: factor * item.length } : {}) })
  const reference = { regulatoryReferenceSurface: { value: 100 * factor, basis: 'SU', provenance: { source: 'test', sourceField: 'SU' } } }
  return { building, zone, group: { ...group, id: groupId, area: 100 * factor, volume: 250 * factor, ...reference }, envelope: Object.fromEntries(surfaces.map(name => [name, building.envelope[name].map(own)])) }
}
function zoneOf(parts, air = {}) {
  const [{ building, zone }] = parts, several = parts.length > 1, start = parts.map(({ group }) => ({ groupId: group.id, endHour: 0, humidity: 0.006 }))
  return { ...alone, assumptions: [...alone.assumptions, { inputPath: 'bbio.sharedZoneBbio', basis: 'CALLER_ASSUMPTION', source: 'test', description: 'invented start' }],
    building: { ...building, regulatoryReferenceSurface: { ...building.regulatoryReferenceSurface, value: parts.reduce((sum, { group }) => sum + group.area, 0) },
      zones: [{ ...zone, groups: parts.map(({ group }) => group) }],
      envelope: { ...building.envelope, ...Object.fromEntries(surfaces.map(name => [name, parts.flatMap(({ envelope }) => envelope[name])])) } },
    bbio: { initialization: alone.bbio.initialization, ...(several ? { sharedZoneBbio: { zoneId: zone.id, airInlets: 'NONE', floorAboveGround: 0, hall: 'FICTITIOUS', initialHumidity: start, ...air } } : { initialHumidity: start }) } }
}
const year = declaration => simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { hours: 'all' })
const thin = item => item.uValue ? { ...item, uValue: 3 * item.uValue } : item

let whole, split
beforeAll(async () => {
  whole = await year(zoneOf([scaled(10, 'a')]))
  split = await year(zoneOf([scaled(3, 'a'), scaled(7, 'b')]))
}, 90000)

it('gives the needs of one group when alike offices are divided in two', () => {
  // By hand: the parts have the same temperatures and leaks per m², so no air passes between them. The year of one group has none of the shared air.
  const wanted = whole.bbio.detail.components, found = split.bbio.detail.components
  for (const need of ['heatingNeeds', 'coolingNeeds', 'lightingNeeds']) expect(found[need], need).toBeCloseTo(wanted[need], 9)
  expect(split.hours.bbio[4000].groups.map(({ areaM2 }) => areaM2).toSorted()).toEqual([300, 700])
})

it('has the airflow of each group by its own area, and at least 60 m³/h', () => {
  // Tableau 56-1: 4 and 0.42 m³/h per m². Hour 34 of the year is 10 h on Tuesday 2 January, and hour 3 is in the night.
  const flow = (area, hour) => bbioVentilationFlowsWithRooms(3, 'a', area, 2, hour).supply
  expect(flow(700, 10)).toBeCloseTo(2800, 6)
  expect(flow(700, 3)).toBeCloseTo(294, 6)
  expect(flow(100, 3)).toBeCloseTo(60, 6)
})

it('passes a little air between groups of different temperatures, in whichever order they are declared and also when one of them is the Hall', async () => {
  const cold = scaled(7, 'cold', thin), warm = scaled(7, 'warm'), values = []
  // By hand: of two groups one gives all the air that the other gets, so it makes no difference whether it passes through a Hall without volume or one of them is the Hall.
  // The warm one in two alike parts makes no difference either. The Hall is calculated before them or after them by the hour, and equation 382 keeps its two values.
  const aroundHall = [scaled(3, 'warm-1'), cold, scaled(4, 'warm-2')]
  for (const [parts, air] of [[[cold, warm]], [aroundHall, { hall: 'REAL', hallGroupId: 'cold' }], [[cold]], [[warm]]]) values.push((await year(zoneOf(parts, air))).bbio.value)
  const [one, other, coldAlone, warmAlone] = values, apart = (coldAlone + warmAlone) / 2
  expect(one).toBeCloseTo(other, 9)
  const withHall = zoneOf(aroundHall, { hall: 'REAL', hallGroupId: 'cold' }), fast = await loadFast()
  expect(fast.bbio(compileBioclimatic(withHall, teachingClimate(siteOf(withHall)))).bbio).toBeCloseTo(other, 6)
  // As much is blown in as drawn out in each group, so only leaks move air from one to the other.
  expect(Math.abs(one - apart)).toBeGreaterThan(0.01)
  expect(Math.abs(one / apart - 1)).toBeLessThan(0.005)
}, 120000)

it('refuses what it does not calculate, and says what to declare', () => {
  const refusal = declaration => { try { compileBioclimatic(declaration, teachingClimate(siteOf(declaration))) } catch (error) { return error.message } }
  const two = zoneOf([scaled(5, 'a'), scaled(5, 'b')]), one = zoneOf([scaled(5, 'a')]), { initialization } = two.bbio
  expect(refusal(two)).toBeUndefined()
  const withHall = air => refusal(zoneOf([scaled(5, 'a'), scaled(5, 'b')], { hall: 'REAL', hallGroupId: 'a', ...air }))
  expect(withHall({})).toBeUndefined()
  expect(withHall({ hallGroupId: 'c' })).toMatch(/hallGroupId of one of the groups/)
  expect(withHall({ hallVentilationSystems: [] })).toMatch(/no hallVentilationSystems/)
  expect(refusal({ ...two, bbio: { initialization } })).toMatch(/sharedZoneBbio/)
  expect(refusal({ ...one, bbio: { ...one.bbio, sharedZoneBbio: two.bbio.sharedZoneBbio } })).toMatch(/only for that/)
  expect(refusal({ ...two, officeEquipment: { ventilation: { unit: 'NONE' } } })).toMatch(/have a Bbio only/)
})

it('still reads the rooms under their name up to version 0.19', async () => {
  const saved = zoneOf([scaled(10, 'a')]), [group] = saved.building.zones[0].groups
  group.bureauxLighting = group.roomLighting
  expect(() => compileBioclimatic(saved, teachingClimate(siteOf(saved)))).toThrow(/bureauxLighting/)
  delete group.roomLighting
  saved.assumptions.push({ inputPath: 'building.zones[0].groups[0].bureauxLighting', basis: 'CALLER_ASSUMPTION', source: 'test', description: 'rooms' })
  expect((await year(saved)).bbio.value).toBe(whole.bbio.value)
  // The declaration of the caller stays as it was.
  expect(group).toHaveProperty('bureauxLighting')
})
