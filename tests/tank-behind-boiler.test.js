// AMB-221 and AMB-222: the shared gas boilers of a building, with a tank for hot water (Annexe III §§8.19 and 9.14).
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleCombi, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { flatsOf } from './flats-fixture.js'

const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const climate = teachingClimate(siteOf(exampleCombi()))
const homes = 4
const watts = value => ({ status: 'MEASURED', value, source: 'test' })
const certified = valuePercentPCS => ({ status: 'CERTIFIED', valuePercentPCS, source: 'test' })
const boilerOf = ({ installation }) => installation.components.find(({ kind }) => kind === 'NATURAL_GAS_CONDENSING_COMBI_BOILER')
const loop = { kind: 'LOOP', homes, heatedLength: 60, outsideLength: 10, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 40 }
/** 500 litres that lose 2.4 W/K, with a thermostat in the third zone and a coil at the bottom. */
const tank = { tankId: 'tank', count: 1, volume: 500, maximumTemperature: 363.15, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 2.4,
  chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 }, controller: { baseSensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } } }
/** 30 kW, 9 kW at part load. Every value is declared, so nothing follows from the size. */
const machine = { nominalEfficiency: certified(87), intermediateEfficiency: certified(95), nominalPower: 30000, intermediatePower: 9000,
  standbyLoss: watts(200), standbyAuxiliary: watts(10), intermediateAuxiliary: watts(40), nominalAuxiliary: watts(90) }

function warms(boiler, change = {}) {
  const { installation } = boiler
  delete installation.ecsOperatingWaterC
  delete installation.ecsOperatingWaterSource
  installation.tank = { ...tank, ...change }
}
/** The scenario of a study names the equipment that its installation then has. */
function named(study) {
  const { generator, tank: behind } = boilerOf(study).installation
  const equipment = { heating: generator.technology === 'CONDENSING' ? 'GAS_CONDENSING' : 'GAS_BOILER', domesticHotWater: behind ? 'GAS_BOILER_STORAGE' : 'INSTANTANEOUS_GAS_BOILER' }
  Object.assign(study.scenario.equipment, equipment)
  Object.assign(study.actualEquipment, equipment)
  return compileDeclaration(study, climate)
}
function flats(change = boiler => warms(boiler), count = homes) {
  const study = flatsOf(declaration(compile(exampleCombi(), climate)), count), boiler = boilerOf(study)
  Object.assign(boiler.installation.generator, machine)
  boiler.installation.homes = count
  change(boiler)
  return named(study)
}

/** Table 120: the points of efficiency that each kelvin of warmer water costs, from 70 °C and from the water of the test at part load. */
describe.each([
  { kind: 'NATURAL_GAS_CONDENSING_BOILER', technology: 'CONDENSING', network: loop, full: { percent: 87, slope: 0.2 }, part: { percent: 95, slope: 0.2, testC: 33 } },
  { kind: 'NATURAL_GAS_BOILER', technology: 'NON_CONDENSING', network: 'NONE', full: { percent: 82, slope: 0.04 }, part: { percent: 81, slope: 0.05, testC: 40 } }
])('a tank that a boiler warms for four flats: $technology', ({ kind, technology, network, full, part }) => {
  let report, hours
  beforeAll(async () => {
    report = await simulate(flats(boiler => {
      warms(boiler)
      boiler.hotWater.declaration.primaryNetwork = network
      Object.assign(boiler.installation.generator, { kind, technology, nominalEfficiency: certified(full.percent), intermediateEfficiency: certified(part.percent) })
    }), { hours: 'all' })
    expect([report.dh.status, report.cep.status]).toEqual(['computed', 'computed'])
    hours = report.hours.energy
  }, 60000)

  /** The tank by the equations of §9.9 and §9.14, from the draws of each hour. */
  function* byHand() {
    const zone = 1.163 * tank.volume / 4, ua = tank.standingLossCoefficient, average = values => values.reduce((sum, value) => sum + value, 0) / values.length
    /** Eq. 1778: water that is warmer than the water above it mixes with it. */
    const mix = values => values.reduce((blocks, value) => {
      blocks.push([value])
      while (blocks.length > 1 && average(blocks.at(-2)) > average(blocks.at(-1))) blocks.push([...blocks.splice(-2).flat()])
      return blocks
    }, []).flatMap(block => block.map(() => average(block)))
    let water = [50, 50, 50, 50], older = 50, lossBefore, left = 0
    for (const [i, hour] of hours.entries()) {
      const airC = hour.heatingAuthorized ? 20 : 23, cold = climate.hour('Th-BC', i).coldWaterC, loss = water.map(t => ua / 4 * (t - airC))
      lossBefore ??= loss[2]
      // Eq. 1951: the loop comes back at 48 °C with a flow that cools by 5 K.
      const lost = network === loop ? homes * (hour.hotWaterLoop.insideLossWh + hour.hotWaterLoop.outsideLossWh) : 0, fresh = homes * hour.services.ecs.freshWh
      const drawn = (fresh - lost) / (53 - cold), round = lost / 5, entering = round ? (drawn * cold + round * 48) / (drawn + round) : cold
      const start = water, asked = fresh + left
      left = asked
      for (let pass = 0; pass < 4 && left > 0 && water[3] > 53; pass++) {
        const given = Math.min(left, zone * (water[3] - entering)), part = given / (zone * (water[3] - entering)), from = water
        water = mix(from.map((t, z) => t + part * ((z ? from[z - 1] : entering) - t)))
        left -= given
      }
      // Eqs. 1813 to 1815, with a hysteresis of 4 K.
      const on = (asked > left || start[2] < 51 || (start[2] < 55 && older < start[2])) && start[2] < 55 + lossBefore / zone
      const request = on ? water.reduce((sum, t) => sum + zone * (55 - t), 0) + ua * (average(start) - airC) : 0
      // Six W/K for each litre, and at most the power of the boiler.
      const boilerC = (start[0] + water[0]) / 2 + Math.min(request, 30000) / (6 * tank.volume)
      yield { hour, start, asked, left, request, boilerC, loss: ua * (average(start) - airC) }
      const supplied = homes * hour.storage.baseChargeWh
      water = mix(water.map((t, z) => t - loss[z] / zone + (z ? 0 : supplied / zone)))
      // A tank that got all it asked is at 55 °C, and not a rounding below it.
      if (request > 0 && Math.abs(supplied - request) < 1e-6) water = [55, 55, 55, 55]
      older = start[2]
      lossBefore = loss[2]
      hour.storage.zoneTemperaturesC.forEach((t, z) => near(t, water[z], `zone ${z + 1} in hour ${i}`, 1e-8))
    }
  }

  it('follows the equations in every hour of the year', () => {
    let charged = 0
    for (const { hour, asked, left, request, loss } of byHand()) {
      expect(hour.storage.kind).toBe('SHARED_GAS_BOILER')
      near(homes * hour.services.ecs.requestedWh, asked, 'asked', 1e-8)
      near(homes * hour.services.ecs.remainingWh, left, 'left', 1e-8)
      near(homes * hour.storage.controllerRequestWh, request, 'thermostat', 1e-8)
      near(homes * hour.storage.signedStandingLossWh, loss, 'loss', 1e-8)
      if (request > 0) charged++
    }
    // A loop cools the tank in every hour. Without one the thermostat rests at times.
    if (network === loop) expect(charged).toBe(8760)
    else expect(charged).toBeLessThan(6000)
    expect(charged).toBeGreaterThan(2000)
  })

  it('has the boiler work at the temperature of the exchanger', () => {
    let compared = 0
    for (const { hour, request, boilerC } of byHand()) {
      if (hour.heatingAuthorized || request === 0) continue
      compared++
      // Eqs. 1078 to 1098 for a boiler that only makes hot water.
      const nominal = full.percent + full.slope * (70 - boilerC), low = part.percent + part.slope * (part.testC - boilerC), most = 30000 * nominal / full.percent, less = 9000 * low / part.percent
      const given = Math.min(request, most), rest = 200 * ((boilerC - 23) / 30) ** 1.25, at = { most: most * (100 / nominal - 1), less: less * (100 / low - 1) }
      const place = given <= less ? given / less : (given - less) / (most - less)
      const loss = given <= less ? place * at.less + (1 - place) * rest : place * at.most + (1 - place) * at.less
      near(homes * hour.gasWh.ecs, (given + loss) / 1.11, 'gas', 1e-8)
    }
    expect(compared).toBeGreaterThan(1000)
  })
})

describe('several equal boilers and tanks', () => {
  it('are the same as one of each in every flat', async () => {
    const times = count => boiler => {
      warms(boiler, { count })
      Object.assign(boiler.installation.generator, { count, nominalPower: 12000, intermediatePower: 3600, nominalEfficiency: { status: 'SOURCE_DEFAULT', source: 'test' } })
      boiler.installation.homes = count
    }
    const all = await simulate(flats(times(homes)))
    const own = await simulate(flats(boiler => { times(1)(boiler); delete boiler.installation.homes }))
    for (const key of ['dh', 'cep', 'finalEnergy']) near(all[key].value, own[key].value, key, 1e-8)
  }, 60000)
})

describe('a tank for two zones', () => {
  it('is one tank for the whole building', async () => {
    const zones = [1, 3].map((count, i) => {
      const study = flatsOf(declaration(compile(exampleCombi(), climate)), count), { id } = study.building.zones[0]
      const zone = JSON.parse(JSON.stringify(study).replaceAll(`"${id}"`, `"zone-${i}"`)), boiler = boilerOf(zone)
      Object.assign(boiler.installation.generator, machine)
      boiler.installation.homes = homes
      zone.building.zones[0].infiltrationGeometry.winterTraversant = i === 0
      warms(boiler)
      boiler.hotWater.declaration.primaryNetwork = loop
      return named(zone)
    })
    const one = await simulate(flats(boiler => { warms(boiler); boiler.hotWater.declaration.primaryNetwork = loop })), both = await simulateZones(zones)
    for (const zone of both.zones) for (const key of ['dh', 'cep', 'finalEnergy']) near(zone[key].value, one[key].value, key, 1e-6)
  }, 120000)
})

describe('a tank behind the boiler', () => {
  it('warms the rooms with its losses in summer too', async () => {
    const loses = async standingLossCoefficient => simulate(flats(boiler => warms(boiler, { standingLossCoefficient })))
    const [little, much] = [await loses(1), await loses(12)]
    expect(much.dh.value).toBeGreaterThan(little.dh.value)
    expect(much.cep.value).toBeGreaterThan(little.cep.value)
    const outside = await simulate(flats(boiler => {
      warms(boiler, { standingLossCoefficient: 12 })
      Object.assign(boiler.installation, { unheatedBufferFactor: 1, generator: { ...boiler.installation.generator, location: 'UNHEATED' } })
    }))
    expect(outside.dh.value).toBeLessThan(much.dh.value)
  }, 60000)

  it.each([
    ['the water of the boiler', boiler => { warms(boiler); Object.assign(boiler.installation, { ecsOperatingWaterC: 60, ecsOperatingWaterSource: 'test' }) }, /ecsOperatingWaterC/],
    ['no number of tanks', boiler => warms(boiler, { count: 0 }), /tank\.count/],
    ['an unknown field', boiler => warms(boiler, { colour: 'red' }), /tank\.colour/],
    ['water as warm as the tank', boiler => { warms(boiler); boiler.hotWater.declaration.distributionTemperature = 55 }, /distributionTemperature/],
    ['half a boiler', boiler => { warms(boiler); boiler.installation.generator.count = 1.5 }, /boiler\.count|number of equal boilers/],
    ['a condensing boiler that does not condense', boiler => { warms(boiler); boiler.installation.generator.technology = 'NON_CONDENSING' }, /NATURAL_GAS_BOILER/]
  ])('is refused with %s', async (_, change, reason) => {
    const { dh, cep } = await simulate(flats(change))
    expect([dh.status, cep.status]).not.toContain('computed')
    expect(JSON.stringify(cep)).toMatch(reason)
  })
})
