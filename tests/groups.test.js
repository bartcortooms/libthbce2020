// The DH of thermal groups that share the air of one zone (AMB-230). The declarations are invented.
import { describe, expect, it } from 'vitest'
import { compileBioclimatic, compileDeclaration, exampleCollective, exampleGroups, simulate, simulateGroups, siteOf, teachingClimate } from '../dist/index.js'
import { groupStudy, sunny } from './groups-fixture.js'

const [north, south] = exampleGroups(), climate = teachingClimate(siteOf(north))
const compiled = (...declared) => declared.map(one => compileDeclaration(one, climate))
const dh = report => report.groups.map(({ dh: { value } }) => value)
const alone = async study => (await simulate(study, { indicators: ['dh'] })).dh.value
const changed = (study, change) => { const copy = globalThis.structuredClone(study); change(copy); return copy }

// Years that should be equal are compared to four decimals: a window that opens lets a difference of rounding grow for some hours.
describe('the groups of one zone', () => {
  it('raise and lower the DH of each other through their air', async () => {
    const studies = compiled(north, south), [cool, warm] = [await alone(studies[0]), await alone(studies[1])]
    const report = await simulateGroups(studies, { hours: 'all', ledger: true }), [first, second] = dh(report)
    expect(report.homes).toBe(2)
    expect(report.areaM2).toBe(north.building.zones[0].groups[0].area + south.building.zones[0].groups[0].area)
    expect(report.groups.map(({ limits }) => Object.keys(limits).filter(key => key !== 'dh'))).toEqual([[], []])
    // Warm air of the second group enters the first. The second then draws more air from outside.
    expect(first).toBeGreaterThan(cool + 20)
    expect(second).toBeLessThan(warm - 20)
    const [receives, gives] = report.groups.map(({ hours }) => hours.comfort)
    for (const [i, hour] of receives.entries()) {
      const { massKgPerS, airC, humidityKgPerKg } = hour.otherGroups, other = gives[i]
      expect(Math.abs(massKgPerS + other.otherGroups.massKgPerS)).toBeLessThan(1e-12)
      expect(massKgPerS).toBeGreaterThan(0)
      // With one giver, the Hall has its temperature at the end of this hour and its water of the hour before.
      expect(airC).toBeCloseTo(other.end.airC, 9)
      if (i) expect(humidityKgPerKg).toBeCloseTo(gives[i - 1].end.humidityKgPerKg, 12)
    }
    // The heat of this air stands in the account of the receiver, which closes.
    const lines = report.groups[0].hours.comfortLedger
    expect(lines.filter(({ component }) => component === 'other-groups').length).toBeGreaterThan(8000)
    expect(Math.max(...lines.filter(({ component }) => component === 'balance-residual').map(({ quantity }) => Math.abs(quantity)))).toBeLessThan(1e-6)
  })

  it('give the same DH in either order, and when one of the two is the Hall', async () => {
    const studies = compiled(north, south), expected = dh(await simulateGroups(studies))
    const backwards = dh(await simulateGroups([...studies].reverse()))
    const halls = [dh(await simulateGroups(studies, { hall: { groupId: 'north' } })), dh(await simulateGroups(studies, { hall: { groupId: 'south' } }))]
    for (const found of [backwards.reverse(), ...halls]) found.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 4))
  })

  it('change nothing for each other when they are equal, whatever their numbers of flats', async () => {
    const expected = await alone(groupStudy('a', 1))
    for (const [a, b] of [[1, 1], [1, 3], [3, 1]]) {
      for (const value of dh(await simulateGroups([groupStudy('a', a), groupStudy('b', b)]))) expect(value).toBeCloseTo(expected, 4)
    }
  })

  it('has exactly the DH of today when it is the only one', async () => {
    const study = groupStudy('a', 3)
    expect(dh(await simulateGroups([study]))).toEqual([await alone(study)])
  })

  it('weighs a group by its homes: three equal groups are one of three times the homes', async () => {
    const three = ['b', 'c', 'd'].map(id => groupStudy(id, 1, sunny)), one = groupStudy('b', 3, sunny), other = groupStudy('a', 2, house => {
      Object.assign(house.ventilation.extract, { baseFlowM3PerHour: 180, peakFlowM3PerHour: 180 })
    })
    const [apart, ...equal] = dh(await simulateGroups([other, ...three])), [together, whole] = dh(await simulateGroups([other, one]))
    expect(apart).toBeCloseTo(together, 4)
    for (const value of equal) expect(value).toBeCloseTo(whole, 4)
  })

  it('takes several houses from their mean house', async () => {
    const [first, second] = compiled(north, south)
    const two = await simulateGroups([first, second], { houses: [1, 2] })
    expect(two.homes).toBe(3)
    expect(dh(two)[0]).not.toBeCloseTo(dh(await simulateGroups([first, second]))[0], 1)
  })

  it('does not depend on the start: the DH of both keeps when the seeds change', async () => {
    const other = study => changed(study, ({ installation: { house: { dh: { numericalStartupSeeds: seeds } } } }) => { for (const seed of seeds) seed.groupHumidity = 0.008 })
    const [expected, found] = [dh(await simulateGroups(compiled(north, south))), dh(await simulateGroups(compiled(other(north), other(south))))]
    found.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 4))
  })
})

describe('what a zone has once', () => {
  const refusal = async (change, options) => {
    try { await simulateGroups(compiled(north, changed(south, change)), options) } catch (error) { return error.issues[0] }
    return undefined
  }
  it.each([
    ['another building', study => { study.building.id = 'other' }, 'groups[1].building'],
    ['another height', study => { study.building.zones[0].infiltrationGeometry.hZone = 3 }, 'groups[1].building.zones[0].infiltrationGeometry'],
    ['another permeability', study => { study.building.envelope.q4PaSurf = 0.4 }, 'groups[1].building.envelope.q4PaSurf'],
    ['another permit', study => { study.permitDepositDate = '2026-10-10' }, 'groups[1].permitDepositDate']
  ])('refuses %s', async (_, change, path) => { expect((await refusal(change)).path).toBe(path) })

  it('refuses two groups with one id, and a Hall that is not there', async () => {
    expect((await simulateGroups(compiled(north, north)).catch(error => error)).message).toContain('its own id')
    expect((await refusal(() => {}, { hall: { groupId: 'stairs' } })).path).toBe('hall.groupId')
  })

  it('says where the other results come from', async () => {
    expect((await refusal(() => {}, { indicators: ['bbio'] })).message).toContain('study of the envelope')
    expect((await refusal(() => {}, { indicators: ['cep'] })).message).toContain('Only DH')
    await expect(simulateGroups([compileBioclimatic(exampleCollective(), teachingClimate(siteOf(exampleCollective())))])).rejects.toThrow('installed equipment')
  })

  it('gives no DH to any group when one cannot be calculated', async () => {
    const broken = changed(south, study => { study.installation.house.dh.numericalStartupSeeds = [] })
    const { groups: [first, second] } = await simulateGroups(compiled(north, broken))
    expect(first.dh.status).toBe('unsupported')
    expect(first.dh.reasons[0].message).toContain('Another group of this zone')
    expect(second.dh.status).not.toBe('computed')
  })
})
