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
  const full = given.P_ngen * 1000 * (given.R_pn + 0.2 * (70 - given.theta_aval_cr_ecs_1)) / given.R_pn
  const fullRooms = given.P_ngen * 1000 * (given.R_pn + 0.2 * (70 - given.theta_aval_cr_ch_1)) / given.R_pn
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

// The library knows one condensing boiler for natural gas. Here it follows the print, and in every other reading the chosen option.
const LIBRARY = { 'rest-counted-twice': 'as-printed', 'efficiency-above-100': 'as-printed' }
const followed = (readings = {}) => Object.entries(readings).every(([reading, option]) => LIBRARY[reading] === option)
const comparable = cases.filter(({ given, readings }) =>
  followed(readings) && given.type_chaudiere === 'condensing' && given.R_dim === 1 && given.PCSI === 1.11)
// See the reading part-load-power-above-full-power: the library refuses such a boiler.
const correctedPower = (power, efficiency, reference, water) => power * (efficiency + 0.2 * (reference - Math.max(30, water))) / efficiency
const invertedPowers = ({ given }) => [given.theta_aval_ecs, given.theta_aval_ch].some(water =>
  correctedPower(given.P_int, given.R_pint, 33, water) >= correctedPower(given.P_ngen, given.R_pn, 70, water))
const calculated = comparable.filter(item => item.expect !== 'refused' && !invertedPowers(item))
// See the reading hour-taken-by-hot-water: page 677 does not call the boiler for heating then.
const takenByHotWater = ({ given, expect: wanted }) => given.Aut_ch === 1 && given.id_fougen === 'both' && wanted.R_fonctecs === 1
// A known difference, the reading rest-counted-twice: hot water and heating in one hour share its losses and electricity at rest in the specification, and not in the library.
const sharesTheHour = ({ given, expect: wanted, readings }) => !readings?.['rest-counted-twice'] && given.id_fougen === 'both' && given.Aut_ch === 1 && wanted.Q_fou_ecs > 0
// A known difference, the reading efficiency-above-100: the library lets the correction for cool water pass 100 %, and so loses less.
const aboveAHundred = ({ given, readings }) => !readings?.['efficiency-above-100'] && [given.theta_aval_ecs, given.theta_aval_ch].some(water =>
  given.R_pn + 0.2 * (70 - Math.max(30, water)) > 100 || given.R_pint + 0.2 * (33 - Math.max(30, water)) > 100)
const differs = item => sharesTheHour(item) || aboveAHundred(item)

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
  it.each(calculated.filter(item => !takenByHotWater(item) && !differs(item)))('agrees on $id', ({ given, expect: wanted }) => {
    const found = hour(given)
    agrees(found, wanted)
    near(found.auxiliaryEnergy, wanted.W_aux_pro, 'W_aux_pro')
    near(found.heating.auxiliaryEnergy, wanted.Q_cef_1_50, 'Q_cef_1_50')
    near(found.componentAmbientEnergy, wanted.phi_vc, 'phi_vc')
  })

  it.each(calculated.filter(takenByHotWater))('adds an hour of standby electricity to heating on $id', ({ given, expect: wanted }) => {
    const found = hour(given)
    agrees(found, wanted)
    near(found.heating.auxiliaryEnergy, wanted.Q_cef_1_50 + given.Wveille, 'Q_cef_1_50')
    near(found.auxiliaryEnergy, wanted.W_aux_pro + given.Wveille, 'W_aux_pro')
  })

  // The gas, the electricity and the losses of these hours are compared in the cases that name the option as-printed.
  it.each(calculated.filter(item => sharesTheHour(item) && !takenByHotWater(item)))('gives the same heat on $id, where only the losses and the electricity at rest differ', ({ given, expect: wanted }) => {
    agreesOnTheHeat(hour(given), wanted)
  })

  it.each(calculated.filter(aboveAHundred))('gives the same heat with a smaller loss on $id, where the specification stops at 100 %', ({ given, expect: wanted }) => {
    const found = hour(given)
    near(found.suppliedEnergy, wanted.Q_fou, 'Q_fou')
    near(found.remainingEnergy, wanted.Q_rest_ecs + wanted.Q_rest_ch, 'Q_rest')
    expect(found.thermalLossEnergy).toBeLessThan(wanted.Q_pertes)
    expect(found.gasEnergy).toBeLessThan(wanted.Q_cons)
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
