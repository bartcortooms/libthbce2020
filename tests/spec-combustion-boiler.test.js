// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  calculateSharedNaturalGasCondensingBoilerHour,
  prepareSharedNaturalGasCondensingBoiler
} from '../dist/method/core/generation/shared-natural-gas-condensing-boiler.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/combustion-boiler.json', import.meta.url), 'utf8'))
/** A case of the independent reading may leave out a part. */
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

const owner = { generatorId: 'boiler', generationId: 'gas', groupId: 'home' }
const CATEGORY = { 'no-fan': 1, fan: 2, 'flue-damper': 3 }
const certified = valuePercentPCS => ({ status: 'CERTIFIED', valuePercentPCS, source: 'test' })
const measured = value => ({ status: 'MEASURED', value, source: 'test' })

function boiler (given) {
  return prepareSharedNaturalGasCondensingBoiler({
    ...owner,
    kind: 'NATURAL_GAS_CONDENSING_BOILER',
    fuel: 'NATURAL_GAS',
    technology: 'CONDENSING',
    service: 'HEATING_AND_ECS',
    count: 1,
    productId: 'test',
    source: 'test',
    basis: 'ACTUAL_DECLARATION',
    location: given.id_pos_gen === 1 ? 'HEATED_VOLUME' : 'UNHEATED',
    nominalPower: given.P_ngen * 1000,
    intermediatePower: given.P_int * 1000,
    nominalEfficiency: certified(given.R_pn),
    intermediateEfficiency: certified(given.R_pint),
    standbyLoss: measured(given.Q_po_30),
    standbyAuxiliary: measured(given.Wveille),
    intermediateAuxiliary: measured(given.Waux_int),
    nominalAuxiliary: measured(given.Waux_nom),
    wallLossCategory: CATEGORY[given.id_pertes_parois]
  })
}

/**
 * The library also wants the heat that belongs to the hour before, and checks it against the power at that temperature.
 * That is a rearranged input. For heating only the sign matters, so it gets 1 Wh or -1 Wh.
 */
function before (given) {
  const full = given.P_ngen * 1000 * Math.min(100, given.R_pn + 0.2 * (70 - given.theta_aval_cr_ecs_1)) / given.R_pn
  const fullRooms = given.P_ngen * 1000 * Math.min(100, given.R_pn + 0.2 * (70 - given.theta_aval_cr_ch_1)) / given.R_pn
  const rooms = Math.sign(given.Q_fou_ch_1)
  return {
    ...owner,
    endHour: 0,
    ecs: { suppliedEnergy: given.R_fonctecs_1 * full, waterTemperatureC: given.theta_aval_cr_ecs_1, runtimeRatio: given.R_fonctecs_1 },
    heating: { suppliedEnergy: rooms, waterTemperatureC: given.theta_aval_cr_ch_1, runtimeRatio: rooms / fullRooms }
  }
}

function hour (given) {
  return calculateSharedNaturalGasCondensingBoilerHour(boiler(given), {
    ...owner,
    endHour: 1,
    heatingEnabled: given.Aut_ch === 1 && given.id_fougen !== 'hot-water',
    ecsEnabled: given.id_encl === 1 && given.id_fougen !== 'heating',
    ambientTemperatureC: given.theta_amb,
    ecs: { requestedEnergyIncludingCarry: given.Q_req_ecs, waterTemperatureC: given.theta_aval_ecs },
    heating: { requestedEnergyIncludingCarry: given.Q_req_ch, waterTemperatureC: given.theta_aval_ch },
    previous: before(given)
  })
}

// The library knows one condensing boiler for natural gas. It follows the chosen option of every reading.
const comparable = cases.filter(({ given, readings }) =>
  !readings && given.type_chaudiere === 'condensing' && given.R_dim === 1 && given.PCSI === 1.11)
// See the reading part-load-power-above-full-power: the library refuses such a boiler.
const correctedPower = (power, efficiency, reference, water) => power * Math.min(100, efficiency + 0.2 * (reference - Math.max(30, water))) / efficiency
const invertedPowers = ({ given }) => [given.theta_aval_ecs, given.theta_aval_ch].some(water =>
  correctedPower(given.P_int, given.R_pint, 33, water) >= correctedPower(given.P_ngen, given.R_pn, 70, water))
const calculated = comparable.filter(item => item.expect !== 'refused' && !invertedPowers(item))
function agreesOnTheHeat (found, wanted) {
  near(found.ecs.suppliedEnergy, wanted.Q_fou_ecs, 'Q_fou_ecs')
  near(found.heating.suppliedEnergy, wanted.Q_fou_ch, 'Q_fou_ch')
  near(found.ecs.remainingEnergy, wanted.Q_rest_ecs, 'Q_rest_ecs')
  near(found.heating.remainingEnergy, wanted.Q_rest_ch, 'Q_rest_ch')
  near(found.suppliedEnergy, wanted.Q_fou, 'Q_fou')
  near(found.loadingRatio, wanted.tau_charge, 'tau_charge')
  near(found.ecs.runtimeRatio, wanted.R_fonctecs, 'R_fonctecs')
}

function agrees (found, wanted) {
  agreesOnTheHeat(found, wanted)
  near(found.gasEnergy, wanted.Q_cons, 'Q_cons')
  near(found.thermalLossEnergy, wanted.Q_pertes, 'Q_pertes')
  near(found.efficiency, wanted.eta_eff, 'eta_eff')
  near(found.heating.gasEnergy, wanted.Q_cef_1_engen, 'Q_cef_1_engen')
  near(found.ecs.gasEnergy, wanted.Q_cef_3_engen, 'Q_cef_3_engen')
  near(found.ecs.auxiliaryEnergy, wanted.Q_cef_3_50, 'Q_cef_3_50')
}

describe('a gas boiler', () => {
  // Issue 124. One hour at rest at 30 K loses 200 W, and hot water of 1 Wh leaves practically all of it to heating.
  it('counts the rest of an hour once when it makes hot water in the heating season', () => {
    const { given } = calculated.find(item => item.given.id_fougen === 'both')
    const case124 = { ...given, Aut_ch: 1, id_encl: 1, Q_req_ecs: 1, Q_req_ch: 0, theta_aval_ecs: 50, theta_amb: 20, Q_po_30: 200, Wveille: 20 }
    const found = hour(case124)
    expect(found.thermalLossEnergy).toBeCloseTo(200, 0)
    expect(found.auxiliaryEnergy).toBeCloseTo(20, 1)
    expect(found.ecs.auxiliaryEnergy).toBeLessThan(0.1)
  })

  // Issue 125. 97 % at 70 °C would be 104 % at 35 °C.
  it('gives no more heat than the gas holds when the water is cool', () => {
    const { given } = calculated.find(item => item.given.id_fougen === 'both')
    const found = hour({ ...given, P_ngen: 20, P_int: 6, R_pn: 97, R_pint: 99.5, Aut_ch: 1, Q_req_ecs: 0, Q_req_ch: 20000, theta_aval_ch: 35 })
    expect(found.heating.correctedEfficiencies.nominalPercentPCS).toBe(100)
    expect(found.gasEnergy * 1.11).toBeGreaterThanOrEqual(found.suppliedEnergy)
  })

  it.each(calculated)('agrees on $id', ({ given, expect: wanted }) => {
    const found = hour(given)
    agrees(found, wanted)
    near(found.auxiliaryEnergy, wanted.W_aux_pro, 'W_aux_pro')
    near(found.heating.auxiliaryEnergy, wanted.Q_cef_1_50, 'Q_cef_1_50')
    near(found.componentAmbientEnergy, wanted.phi_vc, 'phi_vc')
  })

  it.each(comparable.filter(item => item.expect !== 'refused' && invertedPowers(item)))('refuses the calculated $id', ({ given }) => {
    expect(() => hour(given)).toThrow(/power|Power/)
  })

  // These conditions belong to the caller in the library: it takes a demand and ignores it while the service is off.
  const callerRefuses = ({ given }) => (given.Q_req_ch > 0 && (given.Aut_ch === 0 || given.id_fougen === 'hot-water')) ||
    (given.Q_req_ecs > 0 && (given.id_encl === 0 || given.id_fougen === 'heating'))
  it.each(comparable.filter(item => item.expect === 'refused' && !callerRefuses(item)))('refuses $id', ({ given }) => {
    expect(() => hour(given)).toThrow(/request|boiler/)
  })
})
