// Thermal groups of one zone on one gas boiler or heat pump (AMB-233). The declarations are invented.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleCombi, exampleHouse, simulate, simulateGroups, siteOf, teachingClimate } from '../dist/index.js'
import { loadFast } from '../fast/index.js'
import { hourTogether, pipesOfTwoZonesHour } from '../dist/method/core/thermal-model/zones-on-one-plant.js'
import { boilerIn, flatsOf, pumpIn } from './flats-fixture.js'
import { sunny } from './groups-fixture.js'

const indicators = ['dh', 'finalEnergy', 'cep'], sum = values => values.reduce((total, value) => total + value, 0)
const pipes = homes => ({ kind: 'SHARED_PIPES', homes, heatedLengthM: 40, heatedLinearUWattsPerMK: 0.2, unheatedLengthM: 10, unheatedLinearUWattsPerMK: 0.25,
  bufferThermalCoefficient: 0.8, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 40 })
const loop = homes => ({ kind: 'LOOP', homes, heatedLength: 30, outsideLength: 5, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 20 })
const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const climate = teachingClimate(siteOf(exampleCombi()))

/** `count` flats of a building of `homes` flats, on one boiler or heat pump with common pipes. */
function group (kind, id, count, homes, { edit = () => {}, change = () => {} } = {}) {
  const house = kind === 'boiler' ? exampleCombi() : exampleHouse('air-water')
  edit(house)
  const flats = flatsOf(declaration(compile(house, climate)), count), own = flats.building.zones[0].groups[0].id
  const study = JSON.parse(JSON.stringify(flats).replaceAll(`"${own}"`, `"${id}"`))
  if (kind === 'boiler') {
    const { installation, hotWater } = boilerIn(study)
    installation.homes = homes
    installation.hydraulic.intergroup = pipes(homes)
    hotWater.declaration.primaryNetwork = loop(homes)
  } else {
    const { system, hydraulic, start } = pumpIn(study)
    system.homes = homes
    hydraulic.intergroup = pipes(homes)
    delete start.thc.connected.storage
  }
  change(study)
  return compileDeclaration(study, climate)
}
/** Outside the heated volume. */
const outside = study => {
  if (boilerIn(study)) boilerIn(study).installation.generator.location = 'UNHEATED'
  else pumpIn(study).system.storage.position = { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 0.6 }
}
const strong = house => Object.assign(house.ventilation.extract, { baseFlowM3PerHour: 180, peakFlowM3PerHour: 180 })

describe('several groups as one', () => {
  const casesOf = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8')).cases.filter(({ expect: wanted, readings }) => wanted !== 'refused' && !readings)
  const several = casesOf('pipes-between-groups').filter(({ given }) => given.Q_sys_ch_ds.length > 2 && given.id_type === 'water' && given.delta_fonct_ds.some(on => on > 0))
  const hourOf = circuit => ({ circuit, heatingWh: circuit.askedWh, networkMeanC: 20, designMeanC: 40, relaunch: false, heatingAuthorized: true, drawnWh: 0, hotWaterWh: 0 })
  it('mix their water as the specification does', () => {
    expect(several.length).toBeGreaterThan(5)
    for (const { id, given, expect: wanted } of several) {
      const [own, ...others] = given.Q_sys_ch_ds.map((askedWh, i) => ({ askedWh, lossModulation: 1, flowM3PerHour: given.q_eff_ds[i], nominalFlowM3PerHour: 1,
        residualFlowM3PerHour: given.q_resid_ds[i], departureC: given.theta_dep_ds[i], returnC: given.theta_ret_ds[i] }))
      const other = hourTogether(others.map(hourOf))
      const beside = { zone: { homes: 1, homesTogether: given.Q_sys_ch_ds.length, areaShare: 0.3 }, other, carry: { heatingWh: 0, hotWaterWh: 0 } }
      expect(Math.abs(pipesOfTwoZonesHour(pipes(3), own, beside, 5).meanWaterC - wanted.theta_moy), id).toBeLessThan(1e-9)
    }
  })

  it('ask for the sum of their heat, at the temperature of the warmest', () => {
    const circuit = (flowM3PerHour, departureC, returnC) => ({ askedWh: 100, lossModulation: flowM3PerHour, flowM3PerHour, nominalFlowM3PerHour: 1, residualFlowM3PerHour: 0.5, departureC, returnC })
    const one = { ...hourOf(circuit(1, 40, 30)), drawnWh: 10, hotWaterWh: 12 }, two = { ...hourOf(circuit(3, 50, 38)), networkMeanC: 44, relaunch: true, heatingAuthorized: false, drawnWh: 5, hotWaterWh: 6 }
    expect(hourTogether([one, two])).toEqual({ // (1 × 30 + 3 × 38) / 4 = 36 °C.
      circuit: { askedWh: 200, lossModulation: 3, flowM3PerHour: 4, nominalFlowM3PerHour: 2, residualFlowM3PerHour: 1, departureC: 50, returnC: 36 },
      heatingWh: 200, networkMeanC: 44, designMeanC: 40, relaunch: true, heatingAuthorized: true, drawnWh: 15, hotWaterWh: 18 })
    expect(hourTogether([one])).toBe(one)
  })
})

/** Groups of equal flats against the uncut group. Only rounding is left, but it can open a window an hour earlier (AMB-217). */
async function sameAsUncut (kind, counts, options) {
  const studies = counts.map((count, i) => group(kind, `part-${i}`, count, 5)), whole = await simulate(group(kind, 'whole', 5, 5), { indicators: options.indicators }), cut = await simulateGroups(studies, options)
  expect(whole.finalEnergy.status).toBe('computed')
  for (const value of [cut.finalEnergy.value / 5, ...cut.groups.map(({ finalEnergy }) => finalEnergy.value)]) near(value, whole.finalEnergy.value, 'final energy', 1e-5)
  return { studies, whole, cut }
}

describe.each(['boiler', 'heat pump'])('groups on one %s', kind => {
  it('are the uncut group when it is cut in two', async () => {
    let years = 0
    const onProgress = ({ mode, completed, total }) => { if (mode === 'thc' && completed === total) years++ }
    const { studies, whole, cut } = await sameAsUncut(kind, [2, 3], { indicators, onProgress })
    for (const { value } of [cut.cep, ...cut.groups.map(({ cep }) => cep)]) near(value, whole.cep.value, 'Cep', 1e-5)
    for (const { dh } of cut.groups) near(dh.value, whole.dh.value, 'DH', 1e-5)
    expect(years).toBe(1)
    // The plant stands in the heated volume, so what it loses warms the rooms.
    const fast = await loadFast()
    fast.dhGroups(studies).groups.forEach(({ dh }, i) => expect(dh).toBeCloseTo(cut.groups[i].dh.value, 4))
    expect(fast.cepGroups(studies).cep).toBeCloseTo(cut.cep.value, 4)
  }, 240000)

  // The first extracts more air, so it takes in that of the others. The last has more sun and lighter walls.
  it('share its work by what each asks in the hour, and pass on their air', async () => {
    const counts = [1, 2, 2], studies = counts.map((count, i) => group(kind, `group-${i}`, count, 5, { edit: [strong, () => {}, sunny][i], change: kind === 'boiler' ? undefined : outside }))
    const { groups, finalEnergy, cep } = await simulateGroups(studies, { indicators: ['finalEnergy', 'cep'], hours: 'all' }), years = groups.map(({ hours }) => hours.energy)
    expect(finalEnergy.status).toBe('computed')
    if (kind !== 'boiler') expect((await loadFast()).cepGroups(studies).cep).toBeCloseTo(cep.value, 4)
    const usedOf = ({ gasWh, electricityWh }) => sum([...Object.values(gasWh ?? {}), ...Object.values(electricityWh)])
    let compared = 0, used = 0
    years[0].forEach((_, i) => {
      const each = of => years.map((year, k) => counts[k] * of(year[i]))
      expect(Math.abs(sum(each(({ otherGroups }) => otherGroups.massKgPerS)))).toBeLessThan(1e-12)
      used += sum(each(usedOf))
      // Eq. 1750: the pump of the loop goes by floor area, and all flats are equal.
      if (kind === 'boiler') each(({ hotWaterLoop }) => hotWaterLoop.pumpWh).forEach((pump, k) => near(pump, 20 * counts[k] / 5, 'pump of the loop'))
      for (const service of ['heating', 'ecs']) {
        const asked = each(hour => hour.services[service].freshWh), all = sum(asked)
        if (all === 0) continue
        compared++
        const amounts = [each(hour => hour.services[service].suppliedWh), each(hour => kind === 'boiler' ? hour.gasWh[service] : hour.electricityWh[service])]
        // Water that a tank could not give waits in the tank, so its supply is not that of the hour.
        for (const amount of kind === 'boiler' || service === 'heating' ? amounts : amounts.slice(1)) amount.forEach((part, k) => near(part, sum(amount) * asked[k] / all, `${service} in hour ${i}`))
      }
    })
    expect(compared).toBeGreaterThan(3000)
    near(used / 1000, finalEnergy.value, 'the hours add up to the year', 1e-6)
  }, 240000)
})

it('three groups on one boiler are the uncut group too', async () => {
  await sameAsUncut('boiler', [1, 2, 2], { indicators: ['finalEnergy'] })
}, 240000)

describe('a boiler that is too small', () => {
  it('leaves nothing out: what one hour could not give is asked again', async () => {
    const small = study => { outside(study); Object.assign(boilerIn(study).installation.generator, { nominalPower: 9000, intermediatePower: 2700 }) }, counts = [1, 2, 2]
    const studies = counts.map((count, i) => group('boiler', `group-${i}`, count, 5, { edit: [strong, () => {}, sunny][i], change: small }))
    const { groups, cep } = await simulateGroups(studies, { indicators: ['finalEnergy', 'cep'], hours: 'all' }), fast = (await loadFast()).cepGroups(studies)
    expect(fast.refused).toBeUndefined()
    expect(fast.cep).toBeCloseTo(cep.value, 4)
    let before = { heating: 0, ecs: 0 }, short = 0
    for (let i = 0; i < 8760; i++) {
      const all = of => sum(groups.map(({ hours }, k) => counts[k] * of(hours.energy[i]))), left = {}
      for (const service of ['heating', 'ecs']) {
        near(all(hour => hour.services[service].requestedWh), all(hour => hour.services[service].freshWh) + before[service], `${service} in hour ${i}`)
        left[service] = all(hour => hour.services[service].remainingWh)
        if (left[service] > 0) short++
      }
      // Cooler water than at its test lets it give a little more (Eq. 1083).
      expect(all(hour => hour.services.heating.suppliedWh + hour.services.ecs.suppliedWh)).toBeLessThan(9000 * 1.1)
      before = left
    }
    expect(short).toBeGreaterThan(10)
  }, 240000)
})

describe('a plant that is declared in another way', () => {
  const refusal = async (studies, options = { indicators: ['cep'] }) => { try { await simulateGroups(studies, options) } catch (error) { return error.issues[0] } return undefined }
  it('is refused with the field', async () => {
    const other = change => refusal([group('boiler', 'a', 2, 4), group('boiler', 'b', 2, 4, { change })])
    expect((await other(study => { boilerIn(study).installation.homes = 3 })).path).toContain('groups[1].installation.components')
    expect((await other(study => { boilerIn(study).installation.hydraulic.intergroup.pumpPowerW = 1 })).path).toContain('installation.hydraulic.intergroup')
    expect((await refusal([group('boiler', 'a', 2, 5), group('boiler', 'b', 2, 5)])).message).toContain('All groups together have 4 flats')
  })

  it('may be the part of each group for DH alone, as before', async () => {
    const { groups } = await simulateGroups([group('boiler', 'a', 2, 2), group('boiler', 'b', 2, 2)])
    expect(groups.map(({ dh }) => dh.status)).toEqual(['computed', 'computed'])
  })
})
