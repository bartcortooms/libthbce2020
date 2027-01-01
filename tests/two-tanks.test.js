// AMB-282: gas boilers that warm a second tank behind that of shared heat pumps (Annexe III §9.14, type 2, Table 291, pp. 1155–1163). All values are invented.
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleHouse, simulate, simulateZones, siteOf, teachingClimate, withEnergyProfile } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { addBoilerBehind, flatsOf, pumpIn, zonesOnOneHeatPump } from './flats-fixture.js'
import { twoTanksByHand } from './tank-by-hand.js'

const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const climate = teachingClimate(siteOf(exampleHouse('air-water'))), homes = 4
const house = declaration(compile(exampleHouse('air-water'), climate))
const tank = { volume: 100, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 2, chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 },
  controller: { baseSensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } } }
const second = { volume: 160, maximumTemperature: 363.15, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 3 }

/** A small heat pump, whose boiler has a tank of its own. `own` changes that tank. */
function apart (pump, own = {}) {
  const { heatPump } = pump.system, { heating, ecs } = heatPump
  heating.performance = { ...heating.performance, absorbedPowerPivotW: 500, nominalHeatingPowerAt7W: 1500 }
  ecs.performance = { ...ecs.performance, absorbedPowerPivotW: 480 }
  Object.assign(pump.system, { homes })
  Object.assign(pump.system.storage, tank)
  addBoilerBehind(pump)
  const { storage } = pump.system, { generatorId, source, basis } = storage.backup
  storage.kind = 'INDIRECT_SHARED_HP_ECS_TANK_WITH_SECOND_TANK'
  storage.productionType = 2
  storage.backup = { kind: 'SECOND_TANK_WITH_BOILER', generatorId, ...second, zone: 1, sensorZone: 4, chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 }, programming: 'PERMANENT',
    hysteresis: { status: 'SOURCE_DEFAULT_2K' }, source, basis, ...own }
  delete pump.start.thc.connected.storage
}
function flats (own) {
  const study = flatsOf(house, homes)
  apart(pumpIn(study), own)
  return compileDeclaration(study, climate)
}

describe('a second tank with a gas boiler behind the tank of a heat pump, for four flats', () => {
  const study = flats()
  let report, hours
  beforeAll(async () => {
    report = await simulate(study, { hours: 'all' })
    expect([report.dh.status, report.cep.status, report.cepNr.status]).toEqual(['computed', 'computed', 'computed'])
    hours = report.hours.energy
  }, 60000)

  it('has the temperatures, requests and losses of the equations in every hour', () => {
    const seen = { boiler: 0, passes: 0, both: 0 }
    for (const { i, hour, first, last, water, loss, count } of twoTanksByHand({ hours, coldC: i => climate.hour('Th-BC', i).coldWaterC, tank, second, homes })) {
      const { storage } = hour
      near(homes * storage.controllerRequestWh, first + last, `both thermostats in hour ${i}`, 1e-7)
      near(homes * storage.backupChargeWh, last, `the boiler in hour ${i}`, 1e-7)
      near(homes * storage.signedStandingLossWh, loss, `losses in hour ${i}`, 1e-7)
      storage.zoneTemperaturesC.forEach((t, z) => near(t, water[0][z], `first tank, zone ${z + 1} in hour ${i}`, 1e-7))
      storage.secondTankTemperaturesC.forEach((t, z) => near(t, water[1][z], `second tank, zone ${z + 1} in hour ${i}`, 1e-7))
      near(storage.conservationResidualWh, 0, `heat in hour ${i}`, 1e-6)
      if (last > 0) seen.boiler++
      if (count > 1) seen.passes++
      if (first > 0 && last > 0) seen.both++
    }
    for (const [kind, count] of Object.entries(seen)) expect(count, kind).toBeGreaterThan(100)
  })

  // Walls that are better by a part in 10¹² move this Cep by 0.02 in the library itself (AMB-217).
  it('has the same DH and Cep in the fast calculation', async () => {
    const fast = await loadFast()
    near(fast.dh(study).dh, report.dh.value, 'DH', 1e-8)
    near(fast.cep(study).cep, report.cep.value, 'Cep', 3e-4)
  })

  it('counts the gas once in Cep', () => {
    const { electricityKWh, gasKWh } = report.finalEnergy.detail
    near(gasKWh, hours.reduce((sum, { gasWh }) => sum + gasWh.heating + gasWh.ecs, 0) / 1000, 'gas')
    const { cooling } = report.cep.detail.regulatoryFinal.byCarrier.electricity.consumedByPost
    near(report.cep.value, 2.3 * (electricityKWh / 76 + cooling) + gasKWh / 76, 'Cep')
  })
})

describe('steps of a zone of the second tank, closest to official results', () => {
  const profile = 'hypotheses:draw-by-second-tank', year = study => simulate(study, { hours: 'all', indicators: ['dh', 'cep'] })
  it('draws the hot water of every hour in larger steps', async () => {
    const [published, report] = await Promise.all([flats(), withEnergyProfile(flats(), profile)].map(year))
    let several = 0
    // 40 L in one pass where a zone of the first tank holds 25 L.
    for (const { i, hour, first, last, water, count } of twoTanksByHand({ hours: report.hours.energy, coldC: i => climate.hour('Th-BC', i).coldWaterC, tank, second, homes, bySecond: true })) {
      near(homes * hour.storage.controllerRequestWh, first + last, `both thermostats in hour ${i}`, 1e-7)
      hour.storage.zoneTemperaturesC.forEach((t, z) => near(t, water[0][z], `first tank, zone ${z + 1} in hour ${i}`, 1e-7))
      hour.storage.secondTankTemperaturesC.forEach((t, z) => near(t, water[1][z], `second tank, zone ${z + 1} in hour ${i}`, 1e-7))
      if (count > 1) several++
    }
    expect(several).toBeGreaterThan(100)
    expect(report.cep.value).not.toBe(published.cep.value)
    expect(report.dh.value).toBe(published.dh.value)
    near((await loadFast()).cep(withEnergyProfile(flats(), profile)).cep, report.cep.value, 'the Cep of the fast calculation', 3e-4)
  }, 120000)

  it.each([['smaller than the first', 80], ['more than twice as large', 201]])('changes nothing with a second tank %s', async (_, volume) => {
    const [published, compared] = await Promise.all([flats({ volume }), withEnergyProfile(flats({ volume }), profile)].map(each => simulate(each, { indicators: ['cep'] })))
    expect(published.cep.status).toBe('computed')
    expect(compared.cep.value).toBe(published.cep.value)
  }, 120000)

  it('can calculate a second tank of twice the size', async () => {
    expect((await simulate(withEnergyProfile(flats({ volume: 200 }), profile), { indicators: ['cep'] })).cep.status).toBe('computed')
  }, 60000)
})

it('warms the rooms with the losses of both tanks, but not from outside the heated volume', async () => {
  const inside = { kind: 'HEATED_VOLUME' }, cellar = { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 0.8 }
  const dh = async (position, standingLossCoefficient) => {
    const study = flatsOf(house, homes), pump = pumpIn(study)
    apart(pump, { standingLossCoefficient })
    pump.system.storage.position = position
    pump.system.boilerBackup.generator.location = position === inside ? 'HEATED_VOLUME' : 'UNHEATED'
    return (await simulate(compileDeclaration(study, climate), { indicators: ['dh'] })).dh.value
  }
  expect(await dh(inside, 30)).toBeGreaterThan(await dh(inside, 3))
  expect(await dh(cellar, 30)).toBe(await dh(cellar, 3))
}, 120000)

describe('the declaration of a second tank', () => {
  it.each([[{ volume: 0 }], [{ maximumTemperature: 313.15 }], [{ zone: 3, chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0.6 } }], [{ setpoint: 60 }]])('is refused with %j', async own => {
    let status
    try { status = (await simulate(flats(own))).cep.status } catch { status = 'refused' }
    expect(status).not.toBe('computed')
  }, 60000)
})

describe('two zones on one heat pump with two tanks', () => {
  it('have nearly the mean Cep of one zone with all the flats', async () => {
    const zones = zonesOnOneHeatPump(house, { counts: [1, 3] }).map(study => { apart(pumpIn(study)); return compileDeclaration(study, climate) })
    const both = await simulateZones(zones), one = await simulate(flats())
    const mean = (both.zones[0].cep.value + 3 * both.zones[1].cep.value) / 4
    expect(Math.abs(mean - one.cep.value) / one.cep.value).toBeLessThan(0.05)
  }, 120000)
})
