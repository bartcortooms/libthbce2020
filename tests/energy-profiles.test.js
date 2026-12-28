// The comparison of the year of the equipment under our own hypotheses. All values are invented.
import { describe, expect, it } from 'vitest'
import {
  closestToOfficialResults, compare, compile, compileDeclaration, declaration, energyProfileOf, exampleCombi, exampleHouse, explain, simulate,
  siteOf, teachingClimate, withEnergyProfile
} from 'libthbce2020'
import { calculateSharedAirWaterHeatPumpHour, prepareSharedAirWaterHeatPump, sampleSharedEcsFullLoadPoint } from '../dist/method/core/generation/shared-air-water-heat-pump.js'
import { flatsOf } from './flats-fixture.js'
import { tankByHand } from './tank-by-hand.js'
import { climate as heaterClimate, context, group, heater, outletsOf, studyWith, tapsOf } from './water-heater-groups.js'
import { prepareWaterHeatersHour } from '../dist/method/simulation/water-heaters-hour.js'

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
  const both = study => Promise.all([study, withEnergyProfile(study, perMachine)].map(each => year(each, { hours: 'all' })))

  it('counts once for each machine on one tank', async () => {
    const [published, compared] = await both(plant(2, 1)), product = prepareSharedAirWaterHeatPump(declaration(plant(2, 1)).installation.components.find(({ system }) => system?.heatPump).system.heatPump)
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
      return (await Promise.all([own, withEnergyProfile(own, allDay)].map(each => year(each)))).map(report => annualOf(report).carParks.lightingWh / area)
    }
    const [evening, weekdays, never, none] = await Promise.all([{ weekdays: [[0, 2]], weekend: [[0, 2]] }, { weekdays: [[0, 24]], weekend: [] }, { weekdays: [], weekend: [] }, 'NONE'].map(lit))
    // 1 W for each m² all year, and a fifth of it with detection. Of 261 weekdays, one loses an hour to summer time. A day of the weekend gets it back.
    near(evening[0], 365 * (22 + 2 * 0.2), 'two hours a day')
    near(weekdays[0], (261 * 24 - 1) * 0.2 + 104 * 24 + 1, 'weekdays')
    for (const [, compared] of [evening, weekdays]) near(compared, 8760 * 0.2, 'every hour')
    for (const pair of [never, none]) pair.forEach(each => near(each, 8760, 'no detection'))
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
