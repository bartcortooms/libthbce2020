// AMB-290: a heat pump water heater that stays below 55 °C for more than a week (Annexe III Eq. 1959, p. 1162).
import { describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleHouse, exampleSolarWater, importRseeEnergy, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { prepareSharedBoilerTank } from '../dist/method/simulation/shared-boiler-tank.js'
import { prepareSolarTankHour } from '../dist/method/simulation/solar-tank-hour.js'
import { SimulationDiagnostics } from '../dist/method/validation/invariants/invariant-violation-log.js'
import { component, matrix, outdoor, replaced, run, study } from './rsee-homes.js'

/** The longest row of hours in which the top of the tank ends below 55 °C. */
function longestCold(hours) {
  let row = 0, longest = 0
  for (const { storage } of hours) { row = storage.zoneTemperaturesC[3] < 55 ? row + 1 : 0; longest = Math.max(longest, row) }
  return longest
}
const yearOf = async xml => {
  const { declaration, blockers } = importRseeEnergy(xml)
  expect(blockers).toEqual([])
  expect(component(declaration, 'hot-water').system.backup).toBeDefined()
  const { dh, cep, hours, diagnostics } = await run(declaration)
  expect([dh.status, cep.status]).toEqual(['computed', 'computed'])
  return { messages: diagnostics.messages.filter(({ message }) => message.includes('AMB-290')), tanks: [dh.detail.installedThermodynamicWaterHeater, cep.detail.pairedThermodynamicWaterHeater.thc], cold: longestCold(hours.energy) }
}

describe('a tank that is too weak', () => {
  it('is calculated to the end of the year, with the message in the result', async () => {
    const weak = { ...outdoor, machine: { ...outdoor.machine, Pabs: matrix(5, 2, 0.04) } }
    const { tanks, cold, messages } = await yearOf(replaced(study(1, { water: weak }), '<Pmax>1.6<', '<Pmax>0.05<'))
    expect(cold).toBeGreaterThan(168)
    for (const tank of tanks) expect(tank.setpointAlert).toBe(true)
    // Once in Th-D and once in Th-C, and not in every hour.
    expect(messages.map(({ level }) => level)).toEqual(['warn', 'warn'])
    expect(new Set(messages.map(({ scope }) => scope)).size).toBe(2)
    for (const { count } of messages) expect(count).toBeLessThan(52)
  }, 60000)

  it('has no message when the tank gets warm in time', async () => {
    const { tanks, cold, messages } = await yearOf(study())
    expect(cold).toBeLessThanOrEqual(168)
    for (const tank of tanks) expect(tank).not.toHaveProperty('setpointAlert')
    expect(messages).toEqual([])
  }, 60000)
})

describe('the tank of a heat pump that also heats the rooms', () => {
  const messagesOf = async change => {
    const house = exampleHouse('air-water'), full = globalThis.structuredClone(declaration(compile(house, teachingClimate(siteOf(house)))))
    change(full.installation.components.find(({ kind }) => kind === 'SHARED_AIR_WATER_HEAT_PUMP').system)
    const { diagnostics, dh, cep } = await simulate(compileDeclaration(full, teachingClimate(siteOf(full))), { indicators: ['dh', 'cep'] })
    expect([dh.status, cep.status]).toEqual(['computed', 'computed'])
    return diagnostics.messages.filter(({ message }) => message.includes('AMB-290'))
  }
  it('has the same message, once for each calculation', async () => {
    const messages = await messagesOf(system => { system.heatPump.ecs.performance.absorbedPowerPivotW = 150 })
    expect(messages.map(({ level }) => level)).toEqual(['warn', 'warn'])
    for (const { message } of messages) expect(message).toMatch(/^The tank of a heat pump that also heats the rooms stayed below 55 °C for more than 168 hours/)
  }, 60000)
  it('has none in the example', async () => expect(await messagesOf(() => {})).toEqual([]), 60000)
})

describe('one more cold hour after 168 of them', () => {
  const said = body => { const diagnostics = new SimulationDiagnostics(); diagnostics.run(body); return diagnostics.report().messages.map(({ message }) => message) }
  it('gives the message for a solar tank, and the year goes on', () => {
    const system = declaration(compile(exampleSolarWater(), teachingClimate(siteOf(exampleSolarWater())))).installation.components.find(({ system }) => system?.kit).system
    const tank = prepareSolarTankHour({ ...system, generator: { ...system.generator, nominalPower: 1 } }, 'TH_C')
    const night = { temperature: 5, directNormalRadiation: 0, diffuseHorizontalRadiation: 0, solarElevation: 0, solarAzimuth: 0 }
    const hourAfter = belowSetpointHours => () => {
      const { checkpoint } = tank.evaluate({ endHour: 1, previous: { ...tank.initialCheckpoint(), belowSetpointHours }, climate: night, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour: 1, temperature: 10 }, meanAirTemperature: 293.15 })
      expect([checkpoint.belowSetpointHours, checkpoint.setpointAlert === true]).toEqual([belowSetpointHours + 1, belowSetpointHours === 168])
    }
    expect([said(hourAfter(167)), said(hourAfter(168))]).toEqual([[], [expect.stringMatching(/^A solar tank stayed below 55 °C for more than 168 hours/)]])
  })
  it('gives the message for the tank behind a shared boiler', () => {
    const tank = prepareSharedBoilerTank({ tankId: 'tank', count: 1, volume: 500, maximumTemperature: 363.15, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 2.4, chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 },
      controller: { baseSensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } } }, { kind: 'NATURAL_GAS_CONDENSING_BOILER', groupId: 'group', generationId: 'gas', generatorId: 'boiler', location: 'HEATED_VOLUME' }, 1, 30000, 4)
    const draw = { endHour: 1, previous: undefined, ambientC: 23, enteringC: 10, coldC: 10, departureC: 50, askedWh: 0, tapsWh: 0, loopWh: 0 }, { hour } = tank.plan(draw)
    const hourAfter = belowSetpointHours => () => tank.finish(tank.plan({ ...draw, previous: { ...hour.previous, belowSetpointHours } }), 0, 1e6)
    expect([said(hourAfter(167)), said(hourAfter(168))]).toEqual([[], [expect.stringMatching(/^A tank behind the shared boiler stayed below 55 °C for more than 168 hours/)]])
  })
})
