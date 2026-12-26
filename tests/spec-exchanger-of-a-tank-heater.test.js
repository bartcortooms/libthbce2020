// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ECS_AIR_C, ECS_WATER_C } from '../dist/method/core/generation/air-water-ecs-matrix.js'
import { calculateThermodynamicWaterHeaterHour, prepareThermodynamicWaterHeaterGenerator } from '../dist/method/core/generation/ecs-only-air-heat-pump.js'
import { resolveSharedChargeExchanger } from '../dist/method/core/thermal-model/dh-indirect-hp-storage.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/exchanger-of-a-tank-heater.json', import.meta.url), 'utf8'))
const near = (got, wanted, name) => expect(Math.abs(got - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))
// The function of the library is that of an exchanger, not of pipes.
const calculated = cases.filter(item => item.expect !== 'refused' && !item.readings && item.given.Type_Raccordement_Base === 'exchanger')

const exchangerOf = g => resolveSharedChargeExchanger(g.origine_UA_hx === 'entered'
  ? { kind: 'ACTUAL', transferCoefficient: g.UA_hx_saisi, source: 'spec', relativeHeight: 0 }
  : { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 }, g.V_tot)

const names = { generatorId: 'pump', generationId: 'generation', groupId: 'group', service: 'ECS' }

/** A water heater that gives P_max with a COP of 3 at every temperature. */
function machineOf (power) {
  const filled = value => ECS_WATER_C.map(() => ECS_AIR_C.map(() => value))
  return prepareThermodynamicWaterHeaterGenerator({
    ...names,
    kind: 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER',
    upstreamSource: 'EXTERIOR_AIR',
    ducting: 'NON_DUCTED',
    identicalMachines: 1,
    idleRatio: { status: 'CERTIFIED', ratio: 0 },
    compressorControl: 'ON_OFF',
    seasonalOperation: 'ALL_YEAR',
    ecs: {
      kind: 'AIR_OUTDOOR_WATER_ECS',
      service: 'ECS',
      airTemperaturesC: ECS_AIR_C,
      downstreamWaterTemperaturesC: ECS_WATER_C,
      cop: filled(3),
      absorbedPowerW: filled(power / 3),
      performanceStatus: filled('CERTIFIED'),
      limits: { selector: 'NONE' }
    }
  })
}

describe('the exchanger between a heater and a tank', () => {
  // An independent case names only what its reader worked out.
  it.each(calculated.filter(item => 'UA_hx' in item.expect))('$id, coefficient', ({ given, expect: wanted }) => {
    near(exchangerOf(given).effectiveUa, wanted.UA_hx, 'UA_hx')
  })

  // The function of the library is for one machine that works in this hour. It works on outdoor air here, so it gets the power that the source leaves.
  const powerOf = g => g.source_limitee === 'limited' ? Math.min(g.P_max, g.Pfou_source_amont_maxi) : g.P_max
  it.each(calculated.filter(({ given: g }) => g.R_dim === 1 && powerOf(g) > 0))('$id, temperature', ({ given: g, expect: wanted }) => {
    const { condenser, requestedEnergy } = calculateThermodynamicWaterHeaterHour(machineOf(powerOf(g)), {
      ...names, storageAssemblyId: 'tank', endHour: 1, outdoorAirC: 7, exchangerViewC: g.theta_b_moy_ech,
      requestedEnergy: g.Q_req_sto, called: true, condenserTransferCoefficient: exchangerOf(g).effectiveUa
    })
    near(requestedEnergy, wanted.Q_req, 'Q_req')
    if ('dtheta_hx' in wanted) near(condenser.correctionK, wanted.dtheta_hx, 'dtheta_hx')
    near(condenser.downstreamWaterC, wanted.theta_aval, 'theta_aval')
  })

  const said = ['refused-tank-without-water', 'refused-coil-in-a-tank-without-water', 'refused-exchanger-that-lets-nothing-through']
  it.each(cases.filter(item => said.includes(item.id)))('$id', ({ given }) => {
    expect(() => exchangerOf(given)).toThrow()
  })
})
