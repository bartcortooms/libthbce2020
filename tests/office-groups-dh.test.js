// The summer comfort (DH) of offices in several groups that share the air of their zone (AMB-481). All offices here are invented.
import { beforeAll, describe, expect, it } from 'vitest'
import { compileBioclimatic, simulate, simulateGroups, siteOf, teachingClimate } from '../dist/index.js'
import { loadFast } from '../fast/index.js'
import { equipment, groupId, office } from './office-of-the-specification.js'

const surfaces = ['walls', 'roofs', 'floors', 'windows', 'linearThermalBridges']
const without = (declared, ...names) => Object.fromEntries(Object.entries(declared).filter(([name]) => !names.includes(name)))
const withoutTank = without(equipment, 'hotWater'), weather = teachingClimate(siteOf(office))
/** The offices of the specification `factor` times as large, as one group. Everything that belongs to them grows with them. */
function group(id, factor = 1, change = {}) {
  const { building, bbio, ...rest } = globalThis.structuredClone(office), [{ groups: [own], ...zone }] = building.zones
  const { unit, ...air } = globalThis.structuredClone(withoutTank.ventilation), side = ({ terminals, ducts }) => ({ ducts, terminals: terminals.map(one => ({ ...one, flowInUse: factor * one.flowInUse })) })
  const fan = ({ inUseW, whenEmptyW }) => ({ inUseW: factor * inUseW, whenEmptyW })
  const ventilation = change.ventilation ?? { ...air, unit: { ...unit, supply: side(unit.supply), extract: side(unit.extract), fans: { supply: fan(unit.fans.supply), extract: fan(unit.fans.extract) } } }
  const part = item => ({ ...item, ...(item.groupId ? { groupId: id } : { groupIds: [id] }), ...(item.area ? { area: factor * item.area } : { length: factor * item.length }) })
  return { ...rest, dhFiling: { permitDepositDate: '2025-01-10', category: 1 }, officeEquipment: { ...globalThis.structuredClone(withoutTank), ventilation, ...change.equipment },
    bbio: { ...bbio, initialHumidity: bbio.initialHumidity.map(start => ({ ...start, groupId: id })) },
    building: { ...building, regulatoryReferenceSurface: { ...building.regulatoryReferenceSurface, value: factor * building.regulatoryReferenceSurface.value },
      envelope: { ...building.envelope, ...Object.fromEntries(surfaces.map(name => [name, building.envelope[name].map(part)])), ...change.envelope },
      zones: [{ ...zone, ...change.zone, groups: [{ ...own, id, area: factor * own.area, volume: factor * own.volume, ...change.group }] }] } }
}
const study = declaration => compileBioclimatic(declaration, weather)
const together = (declarations, options) => simulateGroups(declarations.map(study), options)
/** Rooms that only draw air out, and rooms without any system. */
const drawing = flow => ({ ventilation: { unit: 'NONE', airingByHand: 'NONE', extractOnly: [{ id: 'fan', terminals: [{ id: 'toilets', flowInUse: flow, flowWhenEmpty: flow, control: 'NONE', excess: 'SELF_REGULATING' }],
  ducts: withoutTank.ventilation.unit.extract.ducts, fan: { inUseW: 50, whenEmptyW: 50 } }] } })
const still = { ventilation: { unit: 'NONE', extractOnly: [], airingByHand: 'NONE' } }

let alone
beforeAll(async () => { alone = await simulate(study(group(groupId)), { indicators: ['dh'], hours: 'all' }) }, 60000)

describe('offices that do not differ', () => {
  it('have the year of a study alone when there is one group', async () => {
    const { groups: [one], homes, areaM2 } = await together([group(groupId)], { hours: 'all' })
    expect(one.dh).toEqual(alone.dh)
    expect(one.hours.comfort).toEqual(alone.hours.comfort)
    expect([homes, areaM2]).toEqual([0, office.building.zones[0].groups[0].area])
  }, 60000)

  it('have the DH of the whole in two alike parts of 30 and 70 %', async () => {
    // By hand: both parts are always as warm as each other and leak as much per m², so no air passes between them.
    const { groups } = await together([group('a', 0.3), group('b', 0.7)])
    for (const { dh } of groups) expect(dh.value).toBeCloseTo(alone.dh.value, 6)
    for (const { limits } of groups) expect(limits).toEqual({ dh: { status: 'computed', value: { ...alone.limits.dh.value } } })
  }, 60000)
})

describe('offices that draw air out beside offices without ventilation', () => {
  let groups, turned, fast
  beforeAll(async () => {
    const draws = group('draws', 0.5, drawing(400)), gives = group('gives', 0.5, still)
    // From the start that the text gives, for the calculation in Rust.
    for (const { officeEquipment } of [draws, gives]) delete officeEquipment.start
    groups = (await together([draws, gives], { hours: 'all' })).groups
    turned = (await together([gives, draws], { hours: 'all', hall: { groupId: 'gives' } })).groups
    fast = (await loadFast()).dhGroups([gives, draws].map(study), { hall: { groupId: 'gives' } }).groups
  }, 90000)

  it('take in the air that the others lose, as warm as it is in the same hour (p. 134)', () => {
    const [draws, gives] = groups.map(({ hours }) => hours.comfort)
    let passed = 0
    draws.forEach(({ otherGroups: into }, hour) => {
      const from = gives[hour].otherGroups
      // Both have the same area, so what comes in on one side leaves on the other (Eqs. 167 and 168).
      expect(into.massKgPerS + from.massKgPerS).toBeCloseTo(0, 9)
      if (into.massKgPerS < 1e-6) return
      passed++
      expect(into.airC).toBeCloseTo(gives[hour].end.airC, 9)
      // Its water is that of the hour before (Eq. 174).
      if (hour > 0) expect(into.humidityKgPerKg).toBeCloseTo(gives[hour - 1].end.humidityKgPerKg, 9)
    })
    expect(passed).toBeGreaterThan(8000)
  })

  // Of two groups one gives all the air that the other gets, with or without a Hall between them (AMB-230).
  it('have the same DH in whichever order they are given, and when one of them is the Hall', () => {
    expect(turned[1].dh.value).toBeCloseTo(groups[0].dh.value, 9)
    expect(turned[0].dh.value).toBeCloseTo(groups[1].dh.value, 9)
    // The calculation in Rust, written from the specification alone, gives the same (docs/fast.md).
    turned.forEach(({ dh }, i) => expect(fast[i].dh).toBeCloseTo(dh.value, 5))
  })

  it('have the DH of all rooms on one fan, because the leaks bring as much air into each half', async () => {
    // By hand: the fan draws 400 m³/h through the equal leaks of both halves, 200 through each. The half with the fan also takes in the 200 of the other,
    // which are as warm as its own rooms. So both lose the same heat as the whole. They are not equal to the last digit, because the air of the other half is that of the end of the hour.
    const whole = await simulate(study(group('whole', 1, drawing(400))), { indicators: ['dh'] })
    for (const { dh } of groups) expect(Math.abs(dh.value - whole.dh.value)).toBeLessThan(1)
  }, 60000)

  it('have another DH than each alone, because the air comes from another place', async () => {
    const own = await Promise.all([group('draws', 0.5, drawing(400)), group('gives', 0.5, still)].map(one => simulate(study(one), { indicators: ['dh'] })))
    groups.forEach(({ dh }, i) => expect(Math.abs(dh.value - own[i].dh.value)).toBeGreaterThan(500))
  }, 60000)
})

it('refuses what it does not calculate, and says what to declare', async () => {
  const refusal = async (declarations, options) => { try { await together(declarations, options) } catch (error) { return error.message } }
  const [a, b] = [group('a', 0.5), group('b', 0.5)], { zones: [{ infiltrationGeometry }] } = office.building
  expect(await refusal([a, b], { hall: { groupId: 'c' } })).toMatch(/one of at least two groups/)
  expect(await refusal([a, b], { houses: [1, 1] })).toMatch(/no houses/)
  expect(await refusal([a, a])).toMatch(/its own id/)
  expect(await refusal([a, group('b', 0.5, { zone: { infiltrationGeometry: { ...infiltrationGeometry, hZone: 9 } } })])).toMatch(/one height/)
  expect(await refusal([a, group('b', 0.5, { equipment: { floorAboveGround: 3 } })])).toMatch(/one floor height/)
  expect(await refusal([a, { ...b, dhFiling: { ...b.dhFiling, category: 2 } }])).toMatch(/one category/)
  expect(await refusal([a, without(b, 'officeEquipment', 'dhFiling')])).toMatch(/with their officeEquipment/)
})
