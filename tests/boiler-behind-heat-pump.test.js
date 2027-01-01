// AMB-227: a gas boiler as the second heater behind a shared heat pump, in its tank and for the rooms (Annexe III §§8.17, 8.19 and 9.14). All values are invented.
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleGroundSource, exampleHouse, simulate, simulateZones, siteOf, teachingClimate, withEnergyProfile } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { calculateSharedAirWaterHeatPumpHour, prepareSharedAirWaterHeatPump, sampleSharedEcsFullLoadPoint } from '../dist/method/core/generation/shared-air-water-heat-pump.js'
import { residentialThCScenario } from '../dist/method/simulation/thc-hourly-controls.js'
import { addBoilerBehind, flatsOf, pumpIn, zonesOnOneHeatPump } from './flats-fixture.js'
import { tankByHand } from './tank-by-hand.js'

const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const climate = teachingClimate(siteOf(exampleHouse('air-water')))
const house = declaration(compile(exampleHouse('air-water'), climate)), homes = 4
const tank = { volume: 400, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 2.4, chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 },
  controller: { baseSensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } } }

/** A small heat pump, so the boiler has work: 1.5 kW for the rooms and a third of its power for hot water, for each of `machines`. */
function small (pump, { machines, tanks, boilers = 1, together = homes }) {
  const { heatPump } = pump.system, { heating, ecs } = heatPump
  heating.performance = { ...heating.performance, absorbedPowerPivotW: 500, nominalHeatingPowerAt7W: 1500 }
  heating.identicalMachines = machines
  ecs.performance = { ...ecs.performance, absorbedPowerPivotW: 480 }
  Object.assign(pump.system, { homes: together, tanks })
  Object.assign(pump.system.storage, tank)
  addBoilerBehind(pump, boilers)
  delete pump.start.thc.connected.storage
}
function flats (change) {
  const study = flatsOf(house, homes)
  change(pumpIn(study), study)
  return compileDeclaration(study, climate)
}

/** §8.19.3.3 for the boiler of the fixture, which condenses: 20 kW at 87 %, 6 kW at 95 %, and 200 W lost when it waits at 30 K above the air. */
function boilerByHand ({ season, restarts, airC, tankWh, tankC, roomsWh, roomsC, before }) {
  const waits = waterC => 200 * (Math.max(0, waterC - airC) / 30) ** 1.25
  const at = waterC => {
    const full = Math.min(100, 87 + 0.2 * (70 - waterC)), part = Math.min(100, 95 + 0.2 * (33 - waterC)), most = 20000 * full / 87, less = 6000 * part / 95
    return { most, less, lostMost: most * (100 / full - 1), lostLess: less * (100 / part - 1), waits: waits(waterC) }
  }
  /** Eqs. 1092 to 1098, in the part of the hour that is left. */
  const modulates = (given, power, time) => {
    const load = given / time, low = load <= power.less, x = low ? load / power.less : (load - power.less) / (power.most - power.less)
    const lost = time * (low ? x * power.lostLess + (1 - x) * power.waits : x * power.lostMost + (1 - x) * power.lostLess)
    return { given, lost, gas: (given + lost) / 1.11, electricity: time * (low ? 40 * x + 10 * (1 - x) : 90 * x + 40 * (1 - x)) }
  }
  const nothing = { given: 0, lost: 0, gas: 0, electricity: 0 }, resting = lost => ({ given: 0, lost, gas: lost })
  let water = nothing, runs = 0, waterC = tankC
  if (tankWh > 0) {
    waterC = Math.max(30, tankC)
    const power = at(waterC), given = Math.min(tankWh, power.most)
    runs = given / power.most
    // In the season hot water has the time at full power, and the rooms the rest of the hour (AMB-098).
    water = season ? { given, lost: runs * power.lostMost, gas: (given + runs * power.lostMost) / 1.11, electricity: 90 * runs } : modulates(given, power, 1)
  } else if (!season) water = { ...resting(before.runs * waits(before.waterC)), electricity: 10 }
  let rooms = nothing, circuitC = roomsC
  if (season && roomsWh > 0 && runs < 1) {
    circuitC = Math.max(30, roomsC)
    const power = at(circuitC)
    rooms = modulates(Math.min(roomsWh, (1 - runs) * power.most), power, 1 - runs)
  } else if (season) {
    // Eqs. 1104 to 1109.
    const lost = runs > 0 ? (1 - runs) * waits(waterC) : before.rooms > 0 ? waits(before.circuitC) : before.runs * waits(before.waterC)
    // In a restart the last heater of the cascade does not count for the rooms, also not at rest (p. 670).
    rooms = restarts ? { ...nothing, leftOut: lost } : { ...resting(lost), electricity: 10 * (1 - runs) }
  }
  return { water, rooms, state: { runs, waterC, rooms: rooms.given, circuitC } }
}

describe('a gas boiler behind two heat pumps and two tanks, for four flats', () => {
  let report, hours, product, study
  beforeAll(async () => {
    study = flats(pump => { small(pump, { machines: 2, tanks: 2 }); product = pump.system.heatPump })
    report = await simulate(study, { hours: 'all' })
    expect([report.dh.status, report.cep.status]).toEqual(['computed', 'computed'])
    hours = report.hours.energy
  }, 60000)
  const byHand = () => tankByHand({ hours, coldC: i => climate.hour('Th-BC', i).coldWaterC, tank, homes, tanks: 2, backup: true })

  it('warms the upper half of the tanks after the heat pump, by the equations of every hour', () => {
    let worked = 0
    for (const { i, hour, request, second, water } of byHand()) {
      near(2 * hour.storage.controllerRequestWh, request + second.request, `both thermostats in hour ${i}`, 1e-8)
      // The boiler has the power for all that the tanks ask.
      near(second.supplied, second.request, `boiler in hour ${i}`, 1e-7)
      hour.storage.zoneTemperaturesC.forEach((t, z) => near(t, water[z], `zone ${z + 1} in hour ${i}`, 1e-8))
      if (second.request > 0) worked++
    }
    expect(worked).toBeGreaterThan(300)
    expect(worked).toBeLessThan(8000)
  })

  it('burns the gas and uses the electricity of the equations in every hour', () => {
    const machine = prepareSharedAirWaterHeatPump(product), { generatorId, generationId, groupId } = machine, owner = { generatorId, generationId, groupId }
    let before = { runs: 0, waterC: 20, rooms: 0, circuitC: 20 }
    const seen = { both: 0, rooms: 0, waits: 0, summer: 0, restarts: 0, leftOut: 0 }
    for (const { i, hour, request, coilC, second } of byHand()) {
      const { outdoorC, heatingAuthorized: season, airWater, gasWh, electricityWh } = hour, rate = 6 * tank.volume
      const power = sampleSharedEcsFullLoadPoint(machine, outdoorC, coilC).availableFullLoadPowerPerMachine
      const pump = calculateSharedAirWaterHeatPumpHour(machine, { ...owner, endHour: i + 1, outdoorAirC: outdoorC, ecsOnly: !season,
        ecs: { ...owner, service: 'ECS', storageAssemblyId: 'tanks', requestedEnergyIncludingCarry: 2 * request, downstreamWaterC: coilC + Math.min(request, power) / rate, authorized: true },
        heating: { ...owner, service: 'HEATING', requestedEnergyIncludingCarry: homes * hour.services.heating.requestedWh, operatingWaterC: airWater.operatingWaterC, authorized: season } })
      // Nobody is home and the comfort temperature is asked: the heating restarts, and the boiler rests for the rooms (p. 670).
      const restarts = season && hour.heatingTargetC > residentialThCScenario(i).heating + 2.5
      // Its exchanger is in the third zone and gets at most half of the 20 kW for each tank.
      const { water, rooms, state } = boilerByHand({ season, restarts, airC: season ? 20 : 23, tankWh: 2 * second.request, tankC: second.coilC + Math.min(second.request, 10000) / rate,
        roomsWh: restarts ? 0 : pump.heating.remainingEnergy, roomsC: airWater.operatingWaterC, before })
      near(homes * gasWh.ecs, water.gas, `gas for the water in hour ${i}`, 1e-6)
      near(homes * gasWh.heating, rooms.gas, `gas for the rooms in hour ${i}`, 1e-6)
      near(homes * electricityWh.ecs, pump.ecs.consumedEnergy + water.electricity, `electricity for the water in hour ${i}`, 1e-6)
      near(homes * electricityWh.heating, pump.heating.consumedEnergy + rooms.electricity, `electricity for the rooms in hour ${i}`, 1e-6)
      near(homes * hour.services.heating.suppliedWh, pump.heating.suppliedEnergy + rooms.given, `heat for the rooms in hour ${i}`, 1e-6)
      near(homes * hour.services.heating.remainingWh, pump.heating.remainingEnergy - rooms.given, `heat asked again after hour ${i}`, 1e-6)
      before = state
      if (restarts && pump.heating.remainingEnergy > 0) seen.restarts++
      if (rooms.leftOut > 0) seen.leftOut++
      if (water.given > 0 && rooms.given > 0) seen.both++
      if (water.given === 0 && rooms.given > 0) seen.rooms++
      if (season && water.given + rooms.given === 0 && rooms.gas > 0) seen.waits++
      if (!season && water.given > 0) seen.summer++
    }
    const { leftOut, ...others } = seen
    for (const [kind, count] of Object.entries(others)) expect(count, kind).toBeGreaterThan(50)
    expect(leftOut, 'restarts of a warm boiler').toBeGreaterThan(0)
  })

  // AMB-381: full power for a part of the hour, and at rest the fuel is the loss itself (Eq. 1090).
  it('makes hot water at full load for a part of the summer hour in the closest calculation', async () => {
    const study = flats(pump => { small(pump, { machines: 2, tanks: 2 }) })
    const compared = await simulate(withEnergyProfile(study, 'hypotheses:hot-water-at-full-load'), { hours: 'all', indicators: ['dh', 'cep'] })
    const seen = { season: 0, summer: 0 }
    // The losses of the boiler reach the rooms, so the tanks of this year differ a little from those of the published one.
    for (const { i, hour, second } of tankByHand({ hours: compared.hours.energy, coldC: i => climate.hour('Th-BC', i).coldWaterC, tank, homes, tanks: 2, backup: true })) {
      const { gasWh, heatingAuthorized: season } = hour
      if (second.request <= 0) continue
      const waterC = Math.max(30, second.coilC + Math.min(second.request, 10000) / (6 * tank.volume)), full = Math.min(100, 87 + 0.2 * (70 - waterC))
      const given = 2 * second.request, runs = given / (20000 * full / 87), rest = season ? 0 : (1 - runs) * 200 * (Math.max(0, waterC - 23) / 30) ** 1.25
      near(homes * gasWh.ecs, given / (full / 100) / 1.11 + rest, `gas in hour ${i}`, 1e-6)
      seen[season ? 'season' : 'summer']++
    }
    for (const [kind, count] of Object.entries(seen)) expect(count, kind).toBeGreaterThan(50)
    expect(compared.dh.value).toBe(report.dh.value)
  }, 60000)

  // The fast calculation leaves out what the boiler uses at rest while the heating restarts (p. 670), and the library counts it (AMB-081).
  it('has the same DH and nearly the same Cep in the fast calculation', async () => {
    const fast = await loadFast()
    near(fast.dh(study).dh, report.dh.value, 'DH', 1e-8)
    near(fast.cep(study).cep, report.cep.value, 'Cep', 2e-3)
  })

  it('has its gas and its electricity in Cep and Cep,nr, each with its own factor', () => {
    const { electricityKWh, gasKWh, importedKWh } = report.finalEnergy.detail, sum = of => hours.reduce((total, hour) => total + of(hour), 0) / 1000
    near(gasKWh, sum(({ gasWh }) => gasWh.heating + gasWh.ecs), 'gas')
    near(importedKWh, electricityKWh + gasKWh, 'both')
    expect(gasKWh).toBeGreaterThan(100)
    // Each flat has 76 m². The uncooled flats get a fixed amount of electricity for cooling (§13.3).
    for (const { value, detail } of [report.cep, report.cepNr]) {
      const { cooling } = detail.regulatoryFinal.byCarrier.electricity.consumedByPost
      near(value, 2.3 * (electricityKWh / 76 + cooling) + 1 * gasKWh / 76, detail.indicator)
    }
  })
})

describe('equal homes behind one heat pump and boiler', () => {
  const alone = (pump, study) => { small(pump, { machines: 1, tanks: 1 }); delete pump.system.homes; delete pump.system.tanks; return study }
  const all = { machines: homes, tanks: homes, boilers: homes }

  it('have the results of one home with its own', async () => {
    const [own, together] = [await simulate(flats(alone), { hours: 'all' }), await simulate(flats(pump => small(pump, all)), { hours: 'all' })]
    for (const key of ['dh', 'cep', 'cepNr', 'finalEnergy']) near(together[key].value, own[key].value, key, 1e-8)
    for (const i of [30, 500, 4000, 8600]) {
      const [a, b] = [together, own].map(({ hours }) => hours.energy[i])
      for (const use of ['heating', 'ecs']) near(a.gasWh[use], b.gasWh[use], use, 1e-6)
    }
  }, 120000)

  it('are also calculated for a house, with the gas in its months', async () => {
    const study = globalThis.structuredClone(house)
    alone(pumpIn(study))
    const { cep, months, finalEnergy, dh } = await simulate(compileDeclaration(study, climate))
    expect([dh.status, cep.status]).toEqual(['computed', 'computed'])
    expect(finalEnergy.detail.annual.boilerBackup.workingHours.heating).toBeGreaterThan(100)
    near(finalEnergy.detail.monthly.reduce((sum, { boilerBackupGas }) => sum + boilerBackupGas.totalImported, 0) / 1000, finalEnergy.detail.gasKWh, 'months')
    expect(months).toHaveLength(12)
  }, 60000)

  it('are two zones like one building', async () => {
    const counts = [1, 3], equip = pump => small(pump, { machines: 2, tanks: 2 })
    const one = await simulate(flats(equip)), studies = zonesOnOneHeatPump(house, { change: equip, counts })
    const both = await simulateZones(studies.map(study => compileDeclaration(study, climate)))
    for (const zone of both.zones) for (const key of ['dh', 'cep', 'cepNr', 'finalEnergy']) near(zone[key].value, one[key].value, key, key === 'dh' ? 1e-7 : 1e-5)
    near(both.cep.value, one.cep.value, 'building', 1e-5)
  }, 120000)
})

describe('two zones that differ, behind one heat pump and boiler', () => {
  it('share its gas by what each asks, and together burn that of the whole boiler', async () => {
    const counts = [2, 3], equip = pump => small(pump, { machines: 2, tanks: 2, together: 5 }), studies = zonesOnOneHeatPump(house, { change: equip, counts, sizes: [1, 1.5] })
    const { zones } = await simulateZones(studies.map(study => compileDeclaration(study, climate)), { indicators: ['finalEnergy'], hours: 'all' })
    let compared = 0
    zones[0].hours.energy.forEach((first, i) => {
      const pair = [first, zones[1].hours.energy[i]]
      for (const use of ['heating', 'ecs']) {
        const [asked, gas] = [hour => hour.services[use].freshWh, hour => hour.gasWh[use]].map(of => pair.map((hour, zone) => counts[zone] * of(hour)))
        if (asked[0] + asked[1] === 0) continue
        near(gas[0], (gas[0] + gas[1]) * asked[0] / (asked[0] + asked[1]), `${use} in hour ${i}`)
        if (gas[0] + gas[1] > 0) compared++
      }
    })
    expect(compared).toBeGreaterThan(2000)
  }, 120000)

  it('are refused with different boilers', async () => {
    const studies = zonesOnOneHeatPump(house, { counts: [1, 3], change: (pump, i) => { small(pump, { machines: 2, tanks: 2 }); pump.system.boilerBackup.generator.nominalPower += i } })
    await expect(simulateZones(studies.map(study => compileDeclaration(study, climate)))).rejects.toMatchObject({ issues: [{ path: expect.stringMatching(/system\.boilerBackup$/) }] })
  })
})

it('warms the rooms with the losses of the boiler, but not from outside the heated volume', async () => {
  const at = async (position, standbyLoss) => (await simulate(flats(pump => {
    small(pump, { machines: 2, tanks: 2 })
    pump.system.storage.position = position
    Object.assign(pump.system.boilerBackup.generator, { location: position.kind === 'HEATED_VOLUME' ? 'HEATED_VOLUME' : 'UNHEATED', standbyLoss: { status: 'MEASURED', value: standbyLoss, source: 'test' } })
  }), { indicators: ['dh'] })).dh.value
  const inside = { kind: 'HEATED_VOLUME' }, cellar = { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 0.8 }
  expect(await at(inside, 2000)).toBeGreaterThan(await at(inside, 100))
  expect(await at(cellar, 2000)).toBe(await at(cellar, 100))
}, 120000)

describe('a gas boiler behind a heat pump is refused', () => {
  const boiler = change => pump => { small(pump, { machines: 2, tanks: 2 }); change(pump.system) }
  it.each([
    ['with the same order as the heat pump', ({ boilerBackup }) => { boilerBackup.heatingPriority = { heatPump: 1, backup: 1 } }, /boilerBackup\.heatingPriority.*same order/],
    ['before the heat pump', ({ boilerBackup }) => { boilerBackup.heatingPriority = { heatPump: 2, backup: 1 } }, /boilerBackup\.heatingPriority.*after the heat pump/],
    ['without an order', ({ boilerBackup }) => { delete boilerBackup.heatingPriority }, /boilerBackup\.heatingPriority/],
    ['with a tank that it does not warm', system => { Object.assign(system.storage, { kind: 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK', productionType: 0, backup: 'NONE' }) }, /storage\.kind.*also warms the tank/],
    ['when only the tank names it', system => { delete system.boilerBackup }, /boilerBackup.*Describe the boiler/],
    ['with another name in the tank', ({ storage }) => { storage.backup.generatorId = 'other' }, /storage\.backup\.generatorId/],
    ['in another generation', ({ boilerBackup }) => { boilerBackup.generator.generationId = 'other' }, /generator\.generationId/],
    ['in another place than the tank', ({ boilerBackup }) => { boilerBackup.generator.location = 'UNHEATED' }, /generator\.location/],
    ['with an exchanger that is too high for its zone', ({ storage }) => { storage.backup.chargeExchanger.relativeHeight = 0.6 }, /relativeHeight/],
    ['without an efficiency', ({ boilerBackup }) => { delete boilerBackup.generator.nominalEfficiency }, /boilerBackup\.generator.*nominalEfficiency/],
    ['with an unknown field', ({ boilerBackup }) => { boilerBackup.colour = 'red' }, /boilerBackup\.colour/],
    ['with an unknown field in the tank', ({ storage }) => { storage.backup.nominalPowerW = 20000 }, /nominalPowerW/],
    ['beside an electric heater', system => { system.heatingBackup = { kind: 'DIRECT_JOULE_HEATING_BACKUP', generatorId: 'element', generationId: system.heatPump.generationId, groupId: system.heatPump.groupId, service: 'HEATING',
      nominalPowerW: 2000, identicalGenerators: 1, generationManagement: 'CASCADE', heatingPriority: { heatPump: 1, backup: 2 }, source: 'test', basis: 'REFERENCE_EQUIPMENT' } }, /heatingBackup.*electric/]
  ])('%s', async (_, change, reason) => {
    let found
    try { found = await simulate(flats(boiler(change)), { indicators: ['cep'] }) } catch (error) { found = { error: String(error), paths: error.inputPaths, issues: error.issues } }
    expect(found.cep?.status).not.toBe('computed')
    expect(JSON.stringify(found)).toMatch(reason)
  })

  it('that works on the ground', async () => {
    const ground = exampleGroundSource(), own = teachingClimate(siteOf(ground)), study = declaration(compile(ground, own)), pump = study.installation.components.find(({ system }) => system?.heatPump)
    addBoilerBehind(pump)
    const { cep } = await simulate(compileDeclaration(study, own), { indicators: ['cep'] })
    expect(cep.status).not.toBe('computed')
    expect(JSON.stringify(cep)).toMatch(/on the ground is not calculated/)
  })
})
