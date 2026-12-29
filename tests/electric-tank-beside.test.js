// AMB-345 to AMB-347: tanks that an electric element alone heats beside heat pump water heaters, towel rails, and water heaters of two zones, for Cep.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeZones, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { assessThermodynamicWaterHeaterDeclaration } from '../dist/method/composition/stored-hot-water-declarations.js'
import { loadFast } from '../fast/index.js'
import { codes, component, electricTank, joined, replaced, run, study, tied, twoWaterHeaters } from './rsee-homes.js'
import { clone, group, heater, hoursOf, usual } from './water-heater-groups.js'

/** The heater of the fixture without a backup, on an element of so many watts. */
function onElement(nominalPower) {
  const { system } = { system: group({ ...usual.emitter }, heater('a', { element: false })) }, { generatorId, generationId, groupId } = system.generator
  return { ...system, generator: { kind: 'DIRECT_JOULE', generatorId, generationId, groupId, service: 'ECS', nominalPower } }
}
const imported = xml => {
  const found = importRseeEnergy(xml)
  expect(codes(found.blockers)).toEqual([])
  return found
}

describe('an electric element that alone heats a tank', () => {
  it('gives what its power allows and uses as much', () => {
    // 180 L at 50 °C in a room of 23 °C, and 1.9 W/K. To 55 °C, with the loss of the hour: 180 × 1.163 × 5 + 1.9 × 27 = 1098 Wh. The element has 800 W.
    const [first, second, third] = hoursOf(onElement(800), 3)
    expect(first.machine.requestedEnergy).toBeCloseTo(1098, 6)
    expect(first.machine).toMatchObject({ suppliedEnergy: 800, consumedEnergy: 800, auxiliaryEnergy: 0, sourceExchangeEnergy: 0, idleOnly: false, loadingRatio: 1 })
    // What enters less the loss warms the whole tank, because the element stands at its foot.
    const after = 50 + (800 - 51.3) / (180 * 1.163), loss = 1.9 * (after - 23)
    expect(first.tank.checkpoint.temperatures[3] - 273.15).toBeCloseTo(after, 9)
    const asked = 180 * 1.163 * (55 - after) + loss
    expect(second.machine.requestedEnergy).toBeCloseTo(asked, 6)
    expect(second.machine.consumedEnergy).toBeCloseTo(asked, 6)
    expect(second.machine.loadingRatio).toBeCloseTo(asked / 800, 9)
    // At 55 °C the thermostat rests, and nothing is used.
    expect(third.machine).toMatchObject({ requestedEnergy: 0, consumedEnergy: 0 })
  })

  it('gives the year of the electric tank that the library already had', async () => {
    const { declaration } = imported(electricTank(study(), { hech_base: 0 })), other = clone(declaration), water = component(other, 'hot-water')
    const { tank, generator, ...system } = water.system, { generatorId, generationId, groupId } = generator, { tankId, volume, maximumTemperature, controller } = tank
    expect(generator).toEqual({ kind: 'DIRECT_JOULE', generatorId, generationId, groupId, service: 'ECS', nominalPower: 2000 })
    delete system.condenserCorrection
    const { temperatures, previousSensorLoss, recoveredForNextHour } = water.start.thc.thermodynamicWaterHeater, owner = { groupId, generationId, endHour: 0 }
    Object.assign(water, { kind: 'DIRECT_JOULE_TANK_HOT_WATER',
      system: { ...system, kind: 'SINGLE_HOUSE_ECS_ONLY_DIRECT_JOULE_TANK', generator,
        tank: { kind: 'BASE_ONLY_DIRECT_JOULE_ECS_TANK', tankId, groupId, generationId, volume, maximumTemperature, lossStatus: 'CERTIFIED', lossCoefficient: tank.standingLossCoefficient },
        controller: { sensorZone: controller.baseSensorZone, programming: controller.programming, hysteresis: { ...controller.hysteresis, status: 'DECLARED' } } },
      start: { thc: { carry: { ...generator, remainingEnergy: 0 }, undersizedHours: 0, directJouleTank: { assemblyId: system.assemblyId, ...owner, tank: { tankId, ...owner, temperatures },
        olderSensorTemperature: temperatures[0], previousSensorLoss, unservedDrawCarry: 0, previousDrawOccurred: false, reportEventCount: 0, belowSetpointHours: 0,
        tankRecoveredForNextHour: recoveredForNextHour, origin: 'AMB-062:CONVENTIONAL_START' } } } })
    other.actualEquipment.domesticHotWater = 'DIRECT_JOULE_STORAGE'
    const [own, usualTank] = [await run(declaration), await run(other)]
    for (const figure of ['dh', 'cep', 'cepNr']) {
      expect(usualTank[figure].status, JSON.stringify(usualTank[figure])).toBe('computed')
      expect(own[figure].value / usualTank[figure].value, figure).toBeCloseTo(1, 6)
    }
    const [a, b] = [own, usualTank].map(report => report.finalEnergy.detail.annual.electricity.consumed)
    expect(a.ecs / b.ecs).toBeCloseTo(1, 6)
    expect(a.heating / b.heating).toBeCloseTo(1, 6)
  }, 120000)

  it('is refused with a backup, without power or with a field that it does not have', () => {
    const issue = change => {
      const system = onElement(800)
      change(system)
      return assessThermodynamicWaterHeaterDeclaration(system, 'system')
    }
    expect(issue(() => {})).toBeUndefined()
    expect(issue(({ generator }) => { generator.nominalPower = 0 })).toMatchObject({ code: 'INVALID_DECLARATION', inputPaths: ['system.generator.nominalPower'] })
    expect(issue(({ generator }) => { generator.idleRatio = { status: 'SOURCE_DEFAULT' } })).toMatchObject({ inputPaths: ['system.generator.idleRatio'] })
    expect(issue(({ generator }) => { generator.service = 'HEATING' })).toMatchObject({ inputPaths: ['system.generator.service'] })
    const backed = { ...clone(usual), generator: onElement(800).generator }
    for (const key of ['generatorId', 'generationId']) backed.generator[key] = usual.generator[key]
    expect(assessThermodynamicWaterHeaterDeclaration(backed, 'system')).toMatchObject({ inputPaths: ['system.tank.productionType'] })
  })
})

describe('electric tanks and heat pump water heaters in one building of a study file', () => {
  it('each heat the water of their own flats', async () => {
    const { declaration, mapped } = imported(electricTank(twoWaterHeaters())), { system } = component(declaration, 'hot-water')
    expect(codes(mapped)).toEqual(expect.arrayContaining(['ELECTRIC_TANK', 'WATER_HEATER', 'WATER_HEATERS_OF_HOMES']))
    expect([system.generator.kind, system.others[0].generator.kind]).toEqual(['DIRECT_JOULE', 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER'])
    const report = await run(declaration), { heaters } = report.finalEnergy.detail.annual.thermodynamicWaterHeater
    expect(report.cep.status, JSON.stringify(report.cep)).toBe('computed')
    // The element pays for all its heat. The machine and its element beside it use less than they give.
    const used = ({ consumedWh, baseChargeWh, backupChargeWh = 0 }) => consumedWh / (baseChargeWh + backupChargeWh)
    expect(used(heaters[0])).toBeCloseTo(1, 9)
    expect(used(heaters[1])).toBeLessThan(0.6)
  }, 60000)
})

describe('electric towel rails with typology 5', () => {
  it('give 0.20 of their heat to the air (Tableau 85)', () => {
    const rails = replaced(study(), '<Typologie_Emetteur_Chaud>2<', '<Typologie_Emetteur_Chaud>5<'), { emitter } = component(imported(rails).declaration, 'heating')
    expect(emitter).toMatchObject({ convectionCategory: 'WALL_RADIANT', convectiveShare: 0.2, spatialClass: 'B3' })
    // Typologies 3 and 4 stand in a floor, wall or ceiling, which can lose heat at its back.
    for (const other of [3, 4]) expect(codes(importRseeEnergy(replaced(rails, '<Typologie_Emetteur_Chaud>5<', `<Typologie_Emetteur_Chaud>${other}<`)).blockers)).toEqual(['HEATING_EMITTERS'])
  })
})

describe('water heaters that serve both zones of a building', () => {
  // Two flats and three, all of 100 m². The five tanks stand in one generation.
  const one = joined(tied(2), tied(3, { crossed: false })), onOne = replaced(replaced(replaced(one, /(<Distribution_Intergroupe_ECS><Index>101<.*?<Id_Gen>)120</s, '$120<'), /<Generation><Index>120<.*?<\/Generation>/s, ''), '<nb_assembl>2<', '<nb_assembl>5<')
  const yearOf = async xml => {
    const { zones } = importRseeZones(xml), climate = teachingClimate(siteOf(zones[0].summer.envelope.declaration))
    expect(zones.map(({ blockers }) => codes(blockers))).toEqual([[], []])
    return simulateZones(zones.map(({ declaration }) => compileDeclaration(declaration, climate)), { indicators: ['dh', 'finalEnergy', 'cep'] })
  }
  it('are divided so that every tank gets the same draws', async () => {
    const [apart, shared] = [await yearOf(one), await yearOf(onOne)]
    expect(shared.cep.value).toBeCloseTo(apart.cep.value, 9)
    for (const [i, zone] of shared.zones.entries()) expect(zone.dh.value).toBeCloseTo(apart.zones[i].dh.value, 9)
  }, 120000)
  it('are refused when one zone draws more from them than its floor area says', () => {
    // The first zone gets one flat more on the taps of the common tanks, and nothing else says so.
    const uneven = replaced(onOne, /<Rat_em_e>0.5</, '<Rat_em_e>0.9<')
    for (const { blockers } of importRseeZones(uneven).zones) expect(codes(blockers)).toContain('ZONES_SHARE_PLANT')
  })
})

it('one house with an electric tank has its Cep', async () => {
  const { cep } = await simulate(compileDeclaration(imported(electricTank(study())).declaration, teachingClimate(siteOf(imported(study()).declaration))), { indicators: ['cep'] })
  expect(cep.status).toBe('computed')
}, 60000)

it('the fast calculation refuses such a tank', async () => {
  const { declaration } = imported(electricTank(study())), full = compileDeclaration(declaration, teachingClimate(siteOf(declaration))), fast = await loadFast()
  for (const answer of [fast.dh(full), fast.cep(full)]) expect(answer).toMatchObject({ refused: 'EQUIPMENT', reason: expect.stringMatching(/electric element/) })
})
