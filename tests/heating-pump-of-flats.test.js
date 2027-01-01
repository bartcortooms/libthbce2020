// AMB-348: a heat pump that only heats the rooms, for all flats of a building and for two zones (Annexe III §§8.9, 8.10, 8.17 and 8.23). All values are invented.
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleFloorCet, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { calculateAirWaterHeatPumpHour, prepareAirWaterHeatPump } from '../dist/method/core/generation/air-water-heat-pump.js'
import { loadFast } from '../fast/index.js'
import { flatsOf, heatingPumpIn, zonesOnOneHeatingPump } from './flats-fixture.js'

const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const climate = teachingClimate(siteOf(exampleFloorCet()))
const house = declaration(compile(exampleFloorCet(), climate)), counts = [2, 3], homes = 5
const pipes = { kind: 'SHARED_PIPES', homes, heatedLengthM: 40, heatedLinearUWattsPerMK: 0.25, unheatedLengthM: 60, unheatedLinearUWattsPerMK: 0.2,
  bufferThermalCoefficient: 1, pumpControl: 'VARIABLE_CONSTANT_PRESSURE', pumpPowerW: 300 }
/** Five machines and common pipes outdoors. The flow in the flats follows their need, as Eq. 855 has it. */
const equip = ({ installation }) => {
  installation.generator.identicalMachines = 5
  Object.assign(installation.hydraulic, { flowControl: 'VARIABLE', residualFlowM3PerHour: 0, intergroup: pipes })
}
const all = { indicators: ['dh', 'finalEnergy', 'cep'], hours: 'all' }
const computed = report => {
  for (const key of ['dh', 'finalEnergy', 'cep']) expect(report[key], JSON.stringify(report[key]).slice(0, 400)).toMatchObject({ status: 'computed' })
  return report
}
const runZones = async studies => {
  const result = await simulateZones(studies.map(study => compileDeclaration(study, climate)), all)
  result.zones.forEach(computed)
  return result
}
const flats = change => {
  const building = flatsOf(house, homes)
  change(heatingPumpIn(building))
  return building
}

describe('a heat pump for the rooms of several flats', () => {
  it('gives each flat what a machine of its own would', async () => {
    const own = computed(await simulate(compileDeclaration(flats(() => {}), climate)))
    const study = compileDeclaration(flats(({ installation }) => { installation.homes = homes; installation.generator.identicalMachines = homes }), climate), common = computed(await simulate(study))
    for (const key of ['dh', 'cep', 'cepNr', 'finalEnergy']) near(common[key].value, own[key].value, key)
    // The calculation in Rust, which was written from the specification alone (docs/fast.md). With a tank it comes within 0.0004 kWh/m².
    const fast = (await loadFast()).cep(study)
    expect(fast.reason).toBeUndefined()
    for (const key of ['cep', 'cepNr']) expect(Math.abs(fast[key] - common[key].value), key).toBeLessThan(4e-4)
  }, 120000)

  it('gives the same as two zones that are alike', async () => {
    const study = compileDeclaration(flats(pump => { equip(pump); pump.installation.homes = homes }), climate), whole = computed(await simulate(study)), fast = await loadFast()
    near(fast.dh(study).dh, whole.dh.value, 'the DH of the fast calculation', 1e-7)
    near(fast.cep(study).cep, whole.cep.value, 'the Cep of the fast calculation', 1e-5)
    const both = await runZones(zonesOnOneHeatingPump(house, { change: equip, counts }))
    for (const zone of both.zones) for (const key of ['dh', 'cep', 'finalEnergy']) near(zone[key].value, whole[key].value, key, key === 'dh' ? 1e-7 : 1e-5)
  }, 120000)
})

describe('two zones that differ', () => {
  const area = [2 / 6.5, 4.5 / 6.5]
  let hours, product
  beforeAll(async () => {
    const studies = zonesOnOneHeatingPump(house, { change: equip, sizes: [1, 1.5], counts }), { zones } = await runZones(studies)
    product = heatingPumpIn(studies[0]).installation.generator
    hours = zones[0].hours.energy.map((first, i) => [first, zones[1].hours.energy[i]])
  }, 120000)
  const each = (pair, of) => pair.map((hour, i) => counts[i] * of(hour)), sum = (pair, of) => each(pair, of).reduce((total, amount) => total + amount, 0)

  it('make the machines work for what both ask, and pay by it', () => {
    const machine = prepareAirWaterHeatPump({ ...product, compressor: { ...product.compressor, emitterTypology: 1 } }), { generatorId, generationId, groupId } = machine
    let compared = 0, unequal = 0
    hours.forEach((pair, i) => {
      const heating = hour => hour.services.heating, [first, second] = pair.map(({ airWater }) => airWater.operatingWaterC)
      near(first, second, `water in hour ${i}`)
      const whole = calculateAirWaterHeatPumpHour(machine, { generatorId, generationId, groupId, service: 'HEATING', endHour: i + 1, outdoorAirC: pair[0].outdoorC, operatingWaterC: first,
        requestedEnergyIncludingCarry: sum(pair, hour => heating(hour).requestedWh), availableFraction: 1, authorized: pair.some(hour => hour.heatingAuthorized) })
      near(sum(pair, hour => hour.electricityWh.heating), whole.consumedEnergy, `electricity in hour ${i}`)
      const asked = each(pair, hour => heating(hour).freshWh), total = asked[0] + asked[1], share = total > 0 ? asked[0] / total : area[0]
      near(each(pair, hour => hour.electricityWh.heating)[0], whole.consumedEnergy * share, `part of the first zone in hour ${i}`)
      if (total > 0) compared++
      if (Math.abs(share - area[0]) > 0.02) unequal++
    })
    expect(compared).toBeGreaterThan(1000)
    expect(unequal).toBeGreaterThan(100)
  })

  it('share the pump of the pipes, whose speed follows the flow of both', () => {
    // Eq. 855 for a floor with 5 K: q = need / (998 · 1.163 · 5). Eq. 908: 300 W · (q / q_nom)^(2/3), with q_nom = 5 · 0.9 = 4.5 m³/h. The pump of a flat has 26 W and constant speed.
    let ran = 0
    for (const pair of hours) {
      const flow = sum(pair, hour => hour.airWater.requiredFlowM3PerHour)
      if (flow === 0) continue
      ran++
      const inFlats = sum(pair, hour => hour.airWater.requiredFlowM3PerHour > 0 ? 26 : 0)
      near(sum(pair, hour => hour.electricityWh.distributionAuxiliary), 300 * (flow / 4.5) ** (2 / 3) + inFlats, 'pumps')
    }
    expect(ran).toBeGreaterThan(1000)
  })
})

it('keeps for both zones what a small machine could not give', async () => {
  const small = pump => { equip(pump); pump.installation.generator.identicalMachines = 1 }
  const { zones } = await runZones(zonesOnOneHeatingPump(house, { change: small, sizes: [1, 1.5], counts }))
  let before = 0, short = 0
  zones[0].hours.energy.forEach((first, i) => {
    const sum = of => [first, zones[1].hours.energy[i]].reduce((total, hour, zone) => total + counts[zone] * of(hour.services.heating), 0)
    near(sum(({ requestedWh }) => requestedWh), sum(({ freshWh }) => freshWh) + before, `hour ${i}`)
    before = sum(({ remainingWh }) => remainingWh)
    if (before > 0) short++
  })
  expect(short).toBeGreaterThan(100)
}, 120000)

describe('what is refused', () => {
  const refusal = async change => {
    try { await runZones(zonesOnOneHeatingPump(house, { change, counts })) } catch (error) { return error.issues[0].path }
    throw new Error('Expected a refusal')
  }
  it('is a plant that the zones describe in different words', async () => {
    expect(await refusal((pump, i) => { equip(pump); pump.installation.generator.identicalMachines += i })).toMatch(/^zones\[1\].*installation\.generator$/)
    expect(await refusal(pump => { equip(pump); pump.installation.homes = 4 })).toMatch(/installation\.homes$/)
    expect(await refusal((pump, i) => { equip(pump); pump.installation.hydraulic.intergroup = { ...pipes, pumpPowerW: 300 + i } })).toMatch(/intergroup$/)
  }, 60000)
  it('is a number of homes that is not that of the building', async () => {
    const wrong = await simulate(compileDeclaration(flats(({ installation }) => { installation.homes = 3 }), climate)).catch(error => error)
    expect(JSON.stringify(wrong.issues ?? wrong)).toMatch(/installation\.homes/)
  })
  it('is not a house with `homes: 1`, which is the ordinary machine for the fast calculation too', async () => {
    const fast = await loadFast()
    const one = globalThis.structuredClone(house)
    heatingPumpIn(one).installation.homes = 1
    near(fast.dh(compileDeclaration(one, climate)).dh, (await simulate(compileDeclaration(house, climate), { indicators: ['dh'] })).dh.value, 'dh', 1e-6)
  })
})
