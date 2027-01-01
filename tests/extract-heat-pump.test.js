import { describe, expect, it } from 'vitest'
import { compile, declaration, exampleExtractHeatPump, exampleFloorCooling, exampleHouse, HouseInputError, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { expectSameInFast } from './fast-beside-library.js'
import { requireExtractAirPump } from '../dist/method/composition/extract-air-pump-declaration.js'
import { homesOnHeatPumpIssue } from '../dist/method/simulation/homes-on-heat-pump.js'

const study = house => compile(house, teachingClimate(siteOf(house)))
async function run (house, indicators = ['finalEnergy']) {
  const report = await simulate(study(house), { hours: 'all', indicators })
  for (const key of indicators) expect(report[key].status, `${key} ${report[key].reasons?.[0]?.message}`).toBe('computed')
  return { report, rows: report.hours.energy }
}
const changed = change => { const house = exampleExtractHeatPump(); change(house.installation.hp, house); return house }
const onAirAlone = house => {
  const { hp } = house.installation
  hp.extractedAir.addsOutdoorAir = false
  delete hp.heating.performanceOfMixture
  delete hp.ecs.performanceOfMixture
  return house
}
const near = (value, wanted, what) => expect(Math.abs(value - wanted), `${what}: ${value} for ${wanted}`).toBeLessThan(1e-6 * Math.max(1, Math.abs(wanted)))
const between = (x, [x0, y0], [x1, y1]) => y0 + (y1 - y0) * (x - x0) / (x1 - x0)

describe('a heat pump on extracted air for heating and hot water', () => {
  it('mixes outdoor air in cool weather only, and reads the table of that air', async () => {
    const { rows } = await run(exampleExtractHeatPump())
    expect(rows).toHaveLength(8760)
    const mixed = rows.filter(({ extractedAirSource: { outdoorShare } }) => outdoorShare > 0), alone = rows.filter(({ extractedAirSource: { outdoorShare } }) => outdoorShare === 0)
    expect(mixed.length).toBeGreaterThan(2000)
    expect(alone.length).toBeGreaterThan(2000)
    for (const { outdoorC } of mixed) expect(outdoorC >= -5 && outdoorC <= 10).toBe(true)
    for (const { outdoorC, extractedAirSource: { sourceC, extractedC } } of alone) {
      expect(outdoorC < -5 || outdoorC > 10).toBe(true)
      expect(sourceC).toBe(extractedC)
    }
    let checked = 0
    for (const { outdoorC, extractedAirSource: { sourceC, extractedC, outdoorShare }, airWater: { operatingWaterC, fullLoadCop, fullLoadAbsorbedW } } of rows) {
      near(sourceC, (1 - outdoorShare) * extractedC + outdoorShare * outdoorC, 'the mean of both airs')
      // By hand from Tables 363, 366 and 367: 3.4 at 32.5 °C of water and 2.8 at 42.5 °C, each times the factor of the air between 5, 10 and 15 °C.
      if (outdoorShare === 0 || operatingWaterC < 32.5 || operatingWaterC > 42.5 || sourceC < 5 || sourceC > 15) continue
      const cold = sourceC <= 10, cop = cold ? between(sourceC, [5, 0.93], [10, 0.97]) : between(sourceC, [10, 0.97], [15, 1]), power = cold ? between(sourceC, [5, 0.53], [10, 0.77]) : between(sourceC, [10, 0.77], [15, 1])
      near(fullLoadCop, cop * between(operatingWaterC, [32.5, 3.4], [42.5, 2.8]), 'COP')
      near(fullLoadAbsorbedW, power * between(operatingWaterC, [32.5, 1500], [42.5, 1600]), 'power')
      checked++
    }
    expect(checked).toBeGreaterThan(1000)
  })

  it('gives as much outdoor air as 350 m³/h leave beside the ventilation', async () => {
    const { rows } = await run(exampleExtractHeatPump())
    const shares = rows.map(({ extractedAirSource }) => extractedAirSource.outdoorShare).filter(share => share > 0)
    // Both flows have the density of the rooms, so the part is one of volumes: 1 - q / 350 for a constant flow.
    for (const share of shares) near(share, shares[0], 'the same part in each hour')
    expect(350 * (1 - shares[0])).toBeGreaterThan(60)
    expect(350 * (1 - shares[0])).toBeLessThan(250)
  })

  it('keeps heat and electricity in balance, and rests with 2 % of the power of the mixture', async () => {
    const { rows } = await run(exampleExtractHeatPump()), restW = 0.02 * 1500
    let resting = 0
    for (const { airWater: hp } of rows) {
      near(hp.consumedWh, hp.compressorWh + hp.cyclingWh + hp.auxiliaryWh, 'electricity')
      near(hp.suppliedWh + hp.remainingWh, hp.requestedWh, 'heat')
      near(hp.sourceExchangeWh, Math.min(0, hp.compressorWh + hp.cyclingWh - hp.suppliedWh), 'heat out of the air')
      if (hp.authorized && hp.requestedWh === 0 && hp.assignedFraction === 1) { near(hp.consumedWh, restW, 'at rest'); resting++ }
    }
    expect(resting).toBeGreaterThan(0)
  })

  it('uses less when it is better, and the air outside has no part in a machine that adds none', async () => {
    const total = ({ report }) => report.finalEnergy.value, first = total(await run(exampleExtractHeatPump()))
    const better = total(await run(changed(hp => { hp.heating.performanceOfMixture.cop = [4, 3.3] })))
    expect(better).toBeLessThan(first)
    const { rows } = await run(onAirAlone(exampleExtractHeatPump()))
    for (const { extractedAirSource: { sourceC, extractedC, outdoorShare } } of rows) expect([sourceC, outdoorShare]).toEqual([extractedC, 0])
    // Without the table for the mixture, the power at rest is 2 % of 1000 W.
    const { airWater } = rows.find(({ airWater: hp }) => hp.authorized && hp.requestedWh === 0 && hp.assignedFraction === 1)
    near(airWater.consumedWh, 20, 'at rest')
  })

  it('counts a value with less proof for less', async () => {
    const total = async change => (await run(changed(change))).report.finalEnergy.value
    const values = []
    for (const status of ['CERTIFIED', 'JUSTIFIED', 'DECLARED']) values.push(await total(hp => { hp.heating.idleRatio = { status, ratio: 0.02 } }))
    expect(values[1]).toBeGreaterThan(values[0])
    expect(values[2]).toBeGreaterThan(values[1])
    // For the load without stops the proof makes no difference (AMB-376).
    const point = status => hp => { hp.heating.compressor.continuous.status = status }
    expect(await total(point('JUSTIFIED'))).toBe(await total(point('CERTIFIED')))
  })

  it('has a summer comfort of its own, which the machine hardly changes', async () => {
    const house = exampleExtractHeatPump(), { report } = await run(house, ['dh', 'cep']), { dh } = report, { report: { dh: other } } = await run(exampleHouse('air-water'), ['dh'])
    expect(Math.abs(dh.value / other.value - 1)).toBeLessThan(0.02)
    // The fast calculation has the same machine, with both tables and the electric heater behind it.
    await expectSameInFast(report, declaration(study(house)))
  })

  it('also warms a floor', async () => {
    const house = exampleFloorCooling()
    delete house.installation.cooling
    house.scenario.actualEquipment.cooling = 'NONE'
    house.installation = { ...house.installation, kind: 'SHARED_EXTRACTED_AIR_WATER_HP_UNDERFLOOR_INDIRECT_TANK', hp: exampleExtractHeatPump().installation.hp }
    const { rows } = await run({ ...house, id: 'extract-floor' })
    expect(rows.some(({ extractedAirSource, airWater }) => extractedAirSource.outdoorShare > 0 && airWater.suppliedWh > 0)).toBe(true)
  })

  it.each([
    ['installation.hp.ecs.performanceOfMixture', hp => { delete hp.ecs.performanceOfMixture }],
    ['installation.hp.heating.performanceOfMixture', hp => { hp.extractedAir.addsOutdoorAir = false }],
    ['installation.hp.heating.performance.waterTemperaturesC', hp => { hp.heating.performance.waterTemperaturesC = [42.5] }],
    ['installation.hp.heating.compressor.continuous', hp => { hp.heating.compressor.continuous.minimumLoadingRatio = 0.97 }],
    ['installation.hp.heating.idleRatio', hp => { hp.heating.idleRatio = { status: 'CERTIFIED', ratio: 2 } }],
    ['installation.hp.extractedAir.ductAmbientReductionFactor', hp => { hp.extractedAir.ductAmbientReductionFactor = 1.2 }],
    ['installation.hp.extractedAir.source', hp => { hp.extractedAir.source = ' ' }],
    ['installation.hp.extractedAir.lowestOutletC', hp => { hp.extractedAir.lowestOutletC = 5 }]
  ])('refuses a wrong field at its own address: %s', (path, change) => {
    let error
    try { study(changed(change)) } catch (found) { error = found }
    expect(error).toBeInstanceOf(HouseInputError)
    expect(error.issues.map(issue => issue.path)).toContain(path)
  })

  it('refuses the air under the name of another machine, and a machine without its air', () => {
    const { hp } = exampleExtractHeatPump().installation, house = exampleHouse('air-water'), without = exampleExtractHeatPump()
    house.installation.hp.extractedAir = hp.extractedAir
    expect(() => study(house)).toThrow('extractedAir')
    delete without.installation.hp.extractedAir
    expect(() => study(without)).toThrow('Describe the way of the extracted air')
  })

  it('needs a second heater above 200 m² (p. 1448), stands in one home and does not cool', () => {
    const { hp } = exampleExtractHeatPump().installation, owner = { groupId: 'g', generationId: 'n', generatorId: 'm' }
    const machine = { kind: 'SHARED_EXTRACTED_AIR_WATER', ...owner, ...hp }, check = around => () => requireExtractAirPump(machine, 'heatPump', { reversible: false, homeAreaM2: 100, hasBackup: false, ...around })
    expect(check({})).not.toThrow()
    expect(check({ homeAreaM2: 201 })).toThrow('second heater')
    expect(check({ homeAreaM2: 201, hasBackup: true })).not.toThrow()
    expect(check({ reversible: true })).toThrow('no cooling')
    expect(homesOnHeatPumpIssue({ homes: 3, heatPump: machine }).message).toContain('one home')
  })

  it('needs ventilation that extracts without giving its heat back', async () => {
    const house = exampleExtractHeatPump()
    house.ventilation = exampleHouse('double-flow').ventilation
    house.scenario.actualEquipment.ventilation = exampleHouse('double-flow').scenario.actualEquipment.ventilation
    house.initial.thC.previousSupplyDensityKgPerM3 = 1.21
    for (const seed of house.initial.thDStartupSeeds) seed.previousSupplyDensityKgPerM3 = 1.2
    const said = await Promise.resolve().then(() => simulate(study(house), { indicators: ['finalEnergy'] })).then(({ finalEnergy }) => JSON.stringify(finalEnergy), String)
    expect(said).toMatch(/exchanger is not calculated/)
  })
})
