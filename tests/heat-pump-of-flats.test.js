// AMB-226: one heat pump, with its tanks, pipes and loop, for all flats of a building (Annexe III §§8.17, 8.23 and 9.14). All values are invented.
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleGroundSource, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { calculateSharedAirWaterHeatPumpHour, prepareSharedAirWaterHeatPump, sampleSharedEcsFullLoadPoint } from '../dist/method/core/generation/shared-air-water-heat-pump.js'
import { homesOnHeatPumpIssue, prepareHomesOnHeatPump } from '../dist/method/simulation/homes-on-heat-pump.js'
import { prepareResidentialSharedHpStorageHour } from '../dist/method/simulation/residential-shared-hp-storage-hour.js'
import { calculateSharedBoilersHour, partOfBoilerHour, prepareSharedNaturalGasCondensingBoiler } from '../dist/method/core/generation/shared-natural-gas-condensing-boiler.js'
import { residentialThCScenario } from '../dist/method/simulation/thc-hourly-controls.js'
import { addBoilerBehind, flatsOf } from './flats-fixture.js'
import { tankByHand } from './tank-by-hand.js'

const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const climate = teachingClimate(siteOf(exampleHouse('air-water')))
const homes = 4
const pumpOf = ({ installation }) => installation.components.find(({ kind }) => kind.endsWith('SHARED_AIR_WATER_HEAT_PUMP'))
const loop = { kind: 'LOOP', homes, heatedLength: 60, outsideLength: 10, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 40 }
const pipes = { kind: 'SHARED_PIPES', homes, heatedLengthM: 50, unheatedLengthM: 10, heatedLinearUWattsPerMK: 0.2, unheatedLinearUWattsPerMK: 0.2,
  bufferThermalCoefficient: 0.5, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 60 }
/** 400 litres that lose 2.4 W/K, with a thermostat in the third zone and a coil at the bottom. */
const tank = { volume: 400, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 2.4, chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 },
  controller: { baseSensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } } }

function flats (change = () => {}, house = exampleHouse('air-water')) {
  const study = flatsOf(declaration(compile(house, climate)), homes), pump = pumpOf(study)
  change(pump)
  return compileDeclaration(study, climate)
}
/** One plant for all flats, with this number of the machines and tanks of a flat. */
const together = (pump, machines = homes, tanks = homes) => {
  Object.assign(pump.system, { homes, tanks })
  pump.system.heatPump.heating.identicalMachines = machines
  delete pump.start.thc.connected.storage
}

/** An electric heater for the rooms, and an element in the tank, each of `count` times its power. */
const withBackups = (pump, count = 1) => {
  const { generationId, groupId } = pump.system.heatPump, own = { ...pump.system.storage }
  delete own.source
  delete own.basis
  pump.system.heatPump.heating.performance = { ...pump.system.heatPump.heating.performance, absorbedPowerPivotW: 500, nominalHeatingPowerAt7W: 1500 }
  pump.system.heatingBackup = { kind: 'DIRECT_JOULE_HEATING_BACKUP', generatorId: 'rooms-backup', generationId, groupId, service: 'HEATING', nominalPowerW: 2000 * count,
    identicalGenerators: 1, generationManagement: 'CASCADE', heatingPriority: { heatPump: 1, backup: 2 }, source: 'test', basis: 'REFERENCE_EQUIPMENT' }
  pump.system.storage = { ...own, kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE', productionType: 1,
    backup: { kind: 'INTEGRATED_TANK_JOULE_BACKUP', generatorId: 'tank-element', nominalPowerW: 1500, identicalGenerators: 1, zone: 3, sensorZone: 3, relativeHeight: 0.6,
      programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' }, heatedFraction: { status: 'SOURCE_DEFAULT_HALF' }, source: 'test', basis: 'REFERENCE_EQUIPMENT' } }
}

describe('equal flats', () => {
  // With the heat pump on the tank at night only, the element has to work by day. Otherwise the heat pump keeps up alone.
  const byNight = (pump, count) => { withBackups(pump, count); pump.system.storage.controller = { ...pump.system.storage.controller, programming: 'NIGHT_ONLY' } }
  it.each([['alone', () => {}], ['with electric backups', byNight]])('have the same results with one plant as with one each, %s', async (_, equip) => {
    const own = await simulate(flats(pump => { equip(pump, 1); delete pump.start.thc.connected.storage }), { hours: 'all' })
    const all = await simulate(flats(pump => { equip(pump, homes); together(pump) }), { hours: 'all' })
    for (const key of ['dh', 'cep', 'finalEnergy']) near(all[key].value, own[key].value, key)
    for (const i of [30, 500, 4000, 8600]) {
      const [a, b] = [all, own].map(({ hours }) => hours.energy[i])
      for (const key of ['controllerRequestWh', 'baseChargeWh', 'signedStandingLossWh', 'storedEnergyChangeWh']) near(a.storage[key], b.storage[key], key, 1e-8)
      for (const key of ['requestedWh', 'suppliedWh', 'consumedWh']) near(a.airWater[key], b.airWater[key], key, 1e-8)
    }
    if (equip === byNight) expect(own.hours.energy.filter(({ storage }) => storage.backupChargeWh > 100).length).toBeGreaterThan(20)
  }, 120000)

  it('may leave out the start of the tanks, which the method gives', async () => {
    const [given, left] = [await simulate(flats()), await simulate(flats(pump => { delete pump.start.thc.connected.storage }))]
    expect([left.dh.value, left.cep.value]).toEqual([given.dh.value, given.cep.value])
  }, 60000)
})

describe('the electric backup of the rooms', () => {
  it('rests while the heating restarts, and is asked for the missing heat in the next hour (p. 670)', async () => {
    const { hours } = await simulate(flats(pump => { withBackups(pump); delete pump.start.thc.connected.storage }), { hours: 'all' })
    const wrong = [], seen = { rests: 0, works: 0 }
    for (const [i, { heatingAuthorized, heatingTargetC, airWater, services: { heating } }] of hours.energy.entries()) {
      const missing = airWater.remainingWh, given = heating.suppliedWh - airWater.suppliedWh
      if (!heatingAuthorized || missing < 1e-6) continue
      // Nobody is home, and the comfort temperature is asked all the same.
      const restarts = heatingTargetC > residentialThCScenario(i).heating + 2.5
      if (Math.abs(given - (restarts ? 0 : Math.min(missing, 2000))) > 1e-6 || Math.abs(heating.remainingWh - (missing - given)) > 1e-6) wrong.push(i)
      const next = hours.energy[i + 1]
      if (restarts && Math.abs(next.services.heating.requestedWh - next.services.heating.freshWh - missing) > 1e-6) wrong.push(i)
      seen[restarts ? 'rests' : 'works']++
    }
    expect(wrong).toEqual([])
    expect(seen.rests).toBeGreaterThan(20)
    expect(seen.works).toBeGreaterThan(100)
  }, 60000)
})

describe('two machines and two tanks for four flats, with shared pipes and a loop', () => {
  let report, hours, product
  beforeAll(async () => {
    report = await simulate(flats(pump => {
      together(pump, 2, 2)
      Object.assign(pump.system.storage, tank)
      pump.system.secondary.primaryNetwork = loop
      pump.hydraulic.intergroup = pipes
      product = pump.system.heatPump
    }), { hours: 'all' })
    expect([report.dh.status, report.cep.status]).toEqual(['computed', 'computed'])
    hours = report.hours.energy
  }, 60000)
  const byHand = () => tankByHand({ hours, coldC: i => climate.hour('Th-BC', i).coldWaterC, tank, homes, tanks: 2 })

  it('has the tanks of the equations in every hour', () => {
    for (const { i, hour, asked, left, request, loss, water } of byHand()) {
      expect(hour.storage.kind).toBe('SHARED_HEAT_PUMP')
      // Each tank gets the draws of two flats.
      near(2 * hour.services.ecs.requestedWh, asked, 'asked', 1e-8)
      near(2 * hour.services.ecs.remainingWh, left, 'left', 1e-8)
      near(2 * hour.storage.controllerRequestWh, request, 'thermostat', 1e-8)
      near(2 * hour.storage.signedStandingLossWh, loss, 'loss', 1e-8)
      hour.storage.zoneTemperaturesC.forEach((t, z) => near(t, water[z], `zone ${z + 1} in hour ${i}`, 1e-8))
    }
  })

  it('has both machines work for what all four flats ask', () => {
    const machine = prepareSharedAirWaterHeatPump(product), { generatorId, generationId, groupId } = machine, owner = { generatorId, generationId, groupId }
    let both = 0
    for (const { i, hour, request, coilC } of byHand()) {
      const { outdoorC, heatingAuthorized, airWater } = hour
      // Six W/K for each litre of a tank, which gets at most the power of one of the two machines.
      const power = sampleSharedEcsFullLoadPoint(machine, outdoorC, coilC).availableFullLoadPowerPerMachine, waterC = coilC + Math.min(request, power) / (6 * tank.volume)
      const whole = calculateSharedAirWaterHeatPumpHour(machine, { ...owner, endHour: i + 1, outdoorAirC: outdoorC, ecsOnly: !heatingAuthorized,
        ecs: { ...owner, service: 'ECS', storageAssemblyId: 'tanks', requestedEnergyIncludingCarry: 2 * request, downstreamWaterC: waterC, authorized: true },
        heating: { ...owner, service: 'HEATING', requestedEnergyIncludingCarry: homes * airWater.requestedWh, operatingWaterC: airWater.operatingWaterC, authorized: heatingAuthorized } })
      near(homes * hour.electricityWh.ecs, whole.ecs.consumedEnergy, 'electricity for the water', 1e-7)
      near(homes * hour.electricityWh.heating, whole.heating.consumedEnergy, 'electricity for the rooms', 1e-7)
      near(homes * hour.services.heating.suppliedWh, whole.heating.suppliedEnergy, 'heat for the rooms', 1e-7)
      if (whole.ecs.suppliedEnergy > 0 && whole.heating.suppliedEnergy > 0) both++
    }
    expect(both).toBeGreaterThan(500)
  })

  it('counts the pipes of the building', () => {
    // The loop is at 50.5 °C: 0.2 · 60 · 30.5 = 366 W inside, for four flats. Its pump runs in every hour.
    for (const { hotWaterLoop } of hours) {
      expect(hotWaterLoop.insideLossWh).toBeCloseTo(91.5, 9)
      expect(hotWaterLoop.pumpWh).toBe(10)
    }
    const running = hours.filter(({ sharedHeatingPipes }) => sharedHeatingPipes.pumpWh > 0)
    expect(running.length).toBeGreaterThan(500)
    // Eq. 923: 0.2 · 50 W/K for each kelvin above 20 °C, in the part of the hour in which the pump of 60 W runs.
    for (const { sharedHeatingPipes: { insideLossWh, pumpWh }, airWater } of running) near(insideLossWh, pumpWh / 60 * 10 * Math.max(0, airWater.networkMeanC - 20), 'pipes', 1e-8)
  })
})

it('warms the rooms with the losses of its tanks, and not from outside the heated volume', async () => {
  const at = async (position, standingLossCoefficient) => (await simulate(flats(pump => {
    together(pump, 2, 1)
    Object.assign(pump.system.storage, tank, { position, standingLossCoefficient })
  }))).dh.value
  const inside = { kind: 'HEATED_VOLUME' }, cellar = { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 0.8 }
  expect(await at(inside, 12)).toBeGreaterThan(await at(inside, 1))
  expect(await at(cellar, 12)).toBe(await at(cellar, 1))
}, 120000)

describe('the part of a home in an hour', () => {
  /** What stays that of the real machine or tank: powers, temperatures, ratios and counts. Its state too. */
  const WHOLE = /^(endHour|sourceUse|sourceCarrier|reportEventCount|belowSetpointHours|efficiency|(effective|fullLoad)Cop|.*(Power|Ratio|Fraction|Temperatures?|TemperatureC))$/
  const parts = { heating: 1 / 2, ecs: 1 / 8, area: 1 / 32 }, tanks = 3
  /** Every number of an hour becomes 1, so that a zero hides nothing. */
  const ones = value => typeof value === 'number' || value === null ? 1 : Array.isArray(value) ? value.map(ones)
    : typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, ones(item)])) : value
  const numbers = (value, path = '') => typeof value === 'number' ? [[path, value]]
    : value !== null && typeof value === 'object' ? Object.entries(value).flatMap(([key, item]) => numbers(item, path + '.' + key)) : []
  const nameOf = path => path.split('.').findLast(key => !/^\d+$/.test(key))
  let hour, home
  beforeAll(() => {
    const house = declaration(compile(exampleHouse('air-water'), climate)), pump = pumpOf(house)
    withBackups(pump)
    const { groupId, generationId } = pump.system.heatPump, prepared = prepareResidentialSharedHpStorageHour(pump.system)
    hour = prepared.evaluate({ endHour: 1, previous: prepared.initialCheckpoint(293.15), coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour: 1, temperature: 10 }, outdoorAirC: 0,
      heatingDemand: { groupId, generationId, endHour: 1, requiredHpEmitterTypology: 2, heating: { meanTemperatures: { air: 293.15 } }, network: { generationFreshRequest: 9000 },
        temperature: { operatingWaterC: 40 }, requestedHeatingIncludingCarry: 9000, distributionAuxiliaryElectricity: 0 },
      heatingAuthorized: true, ecsServiceAuthorized: true, ambientDispatch: { kind: 'TH_C', generationHeatingSeason: true } })
    home = prepareHomesOnHeatPump({ homes, tanks, heatPump: pump.system.heatPump }).ofHome(parts)
  })
  /** Every number that is neither shared out nor known to stay whole, and what gets the wrong part. */
  const wrongly = (share, whole, partOf) => {
    const given = ones(whole)
    return numbers(share(given)).filter(([path, value]) => !path.startsWith('.checkpoint.') && value !== (WHOLE.test(nameOf(path)) ? 1 : partOf(path)))
  }

  it('is taken of every energy of the machine, the tank and the backup', () => {
    expect(wrongly(home.backup, hour.heatingBackup, () => parts.heating)).toEqual([])
    expect(wrongly(home.tank, hour.tank, path => tanks * (path.startsWith('.recoveredForNextHour.') ? parts.area : parts.ecs))).toEqual([])
    const total = parts.ecs + parts.heating, ofMachine = path => path.startsWith('.ecs.') || path === '.electricity.ecsEnergy' ? parts.ecs
      : path.startsWith('.heating.') || path === '.electricity.heatingEnergy' ? parts.heating : path === '.commonIdleAuxiliaryEnergy' ? parts.area : total
    expect(wrongly(home.machine, hour.machine, ofMachine)).toEqual([])
  })
  it('is taken of every energy of the boiler behind it', () => {
    const house = declaration(compile(exampleHouse('air-water'), climate)), pump = pumpOf(house)
    addBoilerBehind(pump)
    const boiler = prepareSharedNaturalGasCondensingBoiler(pump.system.boilerBackup.generator), { generatorId, generationId, groupId } = boiler, owner = { generatorId, generationId, groupId }
    const rested = { suppliedEnergy: 0, waterTemperatureC: 20, runtimeRatio: 0 }, asks = { requestedEnergyIncludingCarry: 3000, waterTemperatureC: 50 }
    const whole = calculateSharedBoilersHour(boiler, { ...owner, endHour: 1, heatingEnabled: true, ecsEnabled: true, ambientTemperatureC: 20, ecs: asks, heating: asks, previous: { ...owner, endHour: 0, ecs: rested, heating: rested } })
    // Eq. 2362: its own heat for the rooms goes by floor area. Its power is not used.
    const ofBoiler = path => path.startsWith('.ecs.') ? parts.ecs : path.startsWith('.heating.') ? parts.heating : path === '.componentAmbientEnergy' ? parts.area : parts.ecs + parts.heating
    const share = (hour, change = {}) => wrongly(given => partOfBoilerHour(given, parts), { ...hour, ...change }, ofBoiler).filter(([path]) => !/Power$|[sS]tate\.|availableHeatingFraction|correctedEfficiencies|loadingRatio|availableEnergy|maximumEnergy/.test(path))
    expect(share(whole)).toEqual([])
    expect(share(whole, { fanWh: 3 })).toEqual([['.fanWh', 1]])
    expect(share(whole, { ecs: { ...whole.ecs, pilot: { gasWh: 3 } } })).toEqual([['.ecs.pilot.gasWh', 1]])
  })
  it('would be missed in a new field with another name', () => {
    expect(wrongly(home.backup, { ...hour.heatingBackup, fanWh: 3 }, () => parts.heating)).toEqual([['.fanWh', 1]])
    expect(wrongly(home.tank, { ...hour.tank, pipes: { lossWh: 3 } }, () => tanks * parts.ecs).map(([path]) => path)).toContain('.pipes.lossWh')
  })
})

describe('a shared heat pump is refused', () => {
  it.each([
    ['for other homes than those of the building', ({ system }) => { system.homes = 3 }, /system\.homes/],
    ['with half a tank', ({ system }) => { system.tanks = 0.5 }, /system\.tanks/],
    ['with a loop of other homes', ({ system }) => { system.secondary.primaryNetwork = { ...loop, homes: 2 } }, /primaryNetwork\.homes/],
    ['with a loop that has no pump', ({ system }) => { system.secondary.primaryNetwork = { ...loop, pumpPowerW: undefined } }, /primaryNetwork\.pumpPowerW/],
    ['with an unknown field', ({ system }) => { system.house = 4 }, /system\.house/]
  ])('%s', async (_, change, reason) => {
    let found
    try { found = await simulate(flats(pump => { together(pump); change(pump) })) } catch (error) { found = { error: String(error), paths: error.inputPaths } }
    expect(found.cep?.status).not.toBe('computed')
    expect(JSON.stringify(found)).toMatch(reason)
  })

  it('that also cools', () => {
    const system = { homes, heatPump: { kind: 'SHARED_AIR_OUTDOOR_WATER' }, secondary: { primaryNetwork: 'NONE' } }
    expect(homesOnHeatPumpIssue(system)).toBeUndefined()
    expect(homesOnHeatPumpIssue(system, true)).toMatchObject({ at: 'homes', message: expect.stringMatching(/for one home only/) })
  })

  it('on the ground', async () => {
    const house = exampleGroundSource(), own = teachingClimate(siteOf(house)), study = flatsOf(declaration(compile(house, own)), homes), pump = pumpOf(study)
    pump.system.homes = homes
    const { dh } = await simulate(compileDeclaration(study, own))
    expect(JSON.stringify(dh)).toMatch(/for one home only/)
  })
})
