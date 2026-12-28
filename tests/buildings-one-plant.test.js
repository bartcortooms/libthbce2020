// AMB-256: several buildings of flats on one plant (Annexe III §§8.4, 8.9, 8.17.3 and 9.8.3.2). All values are invented.
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleCombi, exampleHouse, simulate, simulateBuildings, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { boilerIn, flatsOf, onHeatNetwork, pumpIn, resize, zonesOnOneHeatPump } from './flats-fixture.js'

const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const climate = teachingClimate(siteOf(exampleHouse('air-water')))
const house = declaration(compile(exampleHouse('air-water'), climate))
const compiled = study => compileDeclaration(study, climate)
const run = async (buildings, options) => {
  const result = await simulateBuildings(buildings.map(zones => zones.map(compiled)), options)
  for (const { zones } of result.buildings) for (const { finalEnergy, cep } of zones) expect(finalEnergy ?? cep).toMatchObject({ status: 'computed' })
  return result
}
const energy = { indicators: ['finalEnergy'], hours: 'all' }
const pipesFor = homes => ({ kind: 'SHARED_PIPES', homes, heatedLengthM: 100, heatedLinearUWattsPerMK: 0.2, unheatedLengthM: 30, unheatedLinearUWattsPerMK: 0.25,
  bufferThermalCoefficient: 0.8, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 80 })
const loopFor = homes => ({ kind: 'LOOP', homes, heatedLength: 60, outsideLength: 10, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 40 })
/** Outdoors, with one machine and one tank or several, and pipes for so many homes. */
function equip (pump, { count = 1, behind }) {
  pump.system.heatPump.heating.identicalMachines = count
  if (count > 1) pump.system.tanks = count
  Object.assign(pump.system.storage, { volume: 500, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 2.4, position: { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 1 },
    chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 } })
  pump.system.secondary.primaryNetwork = loopFor(behind)
  pump.hydraulic.intergroup = pipesFor(behind)
}
/** A building with other names than the rest. */
const named = (study, name) => JSON.parse(JSON.stringify(study).replaceAll(`"${study.building.id}"`, `"building-${name}"`).replaceAll(`"${study.building.zones[0].id}"`, `"zone-of-${name}"`))
/** One zone of `count` flats, `size` times as large as the house. */
function blockOf (count, size, homes, name, change) {
  const flat = globalThis.structuredClone(house)
  resize(flat, size)
  const { area } = flat.building.zones[0].groups[0]
  pumpIn(flat).system.emitter.groupArea = area
  flat.installation.house.dh.inertia.area = area
  const study = flatsOf(flat, count), pump = pumpIn(study)
  pump.system.homes = homes
  delete pump.start.thc.connected.storage
  change(pump, study)
  return named(study, name)
}

describe('several buildings on one plant', () => {
  it('are one building when all flats are alike', async () => {
    const change = pump => equip(pump, { count: 2, behind: 5 })
    const [one, two] = [await simulate(compiled(blockOf(5, 1, 5, 'all', change))), await run([[blockOf(2, 1, 5, 'a', change)], [blockOf(3, 1, 5, 'b', change)]])]
    // Rounding at the windows, as with two zones (AMB-217).
    for (const { zones: [zone], cep, areaM2 } of two.buildings) {
      for (const key of ['dh', 'cep', 'cepNr', 'finalEnergy']) near(zone[key].value, one[key].value, key, key === 'dh' ? 1e-7 : 1e-5)
      expect(cep.value).toBe(zone.cep.value)
      expect(areaM2).toBe(zone.flats * house.building.zones[0].groups[0].area)
    }
  }, 180000)

  describe('of different sizes', () => {
    const counts = [2, 3], sizes = [1, 1.5]
    let hours
    beforeAll(async () => {
      const { buildings } = await run(counts.map((count, b) => [blockOf(count, sizes[b], 5, b, pump => equip(pump, { count: 2, behind: 5 }))]), energy)
      const [first, second] = buildings.map(({ zones }) => zones[0].hours.energy)
      hours = first.map((hour, i) => [hour, second[i]])
    }, 180000)
    const each = (pair, of) => pair.map((hour, b) => counts[b] * of(hour))
    it('pay for its electricity by what each asks in the hour (Eqs. 993 to 1004)', () => {
      let compared = 0
      for (const pair of hours) for (const service of ['heating', 'ecs']) {
        const asked = each(pair, hour => hour.services[service].freshWh), used = each(pair, hour => hour.electricityWh[service]), all = asked[0] + asked[1]
        if (all === 0) continue
        near(used[0], (used[0] + used[1]) * asked[0] / all, service)
        compared++
      }
      expect(compared).toBeGreaterThan(9000)
    })
    it('share one loop: its losses by demand, and its pump by area', () => {
      for (const pair of hours) {
        // 0.2 · 60 · (50.5 − 20) = 366 W. The floor areas are as 2 to 4.5.
        const lost = each(pair, hour => hour.hotWaterLoop.insideLossWh), pump = each(pair, hour => hour.hotWaterLoop.pumpWh)
        near(lost[0] + lost[1], 366, 'loop')
        near(pump[0], 40 * 2 / 6.5, 'pump')
        near(pump[1], 40 * 4.5 / 6.5, 'pump')
      }
    })
  })

  describe('of two zones each', () => {
    /** Two zones of 2 and 3 flats. The pipes serve them alone, and the plant serves `homes`. */
    const zonesFor = (name, homes, count) => zonesOnOneHeatPump(house, { sizes: [1, 1.5], change: pump => {
      equip(pump, { count, behind: 5 })
      pump.system.homes = homes
    } }).map((study, z) => JSON.parse(JSON.stringify(study).replaceAll(`"${study.building.id}"`, `"building-${name}"`).replaceAll(`"zone-${z}"`, `"zone-${z}${name}"`)))
    it('have the results of one with its own plant, when both are alike and the plant is twice as large', async () => {
      // Each of the two tanks and machines gets half of what is asked, and every building has pipes of its own.
      const own = await simulateZones(zonesFor('a', 5, 1).map(compiled)), both = await run([zonesFor('a', 10, 2), zonesFor('b', 10, 2)])
      for (const building of both.buildings) {
        for (const key of ['cep', 'cepNr', 'finalEnergy']) near(building[key].value, own[key].value, key, 1e-6)
        building.zones.forEach((zone, z) => { for (const key of ['dh', 'cep']) near(zone[key].value, own.zones[z][key].value, `${key} of zone ${z}`, 1e-6) })
      }
    }, 240000)
    it('keep the losses of their own pipes', async () => {
      const single = blockOf(4, 2, 9, 'c', pump => equip(pump, { count: 2, behind: 4 })), { buildings: [first, second] } = await run([zonesFor('a', 9, 2), [single]], energy)
      const [one, two] = first.zones.map(({ hours }) => hours.energy)
      let warm = 0
      for (const [i, hour] of one.entries()) {
        const pair = [hour, two[i]], each = of => [2 * of(pair[0]), 3 * of(pair[1])], lost = each(({ hotWaterLoop }) => hotWaterLoop.insideLossWh), pipes = each(({ sharedHeatingPipes }) => sharedHeatingPipes.insideLossWh)
        near(lost[0] + lost[1], 366, 'loop of the first building')
        near(4 * second.zones[0].hours.energy[i].hotWaterLoop.insideLossWh, 366, 'loop of the second building')
        near(2 * hour.hotWaterLoop.pumpWh, 40 * 2 / 6.5, 'pump by the area of this building')
        const asked = each(({ services }) => services.heating.freshWh)
        if (pipes[0] + pipes[1] > 0) { warm++; near(pipes[0], (pipes[0] + pipes[1]) * asked[0] / (asked[0] + asked[1]), 'heating pipes') }
      }
      expect(warm).toBeGreaterThan(1000)
    }, 240000)
  })

  it('wait together when the plant is too small', async () => {
    const counts = [2, 3], small = pump => {
      equip(pump, { behind: 5 })
      pump.system.heatPump.heating.performance.nominalHeatingPowerAt7W = 4000
    }
    const { buildings } = await run(counts.map((count, b) => [blockOf(count, 1 + b / 2, 5, b, small)]), energy), all = buildings.map(({ zones }) => zones[0].hours.energy)
    let before = 0, short = 0
    all[0].forEach((_, i) => {
      const sum = of => counts.reduce((total, count, b) => total + count * of(all[b][i].services.heating), 0)
      near(sum(({ requestedWh }) => requestedWh), sum(({ freshWh }) => freshWh) + before, `hour ${i}`)
      before = sum(({ remainingWh }) => remainingWh)
      if (before > 0) short++
    })
    expect(short).toBeGreaterThan(10)
  }, 180000)

  it('have one heating season when it is always connected (Eqs. 839 and 840)', async () => {
    const seasonsOf = async connection => {
      const result = await run([1, 1.5].map((size, b) => [blockOf(2 + b, size, 5, b, (pump, study) => {
        equip(pump, { behind: 5 })
        study.installation.house.thc.seasonalNetworkConnections.connection = connection
      })]), energy)
      return [result.buildings.map(({ zones }) => zones[0].hours.energy.map(hour => hour.heatingAuthorized)), result.sharedHeatingDays]
    }
    const [[one, two], days] = await seasonsOf('PERMANENT'), [[first, second], none] = await seasonsOf('ISOLATABLE')
    expect(one).toEqual(two)
    expect(days.together).toBeGreaterThanOrEqual(Math.max(...days.zones))
    expect(first).not.toEqual(second)
    expect(none).toBeUndefined()
  }, 240000)

  it('may be on the substation of a heat network', async () => {
    const combi = declaration(compile(exampleCombi(), climate)), study = (count, homes, name) => {
      const flats = flatsOf(combi, count)
      boilerIn(flats).installation.homes = homes
      boilerIn(flats).installation.generator.location = 'UNHEATED'
      return named(onHeatNetwork(flats), name)
    }
    const one = await simulate(compiled(study(5, 5, 'all'))), { buildings } = await run([[study(2, 5, 'a')], [study(3, 5, 'b')]])
    for (const { cep, cepNr } of buildings) {
      near(cep.value, one.cep.value, 'Cep', 1e-5)
      near(cepNr.value, one.cepNr.value, 'Cep,nr', 1e-5)
    }
  }, 180000)

  it('are refused when the plant is not that of all, or stands among the rooms of one', async () => {
    const refusal = async (change, names = ['a', 'b']) => {
      const buildings = names.map((name, b) => [blockOf(2 + b, 1, 5, name, (pump, study) => { equip(pump, { behind: 5 }); change(pump, b, study) })])
      try { await run(buildings, { indicators: ['finalEnergy'] }) } catch (error) { return error.issues[0].path }
      throw new Error('Expected a refusal')
    }
    expect(await refusal((pump, b) => { pump.system.storage.volume += b })).toMatch(/^buildings\[1\]\.zones\[0\].*system\.storage$/)
    expect(await refusal(pump => { pump.system.homes = 4 })).toMatch(/system\.homes$/)
    expect(await refusal((pump, b) => { if (b === 1) pump.hydraulic.intergroup = pipesFor(3) })).toMatch(/intergroup$/)
    expect(await refusal(pump => { pump.system.storage.position = { kind: 'HEATED_VOLUME' } })).toMatch(/^buildings\[0\]\.zones\[0\]\.installation\.components$/)
    expect(await refusal(() => {}, ['a', 'a'])).toBe('buildings')
    // One building needs no other.
    const alone = blockOf(2, 1, 2, 'a', pump => equip(pump, { behind: 2 }))
    expect((await run([[alone]], { indicators: ['cep'] })).buildings[0].cep.value).toBe((await simulate(compiled(alone), { indicators: ['cep'] })).cep.value)
  }, 180000)
})
