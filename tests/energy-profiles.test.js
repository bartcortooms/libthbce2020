// The comparison of the year of the equipment under our own hypotheses. All values are invented.
import { describe, expect, it } from 'vitest'
import {
  closestToOfficialResults, compare, compile, compileDeclaration, declaration, energyProfileOf, exampleCombi, exampleFloorPv, exampleGasWater, exampleHouse, explain, simulate,
  siteOf, teachingClimate, withComfortProfile, withEnergyProfile
} from 'libthbce2020'
import { calculateSharedBoilersHour, prepareSharedNaturalGasCondensingBoiler } from '../dist/method/core/generation/shared-natural-gas-condensing-boiler.js'
import { calculateSharedAirWaterHeatPumpHour, prepareSharedAirWaterHeatPump, sampleSharedEcsFullLoadPoint } from '../dist/method/core/generation/shared-air-water-heat-pump.js'
import { prepareAirWaterHeatPump } from '../dist/method/core/generation/air-water-heat-pump.js'
import { prepareInstantaneousNaturalGasWaterHeater } from '../dist/method/core/generation/instantaneous-natural-gas-water-heater.js'
import { photovoltaicInverterEfficiency, prepareBuildingPhotovoltaic } from '../dist/method/core/generation/photovoltaic-field.js'
import { calculateNaturalGasCondensingBoilerHour, prepareNaturalGasCondensingBoiler } from '../dist/method/core/generation/natural-gas-condensing-boiler.js'
import { addBoilerBehind, flatsOf, pumpIn } from './flats-fixture.js'
import { tankByHand } from './tank-by-hand.js'
import { climate as heaterClimate, context, group, heater, outletsOf, studyWith, tapsOf } from './water-heater-groups.js'
import { prepareWaterHeatersHour } from '../dist/method/simulation/water-heaters-hour.js'
import { prepareDirectJouleTankHour } from '../dist/method/simulation/dh-direct-joule-tank-hour.js'
import { startYear } from '../dist/fast-inputs.js'
import { loadFast } from '../fast/index.js'

const cold = 'hypotheses:cold-water-in-tank', noHalls = 'hypotheses:no-hall-light', storeys = 'hypotheses:air-between-storeys'
const perMachine = 'hypotheses:hot-water-time-per-machine'
const allDay = 'hypotheses:car-park-detection', earlier = 'hypotheses:cold-water-in-tank+no-hall-light+air-between-storeys+hot-water-time-per-machine'
const every = earlier + '+car-park-detection'
const climate = teachingClimate(siteOf(exampleHouse('air-water')))
const near = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(1e-8 * Math.max(1, Math.abs(wanted)))
const year = (study, options) => simulate(study, { indicators: ['finalEnergy'], ...options })
const annualOf = report => report.finalEnergy.detail.annual
const homes = 4
const loop = { kind: 'LOOP', homes, heatedLength: 60, outsideLength: 10, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 40 }
const tank = { volume: 500, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 2.4, chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 },
  controller: { baseSensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } } }

/** Four flats on one tank with a loop: behind a boiler or behind a heat pump. */
const behind = {
  boiler: () => {
    const study = flatsOf(declaration(compile(exampleCombi(), climate)), homes)
    const { installation, hotWater } = study.installation.components.find(({ kind }) => kind === 'NATURAL_GAS_CONDENSING_COMBI_BOILER')
    delete installation.ecsOperatingWaterC
    delete installation.ecsOperatingWaterSource
    Object.assign(installation, { homes, tank: { ...tank, tankId: 'tank', count: 1, maximumTemperature: 363.15 } })
    hotWater.declaration.primaryNetwork = loop
    for (const equipment of [study.scenario.equipment, study.actualEquipment]) equipment.domesticHotWater = 'GAS_BOILER_STORAGE'
    return study
  },
  'heat pump': () => {
    const study = flatsOf(declaration(compile(exampleHouse('air-water'), climate)), homes)
    const pump = study.installation.components.find(({ kind }) => kind.endsWith('SHARED_AIR_WATER_HEAT_PUMP'))
    Object.assign(pump.system, { homes, tanks: 1 })
    pump.system.heatPump.heating.identicalMachines = 2
    Object.assign(pump.system.storage, tank)
    pump.system.secondary.primaryNetwork = loop
    delete pump.start.thc.connected.storage
    return study
  }
}

describe('a tank refilled with cold water alone', () => {
  it.each(Object.keys(behind))('has the water of the equations in every hour, behind a %s', async kind => {
    const study = compileDeclaration(behind[kind](), climate)
    const [published, compared] = await Promise.all([study, withEnergyProfile(study, cold)].map(each => year(each, { hours: 'all' })))
    const hours = compared.hours.energy
    for (const { i, hour, asked, request, water } of tankByHand({ hours, coldC: i => climate.hour('Th-BC', i).coldWaterC, tank, homes, refilledCold: true })) {
      near(homes * hour.services.ecs.requestedWh, asked, `asked in hour ${i}`)
      near(homes * hour.storage.controllerRequestWh, request, `thermostat in hour ${i}`)
      hour.storage.zoneTemperaturesC.forEach((t, z) => near(t, water[z], `zone ${z + 1} in hour ${i}`))
    }
    // The loop loses the same heat. The coil is in colder water, so the plant works better.
    const [before, after] = [published, compared].map(annualOf)
    expect(after.hotWaterLoop).toEqual(before.hotWaterLoop)
    expect(compared.finalEnergy.value).toBeLessThan(published.finalEnergy.value)
  }, 60000)

  it('works for the tanks of heat pump water heaters too, and changes nothing without a loop', async () => {
    const study = network => {
      const own = heater('a', { litres: 300, tanksPerHome: 0.5 })
      return compileDeclaration(studyWith(group(tapsOf(outletsOf(homes, 1)), { ...own, secondary: { ...own.secondary, primaryNetwork: network } })), heaterClimate)
    }
    const pair = network => Promise.all([study(network), withEnergyProfile(study(network), cold)].map(each => year(each)))
    const [published, compared] = await pair(loop), [without, same] = await pair('NONE')
    expect(annualOf(compared).electricity.consumed.ecs).toBeLessThan(annualOf(published).electricity.consumed.ecs)
    expect(annualOf(same)).toEqual(annualOf(without))
  }, 60000)
})

describe('the time that hot water takes from the heating', () => {
  const plant = (machines, tanks) => {
    const study = behind['heat pump'](), { system } = study.installation.components.find(({ kind }) => kind.endsWith('SHARED_AIR_WATER_HEAT_PUMP'))
    system.tanks = tanks
    system.heatPump.heating.identicalMachines = machines
    return compileDeclaration(study, climate)
  }
  const both = (study, more = {}) => Promise.all([study, withEnergyProfile(study, perMachine)].map(each => year(each, { hours: 'all', ...more })))

  it('counts once for each machine on one tank', async () => {
    const [published, compared] = await both(plant(2, 1), { indicators: ['finalEnergy', 'cep'] }), product = prepareSharedAirWaterHeatPump(declaration(plant(2, 1)).installation.components.find(({ system }) => system?.heatPump).system.heatPump)
    const { generatorId, generationId, groupId } = product, owner = { generatorId, generationId, groupId }, seen = { shared: 0, none: 0 }
    // The hours of a year under the rule, with the heat that the machines could give in the time that is left.
    const hours = compared.hours.energy
    for (const { i, hour: { outdoorC, heatingAuthorized, airWater }, request, coilC } of tankByHand({ hours, coldC: i => climate.hour('Th-BC', i).coldWaterC, tank, homes })) {
      if (!heatingAuthorized || !request || !airWater.requestedWh) continue
      const without = calculateSharedAirWaterHeatPumpHour(product, { ...owner, endHour: i + 1, outdoorAirC: outdoorC, ecsOnly: false,
        ecs: { ...owner, service: 'ECS', storageAssemblyId: 'tank', requestedEnergyIncludingCarry: 0, downstreamWaterC: 50, authorized: true },
        heating: { ...owner, service: 'HEATING', requestedEnergyIncludingCarry: 1e9, operatingWaterC: airWater.operatingWaterC, authorized: true } })
      // The coil passes six W/K for each litre of the tank. Both machines warm it.
      const powerAt = waterC => sampleSharedEcsFullLoadPoint(product, outdoorC, waterC).availableFullLoadPowerPerMachine, waterC = coilC + Math.min(request, 2 * powerAt(coilC)) / (6 * tank.volume)
      const load = Math.min(1, request / 2 / powerAt(waterC)), most = without.heating.suppliedEnergy * Math.max(0, 1 - 2 * load)
      near(homes * airWater.suppliedWh, Math.min(homes * airWater.requestedWh, most), `heat for the rooms in hour ${i}`)
      seen[most > 0 ? 'shared' : 'none']++
    }
    expect(seen.shared).toBeGreaterThan(200)
    expect(seen.none).toBeGreaterThan(20)
    expect(annualOf(compared)).not.toEqual(annualOf(published))
    // The fast calculation starts without the heat of a loop from before the first hour (AMB-195). The rule changes this Cep by 5.
    const fast = await loadFast()
    for (const [study, { cep }] of [[plant(2, 1), published], [withEnergyProfile(plant(2, 1), perMachine), compared]]) expect(Math.abs(fast.cep(study).cep - cep.value)).toBeLessThan(1e-3)
  }, 60000)

  it('changes nothing for one machine, or one on each tank', async () => {
    for (const [machines, tanks] of [[1, 1], [2, 2]]) {
      const [published, compared] = await both(plant(machines, tanks))
      expect(annualOf(compared)).toEqual(annualOf(published))
    }
  }, 60000)
})

describe('the other rules', () => {
  it('leave out the light of halls and stairs, and that alone', async () => {
    const study = compileDeclaration(flatsOf(declaration(compile(exampleHouse('electric'), climate)), homes), climate)
    const [published, compared] = (await Promise.all([study, withEnergyProfile(study, noHalls)].map(each => year(each)))).map(annualOf)
    expect(compared).not.toHaveProperty('commonParts')
    const { lighting, ...rest } = published.electricity.consumed, { lighting: without, ...same } = compared.electricity.consumed
    near(without, lighting - published.commonParts.lightingWh, 'lighting')
    expect(same).toEqual(rest)
  }, 60000)

  it('let presence detection control the light of a car park at every hour, as soon as it has hours', async () => {
    const lit = async presenceDetection => {
      const study = declaration(compile(exampleHouse('electric'), climate))
      const park = { id: 'park', position: 'INTERIOR', use: 'DWELLINGS', places: 10, levels: 1, lighting: { installedPowerW: 1000, presenceDetection, whenClosed: 'ON' }, ventilation: 'NONE' }
      Object.assign(study.installation.house.thc.installedUses, { parkingLighting: 'CAR_PARK', carParks: { projectReferenceAreaM2: 1000, parks: [park] } })
      const own = compileDeclaration(study, climate), area = study.building.regulatoryReferenceSurface.value
      return [...(await Promise.all([own, withEnergyProfile(own, allDay)].map(each => year(each)))).map(report => annualOf(report).carParks.lightingWh / area), own]
    }
    const [evening, weekdays, never, none] = await Promise.all([{ weekdays: [[0, 2]], weekend: [[0, 2]] }, { weekdays: [[0, 24]], weekend: [] }, { weekdays: [], weekend: [] }, 'NONE'].map(lit))
    // 1 W for each m² all year, and a fifth of it with detection. Of 261 weekdays, one loses an hour to summer time. A day of the weekend gets it back.
    near(evening[0], 365 * (22 + 2 * 0.2), 'two hours a day')
    near(weekdays[0], (261 * 24 - 1) * 0.2 + 104 * 24 + 1, 'weekdays')
    for (const [, compared] of [evening, weekdays]) near(compared, 8760 * 0.2, 'every hour')
    for (const pair of [never, none]) pair.slice(0, 2).forEach(each => near(each, 8760, 'no detection'))
    // The fast calculation has the same ranges, up to midnight.
    const cep = (await loadFast()).cep, [light, unlit] = [weekdays, none].map(([, , own]) => cep(own).bought.lighting)
    near(unlit - light, (none[0] - weekdays[0]) / 1000, 'fast')
  }, 60000)

  it('let air move between storeys from 3 m of zone height, in houses with their own heaters and with a heat pump', async () => {
    for (const house of ['electric', 'air-water']) {
      const pair = height => {
        const study = declaration(compile(exampleHouse(house), climate))
        study.building.zones[0].infiltrationGeometry.hZone = height
        const own = compileDeclaration(study, climate)
        return Promise.all([own, withEnergyProfile(own, storeys)].map(each => year(each)))
      }
      const [[low, lowCompared], [tall, tallCompared]] = await Promise.all([pair(2.9), pair(8)])
      expect(annualOf(lowCompared)).toEqual(annualOf(low))
      const heating = report => annualOf(report).electricity.consumed.heating
      expect(heating(tallCompared)).toBeGreaterThan(heating(tall))
    }
  }, 60000)
})

describe('the room of a heat pump water heater', () => {
  const own = heater('a', { litres: 270 }), system = group(tapsOf(outletsOf(1, 1)), { ...own, tank: { ...own.tank, standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK' } })
  delete system.tank.standingLossCoefficient

  it('is at 23 °C, and at 20 °C only under our own hypothesis', () => {
    // Table 282, other tanks, and Eq. 1768: 0.189 · V^0.55 kWh a day over 45 K. The first water has 50 °C.
    const loss = room => 0.189 * 270 ** 0.55 * 1000 / (45 * 24) * (50 - room)
    for (const [room20C, room] of [[false, 23], [true, 20]]) {
      const prepared = prepareWaterHeatersHour(system, 'TH_C', context, { room20C })
      const { tank: { standingLossEnergy }, ambient } = prepared.evaluate({ endHour: 1, previous: prepared.initialCheckpoint(), coldWaterBasis: 'SITE_CORRECTED',
        coldWater: { endHour: 1, temperature: 10 }, meanAirTemperature: 293.15, outdoorAirC: 7 })
      expect(ambient).toBeCloseTo(273.15 + room, 10)
      expect(standingLossEnergy, `${room} °C`).toBeCloseTo(loss(room), 6)
    }
  })

  it('changes the hot water of a whole year a little, alone and in the calculation closest to official results', async () => {
    const study = compileDeclaration(studyWith(system), heaterClimate), run = profile => year(withEnergyProfile(study, profile))
    const reports = await Promise.all(['published', 'hypotheses:tank-room', 'closest'].map(run))
    for (const report of reports) expect(report.finalEnergy.status).toBe('computed')
    const [published, alone, closest] = reports.map(report => annualOf(report).electricity.consumed.ecs)
    // The tank loses 3 K more in every hour, and the machine gives more than 1 Wh of heat for each Wh of electricity.
    expect(alone).toBeGreaterThan(published)
    expect(alone - published).toBeLessThan(0.189 * 270 ** 0.55 * 1000 / 45 * 3 * 365)
    expect(closest).toBeGreaterThan(published)
  }, 60000)
})

describe('the room of a tank with only an electric element', () => {
  const study = compile(exampleHouse('electric'), climate), { system } = declaration(study).installation.components.find(({ kind }) => kind === 'DIRECT_JOULE_TANK_HOT_WATER')

  it('is at 23 °C, and at 20 °C only under our own hypothesis', () => {
    const room = [false, true].map(room20C => {
      const prepared = prepareDirectJouleTankHour(system, 'TH_C', { group: { area: 76 }, usage: 1 }, room20C), previous = prepared.initialCheckpoint()
      const { tank } = prepared.evaluate({ endHour: 1, previous, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour: 1, temperature: 10 }, meanAirTemperature: 293.15 })
      return { loss: tank.standingLossEnergy, start: previous.previousSensorLoss }
    })
    // The first water has 50 °C, so 27 K become 30 K. The start is that of the declaration, at 23 °C.
    expect(room[1].loss / room[0].loss).toBeCloseTo(30 / 27, 9)
    expect(room[1].start).toBe(room[0].start)
  })

  it('keeps 23 °C in the indoor part of the air outside the heated volume', () => {
    // b = 0.4 at 5 °C outdoors: 0.4 × 5 + 0.6 × 23 = 15.8 °C, so 34.2 K below the first water. In the rooms 27 K.
    const place = { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 0.4 }, outside = { ...system, location: { ...place, source: 'test' }, secondary: { ...system.secondary, outsidePipe: { length: 1 } }, tank: { ...system.tank, position: place } }
    const lossOf = (tank, room20C) => {
      const prepared = prepareDirectJouleTankHour(tank, 'TH_C', { group: { area: 76 }, usage: 1 }, room20C)
      return prepared.evaluate({ endHour: 1, previous: prepared.initialCheckpoint(), coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour: 1, temperature: 10 }, meanAirTemperature: 293.15, outdoorAirC: 5 }).tank.standingLossEnergy
    }
    expect(lossOf(outside, true)).toBe(lossOf(outside, false))
    expect(lossOf(outside, true) / lossOf(system, false)).toBeCloseTo(34.2 / 27, 9)
  })

  it('is one that the calculation closest to official results starts a year with', () => {
    expect(() => startYear(withEnergyProfile(study, 'closest'), 'cep')).not.toThrow()
  })
})

describe('what the equipment gets without data of the maker', () => {
  it('gives a gas water heater no loss at rest that nobody declared', async () => {
    const study = compile(exampleGasWater(), climate), { generator } = declaration(study).installation.components.find(({ kind }) => kind === 'STANDALONE_GAS_WATER_HEATER').installation
    const rule = 'OWN_HYPOTHESIS:GAS_HEATER_WITHOUT_DEFAULT_LOSS', lossOf = (standbyLossAt30, hypothesis) => prepareInstantaneousNaturalGasWaterHeater({ ...generator, standbyLossAt30 }, hypothesis).standbyLossAt30
    // Eq. 1123 and Table 127: 1.5 % of 21 kW.
    const unknown = { status: 'SOURCE_DEFAULT', source: 'test' }, known = { status: 'ACTUAL', powerW: 80, source: 'test' }
    expect([lossOf(unknown), lossOf(unknown, rule), lossOf(known), lossOf(known, rule)]).toEqual([315, 0, 80, 80])
    const [published, compared] = (await Promise.all([study, withEnergyProfile(study, 'hypotheses:no-gas-default-loss')].map(each => year(each)))).map(annualOf)
    const gas = annual => JSON.stringify(annual.naturalGas ?? annual)
    expect(gas(compared)).not.toBe(gas(published))
  }, 60000)

  it('lets a gas boiler make hot water at full load outside the heating season', async () => {
    const owner = { generatorId: 'boiler', generationId: 'gas', groupId: 'home' }, measured = value => ({ status: 'MEASURED', value, source: 'test' })
    const certified = valuePercentPCS => ({ status: 'CERTIFIED', valuePercentPCS, source: 'test' }), rested = { suppliedEnergy: 0, waterTemperatureC: 20, runtimeRatio: 0 }
    const product = { ...owner, kind: 'NATURAL_GAS_CONDENSING_BOILER', fuel: 'NATURAL_GAS', technology: 'CONDENSING', service: 'HEATING_AND_ECS', count: 1, productId: 'test', source: 'test',
      basis: 'ACTUAL_DECLARATION', location: 'HEATED_VOLUME', nominalPower: 20000, intermediatePower: 6000, nominalEfficiency: certified(88), intermediateEfficiency: certified(97),
      standbyLoss: measured(40), standbyAuxiliary: measured(4), intermediateAuxiliary: measured(30), nominalAuxiliary: measured(50), wallLossCategory: 2 }
    const hour = (hypothesis, heatingEnabled) => calculateSharedBoilersHour(prepareSharedNaturalGasCondensingBoiler(product, hypothesis), { ...owner, endHour: 1, heatingEnabled, ecsEnabled: true,
      ambientTemperatureC: 20, ecs: { requestedEnergyIncludingCarry: 1000, waterTemperatureC: 50 }, heating: { requestedEnergyIncludingCarry: 0, waterTemperatureC: 50 }, previous: { ...owner, endHour: 0, ecs: rested, heating: rested } }).ecs
    const rule = 'OWN_HYPOTHESIS:HOT_WATER_AT_FULL_LOAD', time = 1000 / (20000 * 92 / 88), printed = hour(undefined, false), compared = hour(rule, false)
    // Eq. 1078: 88 + 0.2 × (70 − 50) = 92 %. Eq. 1080 with water 30 K above the air: 40 W. The boiler rests for what is left of the hour, and then its fuel is its loss (Eq. 1090).
    near(compared.gasEnergy, 1000 / 0.92 / 1.11 + (1 - time) * 40, 'gas at full load')
    near(compared.auxiliaryEnergy, time * 50 + (1 - time) * 4, 'electricity at full load')
    // Eqs. 1079, 1086 and 1092 as printed: 97 + 0.2 × (33 − 50) = 93.6 % for 1000 Wh of the 6000 × 93.6 / 97.
    near(printed.gasEnergy, (1000 / 0.936 + (1 - 1000 / (6000 * 93.6 / 97)) * 40) / 1.11, 'gas as printed')
    // In the season both are the same: the rest of the hour belongs to heating (AMB-098).
    expect(hour(rule, true)).toEqual(hour(undefined, true))
    const study = compile(exampleCombi(), climate), [asPrinted, atFullLoad] = (await Promise.all([study, withEnergyProfile(study, 'hypotheses:hot-water-at-full-load')].map(each => year(each)))).map(report => annualOf(report).sharedGas.consumed)
    expect(atFullLoad.ecs / asPrinted.ecs).toBeGreaterThan(1.01)
    expect(atFullLoad.ecs / asPrinted.ecs).toBeLessThan(1.05)
  }, 60000)

  it('lets the electricity of a boiler follow one line from rest to full load', async () => {
    const owner = { generatorId: 'boiler', generationId: 'gas', groupId: 'home' }, measured = value => ({ status: 'MEASURED', value, source: 'test' }), certified = valuePercentPCS => ({ status: 'CERTIFIED', valuePercentPCS, source: 'test' })
    const machine = { ...owner, kind: 'NATURAL_GAS_CONDENSING_BOILER', fuel: 'NATURAL_GAS', technology: 'CONDENSING', count: 1, productId: 'test', source: 'test', basis: 'ACTUAL_DECLARATION', location: 'HEATED_VOLUME',
      nominalPower: 20000, intermediatePower: 6000, nominalEfficiency: certified(88), intermediateEfficiency: certified(97), standbyLoss: measured(40), standbyAuxiliary: measured(4), intermediateAuxiliary: measured(70), nominalAuxiliary: measured(50), wallLossCategory: 2 }
    const rule = 'OWN_HYPOTHESIS:BOILER_ELECTRICITY_ON_ONE_LINE', rested = { suppliedEnergy: 0, waterTemperatureC: 20, runtimeRatio: 0 }
    // Eq. 1078 with water at 50 °C: 20000 × 92 / 88 W at most. Eq. 1137: 4 W at rest and 46 W more at full load. At part load, 6000 × 93.6 / 97 W, two lines give 70 W.
    const most = 20000 * 92 / 88, part = 6000 * 93.6 / 97
    for (const given of [1000, part, 12000]) {
      const combi = boiler => calculateSharedBoilersHour(boiler, { ...owner, endHour: 1, heatingEnabled: true, ecsEnabled: true, ambientTemperatureC: 20, ecs: { requestedEnergyIncludingCarry: 2000, waterTemperatureC: 50 },
        heating: { requestedEnergyIncludingCarry: given, waterTemperatureC: 50 }, previous: { ...owner, endHour: 0, ecs: rested, heating: rested } }).heating
      const alone = boiler => calculateNaturalGasCondensingBoilerHour(boiler, { ...owner, endHour: 1, enabled: true, requestedEnergyIncludingCarry: given, waterTemperatureC: 50, ambientTemperatureC: 20, previous: { ...owner, endHour: 0, suppliedEnergy: 0, waterTemperatureC: 20 } })
      const both = { ...machine, service: 'HEATING_AND_ECS' }, only = { ...machine, service: 'HEATING_ONLY' }
      const pairs = [[combi, h => prepareSharedNaturalGasCondensingBoiler(both, undefined, h), 1 - 2000 / most], [alone, h => prepareNaturalGasCondensingBoiler(only, h), 1]]
      for (const [hour, prepare, time] of pairs) {
        const published = hour(prepare()), compared = hour(prepare(rule))
        near(compared.auxiliaryEnergy, 4 * time + 46 * given / most, `one line for ${given} Wh`)
        expect(compared.gasEnergy).toBe(published.gasEnergy)
        expect(published.auxiliaryEnergy).toBeGreaterThan(compared.auxiliaryEnergy + 1)
      }
    }
    // For a year: a boiler for the rooms and the hot water, and one behind a heat pump. DH does not change.
    const pump = flatsOf(declaration(compile(exampleHouse('air-water'), climate)), homes)
    Object.assign(pumpIn(pump).system, { homes, tanks: 1 })
    Object.assign(pumpIn(pump).system.storage, tank)
    addBoilerBehind(pumpIn(pump))
    delete pumpIn(pump).start.thc.connected.storage
    for (const study of [compile(exampleCombi(), climate), compileDeclaration(pump, climate)]) {
      const [published, compared] = await Promise.all([study, withEnergyProfile(study, 'hypotheses:boiler-electricity')].map(each => simulate(each, { indicators: ['dh', 'cep'] })))
      expect(published.cep.status).toBe('computed')
      expect(compared.cep.value).not.toBe(published.cep.value)
      expect(Math.abs(compared.cep.value / published.cep.value - 1)).toBeLessThan(0.02)
      expect(compared.dh.value).toBe(published.dh.value)
    }
  }, 120000)

  describe('a condensing gas boiler, closest to official results', () => {
    const owner = { generatorId: 'boiler', generationId: 'gas', groupId: 'home' }, measured = value => ({ status: 'MEASURED', value, source: 'test' }), certified = valuePercentPCS => ({ status: 'CERTIFIED', valuePercentPCS, source: 'test' })
    const machine = { ...owner, kind: 'NATURAL_GAS_CONDENSING_BOILER', fuel: 'NATURAL_GAS', technology: 'CONDENSING', count: 1, productId: 'test', source: 'test', basis: 'ACTUAL_DECLARATION', location: 'HEATED_VOLUME',
      nominalPower: 20000, intermediatePower: 6000, nominalEfficiency: certified(88), intermediateEfficiency: certified(97), standbyLoss: measured(40), standbyAuxiliary: measured(4), intermediateAuxiliary: measured(30), nominalAuxiliary: measured(50), wallLossCategory: 2 }
    const rested = { suppliedEnergy: 0, waterTemperatureC: 20, runtimeRatio: 0 }

    it('warms the rooms with more of what it loses for hot water', () => {
      const hour = (heat, heating) => calculateSharedBoilersHour(prepareSharedNaturalGasCondensingBoiler({ ...machine, service: 'HEATING_AND_ECS' }, undefined, undefined, heat && { heat }), { ...owner, endHour: 1, heatingEnabled: true, ecsEnabled: true,
        ambientTemperatureC: 20, ecs: { requestedEnergyIncludingCarry: 1000, waterTemperatureC: 50 }, heating: { requestedEnergyIncludingCarry: heating, waterTemperatureC: 50 }, previous: { ...owner, endHour: 0, ecs: rested, heating: rested } })
      for (const heating of [0, 2000]) {
        const printed = hour(undefined, heating), compared = hour('OWN_HYPOTHESIS:BOILER_HEAT_BY_SERVICE', heating)
        // Table 121 gives 75 % at rest with a fan, and Table 122 30 % at work. Without heating all that the boiler loses belongs to hot water or to rest.
        const atRestShare = printed.ecs.thermalLossEnergy + (heating ? 0 : printed.heating.thermalLossEnergy)
        near(compared.componentAmbientEnergy - printed.componentAmbientEnergy, 0.45 * atRestShare, `heat to the rooms with ${heating} Wh of heating`)
        expect(atRestShare).toBeGreaterThan(50)
        expect(compared.ecs).toEqual(printed.ecs)
      }
    })

    it('follows its water and its load in another way', () => {
      const gas = (given, water, rules, lowest = {}) => calculateNaturalGasCondensingBoilerHour(prepareNaturalGasCondensingBoiler({ ...machine, ...lowest, service: 'HEATING_ONLY' }, undefined, rules), { ...owner, endHour: 1, enabled: true,
        requestedEnergyIncludingCarry: given, waterTemperatureC: water, ambientTemperatureC: 20, previous: { ...owner, endHour: 0, suppliedEnergy: 0, waterTemperatureC: 20 } }).gasEnergy
      const rules = { efficiency: 'OWN_HYPOTHESIS:BOILER_EFFICIENCY_IN_USE' }, full = 88 + 0.2 / 1.11 * (70 - 50), part = 97 + 0.2 / 1.11 * (33 - 50)
      // Half of the hour at 6000 W as entered, and half at rest with water 30 K above the air: 40 W over 88 % × 1.11.
      near(gas(3000, 50, rules), (3000 / (part / 100) + 0.5 * 40 / 0.9768) / 1.11, 'up to part load')
      // 6000 W above part load, of 20000 × full / 88 at most, less the 97 × 1.11 = 107.67 of the entered efficiency.
      near(gas(12000, 50, rules), 12000 / ((part + 6000 / (20000 * full / 88 - 107.67) * (full - part)) / 100) / 1.11, 'above part load')
      // Water of 25 °C, where the maker allows 24 °C.
      near(gas(6000, 25, rules, { lowestWaterC: 24 }), 6000 / ((97 + 0.2 / 1.11 * 8) / 100) / 1.11, 'cool water')
      expect(gas(6000, 25, undefined, { lowestWaterC: 24 })).toBe(gas(6000, 30))
      expect(gas(6000, 25, rules)).toBe(gas(6000, 30, rules))
    })

    it('changes the DH and the Cep of a house', async () => {
      const study = compile(exampleCombi(), climate), both = 'hypotheses:boiler-heat+boiler-efficiency+hot-water-at-full-load'
      const [published, compared] = await Promise.all([study, withComfortProfile(withEnergyProfile(study, both), both)].map(each => simulate(each, { indicators: ['dh', 'cep'] })))
      expect(compared.dh.value).toBeGreaterThan(published.dh.value)
      expect(Math.abs(compared.cep.value / published.cep.value - 1)).toBeLessThan(0.02)
      expect(compared.cep.value).not.toBe(published.cep.value)
    }, 60000)
  })

  it('gives a small heat pump on outdoor air at −7 °C the share of a large one', async () => {
    const study = compile(exampleHouse('air-water'), climate), { system } = declaration(study).installation.components.find(({ kind }) => kind.endsWith('SHARED_AIR_WATER_HEAT_PUMP'))
    const { heating } = system.heatPump, own = Object.fromEntries(['kind', 'generatorId', 'generationId', 'groupId', 'service', 'identicalMachines', 'idleRatio', 'compressor', 'limits'].map(key => [key, heating[key]]))
    const performance = { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 1000, nominalHeatingPowerAt7W: 2800 }
    const at = hypothesis => prepareAirWaterHeatPump({ ...own, performance }, hypothesis).usefulCop[1]
    // Eq. 1238: 0.8 × 3.5 at 7 °C and 32.5 °C. Table 151 has −15, −7, 2, 7 and 20 °C, and −15 follows from −7 by 0.8.
    const row = [[0.5 * 0.8, 0.5, 0.8, 1, 1.25], [0.6 * 0.8, 0.6, 0.8, 1, 1.25]].map(shares => shares.map(share => 2.8 * share))
    ;[at(), at('OWN_HYPOTHESIS:SMALL_HEAT_PUMP_IN_FROST')].forEach((found, i) => found.forEach((cop, j) => near(cop, row[i][j], `column ${j}`)))
    // AMB-720. Measured at 7 °C and 32.5 °C alone, a COP of 4: −7 °C takes its share of it.
    const certified = { meanWaterTemperaturesC: [32.5], airTemperaturesC: [7], cop: [[4]], absorbedPowerW: [[1000]], performanceStatus: [['CERTIFIED']], nominalHeatingPowerAt7W: 4000 }
    const measured = { kind: 'SOURCE_COMPLETE_MEASURED_HEATING', downstreamSelectionCount: 1, upstreamSelectionCount: 1, ...certified, measurementProvenance: { source: 'invented', basis: 'invented' } }
    const atMeasured = hypothesis => prepareAirWaterHeatPump({ ...own, performance: measured }, hypothesis).usefulCop[1].slice(0, 2)
    ;[[atMeasured(), [1.6, 2]], [atMeasured('OWN_HYPOTHESIS:SMALL_HEAT_PUMP_IN_FROST'), [1.92, 2.4]]].forEach(([found, cops]) => found.forEach((cop, j) => near(cop, cops[j], `measured, column ${j}`)))
  }, 60000)

  it('reads an unknown inverter at the listed loads, and takes the degrees of a tilt as radians', () => {
    const { installation } = declaration(compile(exampleFloorPv(), teachingClimate(siteOf(exampleFloorPv())))).installation.components.find(({ kind }) => kind === 'BUILDING_PHOTOVOLTAIC')
    const own = { ...installation, fields: [{ ...installation.fields[0], tiltDeg: 30, inverter: { ...installation.fields[0].inverter, efficiency: { kind: 'NO_INFORMATION' } } }] }
    const [published, compared] = [{}, { listedLoads: true, degreesAsRadians: true }].map(rules => prepareBuildingPhotovoltaic(own, rules)[0])
    const at = ({ inverterCurve }, loads) => loads.map(load => photovoltaicInverterEfficiency(inverterCurve, load))
    // The printed curve is 4.5 times the load up to 0.2. Between 0.1 (0.45) and 0.25 (0.90) the other one is straight.
    ;[[published, [0.225, 0.45, 0.675, 0.9, 0.9]], [compared, [0.225, 0.45, 0.6, 0.75, 0.9]]].forEach(([one, wanted]) =>
      at(one, [0.05, 0.1, 0.15, 0.2, 0.6]).forEach((found, i) => near(found, wanted[i], `load ${i}`)))
    near(published.skyFactor, (1 + Math.sqrt(3) / 2) / 2, '30 degrees')
    // cos 30 rad = cos(30 − 10π) = 0.1542514499
    near(compared.skyFactor, 1.1542514499 / 2, '30 radians')
    // Eq. 2367 takes Fr times a positive number off U1.
    expect(compared.u1).toBeGreaterThan(published.u1)
  })
})

it('takes the peak power as it was entered for an inverter of unknown power (AMB-237)', () => {
  const { installation } = declaration(compile(exampleFloorPv(), teachingClimate(siteOf(exampleFloorPv())))).installation.components.find(({ kind }) => kind === 'BUILDING_PHOTOVOLTAIC')
  const nominal = status => prepareBuildingPhotovoltaic({ ...installation, fields: installation.fields.map(field => ({ ...field, moduleCount: 8, peakPower: { status, valueW: 400 }, inverter: { ...field.inverter, acNominalPower: { kind: 'SOURCE_DEFAULT' } } })) })[0]
  // 0.8 × 8 × 400 W, whatever supports the 400 W. The panels themselves count with 320 W when they are only declared.
  for (const [status, watts] of [['CERTIFIED', 400], ['DECLARED', 320]]) {
    near(nominal(status).acNominalPowerW, 2560, status)
    near(nominal(status).calculation.peakPowerW, watts, status)
  }
})

describe('the day on which the season changes', () => {
  const change = (hours, key) => hours.flatMap((hour, i) => i && hour[key] !== hours[i - 1][key] ? [{ i, on: hour[key] }] : [])
  it('reaches the heaters 16 or 17 hours earlier, in the hour after the decision', async () => {
    const study = compile(exampleHouse('electric'), climate)
    const [published, compared] = (await Promise.all([study, withEnergyProfile(study, 'hypotheses:season-at-once')].map(each => year(each, { hours: 'all' })))).map(report => change(report.hours.energy, 'heatingAuthorized'))
    // 9 h legal time is 8 h UTC in winter and 7 h UTC in summer. The heaters wait for midnight UTC in the text.
    expect(published.length).toBeGreaterThan(1)
    for (const { i } of published) expect(i % 24).toBe(0)
    for (const { i } of compared) expect([7, 8]).toContain(i % 24)
    expect(compared[0].on).toBe(published[0].on)
    expect(published[0].i - compared[0].i).toBeGreaterThanOrEqual(16)
    expect(published[0].i - compared[0].i).toBeLessThanOrEqual(17)
  }, 60000)
})

describe('the comparison of the equipment', () => {
  it('is named with its results, their explanation and a comparison, and leaves DH alone', async () => {
    const study = compile(exampleHouse('electric'), climate)
    const [published, compared] = await Promise.all([study, withEnergyProfile(study, every)].map(each => simulate(each, { indicators: ['dh', 'finalEnergy', 'cep'] })))
    expect([published, compared].map(energyProfileOf)).toEqual(['published', every])
    expect(published.cep.detail).not.toHaveProperty('comparison')
    for (const key of ['finalEnergy', 'cep']) {
      expect(compared[key].detail.comparison.rules.map(({ id, status }) => [id, status])).toEqual(
        ['TANK_REFILLED_COLD', 'NO_HALL_LIGHT', 'AIR_BETWEEN_STOREYS', 'HOT_WATER_TIME_PER_MACHINE', 'CAR_PARK_DETECTED_ALL_DAY'].map(id => [id, 'OWN_HYPOTHESIS']))
      expect(explain(compared, key).notes.join(' ')).toContain('equation 1951')
      expect(explain(published, key).notes.join(' ')).not.toContain('hypothes')
    }
    expect(compared.dh.value).toBe(published.dh.value)
    expect(compare(published, compared).notes.join(' ')).toContain(`Energy profiles differ (published and ${every})`)
  }, 60000)

  it('goes with the declaration, comes off again, and is part of the calculation closest to official results', () => {
    const study = compile(exampleHouse('electric'), climate), saved = JSON.parse(JSON.stringify(declaration(withEnergyProfile(study, noHalls))))
    expect(saved.installation.house.thc.comparisonProfile).toBe(noHalls)
    expect(declaration(withEnergyProfile(compileDeclaration(saved, climate), 'published'))).toEqual(declaration(study))
    expect(declaration(closestToOfficialResults(study)).installation.house.thc.comparisonProfile).toBe('closest')
  })

  it('leaves out the year of the equipment when a study is for DH alone', async () => {
    const saved = declaration(compile(exampleHouse('electric'), climate))
    delete saved.installation.house.thc
    const closest = closestToOfficialResults(compileDeclaration(saved, climate)), { house } = declaration(closest).installation
    expect(house).not.toHaveProperty('thc')
    expect(house.dh.comfortProfile).toBeTruthy()
    expect((await simulate(closest, { indicators: ['dh'] })).dh.status).toBe('computed')
  }, 60000)

  it('refuses an unknown name, chosen or saved', async () => {
    const study = compile(exampleHouse('electric'), climate)
    expect(() => withEnergyProfile(study, 'halls')).toThrow('Choose published, closest, or "hypotheses:"')
    const saved = declaration(study)
    saved.installation.house.thc.comparisonProfile = 'halls'
    expect(JSON.stringify(await year(compileDeclaration(saved, climate)))).toContain('Unknown energy profile')
  })
})
