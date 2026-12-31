// The consumption of thermal groups that share the air of one zone (AMB-233). The declarations are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, exampleGroups, simulate, simulateGroups, siteOf, teachingClimate } from '../dist/index.js'
import { loadFast } from '../fast/index.js'
import { climateOfGroups, groupDeclaration, sunny } from './groups-fixture.js'

const indicators = ['dh', 'finalEnergy', 'cep', 'cepNr'], sum = values => values.reduce((total, value) => total + value, 0)
const usesOf = study => study.installation.house.thc
/** `count` flats as a group. The heaters and tanks are its own, unless `common` keeps the same heaters for all groups. */
function flats (id, count, { edit, common = false, change = () => {} } = {}) {
  const own = groupDeclaration(id, count, edit), heaters = own.installation.components.find(({ kind }) => kind === 'DIRECT_JOULE_HEATING')
  const name = JSON.stringify(heaters).match(/"generationId":"([^"]*)"/)[1]
  const study = JSON.parse(JSON.stringify(own).replace(/"generationId":"([^"]*)"/g, (all, found) => common && found === name ? all : `"generationId":"${id}-${found}"`))
  change(study)
  return compileDeclaration(study, climateOfGroups)
}
const permanent = study => { usesOf(study).seasonalNetworkConnections.connection = 'PERMANENT' }
const strong = house => Object.assign(house.ventilation.extract, { baseFlowM3PerHour: 180, peakFlowM3PerHour: 180 })
const heatedDays = hours => hours.filter(({ hour }) => hour % 24 === 0).map(({ heatingAuthorized }) => heatingAuthorized)

describe('the consumption of the groups of one zone', () => {
  it('is that of the uncut group when it is cut in two, however it is cut', async () => {
    const whole = await simulate(flats('whole', 6), { indicators })
    for (const [a, b] of [[3, 3], [2, 4]]) {
      const cut = await simulateGroups([flats('a', a), flats('b', b)], { indicators })
      // The pressure of a zone with one group is solved to 1e-9 Pa, and that of several groups to the last digit.
      for (const key of ['cep', 'cepNr']) for (const { value } of [cut[key], ...cut.groups.map(group => group[key])]) expect(value).toBeCloseTo(whole[key].value, 3)
      expect(cut.finalEnergy.value / 6).toBeCloseTo(whole.finalEnergy.value, 1)
      for (const { dh } of cut.groups) expect(dh.value).toBeCloseTo(whole.dh.value, 4)
    }
  })

  it('is exactly that of today for the only group of a zone', async () => {
    const study = flats('a', 3), { cep, cepNr, finalEnergy } = await simulate(study, { indicators }), report = await simulateGroups([study], { indicators })
    expect([report.cep.value, report.cepNr.value, report.finalEnergy.value]).toEqual([cep.value, cepNr.value, finalEnergy.value * 3])
  })

  it('passes heat from the warm group to the cold one, with the same air on both sides of the Hall', async () => {
    const studies = [flats('cold', 2, { edit: strong }), flats('warm', 3, { edit: sunny })], alone = []
    for (const study of studies) alone.push(await simulate(study, { indicators: ['finalEnergy'] }))
    const report = await simulateGroups(studies, { indicators, hours: 'all' }), [cold, warm] = report.groups
    // The fast calculation has the same year, with 2 and 3 homes in one zone.
    const fast = (await loadFast()).cepGroups(studies)
    expect(fast.refused).toBeUndefined()
    for (const key of ['cep', 'cepNr']) expect(fast[key]).toBeCloseTo(report[key].value, 6)
    report.groups.forEach(({ dh }, i) => expect(fast.groups[i].dh).toBeCloseTo(dh.value, 4))
    // The first takes in air of the second instead of outdoor air. The second then draws more from outside.
    expect(cold.finalEnergy.value).toBeLessThan(alone[0].finalEnergy.value - 50)
    expect(warm.finalEnergy.value).toBeGreaterThan(alone[1].finalEnergy.value + 50)
    const [receives, gives] = [cold, warm].map(({ hours }) => hours.energy)
    receives.forEach(({ otherGroups }, i) => {
      expect(Math.abs(2 * otherGroups.massKgPerS + 3 * gives[i].otherGroups.massKgPerS)).toBeLessThan(1e-12)
      expect(otherGroups.massKgPerS).toBeGreaterThan(0)
      expect(otherGroups.airC).toBeCloseTo(gives[i].end.airC, 9)
      if (i) expect(otherGroups.humidityKgPerKg).toBeCloseTo(gives[i - 1].humidityKgPerKg, 12)
    })
    // Every hour adds up to the year of the zone.
    const usedWh = sum(receives.map((hour, i) => 2 * sum(Object.values(hour.electricityWh)) + 3 * sum(Object.values(gives[i].electricityWh))))
    expect(usedWh / 1000).toBeCloseTo(report.finalEnergy.value, 6)
  })

  it('weighs Cep by floor area and final energy by homes', async () => {
    const [north, south] = exampleGroups(), climate = teachingClimate(siteOf(north)), studies = [north, south].map(study => compileDeclaration(study, climate))
    const report = await simulateGroups(studies, { indicators, houses: [1, 3] }), [one, other] = report.groups
    const [a, b] = [north, south].map(({ building }) => building.zones[0].groups[0].area)
    expect(report.areaM2).toBeCloseTo(a + 3 * b, 9)
    expect(report.cep.value).toBeCloseTo((a * one.cep.value + 3 * b * other.cep.value) / (a + 3 * b), 9)
    expect(report.finalEnergy.value).toBeCloseTo(one.finalEnergy.value + 3 * other.finalEnergy.value, 6)
    expect(report.groups.map(({ limits }) => Object.keys(limits).filter(key => key !== 'dh'))).toEqual([[], []])
    // DH does not depend on the other results that are asked for.
    expect((await simulateGroups(studies, { houses: [1, 3] })).groups.map(({ dh }) => dh.value)).toEqual(report.groups.map(({ dh }) => dh.value))
  })
})

describe('what the groups share for their consumption', () => {
  const seasonsOf = async (common, change) => {
    const studies = [flats('a', 2, { edit: strong, common, change }), flats('b', 2, { edit: sunny, common, change })]
    return (await simulateGroups(studies, { indicators: ['finalEnergy'], hours: 'all' })).groups.map(({ hours }) => heatedDays(hours.energy))
  }

  it('has one heating season behind common heaters that are always connected (Eqs. 839 and 840), and two behind their own', async () => {
    const own = await seasonsOf(false, permanent), isolated = await seasonsOf(true), [one, other] = await seasonsOf(true, permanent)
    expect(own[0]).not.toEqual(own[1])
    expect(isolated).toEqual(own)
    expect(one).toEqual(other)
    // Both are heated at least as long as either alone.
    expect(one.filter(Boolean).length).toBeGreaterThanOrEqual(Math.max(...own.map(season => season.filter(Boolean).length)))
  })

  it('gives every flat of the zone an equal part of its lift', async () => {
    const lift = { id: 'lift', kind: 'GEARLESS', loadKg: 630, speedMPerS: 1, travelM: 11.2, floors: 4, balance: 'DEFAULT', standby: 'DEFAULT' }
    const withLift = count => study => {
      const [zone] = study.building.zones, { installedUses } = usesOf(study)
      Object.assign(installedUses, { occupantMobility: 'LIFTS', lifts: { zones: [{ id: zone.id, numberOfDwellings: count, averageDwellingArea: zone.dwellingInfo.averageDwellingArea }], lifts: [{ ...lift, zones: [zone.id] }] } })
    }
    const partOf = ({ hours }) => hours.energy.map(({ lifts }) => lifts.liftsWh), only = { indicators: ['finalEnergy'], hours: 'all' }
    const whole = partOf(await simulate(flats('whole', 5, { change: withLift(5) }), only))
    const studies = [flats('a', 2, { edit: strong, change: withLift(5) }), flats('b', 3, { change: withLift(5) })]
    const { groups, cep } = await simulateGroups(studies, { indicators: ['finalEnergy', 'cep'], hours: 'all' })
    expect((await loadFast()).cepGroups(studies).cep).toBeCloseTo(cep.value, 6)
    for (const part of groups.map(partOf)) part.forEach((wh, i) => expect(wh).toBeCloseTo(whole[i], 9))
    // A lift that only counts the flats of one group is refused.
    const wrong = await simulateGroups([flats('a', 2, { change: withLift(2) }), flats('b', 3, { change: withLift(2) })], only)
    expect(wrong.finalEnergy.status).not.toBe('computed')
  })
})

describe('what is refused', () => {
  const refusal = async (studies, options = { indicators: ['cep'] }) => { try { await simulateGroups(studies, options) } catch (error) { return error.issues[0] } return undefined }
  const sameTank = id => compileDeclaration(groupDeclaration(id, 2), climateOfGroups)

  it('names a tank of several groups for Cep, and still gives their DH', async () => {
    expect(await refusal([sameTank('a'), sameTank('b')])).toMatchObject({ path: 'groups[0].installation.components' })
    expect((await simulateGroups([sameTank('a'), sameTank('b')])).groups.every(({ dh }) => dh.status === 'computed')).toBe(true)
  })

  it('needs one connection for common heaters, and the same lifts', async () => {
    expect((await refusal([flats('a', 2, { common: true }), flats('b', 2, { common: true, change: permanent })])).path).toContain('seasonalNetworkConnections')
    expect((await refusal([flats('a', 2), flats('b', 2, { change: study => { usesOf(study).installedUses.lifts = { zones: [], lifts: [] } } })])).path).toContain('installedUses.lifts')
  })

  it('gives no consumption to any group when that of one cannot be calculated', async () => {
    const broken = flats('b', 2, { change: study => { usesOf(study).installedUses.commonAreaLighting = 'NONE' } })
    const { groups: [first, second], cep } = await simulateGroups([flats('a', 2), broken], { indicators })
    expect(first.dh.status).toBe('computed')
    expect([first, second].map(({ finalEnergy }) => finalEnergy.status)).not.toContain('computed')
    expect(cep.status).not.toBe('computed')
  })
})
