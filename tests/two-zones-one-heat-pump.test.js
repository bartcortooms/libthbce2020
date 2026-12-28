// AMB-226 and AMB-220: two zones of flats on one heat pump with its tanks (Annexe III §§8.9, 8.10, 8.17, 8.23, 9.8.3.2 and 9.14). All values are invented.
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleHouse, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { calculateSharedAirWaterHeatPumpHour, prepareSharedAirWaterHeatPump, sampleSharedEcsFullLoadPoint } from '../dist/method/core/generation/shared-air-water-heat-pump.js'
import { flatsOf, pumpIn, zonesOnOneHeatPump } from './flats-fixture.js'
import { tankByHand } from './tank-by-hand.js'

const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const climate = teachingClimate(siteOf(exampleHouse('air-water')))
const house = declaration(compile(exampleHouse('air-water'), climate)), counts = [2, 3], homes = 5
const loop = { kind: 'LOOP', homes, heatedLength: 60, outsideLength: 10, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 40 }
const pipes = { kind: 'SHARED_PIPES', homes, heatedLengthM: 100, heatedLinearUWattsPerMK: 0.2, unheatedLengthM: 30, unheatedLinearUWattsPerMK: 0.25,
  bufferThermalCoefficient: 0.8, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 80 }
const tank = { volume: 500, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 2.4, chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 },
  controller: { baseSensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } } }
/** Two machines and two tanks, with common pipes and a loop. */
const equip = pump => {
  pump.system.heatPump.heating.identicalMachines = 2
  pump.system.tanks = 2
  Object.assign(pump.system.storage, tank)
  pump.system.secondary.primaryNetwork = loop
  pump.hydraulic.intergroup = pipes
}
const zonesOf = (change, sizes) => zonesOnOneHeatPump(house, { change, sizes, counts })
const run = async (studies, options) => {
  const result = await simulateZones(studies.map(study => compileDeclaration(study, climate)), options)
  for (const { finalEnergy } of result.zones) expect(finalEnergy).toMatchObject({ status: 'computed' })
  return result
}
const energy = { indicators: ['finalEnergy'], hours: 'all' }

describe('two zones on one heat pump', () => {
  it('are one building when their flats are alike', async () => {
    const whole = flatsOf(house, homes), pump = pumpIn(whole)
    pump.system.homes = homes
    delete pump.start.thc.connected.storage
    equip(pump)
    const one = await simulate(compileDeclaration(whole, climate)), both = await run(zonesOf(equip))
    // As with a boiler: rounding at the windows (AMB-217).
    for (const zone of both.zones) for (const key of ['dh', 'cep', 'cepNr', 'finalEnergy']) near(zone[key].value, one[key].value, key, key === 'dh' ? 1e-7 : 1e-5)
    near(both.cep.value, one.cep.value, 'building', 1e-5)
  }, 120000)

  // The flats of the second zone are half as large again, with the same radiators.
  describe('that differ', () => {
    let hours, product
    const area = [200 / 650, 450 / 650]
    beforeAll(async () => {
      const studies = zonesOf(equip, [1, 1.5]), { zones } = await run(studies, energy)
      product = pumpIn(studies[0]).system.heatPump
      hours = zones[0].hours.energy.map((first, i) => [first, zones[1].hours.energy[i]])
    }, 120000)
    const each = (pair, of) => pair.map((hour, i) => counts[i] * of(hour))
    const sum = (pair, of) => each(pair, of).reduce((total, amount) => total + amount, 0)

    it('share its electricity and heat by what each asks in the hour', () => {
      let compared = 0
      for (const pair of hours) for (const service of ['heating', 'ecs']) {
        const asked = each(pair, hour => hour.services[service].freshWh), total = asked[0] + asked[1]
        if (total === 0) continue
        compared++
        for (const amount of [hour => hour.electricityWh[service], hour => service === 'ecs' ? hour.storage.baseChargeWh : hour.services.heating.suppliedWh]) {
          near(each(pair, amount)[0], sum(pair, amount) * asked[0] / total, service)
        }
      }
      expect(compared).toBeGreaterThan(9000)
    })

    it('draw from the same tanks, and their machines work for both', () => {
      const machine = prepareSharedAirWaterHeatPump(product), { generatorId, generationId, groupId } = machine, owner = { generatorId, generationId, groupId }
      /** The mean flat of the building, for the tank by hand. */
      const mean = hours.map(pair => ({ pair, heatingAuthorized: pair.some(hour => hour.heatingAuthorized), services: { ecs: { freshWh: sum(pair, hour => hour.services.ecs.freshWh) / homes } },
        storage: { baseChargeWh: sum(pair, hour => hour.storage.baseChargeWh) / homes },
        hotWaterLoop: { insideLossWh: sum(pair, hour => hour.hotWaterLoop.insideLossWh) / homes, outsideLossWh: sum(pair, hour => hour.hotWaterLoop.outsideLossWh) / homes } }))
      let both = 0
      for (const { i, hour: { pair, heatingAuthorized }, request, coilC, water } of tankByHand({ hours: mean, coldC: i => climate.hour('Th-BC', i).coldWaterC, tank, homes, tanks: 2, within: 0.01 })) {
        near(sum(pair, hour => hour.storage.controllerRequestWh), 2 * request, `thermostat in hour ${i}`)
        for (const hour of pair) hour.storage.zoneTemperaturesC.forEach((t, z) => near(t, water[z], `zone ${z + 1} of the tank in hour ${i}`, 1e-5))
        const { outdoorC } = pair[0], [first, second] = pair.map(({ airWater }) => airWater.operatingWaterC)
        near(first, second, 'water of the machines', 1e-6)
        const power = sampleSharedEcsFullLoadPoint(machine, outdoorC, coilC).availableFullLoadPowerPerMachine
        const whole = calculateSharedAirWaterHeatPumpHour(machine, { ...owner, endHour: i + 1, outdoorAirC: outdoorC, ecsOnly: !heatingAuthorized,
          ecs: { ...owner, service: 'ECS', storageAssemblyId: 'tanks', requestedEnergyIncludingCarry: 2 * request, downstreamWaterC: coilC + Math.min(request, power) / (6 * tank.volume), authorized: true },
          heating: { ...owner, service: 'HEATING', requestedEnergyIncludingCarry: sum(pair, hour => hour.services.heating.requestedWh), operatingWaterC: first, authorized: heatingAuthorized } })
        near(sum(pair, hour => hour.electricityWh.ecs), whole.ecs.consumedEnergy, 'electricity for the water')
        near(sum(pair, hour => hour.electricityWh.heating), whole.heating.consumedEnergy, 'electricity for the rooms')
        if (whole.ecs.suppliedEnergy > 0 && whole.heating.suppliedEnergy > 0) both++
      }
      expect(both).toBeGreaterThan(500)
    })

    it('share the loop by demand, and its pump by area', () => {
      for (const pair of hours) {
        // 0.2 · 60 · (50.5 − 20) = 366 W.
        near(sum(pair, hour => hour.hotWaterLoop.insideLossWh), 366, 'loop')
        each(pair, hour => hour.hotWaterLoop.pumpWh).forEach((pump, i) => near(pump, 40 * area[i], 'pump of the loop'))
      }
    })
  })

  it('wait together when the heat pump is too small', async () => {
    const small = pump => {
      equip(pump)
      pump.system.heatPump.heating.identicalMachines = 1
      pump.system.heatPump.heating.performance.nominalHeatingPowerAt7W = 4000
    }
    const { zones } = await run(zonesOf(small, [1, 1.5]), energy)
    let before = 0, short = 0
    zones[0].hours.energy.forEach((first, i) => {
      const sum = of => [first, zones[1].hours.energy[i]].reduce((total, hour, zone) => total + counts[zone] * of(hour.services.heating), 0)
      near(sum(({ requestedWh }) => requestedWh), sum(({ freshWh }) => freshWh) + before, `hour ${i}`)
      before = sum(({ remainingWh }) => remainingWh)
      if (before > 0) short++
    })
    expect(short).toBeGreaterThan(10)
  }, 120000)

  it('have one heating season when it is always connected', async () => {
    const connected = connection => zonesOf((pump, i, study) => { study.installation.house.thc.seasonalNetworkConnections.connection = connection }, [1, 1.5])
    const seasons = ({ zones }) => zones.map(({ hours }) => hours.energy.map(hour => hour.heatingAuthorized))
    const [permanent, isolated] = [await run(connected('PERMANENT'), energy), await run(connected('ISOLATABLE'), energy)]
    expect(seasons(permanent)[0]).toEqual(seasons(permanent)[1])
    expect(seasons(isolated)[0]).not.toEqual(seasons(isolated)[1])
  }, 120000)

  it('know in each hour what the other asks', async () => {
    // One small flat beside six large ones, with bare pipes among the rooms.
    const all = 7, change = pump => {
      equip(pump)
      pump.hydraulic.intergroup = { ...pipes, homes: all, heatedLengthM: 140, heatedLinearUWattsPerMK: 1.2 }
      pump.system.secondary.primaryNetwork = { ...loop, homes: all, heatedLength: 84, linearLossWPerMK: 1.2 }
    }
    const studies = zonesOnOneHeatPump(house, { change, sizes: [0.6, 1.5], counts: [1, 6] }), counts = [1, 6]
    const { zones } = await run(studies, { indicators: ['finalEnergy'], hours: 'all' })
    let before = { heating: 0, ecs: 0 }
    zones[0].hours.energy.forEach((first, i) => {
      const each = of => [first, zones[1].hours.energy[i]].map((hour, zone) => counts[zone] * of(hour)), left = {}
      for (const service of ['heating']) {
        const asked = each(hour => hour.services[service].freshWh), all = asked[0] + asked[1], given = each(hour => hour.electricityWh[service])
        const requested = each(hour => hour.services[service].requestedWh)
        near(requested[0] + requested[1], all + before[service], `${service} asked in hour ${i}`)
        if (all > 0) near(given[0], (given[0] + given[1]) * asked[0] / all, `${service} given in hour ${i}`)
        const waiting = each(hour => hour.services[service].remainingWh)
        left[service] = waiting[0] + waiting[1]
      }
      before = left
    })
  }, 180000)

  it('may each have pipes and a loop of their own', async () => {
    const own = (pump, i) => {
      equip(pump)
      pump.hydraulic.intergroup = { ...pipes, homes: counts[i] }
      pump.system.secondary.primaryNetwork = { ...loop, homes: counts[i] }
    }
    const { zones } = await run(zonesOf(own), energy)
    zones.forEach(({ hours }, i) => near(hours.energy[4000].hotWaterLoop.insideLossWh, 366 / counts[i], 'loop'))
  }, 120000)

  it('are refused when they describe different machines, tanks or pipes, and alone', async () => {
    const refusal = async change => {
      try { await run(zonesOf(change), { indicators: ['finalEnergy'] }) } catch (error) { return error.issues[0].path }
      throw new Error('Expected a refusal')
    }
    expect(await refusal((pump, i) => { pump.system.heatPump.heating.identicalMachines += i })).toMatch(/^zones\[1\].*system\.heatPump$/)
    expect(await refusal((pump, i) => { pump.system.storage.volume += i })).toMatch(/system\.storage$/)
    expect(await refusal((pump, i) => { pump.system.tanks = 1 + i })).toMatch(/system\.tanks$/)
    expect(await refusal(pump => { pump.system.homes = 4 })).toMatch(/system\.homes$/)
    expect(await refusal((pump, i) => { if (i === 1) pump.hydraulic.intergroup = pipes })).toMatch(/intergroup$/)
    expect(await refusal((pump, i) => { pump.system.secondary.primaryNetwork = { ...loop, pumpPowerW: 40 + i } })).toMatch(/primaryNetwork$/)
    const { dh, cep } = await simulate(compileDeclaration(zonesOf()[0], climate))
    expect([dh.status, cep.status]).not.toContain('computed')
    expect(JSON.stringify(dh)).toContain('system.homes')
  })
})
