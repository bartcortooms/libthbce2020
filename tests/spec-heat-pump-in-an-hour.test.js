// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ECS_AIR_C, ECS_WATER_C } from '../dist/method/core/generation/air-water-ecs-matrix.js'
import { calculateThermodynamicWaterHeaterHour, prepareThermodynamicWaterHeaterGenerator } from '../dist/method/core/generation/ecs-only-air-heat-pump.js'
import { calculateHeatingHourCore, calculateThermodynamicHourCore, HEATING_DEQ_MIN, HEATING_EMITTER_DFOU0_MIN } from '../dist/method/core/generation/heating-thermodynamic-matrix.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/heat-pump-in-an-hour.json', import.meta.url), 'utf8'))
const near = (got, wanted, name) => expect(Math.abs(got - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))
const LIMITS = { none: 'NONE', either: 'EITHER', both: 'BOTH' }

// The library has the four typologies of Table 216 and a lost time of half a minute, and no limit for extracted air or waste water.
const typology = given => Number(Object.keys(HEATING_EMITTER_DFOU0_MIN).find(key => HEATING_EMITTER_DFOU0_MIN[key] === given.D_fou0))
const calculated = cases.filter(item => item.expect !== 'refused' && !item.readings && !['extract', 'waste-water'].includes(item.given.air) && item.given.D_eq === HEATING_DEQ_MIN)
const general = calculated.filter(item => typology(item.given) && item.given.id_fougen !== 'cooling')
// The library has no machine for three services, so no time to change over.
const cooling = calculated.filter(({ given: g }) => typology(g) && g.id_fougen === 'cooling' && g.R_puis_dispo === 1)

/** A table with one cell: the full-load values are then those of the case, whatever the temperatures. */
function hourOf (g) {
  const onOff = g.LRcontmin_util === 1
  return calculateHeatingHourCore({
    spec: { mode: 'HEATING', label: 'spec', upstreamC: [0], downstreamC: [0] },
    usefulCop: [[g.Pfou_pc_brut / g.Pabs_pc]],
    absorbedPowerW: [[g.Pabs_pc]],
    control: {
      idlePowerPerMachine: g.W_aux_0,
      continuousMinimumLoadingRatio: onOff ? null : g.LRcontmin_util,
      continuousCopRatioAtMinimum: onOff ? null : g.Ccp_util
    },
    compressor: { kind: onOff ? 'ON_OFF' : 'VARIABLE', emitterTypology: typology(g) },
    limits: { selector: LIMITS[g.Lim_theta], minimumUpstreamC: g.theta_min_am, maximumDownstreamC: g.theta_max_av },
    identicalMachines: g.R_dim,
    requestedEnergyIncludingCarry: g.Q_req,
    upstreamC: g.theta_amont,
    downstreamC: g.theta_aval,
    availableFraction: g.R_puis_dispo,
    authorized: g.en_service === 1
  })
}

describe('a heat pump in one hour', () => {
  it.each(general)('$id', ({ given, expect: wanted }) => {
    const hour = hourOf(given)
    // The library leaves two corrections of a machine with two services to its caller: the electricity of the
    // compressor for the time that is left (its AMB-082), and the power at rest, which it counts for the whole hour.
    const compressor = (hour.compressorPerMachine + hour.cyclingPerMachine) * given.R_puis_dispo
    const atRest = hour.suppliedPerMachine > 0 ? hour.auxiliaryPerMachine * given.R_puis_dispo : hour.auxiliaryPerMachine
    near(hour.suppliedPerMachine * given.R_dim, wanted.Q_fou, 'Q_fou')
    near((compressor + atRest) * given.R_dim, wanted.Q_cons, 'Q_cons')
    near(hour.loadingRatio, wanted.tau_charge, 'tau_charge')
    near(Math.min(0, compressor - hour.suppliedPerMachine) * given.R_dim, wanted.phi_rejet, 'phi_rejet')
  })

  it.each(cooling)('$id', ({ given: g, expect: wanted }) => {
    const onOff = g.LRcontmin_util === 1
    const hour = calculateThermodynamicHourCore({
      mode: 'COOLING',
      spec: { mode: 'COOLING', label: 'spec', upstreamC: [0], downstreamC: [0] },
      usefulPerformance: [[g.Pfou_pc_brut / g.Pabs_pc]],
      absorbedPowerW: [[g.Pabs_pc]],
      control: { idlePowerPerMachine: g.W_aux_0, continuousMinimumLoadingRatio: onOff ? null : g.LRcontmin_util, continuousCopRatioAtMinimum: onOff ? null : g.Ccp_util },
      compressor: { kind: onOff ? 'ON_OFF' : 'VARIABLE', emitterTypology: typology(g) },
      limits: { selector: LIMITS[g.Lim_theta], maximumUpstreamC: g.theta_max_am, minimumDownstreamC: g.theta_min_av },
      identicalMachines: g.R_dim,
      requestedEnergyIncludingCarry: g.Q_req,
      upstreamC: g.theta_amont,
      downstreamC: g.theta_aval,
      availableFraction: 1,
      authorized: g.en_service === 1,
      idleShare: g.en_service
    })
    const compressor = hour.compressorPerMachine + hour.cyclingPerMachine
    near(hour.suppliedPerMachine * g.R_dim, wanted.Q_fou, 'Q_fou')
    near((compressor + hour.auxiliaryPerMachine) * g.R_dim, wanted.Q_cons, 'Q_cons')
    near(hour.loadingRatio, wanted.tau_charge, 'tau_charge')
    near((compressor + hour.suppliedPerMachine) * g.R_dim, wanted.phi_rejet, 'phi_rejet')
  })

  // The library has its own function for a water heater: one machine on outdoor air, for the whole hour.
  const heaters = calculated.filter(({ given: g }) => g.id_fougen !== 'cooling' && g.air === 'outdoor' && g.D_fou0 === 26 && g.R_dim === 1 && g.R_puis_dispo === 1)
  it.each(heaters)('$id, as a water heater', ({ given: g, expect: wanted }) => {
    const filled = value => ECS_WATER_C.map(() => ECS_AIR_C.map(() => value))
    const names = { generatorId: 'pump', generationId: 'generation', groupId: 'group', service: 'ECS' }
    const machine = prepareThermodynamicWaterHeaterGenerator({
      ...names,
      kind: 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER',
      upstreamSource: 'EXTERIOR_AIR',
      ducting: 'NON_DUCTED',
      identicalMachines: 1,
      idleRatio: { status: 'CERTIFIED', ratio: g.W_aux_0 / g.Pabs_pc },
      ...(g.LRcontmin_util === 1 ? { compressorControl: 'ON_OFF' }
        : { compressorControl: 'VARIABLE', continuous: { status: 'CERTIFIED', minimumLoadingRatio: g.LRcontmin_util, copRatioAtMinimum: g.Ccp_util } }),
      seasonalOperation: 'ALL_YEAR',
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
    // An exchanger without resistance: the machine sees the temperature of the tank.
    const hour = calculateThermodynamicWaterHeaterHour(machine, {
      ...names, storageAssemblyId: 'tank', endHour: 1, outdoorAirC: g.theta_amont, exchangerViewC: g.theta_aval,
      requestedEnergy: g.Q_req, called: g.en_service === 1, condenserTransferCoefficient: 1e15
    })
    near(hour.suppliedEnergy, wanted.Q_fou, 'Q_fou')
    near(hour.consumedEnergy, wanted.Q_cons, 'Q_cons')
    near(hour.remainingEnergy, wanted.Q_rest, 'Q_rest')
    near(hour.sourceExchangeEnergy, wanted.phi_rejet, 'phi_rejet')
    near(hour.effectiveCop ?? 0, wanted.eta_eff, 'eta_eff')
  })

  it('finds a water heater among the cases', () => expect(heaters.length).toBeGreaterThan(0))

  // The library refuses the same data. It checks the others elsewhere.
  const said = ['refused-no-power-for-the-compressor', 'refused-less-power-at-the-minimum-load-than-at-rest', 'refused-the-same-power-at-the-minimum-load-as-at-rest']
  it.each(cases.filter(item => said.includes(item.id)))('$id', ({ given }) => {
    expect(() => hourOf(given)).toThrow()
  })
})
