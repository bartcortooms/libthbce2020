// AMB-497: one substation of a heat network for the rooms and another for the hot water, by hand (Annexe III §8.28, pp. 670 and 675). The files are invented.
import { describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleCombi, importRseeEnergy, importRseeGroups, importRseeZones, simulate, simulateGroups, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { calculateSharedHeatGeneratorHour, prepareSharedHeatGenerator } from '../dist/method/core/generation/shared-heat-generator.js'
import { flatsOf, onHeatNetwork } from './flats-fixture.js'
import { codes, component, onFirstPlant, onNetwork, onNetworkWithoutTank, onOneBoiler, replaced, substationsApart, together } from './rsee-homes.js'

const near = (found, wanted, name, precision = 1e-8) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
/** For the hot water: 8 kW of class 4, so H = 3.5 · 0.008^(1/3) = 0.7 W/K. */
const forWater = { network: 'LOW_TEMPERATURE_WATER', insulationClass: 4, count: 1, nominalPower: 8000 }
/** For the rooms: 27 kW of class 3, so H = 4 · 0.027^(1/3) = 1.2 W/K. */
const generator = { kind: 'HEAT_NETWORK_SUBSTATION', service: 'HEATING_AND_ECS', network: 'LOW_TEMPERATURE_WATER', insulationClass: 3, count: 1, nominalPower: 27000, renewableShare: 0.6, location: 'UNHEATED',
  hotWaterSubstation: forWater, generatorId: 'substation', generationId: 'plant', groupId: 'group', source: 'test', basis: 'REFERENCE_EQUIPMENT' }

describe('an hour of both', () => {
  const service = (requestedEnergyIncludingCarry, waterTemperatureC) => ({ requestedEnergyIncludingCarry, waterTemperatureC })
  const run = (heatingEnabled, ecs, rooms) => calculateSharedHeatGeneratorHour(prepareSharedHeatGenerator(generator), { endHour: 1, heatingEnabled, ecsEnabled: true, ambientTemperatureC: 15, hotWaterAmbientC: 17,
    ecs: service(ecs, 60), heating: service(rooms, 50) })
  // Eq. 1475: 0.6 · 105 + 0.4 · 60 = 87 °C for the water and 83 °C for the rooms.
  const [waterLoss, roomsLoss] = [0.7 * (87 - 17), 1.2 * (83 - 15)]

  it('gives each its whole hour and its own losses', () => {
    const winter = run(true, 10000, 27000)
    near(winter.ecs.networkEnergy, 8000 + waterLoss, 'hot water, up to 8 kW')
    near(winter.ecs.remainingEnergy, 2000, 'left over')
    near(winter.heating.networkEnergy, 27000 + roomsLoss, 'the rooms, which keep the whole hour')
    near(winter.thermalLossEnergy, waterLoss + roomsLoss, 'losses of both')
    expect([winter.componentAmbientEnergy, winter.auxiliaryEnergy]).toEqual([0, 0])
  })
  it('loses heat for the hot water without any demand, and for the rooms only while they may be heated', () => {
    const winter = run(true, 0, 0), summer = run(false, 0, 0)
    near(winter.ecs.networkEnergy, waterLoss, 'hot water in winter')
    near(winter.heating.networkEnergy, roomsLoss, 'rooms in winter')
    near(summer.ecs.networkEnergy, waterLoss, 'hot water in summer')
    expect(summer.heating.networkEnergy).toBe(0)
  })
  it.each([['count', 0], ['nominalPower', 0], ['network', 'ICE'], ['insulationClass', 5], ['renewableShare', 0.2]])('names a wrong %s: %s', (key, value) => {
    expect(() => prepareSharedHeatGenerator({ ...generator, hotWaterSubstation: { ...forWater, [key]: value } })).toThrow(`substation.hotWaterSubstation.${key}`)
  })
})

describe('a year of four flats', () => {
  const homes = 4, climate = teachingClimate(siteOf(exampleCombi())), house = () => declaration(compile(exampleCombi(), climate))
  const flats = hotWaterSubstation => compileDeclaration(onHeatNetwork(flatsOf(house(), homes), ({ installation }) => {
    installation.homes = homes
    installation.unheatedBufferFactor = 0.5
    Object.assign(installation.generator, { location: 'UNHEATED', ...(hotWaterSubstation && { hotWaterSubstation }) })
  }), climate)

  it('takes from the network what both give and lose', async () => {
    const report = await simulate(flats({ ...forWater, nominalPower: 64000 }), { hours: 'all' }), { ecsOperatingWaterC } = declaration(flats()).installation.components.find(({ kind }) => kind === 'HEAT_NETWORK_SUBSTATION').installation
    expect([report.dh.status, report.cep.status, report.cepNr.status]).toEqual(['computed', 'computed', 'computed'])
    let winter = 0, summer = 0
    for (const [i, hour] of report.hours.energy.entries()) {
      // H = 3.5 · 0.064^(1/3) = 1.4 W/K. Page 670: 23 °C all year in the heated volume for a generation that never heats, half of it here and half the air outdoors.
      const airC = 0.5 * climate.hour('Th-BC', i).outdoorC + 0.5 * 23
      near(homes * hour.networkHeatWh.ecs, homes * hour.services.ecs.suppliedWh + 1.4 * (63 + 0.4 * ecsOperatingWaterC - airC), `hot water in hour ${i}`)
      if (hour.heatingAuthorized) winter++
      else { near(hour.networkHeatWh.heating, 0, `rooms in hour ${i}`); summer++ }
    }
    expect([winter > 1000, summer > 1000]).toEqual([true, true])
    const { heating, ecs } = report.finalEnergy.detail.annual.networkHeat.consumed
    near(report.cep.value - report.cepNr.value, 0.6 * (heating + ecs) / report.cep.detail.referenceSurface.value / 1000, 'the renewable part')
    // The one for hot water adds its losses, and the rooms ask for the same.
    const one = (await simulate(flats(), { indicators: ['finalEnergy'] })).finalEnergy.detail.annual.networkHeat.consumed
    expect(ecs).toBeGreaterThan(one.ecs)
    expect(heating).toBeGreaterThan(one.heating)
    expect((heating + ecs) / (one.heating + one.ecs)).toBeLessThan(1.05)
  }, 60000)
})

describe('in a study file', () => {
  const read = (xml, given) => importRseeEnergy(substationsApart(xml, given)), site = given => teachingClimate(siteOf(given))
  const sorts = [['without a tank', given => onNetworkWithoutTank(4, given)], ['with a tank', given => onNetwork(4, given)]]

  it.each(sorts.flatMap(([name, xml]) => [true, false].map(inside => [name, inside, xml])))('are read %s, among the heated rooms: %s', async (_, inside, xml) => {
    const { declaration: own, summer, mapped, blockers } = read(xml({ inside }))
    expect([codes(summer.blockers), codes(blockers)]).toEqual([[], []])
    expect(codes(mapped)).toEqual(expect.arrayContaining(['HEAT_NETWORK', 'HOT_WATER_SUBSTATION', 'RADIATORS']))
    expect(component(own, 'boiler').installation.generator).toMatchObject({ nominalPower: 40000, insulationClass: 2, count: 1, location: inside ? 'HEATED_VOLUME' : 'UNHEATED', renewableShare: 0.4,
      hotWaterSubstation: { network: 'HIGH_TEMPERATURE_WATER', insulationClass: 3, count: 1, nominalPower: 64000 } })
    const both = await simulate(compileDeclaration(own, site(own)), { indicators: ['dh', 'cep'] }), one = importRseeEnergy(xml({ inside })).declaration
    const single = await simulate(compileDeclaration(one, site(one)), { indicators: ['dh', 'cep'] })
    expect([both.dh.status, both.cep.status]).toEqual(['computed', 'computed'])
    // Equal heat and a little more losses.
    expect(Math.abs(both.dh.value - single.dh.value) / single.dh.value).toBeLessThan(0.01)
    expect(both.cep.value).toBeGreaterThan(single.cep.value)
    expect(both.cep.value / single.cep.value).toBeLessThan(1.05)
  }, 120000)

  it('takes a substation for both uses as one for hot water when its generation heats no rooms', () => {
    expect(read(onNetworkWithoutTank(4), { service: 4 }).declaration.installation).toEqual(read(onNetworkWithoutTank(4)).declaration.installation)
  })

  it.each([
    ['that stand in two places', { generation: { Pos_Gen: 0 } }], ['with one for the rooms that says it heats water too', { rooms: { Id_Fou_Gen: 4 } }], ['without a number', { rooms: { Rdim: 0 } }], ['without a power', { rooms: { P_Ess: 0 } }]
  ])('are refused %s', (_, given) => {
    const { declaration: own, blockers } = read(onNetworkWithoutTank(4), given)
    expect([own, blockers.length > 0]).toEqual([undefined, true])
  })
  it('are refused beside another generation of the building', () => {
    const more = replaced(substationsApart(onNetworkWithoutTank(4)), '</Generation_Collection>', '<Generation><Index>9</Index><Id_Bat>1</Id_Bat><Pos_Gen>1</Pos_Gen></Generation></Generation_Collection>')
    expect(importRseeEnergy(more).declaration).toBeUndefined()
  })

  it('may serve two zones or two groups', async () => {
    const zoned = substationsApart(onOneBoiler(onNetworkWithoutTank(2), onNetworkWithoutTank(3, { crossed: false }))), { zones } = importRseeZones(zoned)
    for (const { summer, blockers } of zones) expect([codes(summer.blockers), codes(blockers)]).toEqual([[], []])
    const climate = site(zones[0].declaration), report = await simulateZones(zones.map(zone => compileDeclaration(zone.declaration, climate)), { indicators: ['cep'] })
    expect(report.cep.status).toBe('computed')
    const [pair] = importRseeGroups(substationsApart(onFirstPlant(together(onNetworkWithoutTank(2), onNetworkWithoutTank(3))))).zones
    for (const { summer, blockers } of pair.energy) expect([codes(summer.blockers), codes(blockers)]).toEqual([[], []])
    expect((await simulateGroups(pair.energy.map(({ declaration: own }) => compileDeclaration(own, climate)), { indicators: ['cep'], ...pair.options })).cep.status).toBe('computed')
  }, 240000)
})
