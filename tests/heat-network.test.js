// AMB-251: a block of flats on a district heating network, by hand (Annexe III §8.28 and Table 333).
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleCombi, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { flatsOf, onHeatNetwork, zonesOnOneBoiler } from './flats-fixture.js'
import { tankByHand } from './tank-by-hand.js'

const near = (found, wanted, name, precision = 1e-8) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const climate = teachingClimate(siteOf(exampleCombi()))
const homes = 4
const loop = { kind: 'LOOP', homes, heatedLength: 60, outsideLength: 10, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 40 }
/** 500 litres that lose 2.4 W/K, with a thermostat in the third zone and a coil at the bottom. */
const tank = { tankId: 'tank', count: 1, volume: 500, maximumTemperature: 363.15, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 2.4,
  chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 }, controller: { baseSensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } } }
function withTank ({ installation }) {
  delete installation.ecsOperatingWaterC
  delete installation.ecsOperatingWaterSource
  installation.tank = tank
}
const house = () => declaration(compile(exampleCombi(), climate))
const flats = (change = () => {}) => compileDeclaration(onHeatNetwork(flatsOf(house(), homes), component => {
  component.installation.homes = homes
  change(component)
}), climate)

describe('four flats with a tank behind a substation', () => {
  let study, report
  beforeAll(async () => {
    study = flats(component => {
      withTank(component)
      component.hotWater.declaration.primaryNetwork = loop
    })
    report = await simulate(study, { hours: 'all' })
    expect([report.dh.status, report.cep.status, report.cepNr.status]).toEqual(['computed', 'computed', 'computed'])
  }, 60000)

  it('is the same in the fast calculation, with the tank among the rooms', async () => {
    const fast = await loadFast()
    expect(fast.dh(study).dh).toBeCloseTo(report.dh.value, 4)
    expect(fast.cep(study).cep).toBeCloseTo(report.cep.value, 3) // At the first hour the engine already has heat from the tank.
  }, 60000)

  // 27 kW, class 3 (4 W/K of Table 247 at 1 MW): H = 4 · 0.027^(1/3) = 4 · 0.3 = 1.2 W/K. Eq. 1475: θss = 0.6 · 105 + 0.4 · θaval.
  const lossOf = (waterC, airC) => 1.2 * (63 + 0.4 * waterC - airC)

  it('takes the heat and the losses of every hour from the network', () => {
    const { nominalEmitterDropK, temperatureControl: { designReturnC } } = declaration(flats()).installation.components.find(({ kind }) => kind === 'HEAT_NETWORK_SUBSTATION').installation.hydraulic
    const roomsC = designReturnC + nominalEmitterDropK / 2
    let summer = 0, winter = 0
    for (const { i, hour, request, coilC } of tankByHand({ hours: report.hours.energy, coldC: i => climate.hour('Th-BC', i).coldWaterC, tank, homes })) {
      const { heating, ecs } = hour.networkHeatWh, given = Math.min(request, 27000), run = given / 27000, waterC = coilC + given / (6 * tank.volume)
      expect(hour.storage.kind).toBe('HEAT_NETWORK_SUBSTATION')
      if (hour.heatingAuthorized) {
        // Eq. 1482: hot water has the losses of the time that it takes, and heating those of the rest, also when the rooms ask nothing.
        near(homes * ecs, given + (run && run * lossOf(waterC, 20)), `hot water in hour ${i}`)
        if (hour.services.heating.requestedWh > 0) {
          near(homes * heating, homes * hour.services.heating.suppliedWh + (1 - run) * lossOf(roomsC, 20), `rooms in hour ${i}`)
          winter++
        }
      } else {
        near(homes * heating, 0, `rooms in hour ${i}`)
        if (request > 0) { near(homes * ecs, given + lossOf(waterC, 23), `hot water in hour ${i}`); summer++ }
      }
    }
    expect([summer > 1000, winter > 1000]).toEqual([true, true])
  })

  it('counts that heat once in Cep, and only its other part in Cep,nr', () => {
    const { annual } = report.finalEnergy.detail, area = report.cep.detail.referenceSurface.value * 1000
    const { heating, ecs } = annual.networkHeat.consumed
    expect(annual).not.toHaveProperty('sharedGas')
    near(annual.networkHeat.totalConsumed, heating + ecs, 'both uses')
    const electric = 2.3 * annual.electricity.totalImported
    near(report.cep.value - report.cepNr.value, 0.6 * (heating + ecs) / area, 'the renewable part')
    // The lump sum for cooling is electricity.
    near(report.cep.value, (electric + heating + ecs) / area + 2.3 * report.cep.detail.coolingForfait.finalKwhPerM2, 'Cep')
  })

  it('writes its losses in no room', async () => {
    const inside = await simulate(flats(({ installation }) => { installation.generator.location = 'HEATED_VOLUME' })), outside = await simulate(flats(({ installation }) => {
      installation.generator.location = 'UNHEATED'
      installation.unheatedBufferFactor = 1
    }))
    near(inside.dh.value, outside.dh.value, 'degree-hours')
    expect(outside.cep.value).toBeGreaterThan(inside.cep.value)
  }, 60000)
})

describe('the declaration', () => {
  it('has a generator of its own kind', async () => {
    const wrong = onHeatNetwork(flatsOf(house(), homes))
    wrong.installation.components.find(({ kind }) => kind === 'HEAT_NETWORK_SUBSTATION').kind = 'NATURAL_GAS_CONDENSING_COMBI_BOILER'
    const { cep } = await simulate(compileDeclaration(wrong, climate))
    expect(cep.status).not.toBe('computed')
    expect(JSON.stringify(cep)).toContain('installation.generator.kind')
  }, 60000)
})

describe('two zones on one substation', () => {
  it('have the same as one zone with all the flats', async () => {
    const zones = zonesOnOneBoiler(house(), { counts: [1, 3] }).map(study => compileDeclaration(onHeatNetwork(study), climate))
    const both = await simulateZones(zones), one = await simulate(flats())
    for (const key of ['cep', 'finalEnergy']) {
      const mean = (both.zones[0][key].value + 3 * both.zones[1][key].value) / 4
      expect(Math.abs(mean - one[key].value) / one[key].value, key).toBeLessThan(0.05)
    }
  }, 120000)
})
