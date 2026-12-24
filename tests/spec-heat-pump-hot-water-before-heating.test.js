// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ECS_AIR_C, ECS_WATER_C } from '../dist/method/core/generation/air-water-ecs-matrix.js'
import { calculateSharedAirWaterHeatPumpHour, prepareSharedAirWaterHeatPump } from '../dist/method/core/generation/shared-air-water-heat-pump.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/heat-pump-hot-water-before-heating.json', import.meta.url), 'utf8'))
const near = (got, wanted, name) => expect(Math.abs(got - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))
const LIMITS = { none: 'NONE', either: 'EITHER', both: 'BOTH' }
const HEATING_POWER = 10000

/** A hot water table with the same value in every cell: the full-load values are then those of the case. No heating is asked for. */
function hourOf (g) {
  // The library is told whether hot water is the only service in season. The specification finds it from the seasons.
  const onlyHotWater = g.Aut_ch === 0 && (g.services === 'heating-and-hot-water' || g.Aut_fr === 0)
  const filled = value => ECS_WATER_C.map(() => ECS_AIR_C.map(() => value))
  const names = { generatorId: 'pump', generationId: 'generation', groupId: 'group' }
  const machine = prepareSharedAirWaterHeatPump({
    ...names,
    kind: 'SHARED_AIR_OUTDOOR_WATER',
    heating: {
      ...names,
      kind: 'AIR_OUTDOOR_WATER_HEATING',
      service: 'HEATING',
      identicalMachines: g.R_dim,
      idleRatio: { status: 'CERTIFIED', ratio: g.W_aux_0 / HEATING_POWER },
      compressor: { kind: 'ON_OFF', emitterTypology: 1 },
      limits: { selector: 'NONE' },
      performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: HEATING_POWER, nominalHeatingPowerAt7W: 28000 }
    },
    ecs: {
      kind: 'AIR_OUTDOOR_WATER_ECS',
      service: 'ECS',
      airTemperaturesC: ECS_AIR_C,
      downstreamWaterTemperaturesC: ECS_WATER_C,
      cop: filled(g.Pfou_pc_brut / g.Pabs_pc),
      absorbedPowerW: filled(g.Pabs_pc),
      performanceStatus: filled('CERTIFIED'),
      limits: { selector: LIMITS[g.Lim_theta], minimumOutdoorAirC: g.theta_min_am, maximumDownstreamWaterC: g.theta_max_av }
    }
  })
  return calculateSharedAirWaterHeatPumpHour(machine, {
    ...names,
    endHour: 1,
    outdoorAirC: g.theta_amont,
    ecsOnly: onlyHotWater,
    ecs: { ...names, service: 'ECS', storageAssemblyId: 'tank', requestedEnergyIncludingCarry: g.Q_req, downstreamWaterC: g.theta_aval, authorized: g.en_service === 1 },
    heating: { ...names, service: 'HEATING', requestedEnergyIncludingCarry: 0, operatingWaterC: 35, authorized: !onlyHotWater }
  })
}

/**
 * The power of the machine is not above its power at rest, and it gives heat. That occurs in a hybrid with a boiler,
 * whose table holds 1 W where the heat pump stays off. The library has no hybrid and refuses such a power.
 */
const onlyInAHybrid = ({ given, expect: wanted }) => given.Pabs_pc <= given.W_aux_0 && wanted.Q_fou > 0

describe('hot water of a heat pump that also heats', () => {
  const calculated = cases.filter(item => item.expect !== 'refused' && !item.readings)
  it.each(calculated.filter(onlyInAHybrid))('the library refuses $id', ({ given }) => {
    expect(() => hourOf(given)).toThrow('must exceed common Waux0')
  })

  it.each(calculated.filter(item => !onlyInAHybrid(item)))('$id', ({ given, expect: wanted }) => {
    const hour = hourOf(given)
    near(hour.ecs.suppliedEnergy, wanted.Q_fou, 'Q_fou')
    near(hour.ecs.consumedEnergy, wanted.Q_cons, 'Q_cons')
    near(hour.ecs.remainingEnergy, wanted.Q_rest, 'Q_rest')
    near(hour.ecs.loadingRatio, wanted.tau_charge, 'tau_charge')
    if ('phi_rejet' in wanted) near(hour.ecs.sourceExchangeEnergy, wanted.phi_rejet, 'phi_rejet')
    if ('eta_eff' in wanted) near(hour.ecs.effectiveCop ?? 0, wanted.eta_eff, 'eta_eff')
    // The library gives the power at rest once for both services, so also if only the heating is in service.
    if (given.en_service === 1) near(hour.commonIdleAuxiliaryEnergy, wanted.W_aux_pro, 'W_aux_pro')
  })

  it.each(cases.filter(item => ['refused-negative-demand', 'refused-no-power', 'refused-no-heat-at-full-load', 'refused-no-machine', 'refused-half-a-machine'].includes(item.id)))('$id', ({ given }) => {
    expect(() => hourOf(given)).toThrow()
  })
})
