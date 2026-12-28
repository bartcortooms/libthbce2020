// The library against the test cases of the implementation-neutral specification in spec/ (AMB-251).
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { prepareSharedHeatGenerator, calculateSharedHeatGeneratorHour } from '../dist/method/core/generation/shared-heat-generator.js'
import { prepareHeatNetworkSubstation, substationHour } from '../dist/method/core/generation/heat-network-substation.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/district-network-substation.json', import.meta.url), 'utf8'))
const near = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))
const networks = { 'low-temperature-water': 'LOW_TEMPERATURE_WATER', 'high-temperature-water': 'HIGH_TEMPERATURE_WATER', 'low-pressure-steam': 'LOW_PRESSURE_STEAM', 'high-pressure-steam': 'HIGH_PRESSURE_STEAM' }
const declared = ({ type_reseau: network, isolation_secondaire: insulation, P_Ess: kilowatts, R_dim: count }) => ({ kind: 'HEAT_NETWORK_SUBSTATION', service: 'HEATING_AND_ECS', network: networks[network],
  insulationClass: Number(insulation), count, nominalPower: kilowatts * 1000, renewableShare: 0, location: 'UNHEATED', generatorId: 'substation', generationId: 'plant', groupId: 'group', source: 'test', basis: 'REFERENCE_EQUIPMENT' })

/** The library has no cold from a network. */
const heat = cases.filter(({ given, readings, expect: wanted }) => !readings && wanted !== 'refused' && given.id_fonction !== 'cooling')

describe('the substation of a heat network', () => {
  it.each(heat)('follows the specification: $id', ({ given, expect: wanted }) => {
    const found = substationHour(prepareHeatNetworkSubstation(declared(given)), { requestedEnergy: given.Q_req, waterC: given.theta_aval, ambientC: given.theta_amb,
      availableFraction: given.R_puis_dispo, losses: given.id_fonction === 'hot-water' && given.id_ECS_seule === 0 ? 'RUNNING_TIME' : 'AVAILABLE_TIME' })
    near(found.suppliedEnergy, wanted.Q_fou, 'supplied')
    near(found.loadingRatio, wanted.tau_charge, 'load')
    near(found.lossEnergy, wanted.Q_ss, 'loss')
    near(found.networkEnergy, wanted.Q_cons, 'from the network')
    near(found.remainingEnergy, wanted.Q_rest, 'left over')
  })
  it('is compared in enough cases', () => expect(heat.length).toBeGreaterThan(60))

  it.each(['refused-substation-without-power', 'refused-no-substation', 'refused-half-a-substation'])('refuses what the specification refuses: %s', id => {
    expect(() => prepareHeatNetworkSubstation(declared(cases.find(each => each.id === id).given))).toThrow(/substation\.(count|nominalPower)/)
  })
  it.each([['renewableShare', undefined], ['renewableShare', 1.2], ['network', 'ICE'], ['insulationClass', 5], ['location', 'ROOF'], ['source', ''], ['service', 'HEATING'], ['colour', 'red']])('names a wrong %s: %s', (key, value) => {
    expect(() => prepareHeatNetworkSubstation({ ...declared(heat[0].given), [key]: value })).toThrow(`substation.${key}`)
  })

  it('makes hot water first, and gives the rooms the rest of the hour', () => {
    // Two substations of 64 kW and class 3, so H = 3.5 · 0.064^(1/3) = 1.4 W/K each. Water at 60 °C: θss = 0.4 · 150 + 0.6 · 60 = 96 °C. The air is at 16 °C.
    const generator = prepareSharedHeatGenerator(declared({ type_reseau: 'high-temperature-water', isolation_secondaire: 3, P_Ess: 64, R_dim: 2 }))
    const service = requestedEnergyIncludingCarry => ({ requestedEnergyIncludingCarry, waterTemperatureC: 60 })
    const run = (heatingEnabled, ecs, rooms) => calculateSharedHeatGeneratorHour(generator, { endHour: 1, heatingEnabled, ecsEnabled: true, ambientTemperatureC: 16, ecs: service(ecs), heating: service(rooms) })
    const winter = run(true, 32000, 100000)
    near(winter.ecs.networkEnergy, 32000 + 0.25 * 2 * 1.4 * 80, 'hot water')
    // Three quarters of 128 kWh is 96 kWh.
    near(winter.heating.networkEnergy, 96000 + 0.75 * 2 * 1.4 * 80, 'rooms')
    near(winter.heating.remainingEnergy, 4000, 'left over')
    near(winter.thermalLossEnergy, 224, 'the losses of one whole hour')
    const summer = run(false, 0, 0)
    near(summer.networkEnergy, 224, 'the losses without any demand')
    near(summer.heating.networkEnergy, 0, 'the rooms in summer')
    expect([winter.componentAmbientEnergy, winter.auxiliaryEnergy, winter.gasEnergy]).toEqual([0, 0, 0])
  })
})
